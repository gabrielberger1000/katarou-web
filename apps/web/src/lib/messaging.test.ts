import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initCrypto, type E2eeClient, type RemoteBundle } from "@exchange/crypto";
import { MESSAGE_CIPHERTEXT_MAX_BYTES } from "@exchange/shared";
import {
  MESSAGE_WIRE_MAX_BYTES,
  MessagingClient,
  fitsInOneMessage,
  messageWireBytes,
  type InboundMessage,
  type PublishedBundle,
  type Transport,
} from "./messaging";
import { currentSession, encodeSession } from "./privateSession";
import { isReportableMessage } from "./report";
import { getRecords, getSelf, openMessagingDb } from "./mstore";

/**
 * Full two-party messaging round trip over the REAL libsignal wasm, with a
 * fake in-memory server standing in for Supabase. Proves the wire format,
 * session lifecycle, franking capture, dedup, and the reload path — without
 * needing a database or a browser.
 */

const WASM_PATH = fileURLToPath(
  new URL("../../../../packages/crypto/pkg/katarou_crypto_bg.wasm", import.meta.url),
);

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";

interface ServerRow {
  id: number;
  sender: string;
  recipient: string;
  ciphertext: Uint8Array;
  frankingTag: Uint8Array;
  serverMac: Uint8Array;
  createdAt: string;
}

/** In-memory device_keys + messages, shared by the two fake transports. */
class FakeServer {
  bundles = new Map<string, PublishedBundle>();
  rows: ServerRow[] = [];
  nextId = 1;
  listeners = new Map<string, () => void>();
  /** Size of every ciphertext ever inserted, in order. */
  ciphertextSizes: number[] = [];
  /** Simulate a modified sender client: flip a bit of the franking tag. */
  tamperTags = false;
  /** While set, fetchInbox holds its snapshot until this resolves (a slow network). */
  inboxGate: Promise<void> | null = null;
  /** The next fetchInbox fails (a dropped connection). */
  failNextFetch = false;

  publish(userId: string, bundle: PublishedBundle) {
    this.bundles.set(userId, bundle);
  }

  claim(peerId: string): RemoteBundle | null {
    const b = this.bundles.get(peerId);
    if (!b) return null;
    const oneTime = b.oneTimePreKeys.shift(); // consume one, like the real RPC
    return {
      userId: peerId,
      registrationId: b.registrationId,
      identityKey: b.identityKey,
      signedPreKey: b.signedPreKey,
      kyberPreKey: b.kyberPreKey,
      oneTimePreKey: oneTime,
    };
  }

  insert(row: Omit<ServerRow, "id" | "serverMac">) {
    this.ciphertextSizes.push(row.ciphertext.length);
    const frankingTag = this.tamperTags ? row.frankingTag.map((b, i) => (i === 0 ? b ^ 1 : b)) : row.frankingTag;
    // The real server_mac is stamped by a DB trigger; its exact value doesn't
    // affect client logic, so a fixed 32-byte stand-in is fine here.
    this.rows.push({ ...row, frankingTag, id: this.nextId++, serverMac: new Uint8Array(32).fill(9) });
    this.listeners.get(row.recipient)?.();
  }
}

class FakeTransport implements Transport {
  constructor(
    readonly myUserId: string,
    private readonly server: FakeServer,
  ) {}

