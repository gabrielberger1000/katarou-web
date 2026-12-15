import {
  E2eeClient,
  initCrypto,
  type EncryptedEnvelope,
  type MessageKind,
  type RemoteBundle,
} from "@exchange/crypto";
import {
  MESSAGE_CIPHERTEXT_MAX_BYTES,
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  computeFrankingTag,
  equalBytes,
  generateFrankingKey,
  utf8Decode,
  utf8Encode,
  verifyFrankingTag,
} from "@exchange/shared";
import * as store from "./mstore";
import type { MessagingDb, StoredMessage } from "./mstore";

/**
 * The client-side E2EE messaging engine. It owns the ratchet lifecycle,
 * franking, and local persistence; all server I/O goes through an injected
 * `Transport` so this logic is testable without Supabase (see messaging.test).
 *
 * Nothing here implements crypto — encryption is the libsignal wasm client
 * (`@exchange/crypto`), franking is `@exchange/shared`. This file wires them to
 * storage and the wire format.
 */

/** What a fresh device publishes to `device_keys` (public material only). */
export interface PublishedBundle {
  registrationId: number;
  identityKey: Uint8Array;
  signedPreKey: { id: number; publicKey: Uint8Array; signature: Uint8Array };
  kyberPreKey: { id: number; publicKey: Uint8Array; signature: Uint8Array };
  oneTimePreKeys: { id: number; publicKey: Uint8Array }[];
}

/** An encrypted row as it arrives from the server (messages table). */
export interface InboundMessage {
  id: number;
  sender: string;
  ciphertext: Uint8Array; // kind byte + libsignal body (see wire format below)
  frankingTag: Uint8Array;
  serverMac: Uint8Array;
  createdAt: string;
}

/** Server-facing operations. SupabaseTransport (transport.ts) is the real impl. */
export interface Transport {
  myUserId: string;
  publishDeviceBundle(bundle: PublishedBundle, deviceId: string): Promise<void>;
  /** Fetch a peer's bundle, consuming one one-time prekey. Null if unregistered. */
  claimBundle(peerId: string): Promise<RemoteBundle | null>;
  sendMessage(m: {
    recipient: string;
    ciphertext: Uint8Array;
    frankingTag: Uint8Array;
  }): Promise<void>;
  fetchInbox(): Promise<InboundMessage[]>;
  deleteMessage(id: number): Promise<void>;
  /** Realtime: invoke `onArrival` when a new message may be waiting. */
  subscribe(onArrival: () => void): () => void;
  /** Our own remaining one-time prekeys on the server; null if not registered. */
  countMyPrekeys(): Promise<number | null>;
  /** Atomic server-side append of fresh one-time prekey publics. */
  appendPrekeys(entries: { id: number; key: string }[]): Promise<void>;
}

/** Top up the one-time prekey supply when the server copy dips below this. */
const PREKEY_LOW_WATER = 10;
const PREKEY_BATCH = 24;

/**
 * Wire plaintext: JSON { t, kf } sealed inside the ciphertext. Carrying the
 * per-message franking key `kf` alongside the text is what lets the recipient
 * later reveal (text, kf) to prove what a reported message said.
 */
interface WirePlaintext {
  t: string;
  kf: string; // base64
}

/**
 * Most bytes of wire plaintext (the {t, kf} JSON) one message may carry. The
 * server refuses ciphertext over MESSAGE_CIPHERTEXT_MAX_BYTES (0010), and
 * libsignal's envelope adds to the wire plaintext: the first message of a
 * session is a PreKeySignalMessage carrying a Kyber-1024 ciphertext (1568
 * bytes) plus keys, ids and a MAC, and CBC padding adds up to 16 bytes. 4 KiB
 * covers that with room to spare; messaging.test.ts pins the worst case.
 */
export const MESSAGE_WIRE_MAX_BYTES = MESSAGE_CIPHERTEXT_MAX_BYTES - 4096;

/** A stand-in k_f: base64 of 32 bytes is always 44 characters. */
const KF_PLACEHOLDER = "A".repeat(44);

/** Wire plaintext size of a message with this text (JSON escaping included). */
export function messageWireBytes(text: string): number {
  const wire: WirePlaintext = { t: text, kf: KF_PLACEHOLDER };
  return utf8Encode(JSON.stringify(wire)).length;
}

/** Whether this text fits in one message. The composer and send() both check. */
export const fitsInOneMessage = (text: string): boolean =>
  messageWireBytes(text) <= MESSAGE_WIRE_MAX_BYTES;

