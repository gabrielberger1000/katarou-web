import { describe, expect, it } from "vitest";
import { parseClaimedBundle, parseInboundRow, pgHexDecode, pgHexEncode } from "./transport";

describe("transport codecs", () => {
  it("round-trips postgres hex bytea", () => {
    const bytes = new Uint8Array([0, 1, 0xde, 0xad, 0xbe, 0xef, 255]);
    expect(pgHexDecode(pgHexEncode(bytes))).toEqual(bytes);
    expect(pgHexEncode(bytes)).toBe("\\x0001deadbeefff");
    expect(() => pgHexDecode("deadbeef")).toThrow();
  });

  it("parses a claimed bundle row into a RemoteBundle", () => {
    const bundle = parseClaimedBundle({
      user_id: "22222222-2222-2222-2222-222222222222",
      registration_id: 1234,
      identity_pk: "05aa",
      signed_prekey_id: 1,
      signed_prekey: "05bb",
      prekey_sig: "cc",
      kyber_prekey_id: 7,
      kyber_prekey: "08dd",
      kyber_prekey_sig: "ee",
      one_time_prekey: { id: 3, key: "BQ==" }, // base64 of 0x05
    });
    expect(bundle.userId).toBe("22222222-2222-2222-2222-222222222222");
    expect(bundle.registrationId).toBe(1234);
    expect(Array.from(bundle.identityKey)).toEqual([0x05, 0xaa]);
    expect(bundle.signedPreKey).toEqual({
      id: 1,
      publicKey: new Uint8Array([0x05, 0xbb]),
      signature: new Uint8Array([0xcc]),
    });
    expect(bundle.kyberPreKey.id).toBe(7);
    expect(bundle.oneTimePreKey).toEqual({ id: 3, publicKey: new Uint8Array([0x05]) });
  });

  it("a bundle with no one-time prekey parses to undefined", () => {
    const bundle = parseClaimedBundle({
      user_id: "u",
      registration_id: 1,
      identity_pk: "05",
      signed_prekey_id: 1,
      signed_prekey: "05",
      prekey_sig: "00",
      kyber_prekey_id: 1,
      kyber_prekey: "08",
      kyber_prekey_sig: "00",
      one_time_prekey: null,
    });
    expect(bundle.oneTimePreKey).toBeUndefined();
  });

  it("parses an inbound message row", () => {
    const m = parseInboundRow({
      id: 9,
      sender: "s",
      ciphertext: "\\x03c0ffee",
      franking_tag: "\\xaa",
      server_mac: "\\xbb",
      created_at: "2026-07-02T00:00:00Z",
    });
    expect(m.id).toBe(9);
    expect(Array.from(m.ciphertext)).toEqual([0x03, 0xc0, 0xff, 0xee]);
    expect(Array.from(m.frankingTag)).toEqual([0xaa]);
    expect(Array.from(m.serverMac)).toEqual([0xbb]);
  });
});