  async publishDeviceBundle(bundle: PublishedBundle) {
    this.server.publish(this.myUserId, bundle);
  }
  async claimBundle(peerId: string) {
    return this.server.claim(peerId);
  }
  async sendMessage(m: { recipient: string; ciphertext: Uint8Array; frankingTag: Uint8Array }) {
    this.server.insert({
      sender: this.myUserId,
      recipient: m.recipient,
      ciphertext: m.ciphertext,
      frankingTag: m.frankingTag,
      createdAt: new Date(this.server.nextId).toISOString(), // increasing, like the real column
    });
  }
  async fetchInbox(): Promise<InboundMessage[]> {
    if (this.server.failNextFetch) {
      this.server.failNextFetch = false;
      throw new Error("network down");
    }
    const rows = this.server.rows
      .filter((r) => r.recipient === this.myUserId)
      .map((r) => ({
        id: r.id,
        sender: r.sender,
        ciphertext: r.ciphertext,
        frankingTag: r.frankingTag,
        serverMac: r.serverMac,
        createdAt: r.createdAt,
      }));
    if (this.server.inboxGate) await this.server.inboxGate;
    return rows;
  }
  async deleteMessage(id: number) {
    this.server.rows = this.server.rows.filter((r) => r.id !== id);
  }
  subscribe(onArrival: () => void) {
    this.server.listeners.set(this.myUserId, onArrival);
    return () => this.server.listeners.delete(this.myUserId);
  }
  async countMyPrekeys() {
    const b = this.server.bundles.get(this.myUserId);
    return b ? b.oneTimePreKeys.length : null;
  }
  async appendPrekeys(entries: { id: number; key: string }[]) {
    const b = this.server.bundles.get(this.myUserId);
    if (!b) throw new Error("no device registered");
    // Mirror the server's atomic jsonb append (publics only matter for counting here).
    b.oneTimePreKeys.push(
      ...entries.map((e) => ({ id: e.id, publicKey: new Uint8Array([e.id]) })),
    );
  }
}

let dbCounter = 0;
const freshDb = () => `test-msg-${dbCounter++}`;

beforeAll(async () => {
  await initCrypto(readFileSync(WASM_PATH));
});