/** generateFrankingKey()'s size, and the only one a report carries (0010). */
const FRANKING_KEY_BYTES = 32;

/**
 * The wire payload, or null when the plaintext is not one. A modified sender
 * can encrypt anything, so nothing about its shape is assumed.
 */
function parseWire(plaintext: Uint8Array): WirePlaintext | null {
  try {
    const wire: unknown = JSON.parse(utf8Decode(plaintext));
    if (typeof wire !== "object" || wire === null) return null;
    const { t, kf } = wire as Record<string, unknown>;
    if (typeof t !== "string" || typeof kf !== "string") return null;
    if (base64ToBytes(kf).length !== FRANKING_KEY_BYTES) return null;
    return { t, kf };
  } catch {
    return null; // not JSON, or kf not base64
  }
}

/** Stored ciphertext = 1 kind byte (2 ratchet / 3 prekey) ++ libsignal body. */
function packCiphertext(env: EncryptedEnvelope): Uint8Array {
  const out = new Uint8Array(env.body.length + 1);
  out[0] = env.kind;
  out.set(env.body, 1);
  return out;
}

function unpackCiphertext(bytes: Uint8Array): { kind: MessageKind; body: Uint8Array } {
  const kind = bytes[0];
  if (kind !== 2 && kind !== 3) throw new Error(`unknown message kind ${kind}`);
  return { kind, body: bytes.slice(1) };
}

// Web Locks cover every tab sharing this IndexedDB. Node-based tools on older
// runtimes have no tabs, but can still open two clients in one process.
const localRuns = new Map<string, Promise<unknown>>();
async function exclusive<T>(db: MessagingDb, run: () => Promise<T>): Promise<T> {
  const name = "messaging:" + db.name;
  if (globalThis.navigator?.locks) return navigator.locks.request(name, run);
  if (typeof window !== "undefined") throw new Error("secure messaging requires Web Locks");
  const next = (localRuns.get(name) ?? Promise.resolve()).then(run, run);
  localRuns.set(name, next);
  try {
    return await next;
  } finally {
    if (localRuns.get(name) === next) localRuns.delete(name);
  }
}

export class MessagingClient {
  /** The sync loop in progress, shared by every caller that arrives during it. */
  private syncRun: Promise<StoredMessage[]> | null = null;
  /** A caller asked for a sync since the current pass fetched the inbox. */
  private syncRequested = false;

  private constructor(
    private readonly e2ee: E2eeClient,
    private readonly transport: Transport,
    private readonly db: MessagingDb,
  ) {}

  /** Close the local database (before deleting it). The client is unusable after. */
  close(): void {
    this.db.close();
  }

  /**
   * Boot the client: rebuild the E2EE identity + sessions from IndexedDB, or
   * register a fresh device on first run. Call `initCrypto()` first (or rely on
   * this doing it) — in Node tests, initialize the wasm with bytes beforehand.
   */
  static async open(transport: Transport, dbName?: string): Promise<MessagingClient> {
    await initCrypto();
    const db = await store.openMessagingDb(dbName);
    try {
      return await exclusive(db, () => MessagingClient.boot(transport, db));
    } catch (err) {
      db.close();
      throw err;
    }
  }

  private static async boot(transport: Transport, db: MessagingDb): Promise<MessagingClient> {
    const self = await store.getSelf(db);

    if (self) {
      const e2ee = E2eeClient.load(transport.myUserId, self.identityPrivate, self.registrationId);
      const records = await store.getRecords(db);
      if (!records) throw new Error("missing private key records");
      e2ee.importRecords(records);
      const client = new MessagingClient(e2ee, transport, db);
      client.nextPreKeyId = self.nextPreKeyId ?? PREKEY_BATCH + 1;
      if (self.registered) await client.topUpPrekeysIfLow(self, records);
      else await client.publishRegistration(self, records);
      return client;
    }

    const e2ee = E2eeClient.create(transport.myUserId);
    const client = new MessagingClient(e2ee, transport, db);
    await client.register();
    return client;
  }

  private async register(): Promise<void> {
    const reg = this.e2ee.registerDevice(Date.now());
    const { identityPrivate, registrationId, ...records } = reg.privateState;
    const self: store.SelfState = {
      identityPrivate,
      registrationId,
      registered: false,
      pending: { deviceId: crypto.randomUUID(), bundle: reg.publicBundle },
      nextPreKeyId: reg.publicBundle.oneTimePreKeys.length + 1,
    };
    // No sender can claim a prekey before its private half is durable.
    await store.saveDevice(this.db, self, records);
    await this.publishRegistration(self, records);
  }

