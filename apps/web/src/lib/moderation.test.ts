import { describe, expect, it } from "vitest";
import { REPORT_PLAINTEXT_MAX_BYTES, ReportInsertSchema } from "@exchange/shared";

const hex = (byte: string, n: number) => `\\x${byte.repeat(n)}`;
const reported = "22222222-2222-2222-2222-222222222222";

const messageReport = {
  kind: "message" as const,
  reported,
  reason: "scam" as const,
  notes: null,
  revealed_plaintext: "\\x6869006869", // "hi\0hi": NUL bytes are fine in bytea
  franking_key: hex("11", 32),
  franking_tag: hex("22", 32),
  server_mac: hex("33", 32),
  message_ts_ms: 1_765_000_000_000,
};

describe("ReportInsertSchema (sync: reports CHECKs in 0010)", () => {
  it("accepts a profile report and a message report", () => {
    expect(ReportInsertSchema.safeParse({ kind: "profile", reported, reason: "spam", notes: null }).success).toBe(true);
    expect(ReportInsertSchema.safeParse(messageReport).success).toBe(true);
  });

  it("requires 32-byte franking key, tag and MAC", () => {
    expect(ReportInsertSchema.safeParse({ ...messageReport, franking_key: hex("11", 31) }).success).toBe(false);
    expect(ReportInsertSchema.safeParse({ ...messageReport, server_mac: hex("33", 33) }).success).toBe(false);
  });

  it("requires PostgREST bytea text (lowercase hex, whole bytes)", () => {
    expect(ReportInsertSchema.safeParse({ ...messageReport, franking_tag: `\\x${"AB".repeat(32)}` }).success).toBe(false);
    expect(ReportInsertSchema.safeParse({ ...messageReport, revealed_plaintext: "\\x686" }).success).toBe(false);
    expect(ReportInsertSchema.safeParse({ ...messageReport, revealed_plaintext: "hello" }).success).toBe(false);
  });

  it("caps revealed plaintext at the message ciphertext cap", () => {
    const atCap = { ...messageReport, revealed_plaintext: hex("41", REPORT_PLAINTEXT_MAX_BYTES) };
    const overCap = { ...messageReport, revealed_plaintext: hex("41", REPORT_PLAINTEXT_MAX_BYTES + 1) };
    expect(ReportInsertSchema.safeParse(atCap).success).toBe(true);
    expect(ReportInsertSchema.safeParse(overCap).success).toBe(false);
  });

  it("rejects unknown reasons and a message report without its proof", () => {
    expect(ReportInsertSchema.safeParse({ ...messageReport, reason: "rude" }).success).toBe(false);
    expect(ReportInsertSchema.safeParse({ kind: "message", reported, reason: "scam", notes: null }).success).toBe(false);
  });
});