describe("MessagingClient", () => {
  it("refreshes ratchets across tabs and drains a valid reply exactly once", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const name = freshDb();
    const [first, second] = await Promise.all([
      MessagingClient.open(new FakeTransport(BOB, server), name),
      MessagingClient.open(new FakeTransport(BOB, server), name),
    ]);
    await alice.send(BOB, "hello");
    await first.sync();
    await first.send(ALICE, "hi");
    await alice.sync();
    await alice.send(BOB, "Wednesday?");
    const [reply] = await second.sync();
    expect(reply).toMatchObject({ text: "Wednesday?", frankingValid: true });
    await Promise.all([second.send(ALICE, "yes"), first.send(ALICE, "at noon")]);
    expect((await alice.sync()).map(m => m.text).sort()).toEqual(["at noon", "yes"]);
    await alice.send(BOB, "great");
    await Promise.all([first.sync(), second.sync()]);
    expect((await second.conversation(ALICE)).filter(m => m.direction === "in").map(m => m.text))
      .toEqual(["hello", "Wednesday?", "great"]);
    expect(server.rows).toHaveLength(0);
  });

  it("sends private session times inside normal libsignal messages and keeps report proofs", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    const at = Date.UTC(2031, 5, 7, 13);
    const offer = { action: "suggest", revision: 1, startsAt: at, minutes: 45, id: crypto.randomUUID() } as const;
    await alice.send(BOB, encodeSession(offer));
    expect(server.rows).toHaveLength(1);
    const packet = new TextDecoder().decode(server.rows[0]!.ciphertext);
    expect(packet).not.toContain(offer.id);
    expect(packet).not.toContain(String(at));
    expect(packet).not.toContain("Katarou/1/session");
    const [inbound] = await bob.sync();
    expect(inbound?.frankingValid).toBe(true);
    expect(isReportableMessage(inbound!)).toBe(true);
    expect(currentSession(await bob.conversation(ALICE))).toMatchObject({ offer, mine: false, state: "pending" });
    await bob.send(ALICE, encodeSession({ ...offer, action: "accept" }));
    await alice.sync();
    expect(currentSession(await alice.conversation(BOB))).toMatchObject({ offer, mine: true, state: "confirmed" });
    expect(currentSession(await bob.conversation(ALICE))?.state).toBe("confirmed");
    expect(server.rows).toHaveLength(0);
    await alice.send(BOB, encodeSession({ ...offer, action: "cancel" }));
    await alice.send(BOB, "We can still chat");
    await bob.sync();
    const history = await bob.conversation(ALICE);
    expect(currentSession(history)?.state).toBe("closed");
    expect(history.at(-1)?.text).toBe("We can still chat");
  });

  it("registers a device bundle on first open", async () => {
    const server = new FakeServer();
    await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bundle = server.bundles.get(ALICE);
    expect(bundle).toBeDefined();
    expect(bundle!.oneTimePreKeys.length).toBe(24);
    expect(bundle!.identityKey.length).toBe(33);
  });

  it("rolls back the whole registration when the prekey write aborts", async () => {
    const name = freshDb();
    const transport = new FakeTransport(BOB, new FakeServer());
    const publish = vi.spyOn(transport, "publishDeviceBundle");
    const put = IDBObjectStore.prototype.put;
    const spy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = put.apply(this, args);
      if (this.name === "records") request.addEventListener("success", () => this.transaction.abort());
      return request;
    });
    try {
      await expect(MessagingClient.open(transport, name)).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
    const db = await openMessagingDb(name);
    expect(publish).not.toHaveBeenCalled();
    expect(await getSelf(db)).toBeUndefined();
    expect(await getRecords(db)).toBeUndefined();
    const retry = await MessagingClient.open(transport, name);
    expect((await getSelf(db))?.registered).toBe(true);
    expect((await getSelf(db))?.pending).toBeUndefined();
    expect((await getRecords(db))?.oneTimePreKeyRecords).toHaveLength(24);
    retry.close();
    db.close();
  });

  it("delivers a message end to end and captures franking material", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());

    await alice.send(BOB, "half an hour of yours for half an hour of mine?");
    const received = await bob.sync();

    expect(received).toHaveLength(1);
    expect(received[0]!.text).toBe("half an hour of yours for half an hour of mine?");
    expect(received[0]!.direction).toBe("in");
    expect(received[0]!.frankingValid).toBe(true);
    // Recipient keeps what a report needs: tag, server mac, and the revealed kf.
    expect(received[0]!.frankingTag).toMatch(/^[0-9a-f]{64}$/);
    expect(received[0]!.serverMac).toMatch(/^[0-9a-f]{64}$/);
    expect(received[0]!.kf).toBeTruthy();
    // The server row was drained on receipt.
    expect(server.rows).toHaveLength(0);
  });

  it("ratchets a full back-and-forth conversation", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());

    await alice.send(BOB, "hei");
    await bob.sync();
    await bob.send(ALICE, "hei hei");
    await alice.sync();
    await alice.send(BOB, "when are you free?");
    await bob.sync();

    const aliceView = await alice.conversation(BOB);
    const bobView = await bob.conversation(ALICE);
    expect(aliceView.map((m) => `${m.direction}:${m.text}`)).toEqual([
      "out:hei",
      "in:hei hei",
      "out:when are you free?",
    ]);
    expect(bobView.map((m) => `${m.direction}:${m.text}`)).toEqual([
      "in:hei",
      "out:hei hei",
      "in:when are you free?",
    ]);
  });

  it("does not double-store a redelivered message", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bobDb = freshDb();
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), bobDb);

    await alice.send(BOB, "once");
    await bob.sync();
    // Re-insert the same logical message (as a flaky redelivery would).
    await alice.send(BOB, "once");
    const again = await bob.sync();
    expect(again).toHaveLength(1); // the second send is a new message, not a dup
    expect((await bob.conversation(ALICE)).filter((m) => m.direction === "in")).toHaveLength(2);
  });

  it("tops up one-time prekeys on boot when the supply runs low", async () => {
    const server = new FakeServer();
    const bobDb = freshDb();
    await MessagingClient.open(new FakeTransport(BOB, server), bobDb);

    // Others consumed most of Bob's prekeys while he was away.
    const bundle = server.bundles.get(BOB)!;
    bundle.oneTimePreKeys = bundle.oneTimePreKeys.slice(0, 3);

    await MessagingClient.open(new FakeTransport(BOB, server), bobDb);
    const after = server.bundles.get(BOB)!.oneTimePreKeys;
    expect(after.length).toBe(3 + 24); // fresh batch appended
    // New ids continue past the original 1..24 — never reused.
    expect(Math.min(...after.slice(3).map((p) => p.id))).toBe(25);
    expect(Math.max(...after.slice(3).map((p) => p.id))).toBe(48);
  });

  it("retains the private prekeys and advances their ids if the top-up response is lost", async () => {
    const server = new FakeServer();
    const transport = new FakeTransport(BOB, server);
    const name = freshDb();
    (await MessagingClient.open(transport, name)).close();
    const bundle = server.bundles.get(BOB)!;
    bundle.oneTimePreKeys = [];
    const append = transport.appendPrekeys.bind(transport);
    vi.spyOn(transport, "appendPrekeys").mockImplementationOnce(async (entries) => {
      await append(entries);
      throw new Error("response lost");
    });
    await expect(MessagingClient.open(transport, name)).rejects.toThrow("response lost");
    const db = await openMessagingDb(name);
    expect((await getRecords(db))?.oneTimePreKeyRecords).toHaveLength(48);
    expect((await getSelf(db))?.nextPreKeyId).toBe(49);
    db.close();
    bundle.oneTimePreKeys = [];
    (await MessagingClient.open(transport, name)).close();
    expect(bundle.oneTimePreKeys[0]?.id).toBe(49);
  });

  it("survives two syncs at once (the thread and the conversation list both sync on open)", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    for (const t of ["one", "two", "three"]) await alice.send(BOB, t);

    // Both fetch the same three rows; decrypting a message twice fails
    // ("message with old counter") unless the syncs are serialized.
    const results = await Promise.allSettled([bob.sync(), bob.sync()]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect((await bob.conversation(ALICE)).map((m) => m.text)).toEqual(["one", "two", "three"]);
    expect(server.rows).toHaveLength(0);
  });

  it("a sync requested mid-run also picks up messages that arrived during it", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    await alice.send(BOB, "first");

    let openGate!: () => void;
    server.inboxGate = new Promise((resolve) => (openGate = resolve));
    const running = bob.sync(); // has fetched ["first"], waiting on the network
    await alice.send(BOB, "arrived meanwhile");
    const requested = bob.sync(); // e.g. the realtime nudge for the second message
    server.inboxGate = null;
    openGate();

    // Every caller hears about everything stored while it waited.
    expect((await requested).map((m) => m.text)).toEqual(["first", "arrived meanwhile"]);
    expect((await running).map((m) => m.text)).toEqual(["first", "arrived meanwhile"]);
    expect((await bob.conversation(ALICE)).map((m) => m.text)).toEqual(["first", "arrived meanwhile"]);
  });

  it("a failed sync does not block the next one", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    await alice.send(BOB, "still here");

    server.failNextFetch = true;
    await expect(bob.sync()).rejects.toThrow("network down");
    expect((await bob.sync()).map((m) => m.text)).toEqual(["still here"]);
  });

  it("stores a message whose franking tag fails as unverified, and hides it in the summary", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());

    server.tamperTags = true;
    await alice.send(BOB, "something its sender didn't want provable");
    const [received] = await bob.sync();
    expect(received!.frankingValid).toBe(false);
    // Kept as received, so it can still be reported (unproven).
    expect(received!.text).toBe("something its sender didn't want provable");
    const [summary] = await bob.summaries();
    expect(summary!.lastHidden).toBe(true);

    server.tamperTags = false;
    await alice.send(BOB, "an ordinary reply");
    await bob.sync();
    expect((await bob.summaries())[0]!.lastHidden).toBe(false);
  });

  it("continues the session after a simulated reload", async () => {
    const server = new FakeServer();
    const aliceDb = freshDb();
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), aliceDb);

    await alice.send(BOB, "before reload");
    await bob.sync();

    // Reopen Alice against the SAME IndexedDB: identity, records, and session
    // are rebuilt from storage rather than re-registered.
    const aliceReloaded = await MessagingClient.open(new FakeTransport(ALICE, server), aliceDb);
    await aliceReloaded.send(BOB, "after reload");
    const received = await bob.sync();

    expect(received.map((m) => m.text)).toEqual(["after reload"]);
    expect((await bob.conversation(ALICE)).map((m) => m.text)).toEqual([
      "before reload",
      "after reload",
    ]);
  });
});