  private async publishRegistration(self: store.SelfState, records: store.RecordState): Promise<void> {
    const { pending, ...device } = self;
    if (!pending) throw new Error("missing pending device bundle");
    await this.transport.publishDeviceBundle(pending.bundle, pending.deviceId);
    await store.saveDevice(this.db, { ...device, registered: true }, records);
  }

  /**
   * Others consume our one-time prekeys when they start sessions; mint a fresh
   * batch when the server-side supply runs low. Ids are never reused
   * (nextPreKeyId only moves forward), and the server append is atomic, so a
   * concurrent claim can't resurrect a popped key.
   */
  private async topUpPrekeysIfLow(self: store.SelfState, records: store.RecordState): Promise<void> {
    const count = await this.transport.countMyPrekeys();
    if (count === null || count >= PREKEY_LOW_WATER) return;

    const startId = self.nextPreKeyId ?? PREKEY_BATCH + 1;
    const fresh = this.e2ee.generateOneTimePreKeys(startId, PREKEY_BATCH);
    // Reserve the ids and private halves before the server can hand them out.
    // A lost response may skip ids, but can never cause their reuse.
    await store.saveDevice(this.db, { ...self, nextPreKeyId: startId + PREKEY_BATCH }, {
      ...records,
      oneTimePreKeyRecords: [...records.oneTimePreKeyRecords, ...fresh.records],
    });
    this.nextPreKeyId = startId + PREKEY_BATCH;
    await this.transport.appendPrekeys(
      fresh.publics.map((p) => ({ id: p.id, key: bytesToBase64(p.publicKey) })),
    );
  }

  private nextPreKeyId = PREKEY_BATCH + 1;

  // Read after acquiring the lock. Another tab may have advanced a session
  // or replenished our prekeys since this instance was opened.
  private async refreshPeer(peerId: string): Promise<Uint8Array | undefined> {
    const [session, identity, self] = await Promise.all([
      store.getSession(this.db, peerId),
      store.getPeerIdentity(this.db, peerId),
      store.getSelf(this.db),
    ]);
    if (session) this.e2ee.importSession(peerId, session);
    if (identity) this.e2ee.importKnownIdentity(peerId, identity);
    if (self?.nextPreKeyId && self.nextPreKeyId > this.nextPreKeyId) {
      const records = await store.getRecords(this.db);
      if (!records) throw new Error("missing private key records");
      this.e2ee.importRecords(records);
      this.nextPreKeyId = self.nextPreKeyId;
    }
    return identity;
  }

  /** Send a plaintext message to a contact, establishing a session if needed. */
  async send(peerId: string, text: string): Promise<StoredMessage> {
    // Checked before a session or ratchet step is spent on it.
    if (!fitsInOneMessage(text)) throw new Error("message_too_long");
    return exclusive(this.db, () => this.sendLocked(peerId, text));
  }

  private async sendLocked(peerId: string, text: string): Promise<StoredMessage> {
    await this.refreshPeer(peerId);
    if (!this.e2ee.hasSession(peerId)) {
      const bundle = await this.transport.claimBundle(peerId);
      if (!bundle) throw new Error("that person hasn't set up secure messaging yet");
      this.e2ee.startSession(bundle, Date.now());
      await store.putPeerIdentity(this.db, peerId, bundle.identityKey);
    }

    const kf = generateFrankingKey();
    const frankingTag = await computeFrankingTag(utf8Encode(text), kf);
    const wire: WirePlaintext = { t: text, kf: bytesToBase64(kf) };
    const env = this.e2ee.encrypt(peerId, utf8Encode(JSON.stringify(wire)), Date.now());

    // Never reuse a ratchet step if delivery succeeds but its response is lost.
    await this.persistSession(peerId);
    await this.transport.sendMessage({
      recipient: peerId,
      ciphertext: packCiphertext(env),
      frankingTag,
    });
    const message: StoredMessage = {
      peerId,
      direction: "out",
      text,
      createdAt: new Date().toISOString(),
      kf: wire.kf,
    };
    await store.appendMessage(this.db, message);
    return message;
  }

