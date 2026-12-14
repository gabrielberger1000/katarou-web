import { z } from "zod";
import { MESSAGE_CIPHERTEXT_MAX_BYTES } from "./messaging.js";

/**
 * M4 moderation write-path types. Per repo invariant 7 these mirror the CHECK
 * constraints and policies in supabase/migrations/0010_moderation.sql; each
 * constant names its counterpart.
 */

/** profile_moderation.review_status. Sync: CHECK in 0010. */
export const REVIEW_STATUS = ["pending", "approved", "flagged", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUS)[number];

/** profile_moderation.intake_note length. Sync: CHECK in 0010. */
export const INTAKE_NOTE_MAX = 500;

/**
 * The one moderation column a member may write: their own intake note.
 * Sync: the UPDATE (intake_note) grant and "owner writes own intake note" policy.
 */
export const IntakeNoteSchema = z.string().trim().min(1).max(INTAKE_NOTE_MAX);

/**
 * profile_moderation.review_reason (TASK-5): why a profile has its status.
 * Members see a localized message for it, never model text.
 * Sync: the review_reason CHECK in 0017 and the reason lists in
 * supabase/functions/_shared/triage-core.ts (a Vitest test compares them).
 */
export const TRIAGE_REASONS = [
  // From the screening model (review or reject).
  "contact_info", // a way to reach the member off Katarou, often disguised
  "dating", // romance, partner-seeking, sexual framing
  "commercial", // ads, paid services, products, investments
  "abusive", // hateful, threatening or sexually explicit
  "off_topic", // nonsense or a non-answer
  // From the screening model (review only).
  "screener_directed", // the text speaks to the screener or dictates a verdict
  "unclear", // the model was unsure
  // Set by the server.
  "invalid_response", // the model's answer was not a well-formed verdict
  "triage_unavailable", // the provider failed TRIAGE_MAX_ATTEMPTS times
  "intake_missing", // a new profile has no intake note yet
  "daily_limit", // TRIAGE_RUNS_PER_DAY reached; screened later
] as const;
export type TriageReason = (typeof TRIAGE_REASONS)[number];
/** Reasons a rejected profile can carry; each has a member-facing message. */
export const TRIAGE_REJECT_REASONS = [
  "contact_info",
  "dating",
  "commercial",
  "abusive",
  "off_topic",
] as const satisfies readonly TriageReason[];
/** Model screenings per member in any 24 hours. Sync: triage_claim and triage_queue in 0017. */
export const TRIAGE_RUNS_PER_DAY = 5;
/** Failed provider calls before a profile is flagged. Sync: triage_record_failure in 0017. */
export const TRIAGE_MAX_ATTEMPTS = 3;

