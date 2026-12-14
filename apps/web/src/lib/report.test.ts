import { describe, expect, it } from "vitest";
import {
  REPORT_NOTES_MAX,
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  computeFrankingTag,
  computeServerMac,
  equalBytes,
  generateFrankingKey,
  hexToBytes,
  utf8Decode,
  utf8Encode,
  verifyFrankingTag,
} from "@exchange/shared";
import type { StoredMessage } from "./mstore";
import { buildMessageReport, buildProfileReport, isReportableMessage } from "./report";

/**
 * Report payload assembly (TASK-6 #1, #3, #8). Each message is built the way
 * MessagingClient.receive() stores it, with a server MAC computed the way the
 * franking trigger (0005) stamps it; the payload must then pass the same two
 * checks franking_result() (0010) runs on the server.
 */

const SENDER = "22222222-2222-2222-2222-222222222222"; // the reported member
const RECIPIENT = "11111111-1111-1111-1111-111111111111"; // the reporter
const K_SERVER = new Uint8Array(32).fill(7);

const fromBytea = (s: string) => hexToBytes(s.slice(2));

/** A received message as mstore holds it. `createdAt` as PostgREST returns created_at. */
async function received(
  text: string,
  opts: { tsMs?: number; createdAt?: string; tamper?: boolean } = {},
): Promise<StoredMessage> {
  const tsMs = opts.tsMs ?? 1_765_432_100_123;
  const kf = generateFrankingKey();
  // A modified sender client can send a tag that does not match the text.
  const tag = await computeFrankingTag(utf8Encode(opts.tamper ? `${text}!` : text), kf);
  const mac = await computeServerMac(tag, SENDER, RECIPIENT, BigInt(tsMs), K_SERVER);
  return {
    localId: 1,
    peerId: SENDER,
    direction: "in",
    text,
    createdAt: opts.createdAt ?? new Date(tsMs).toISOString(),
    serverId: 42,
    frankingTag: bytesToHex(tag),
    serverMac: bytesToHex(mac),
    kf: bytesToBase64(kf),
    frankingValid: await verifyFrankingTag(utf8Encode(text), kf, tag),
  };
}

/** What franking_result() computes from a filed report. */
async function serverVerdict(r: ReturnType<typeof buildMessageReport>, reporter: string) {
  if (r.kind !== "message") throw new Error("not a message report");
  const tag = fromBytea(r.franking_tag);
  const macOk = equalBytes(
    await computeServerMac(tag, r.reported, reporter, BigInt(r.message_ts_ms), K_SERVER),
    fromBytea(r.server_mac),
  );
  if (!macOk) return "unverified";
  const tagOk = await verifyFrankingTag(fromBytea(r.revealed_plaintext), fromBytea(r.franking_key), tag);
  return tagOk ? "verified" : "tag_mismatch";
}

describe("buildMessageReport", () => {
  it("reveals exactly the stored message's proof, and the server would verify it", async () => {
    const m = await received("Send 500 USDT to this wallet and I'll double it.");
    const r = buildMessageReport(m, "scam", "  asked for crypto on day one  ");
    if (r.kind !== "message") throw new Error("expected a message report");

    expect(r.reported).toBe(SENDER);
    expect(r.reason).toBe("scam");
    expect(r.notes).toBe("asked for crypto on day one");
    expect(utf8Decode(fromBytea(r.revealed_plaintext))).toBe(m.text);
    expect(fromBytea(r.franking_key)).toEqual(base64ToBytes(m.kf!));
    expect(r.franking_tag).toBe(`\\x${m.frankingTag}`);
    expect(r.server_mac).toBe(`\\x${m.serverMac}`);
    expect(r.message_ts_ms).toBe(1_765_432_100_123);
    expect(await serverVerdict(r, RECIPIENT)).toBe("verified");
  });

  it("recovers the millisecond timestamp from created_at as PostgREST returns it", async () => {
    const m = await received("hei", { tsMs: 1_765_432_100_007, createdAt: "2025-12-11T05:48:20.007+00:00" });
    const r = buildMessageReport(m, "spam", null);
    expect(r.kind === "message" && r.message_ts_ms).toBe(1_765_432_100_007);
    expect(await serverVerdict(r, RECIPIENT)).toBe("verified");
  });

  it("reveals the exact UTF-8 bytes of non-Latin text", async () => {
    const m = await received("LINEで話しませんか？🙂 투자 얘기 좀 해요");
    const r = buildMessageReport(m, "other", null);
    if (r.kind !== "message") throw new Error("expected a message report");
    expect(fromBytea(r.revealed_plaintext)).toEqual(utf8Encode(m.text));
    expect(await serverVerdict(r, RECIPIENT)).toBe("verified");
  });

  it("sends a message that failed its integrity check unchanged; it cannot verify", async () => {
    const m = await received("abuse the sender's client hid from franking", { tamper: true });
    expect(m.frankingValid).toBe(false);
    expect(isReportableMessage(m)).toBe(true);
    const r = buildMessageReport(m, "dating_harassment", null);
    if (r.kind !== "message") throw new Error("expected a message report");
    expect(utf8Decode(fromBytea(r.revealed_plaintext))).toBe(m.text);
    expect(r.franking_tag).toBe(`\\x${m.frankingTag}`);
    expect(await serverVerdict(r, RECIPIENT)).toBe("tag_mismatch");
  });

  it("is only possible for received messages with their proof", async () => {
    const m = await received("hi");
    const sent: StoredMessage = { peerId: SENDER, direction: "out", text: "hi", createdAt: m.createdAt, kf: m.kf };
    expect(isReportableMessage(sent)).toBe(false);
    expect(() => buildMessageReport(sent, "spam", null)).toThrow("message_not_reportable");
    expect(isReportableMessage({ ...m, serverMac: undefined })).toBe(false);
  });

  it("drops an empty note and refuses one over the limit", async () => {
    const m = await received("hi");
    const r = buildMessageReport(m, "spam", "   ");
    expect(r.notes).toBeNull();
    expect(() => buildMessageReport(m, "spam", "x".repeat(REPORT_NOTES_MAX + 1))).toThrow();
  });
});

describe("buildProfileReport", () => {
  it("carries only the profile, reason and note", () => {
    expect(buildProfileReport(SENDER, "off_platform_solicitation", "bio says add me elsewhere")).toEqual({
      kind: "profile",
      reported: SENDER,
      reason: "off_platform_solicitation",
      notes: "bio says add me elsewhere",
    });
    expect(buildProfileReport(SENDER, "spam", "").notes).toBeNull();
  });
});