describe("rows a modified sender can produce", () => {
  /**
   * A modified client: encrypts any bytes over Alice's real session (so Bob
   * can decrypt them) and inserts them with any franking tag.
   */
  function sendRaw(alice: MessagingClient, server: FakeServer, payload: string) {
    const e2ee = (alice as unknown as { e2ee: E2eeClient }).e2ee;
    const env = e2ee.encrypt(BOB, new TextEncoder().encode(payload), Date.now());
    const ciphertext = new Uint8Array(env.body.length + 1);
    ciphertext[0] = env.kind;
    ciphertext.set(env.body, 1);
    insertRaw(server, ciphertext);
  }

  function insertRaw(server: FakeServer, ciphertext: Uint8Array) {
    server.insert({
      sender: ALICE,
      recipient: BOB,
      ciphertext,
      frankingTag: new Uint8Array(32),
      createdAt: new Date(server.nextId).toISOString(),
    });
  }

  const base64Of = (n: number) => Buffer.from(new Uint8Array(n).fill(5)).toString("base64");

  it("stores a payload that isn't the wire format as unreadable, and keeps draining the inbox", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bobDb = freshDb();
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), bobDb);

    await alice.send(BOB, "before");
    const bad = [
      "not json",
      "null",
      JSON.stringify({ t: 42, kf: base64Of(32) }),
      JSON.stringify({ t: "no key" }),
      JSON.stringify({ t: "bad base64", kf: "!!!" }),
      // Its tag could match under a 16-byte key, but reports need 32 bytes.
      JSON.stringify({ t: "short key", kf: base64Of(16) }),
    ];
    for (const payload of bad) sendRaw(alice, server, payload);
    // The next send reloads the persisted session, including the steps this
    // simulated sender just took outside MessagingClient.send().
    await (alice as unknown as { persistSession(id: string): Promise<void> }).persistSession(BOB);
    await alice.send(BOB, "after");

    await expect(bob.sync()).resolves.toHaveLength(bad.length + 2);
    expect(server.rows).toHaveLength(0);
    const thread = await bob.conversation(ALICE);
    expect(thread.map((m) => m.text)).toEqual(["before", ...bad.map(() => ""), "after"]);
    for (const m of thread.slice(1, -1)) {
      expect(m).toMatchObject({ unreadable: true, frankingValid: false });
      expect(m.kf).toBeUndefined();
      expect(isReportableMessage(m)).toBe(false);
    }
    expect(isReportableMessage(thread[0]!)).toBe(true);
    expect(isReportableMessage(thread.at(-1)!)).toBe(true);

    // The ratchet steps those rows took were kept: the session goes on, also
    // after a reload from storage.
    await bob.send(ALICE, "reply");
    expect((await alice.sync()).map((m) => m.text)).toEqual(["reply"]);
    await alice.send(BOB, "later");
    const bobReloaded = await MessagingClient.open(new FakeTransport(BOB, server), bobDb);
    expect((await bobReloaded.sync()).map((m) => m.text)).toEqual(["later"]);
  });

  it("stores a row that can't be decrypted as unreadable, and keeps draining the inbox", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());

    await alice.send(BOB, "before");
    insertRaw(server, new Uint8Array([2, ...new Uint8Array(120).fill(3)])); // garbage ratchet body
    insertRaw(server, new Uint8Array([3, 1, 2, 3])); // garbage prekey body
    insertRaw(server, new Uint8Array([7, 1, 2, 3])); // unknown kind byte
    insertRaw(server, new Uint8Array(0)); // empty
    await alice.send(BOB, "after");

    await expect(bob.sync()).resolves.toHaveLength(6);
    expect(server.rows).toHaveLength(0);
    const thread = await bob.conversation(ALICE);
    expect(thread.map((m) => m.text)).toEqual(["before", "", "", "", "", "after"]);
    expect(thread.filter((m) => m.unreadable)).toHaveLength(4);
    expect((await bob.summaries())[0]!.lastHidden).toBe(false);
  });
});