/** reports.kind / reason / status. Sync: CHECKs in 0010. */
export const REPORT_KINDS = ["message", "profile"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const REPORT_REASONS = [
  "scam",
  "off_platform_solicitation",
  "dating_harassment",
  "spam",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_STATUS = ["open", "dismissed", "hidden", "banned"] as const;
export type ReportStatus = (typeof REPORT_STATUS)[number];

/**
 * reports.franking_result, computed by the server. Only `verified` proves what
 * the sender wrote; `tag_mismatch` proves only that some message went from the
 * reported member to the reporter at that time; `unverified` proves nothing.
 */
export const FRANKING_RESULTS = ["verified", "tag_mismatch", "unverified"] as const;
export type FrankingResult = (typeof FRANKING_RESULTS)[number];

/** Reports a member may file per UTC day. Sync: the reports_server_fields trigger. */
export const REPORTS_PER_DAY = 10;
/** reports.notes length. Sync: CHECK in 0010. */
export const REPORT_NOTES_MAX = 1000;
/** reports.revealed_plaintext bytes; at least the ciphertext cap. Sync: CHECK in 0010. */
export const REPORT_PLAINTEXT_MAX_BYTES = MESSAGE_CIPHERTEXT_MAX_BYTES;
/** reports.message_ts_ms: the largest time a JavaScript Date can hold. Sync: CHECK in 0019. */
export const REPORT_MESSAGE_TS_MAX = 8_640_000_000_000_000;

/**
 * Anti-scam circuit breakers (TASK-3). Sync: 0011_anti_scam.sql, which
 * enforces; these are for copy and client-side pre-checks only.
 */
/** Accounts younger than this (auth.users.created_at) are new accounts. */
export const NEW_ACCOUNT_DAYS = 7;
/** Requests a new account may send per UTC day (established: CONTACT_REQUESTS_PER_DAY). */
export const NEW_ACCOUNT_REQUESTS_PER_DAY = 2;
/** Open pending requests a new account may hold. */
export const NEW_ACCOUNT_PENDING_MAX = 5;
/** Days between native_langs changes. */
export const NATIVE_LANGS_COOLDOWN_DAYS = 30;
/** Hours after profile creation in which native_langs changes are free. */
export const NATIVE_LANGS_GRACE_HOURS = 24;

/**
 * Error messages the gates raise (Postgres code P0001), for TASK-16's notices.
 * Sync: the `raise exception` calls in 0010, 0011, 0013 and 0022.
 */
export const MODERATION_ERRORS = [
  "INSUFFICIENT_REQUEST_CREDITS", // sending a request with no credit while credits are required (0022)
  "profile_not_approved", // sending a request before the profile is approved
  "account_hidden", // sending a request or a message while hidden
  "requests_paused", // sending a request while paused
  "request_limit_reached", // daily request cap
  "pending_limit_reached", // new account's open pending cap
  "request_unavailable", // accepting a request from a hidden sender
  "native_langs_cooldown", // changing native languages too soon
  "report_limit_reached", // REPORTS_PER_DAY
] as const;
export type ModerationError = (typeof MODERATION_ERRORS)[number];

/**
 * Errors the admin functions raise (TASK-7). not_admin is 42501 (HTTP 403):
 * not an admin, or an admin session without a second factor. The rest are
 * P0001. Sync: the `raise exception` calls in 0018.
 */
export const ADMIN_ERRORS = [
  "not_admin",
  "report_not_open", // dismissed or resolved by another admin meanwhile
  "invalid_decision", // a status other than approved/rejected, or approval with a reason
  "unknown_member", // no such member (and, for a ban, no report about them)
  "profile_changed", // the member edited the text after the admin read it
  "cannot_ban_self",
] as const;
export type AdminError = (typeof ADMIN_ERRORS)[number];

/** moderation_audit.action. Sync: CHECK in 0010. */
export const AUDIT_ACTIONS = [
  "hide",
  "unhide",
  "pause",
  "unpause",
  "ban",
  "approve",
  "flag",
  "reject",
  "dismiss",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** moderation_audit.note and the ban reason the admin types. Sync: CHECK in 0010. */
export const AUDIT_NOTE_MAX = 1000;

/**
 * The message Supabase Auth returns when the signup guard refuses an address,
 * banned or disposable alike, so the client cannot tell which rule fired.
 * Sync: before_user_created_hook() in 0014.
 */
export const SIGNUP_REFUSED = "signup_refused";

/** PostgREST bytea text: `\x` followed by lowercase hex. */
const byteaHex = (bytes: { exact?: number; max?: number }) =>
  z
    .string()
    .regex(/^\\x(?:[0-9a-f]{2})*$/, "bytea_hex")
    .refine(
      (s) => {
        const n = (s.length - 2) / 2;
        return (bytes.exact === undefined || n === bytes.exact) && (bytes.max === undefined || n <= bytes.max);
      },
      "bytea_length",
    );

const reportBase = {
  reported: z.string().uuid(),
  reason: z.enum(REPORT_REASONS),
  notes: z.string().max(REPORT_NOTES_MAX).nullable(),
};

/**
 * What a client supplies to file a report, besides `reporter` (which the
 * "reporter files a report" policy requires to equal auth.uid()). id, status,
 * resolution fields, created_at and franking_result belong to the server: the
 * reports_server_fields trigger overwrites any client value. A message report
 * carries the franking proof the recipient captured on decrypt; `revealed_plaintext`
 * is the exact UTF-8 bytes of the message text that were franked.
 */
export const ReportInsertSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("profile"), ...reportBase }),
  z.object({
    kind: z.literal("message"),
    ...reportBase,
    revealed_plaintext: byteaHex({ max: REPORT_PLAINTEXT_MAX_BYTES }),
    franking_key: byteaHex({ exact: 32 }),
    franking_tag: byteaHex({ exact: 32 }),
    server_mac: byteaHex({ exact: 32 }),
    message_ts_ms: z.number().int().nonnegative().max(REPORT_MESSAGE_TS_MAX),
  }),
]);
export type ReportInsert = z.infer<typeof ReportInsertSchema>;