  /**
   * Pull the inbox, decrypt + store + drain each new message. Safe to call
   * concurrently: the thread, the conversation list and the realtime listener
   * all sync on the same client, and two passes over the same inbox rows would
   * decrypt a message twice, which libsignal refuses ("message with old
   * counter"). So only one pass runs at a time. A call that arrives during a
   * run joins it and asks for one more pass, which fetches anything that
   * arrived meanwhile; every caller gets all messages stored by the run.
   */
  sync(): Promise<StoredMessage[]> {
    this.syncRequested = true;
    if (!this.syncRun) {
      this.syncRun = (async () => {
        const stored: StoredMessage[] = [];
        try {
          while (this.syncRequested) {
            this.syncRequested = false;
            stored.push(...(await exclusive(this.db, () => this.drainInbox())));
          }
          return stored;
        } finally {
          // Runs in the same tick as the last loop check, so no call can
          // slip in between and be left without a pass.
          this.syncRun = null;
        }
      })();
    }
    return this.syncRun;
  }

  /** One pass over the server inbox. Only sync() calls this. */
  private async drainInbox(): Promise<StoredMessage[]> {
    const inbox = await this.transport.fetchInbox();
    const stored: StoredMessage[] = [];
    for (const msg of inbox) {
      const s = await this.receive(msg);
      if (s) stored.push(s);
    }
    return stored;
  }

  private async receive(msg: InboundMessage): Promise<StoredMessage | null> {
    if (await store.hasServerMessage(this.db, msg.id)) {
      await this.transport.deleteMessage(msg.id); // already processed; just drain
      return null;
    }

    // A row this device cannot read must not hold up the rows behind it: it is
    // kept as an unreadable notice and drained like any other. (Left on the
    // server, it would fail again on every sync, ahead of everything after it.)
    const pinned = await this.refreshPeer(msg.sender);
    const plaintext = this.tryDecrypt(msg);
    const current = plaintext && this.e2ee.knownIdentity(msg.sender);
    const identityChanged = !!(pinned && current && !equalBytes(pinned, current));
    const wire = plaintext ? parseWire(plaintext) : null;

    const stored: StoredMessage = {
      peerId: msg.sender,
      direction: "in",
      text: wire ? wire.t : "",
      createdAt: msg.createdAt,
      serverId: msg.id,
      frankingTag: bytesToHex(msg.frankingTag),
      serverMac: bytesToHex(msg.serverMac),
      ...(wire
        ? {
            kf: wire.kf,
            frankingValid: await verifyFrankingTag(
              utf8Encode(wire.t),
              base64ToBytes(wire.kf),
              msg.frankingTag,
            ),
          }
        : { frankingValid: false, unreadable: true }),
      identityChanged,
    };
    // A crash must not leave a consumed ratchet step without the message.
    const session = plaintext && this.e2ee.exportSession(msg.sender);
    const tx = this.db.transaction(["messages", "sessions", "identities"], "readwrite");
    await Promise.all([
      tx.objectStore("messages").add(stored),
      session && tx.objectStore("sessions").put(session, msg.sender),
      current && (!pinned || identityChanged) && tx.objectStore("identities").put(current, msg.sender),
      tx.done,
    ]);
    await this.transport.deleteMessage(msg.id);
    return stored;
  }

  /** The decrypted payload, or null when this device cannot decrypt the row. */
  private tryDecrypt(msg: InboundMessage): Uint8Array | null {
    try {
      const { kind, body } = unpackCiphertext(msg.ciphertext);
      return this.e2ee.decrypt(msg.sender, kind, body);
    } catch (e) {
      // A trap means the wasm module broke, not that this row is bad: rethrow
      // rather than drop the message.
      if (e instanceof WebAssembly.RuntimeError) throw e;
      return null;
    }
  }

  private async persistSession(peerId: string): Promise<void> {
    const session = this.e2ee.exportSession(peerId);
    if (session) await store.putSession(this.db, peerId, session);
  }

  /** Live delivery: on each nudge, drain the inbox. Returns an unsubscribe fn. */
  listen(onMessages: (messages: StoredMessage[]) => void, onError?: (error: unknown) => void): () => void {
    return this.transport.subscribe(() => {
      void this.sync().then((messages) => {
        if (messages.length) onMessages(messages);
      }).catch(error => onError?.(error));
    });
  }

  conversation(peerId: string): Promise<StoredMessage[]> {
    return store.listMessages(this.db, peerId);
  }

  /** Peers with any local history, newest conversation first. */
  peers(): Promise<string[]> {
    return store.allPeers(this.db);
  }

  /** Per-peer last message + unread inputs for the conversations pane. */
  summaries(): Promise<store.ConversationSummary[]> {
    return store.conversationSummaries(this.db);
  }

  readMarkers(): Promise<Map<string, number>> {
    return store.allReads(this.db);
  }

  markRead(peerId: string, atMs: number): Promise<unknown> {
    return store.setReadAt(this.db, peerId, atMs);
  }
}