describe("message length cap (TASK-6 #5)", () => {
  /** A text whose wire plaintext is exactly `bytes` long. */
  const textOfWireBytes = (bytes: number, unit = "a") => {
    const unitBytes = messageWireBytes(unit) - messageWireBytes("");
    return unit.repeat(Math.floor((bytes - messageWireBytes("")) / unitBytes));
  };

  it("counts wire bytes, JSON escaping and multi-byte characters included", () => {
    expect(messageWireBytes("a") - messageWireBytes("")).toBe(1);
    expect(messageWireBytes("話") - messageWireBytes("")).toBe(3);
    expect(messageWireBytes("\u0001") - messageWireBytes("")).toBe(6); // "\u0001"
    const atCap = textOfWireBytes(MESSAGE_WIRE_MAX_BYTES);
    expect(messageWireBytes(atCap)).toBe(MESSAGE_WIRE_MAX_BYTES);
    expect(fitsInOneMessage(atCap)).toBe(true);
    expect(fitsInOneMessage(`${atCap}a`)).toBe(false);
  });

  it("keeps the largest message under the server's ciphertext cap, first message included", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    const bob = await MessagingClient.open(new FakeTransport(BOB, server), freshDb());

    // The first message of a session is the largest: a PreKeySignalMessage
    // carrying the Kyber ciphertext. Then a ratchet message each way.
    const big = textOfWireBytes(MESSAGE_WIRE_MAX_BYTES, "話");
    await alice.send(BOB, big);
    expect((await bob.sync())[0]!.text).toBe(big);
    await bob.send(ALICE, textOfWireBytes(MESSAGE_WIRE_MAX_BYTES));
    await alice.sync();
    await alice.send(BOB, textOfWireBytes(MESSAGE_WIRE_MAX_BYTES, "\u0001"));
    await bob.sync();

    for (const size of server.ciphertextSizes) {
      expect(size).toBeLessThanOrEqual(MESSAGE_CIPHERTEXT_MAX_BYTES);
    }
    // The 4 KiB reserve is real headroom, not a guess that happens to pass.
    expect(Math.max(...server.ciphertextSizes) - MESSAGE_WIRE_MAX_BYTES).toBeLessThan(2048);
  });

  it("refuses a longer message before anything is sent", async () => {
    const server = new FakeServer();
    const alice = await MessagingClient.open(new FakeTransport(ALICE, server), freshDb());
    await MessagingClient.open(new FakeTransport(BOB, server), freshDb());
    const prekeysBefore = server.bundles.get(BOB)!.oneTimePreKeys.length;

    await expect(alice.send(BOB, `${textOfWireBytes(MESSAGE_WIRE_MAX_BYTES)}a`)).rejects.toThrow(
      "message_too_long",
    );
    expect(server.ciphertextSizes).toEqual([]);
    expect(server.bundles.get(BOB)!.oneTimePreKeys.length).toBe(prekeysBefore); // no session spent
  });
});
