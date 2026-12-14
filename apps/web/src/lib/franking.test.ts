import { describe, expect, it } from "vitest";
import {
  computeFrankingTag,
  computeServerMac,
  frankingMacInput,
  generateFrankingKey,
  int64BE,
  uuidToBytes,
  verifyFrankingTag,
  equalBytes,
} from "@exchange/shared";

const enc = (s: string) => new TextEncoder().encode(s);

describe("franking", () => {
  it("round-trips: a revealed (plaintext, k_f) verifies against its tag", async () => {
    const kf = generateFrankingKey();
    const plaintext = enc("half an hour of your language for half an hour of mine");
    const tag = await computeFrankingTag(plaintext, kf);
    expect(tag.length).toBe(32);
    expect(await verifyFrankingTag(plaintext, kf, tag)).toBe(true);
  });

  it("rejects a tampered plaintext", async () => {
    const kf = generateFrankingKey();
    const tag = await computeFrankingTag(enc("meet at 7"), kf);
    expect(await verifyFrankingTag(enc("meet at 8"), kf, tag)).toBe(false);
  });

  it("rejects the wrong franking key", async () => {
    const plaintext = enc("same message");
    const tag = await computeFrankingTag(plaintext, generateFrankingKey());
    expect(await verifyFrankingTag(plaintext, generateFrankingKey(), tag)).toBe(false);
  });

  it("generates a fresh 32-byte key each time", () => {
    const a = generateFrankingKey();
    const b = generateFrankingKey();
    expect(a.length).toBe(32);
    expect(equalBytes(a, b)).toBe(false);
  });

  it("int64BE matches Postgres int8send (big-endian, 8 bytes)", () => {
    expect(Array.from(int64BE(1n))).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(Array.from(int64BE(1_700_000_000_000n))).toEqual([0, 0, 1, 139, 207, 229, 104, 0]);
  });

  it("uuidToBytes yields the 16 raw bytes in canonical order (uuid_send)", () => {
    const bytes = uuidToBytes("00112233-4455-6677-8899-aabbccddeeff");
    expect(Array.from(bytes)).toEqual([
      0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ]);
  });

  it("frankingMacInput lays out tag ‖ sender ‖ recipient ‖ ts_ms = 72 bytes", () => {
    const tag = new Uint8Array(32).fill(7);
    const input = frankingMacInput(
      tag,
      "11111111-1111-1111-1111-111111111111",
      "22222222-2222-2222-2222-222222222222",
      1_700_000_000_000n,
    );
    expect(input.length).toBe(32 + 16 + 16 + 8);
    expect(Array.from(input.slice(0, 32))).toEqual(Array.from(tag));
    expect(Array.from(input.slice(32, 48))).toEqual(Array.from(uuidToBytes("11111111-1111-1111-1111-111111111111")));
    expect(Array.from(input.slice(64, 72))).toEqual(Array.from(int64BE(1_700_000_000_000n)));
  });

  it("computeServerMac is deterministic for fixed inputs", async () => {
    const tag = new Uint8Array(32).fill(1);
    const key = new Uint8Array(32).fill(0xab);
    const a = await computeServerMac(tag, "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222", 1_700_000_000_000n, key);
    const b = await computeServerMac(tag, "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222", 1_700_000_000_000n, key);
    expect(a.length).toBe(32);
    expect(equalBytes(a, b)).toBe(true);
  });
});
