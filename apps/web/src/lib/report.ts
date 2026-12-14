import {
  ReportInsertSchema,
  base64ToBytes,
  bytesToHex,
  utf8Encode,
  type ReportInsert,
  type ReportReason,
} from "@exchange/shared";
import type { StoredMessage } from "./mstore";

/**
 * Report payloads (TASK-6). Pure: assembling what goes into public.reports is
 * kept apart from sending it (contacts.ts fileReport) so it can be tested.
 *
 * A message report reveals exactly one message: its UTF-8 bytes, the franking
 * key k_f that came sealed inside it, and the franking tag, server MAC and
 * timestamp that arrived with it. The server recomputes both MACs
 * (franking_result() in 0010) and only `verified` proves what the sender wrote.
 */

const bytea = (bytes: Uint8Array) => `\\x${bytesToHex(bytes)}`;

/** Trimmed note, or null when empty. */
const cleanNotes = (notes: string | null) => {
  const trimmed = notes?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** Whether this stored message carries the proof a message report needs. */
export function isReportableMessage(m: StoredMessage): boolean {
  return m.direction === "in" && !!m.kf && !!m.frankingTag && !!m.serverMac;
}

/**
 * The reports row for one received message. A message whose franking tag
 * failed on receipt (frankingValid === false) is sent unchanged: the server
 * will record tag_mismatch, which proves nothing about its content.
 *
 * message_ts_ms comes from createdAt, which is the server's created_at; the
 * franking trigger (0005) truncates it to milliseconds before stamping the MAC,
 * so Date.parse recovers the exact value.
 */
export function buildMessageReport(
  m: StoredMessage,
  reason: ReportReason,
  notes: string | null,
): ReportInsert {
  if (!isReportableMessage(m)) throw new Error("message_not_reportable");
  return ReportInsertSchema.parse({
    kind: "message",
    reported: m.peerId,
    reason,
    notes: cleanNotes(notes),
    revealed_plaintext: bytea(utf8Encode(m.text)),
    franking_key: bytea(base64ToBytes(m.kf!)),
    franking_tag: `\\x${m.frankingTag!.toLowerCase()}`,
    server_mac: `\\x${m.serverMac!.toLowerCase()}`,
    message_ts_ms: Date.parse(m.createdAt),
  });
}

/** The reports row for a profile. */
export function buildProfileReport(
  reported: string,
  reason: ReportReason,
  notes: string | null,
): ReportInsert {
  return ReportInsertSchema.parse({ kind: "profile", reported, reason, notes: cleanNotes(notes) });
}
