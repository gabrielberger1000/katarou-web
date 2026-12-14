import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { E2eeClient, initCrypto, type RemoteBundle } from "@exchange/crypto";

/**
 * End-to-end round trip over the REAL libsignal WASM build — the same binary
 * the browser ships. Node 20+ provides WebCrypto, which the wasm's entropy
 * hook (getrandom wasm_js) uses.
 */

const WASM_PATH = fileURLToPath(
  new URL("../../../../packages/crypto/pkg/katarou_crypto_bg.wasm", import.meta.url),
);

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const NOW = 1_750_000_000_000; // fixed test clock (ms)

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";

beforeAll(async () => {
  await initCrypto(readFileSync(WASM_PATH));
});

/** Bob registers; his public bundle (with one consumed one-time prekey) for Alice. */
function bobBundleFor(bob: E2eeClient): RemoteBundle {
  const reg = bob.registerDevice(NOW);
  const oneTime = reg.publicBundle.oneTimePreKeys[0]!;
  return {
    userId: BOB,
    registrationId: reg.publicBundle.registrationId,
    identityKey: reg.publicBundle.identityKey,
    signedPreKey: reg.publicBundle.signedPreKey,
    kyberPreKey: reg.publicBundle.kyberPreKey,
    oneTimePreKey: oneTime,
  };
}

describe("e2ee (libsignal wasm)", () => {
  it("registration produces a complete PQXDH bundle", () => {
    const bob = E2eeClient.create(BOB);
    const reg = bob.registerDevice(NOW);
    expect(reg.publicBundle.registrationId).toBeGreaterThan(0);
    expect(reg.publicBundle.identityKey.length).toBe(33); // type byte + curve25519
    expect(reg.publicBundle.signedPreKey.signature.length).toBe(64);
    expect(reg.publicBundle.kyberPreKey.publicKey.length).toBeGreaterThan(1000); // kyber1024
    expect(reg.publicBundle.oneTimePreKeys.length).toBe(24);
    expect(reg.privateState.identityPrivate.length).toBe(32);
    bob.dispose();
  });

  it("alice -> bob first contact round-trips and ratchets both ways", () => {
    const alice = E2eeClient.create(ALICE);
    const bob = E2eeClient.create(BOB);
    const bundle = bobBundleFor(bob);

    alice.startSession(bundle, NOW);
    const first = alice.encrypt(BOB, enc("hei bob — half yours, half mine?"), NOW);
    expect(first.kind).toBe(3); // prekey message on first contact

    const firstPlain = bob.decrypt(ALICE, first.kind, first.body);
    expect(dec(firstPlain)).toBe("hei bob — half yours, half mine?");

    // Bob replies over the now-established session; ratchet turns.
    const reply = bob.encrypt(ALICE, enc("katarou!"), NOW);
    expect(dec(alice.decrypt(BOB, reply.kind, reply.body))).toBe("katarou!");
    // After Bob's reply reaches Alice, her next message is a normal ratchet message.
    const second = alice.encrypt(BOB, enc("second"), NOW);
    expect(second.kind).toBe(2);
    expect(dec(bob.decrypt(ALICE, second.kind, second.body))).toBe("second");

    alice.dispose();
    bob.dispose();
  });

  it("sessions survive export/import (the IndexedDB persistence path)", () => {
    // Alice signs up (registerDevice = identity + records she persists),
    // messages Bob, "reloads the page" (fresh client from saved bytes),
    // and continues the same ratchet.
    const bob = E2eeClient.create(BOB);
    const alice = E2eeClient.create(ALICE);
    const aliceReg = alice.registerDevice(NOW);

    alice.startSession(bobBundleFor(bob), NOW);
    const hello = alice.encrypt(BOB, enc("before reload"), NOW);
    expect(dec(bob.decrypt(ALICE, hello.kind, hello.body))).toBe("before reload");

    const savedSession = alice.exportSession(BOB)!;
    expect(savedSession).toBeDefined();
    alice.dispose();

    const aliceReloaded = E2eeClient.load(
      ALICE,
      aliceReg.privateState.identityPrivate,
      aliceReg.privateState.registrationId,
    );
    aliceReloaded.importSession(BOB, savedSession);
    const afterReload = aliceReloaded.encrypt(BOB, enc("after reload"), NOW);
    expect(dec(bob.decrypt(ALICE, afterReload.kind, afterReload.body))).toBe("after reload");

    aliceReloaded.dispose();
    bob.dispose();
  });

  it("TOFU: the remote identity key is on file after first contact", () => {
    const alice = E2eeClient.create(ALICE);
    const bob = E2eeClient.create(BOB);
    const bundle = bobBundleFor(bob);

    expect(alice.knownIdentity(BOB)).toBeUndefined();
    alice.startSession(bundle, NOW);
    const known = alice.knownIdentity(BOB);
    expect(known).toBeDefined();
    expect(Array.from(known!)).toEqual(Array.from(bundle.identityKey));

    alice.dispose();
    bob.dispose();
  });

  it("a tampered ciphertext fails to decrypt", () => {
    const alice = E2eeClient.create(ALICE);
    const bob = E2eeClient.create(BOB);
    alice.startSession(bobBundleFor(bob), NOW);
    const msg = alice.encrypt(BOB, enc("tamper me"), NOW);
    const tampered = new Uint8Array(msg.body);
    tampered[tampered.length - 1]! ^= 0xff;
    expect(() => bob.decrypt(ALICE, msg.kind, tampered)).toThrow();
    alice.dispose();
    bob.dispose();
  });
});
