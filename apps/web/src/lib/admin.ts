import {
  ADMIN_ERRORS,
  type AdminError,
  type AuditAction,
  type FrankingResult,
  type ReportKind,
  type ReportReason,
  type ReportStatus,
  type ReviewStatus,
  type TriageReason,
} from "@exchange/shared";
import { supabase } from "./supabase";
import { pgHexDecode } from "./transport";

// The operator's side of moderation (TASK-7). Every read here is allowed by
// RLS or an admin function only for an admin session with a second factor
// (is_admin(), 0010); every action is a database function that writes its own
// audit row (0018), or the admin-ban Edge Function. The browser decides
// nothing: what it shows of the admin check is a hint for the UI.

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AdminMember {
  id: string;
  handle: string;
  displayName: string;
  bio: string | null;
  visibility: string;
  accountCreatedAt: string | null;
  lastActiveAt: string | null;
  reviewStatus: ReviewStatus;
  reviewReason: TriageReason | null;
  intakeNote: string | null;
  hidden: boolean;
  paused: boolean;
  /** Hash of the text above; admin_set_review() refuses a stale one. */
  textHash: string;
  openReports: number;
  needsReview: boolean;
  autoHidden: boolean;
  autoPaused: boolean;
  inQueue: boolean;
}

export interface AdminReport {
  id: string;
  reporter: string;
  reported: string;
  kind: ReportKind;
  reason: ReportReason;
  notes: string | null;
  /** Message reports: the revealed text, or null if it is not valid UTF-8. */
  text: string | null;
  /** Message reports: when the message was sent (from the proof). */
  messageAt: string | null;
  frankingResult: FrankingResult | null;
  status: ReportStatus;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  actor: string | null;
  targetUser: string;
  action: AuditAction;
  reportId: string | null;
  note: string | null;
  createdAt: string;
}

/** An account deleted while under review, whose email hash 0016 kept. */
export interface DeletedIdentity {
  userId: string;
  reason: "open_reports" | "moderation_hold";
  deletedAt: string;
}

/** One entry in the queue: a member, or a deleted account with open reports. */
export interface QueueItem {
  id: string;
  member: AdminMember | null;
  deleted: DeletedIdentity | null;
  reports: AdminReport[];
}

export class AdminActionError extends Error {
  constructor(readonly code: AdminError | "failed") {
    super(code);
  }
}

// ---------------------------------------------------------------------------
// Pure helpers (tested in admin.test.ts)
// ---------------------------------------------------------------------------

/**
 * Only a verified report proves what the sender wrote. For tag_mismatch and
 * unverified the text is the reporter's claim, which they could have altered
 * (TASK-1), so it must never be presented as proof.
 */
export function isProof(result: FrankingResult | null): boolean {
  return result === "verified";
}

/** The revealed bytes as text, or null if they are not valid UTF-8. */
export function decodeRevealed(hex: string | null): string | null {
  if (!hex) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(pgHexDecode(hex));
  } catch {
    return null;
  }
}

/**
 * A reporter-supplied message time as ISO text, or null when it is not a time
 * a Date can hold. One odd report must never stop the queue from loading.
 */
export function messageTime(ms: number | string | null): string | null {
  if (ms === null) return null;
  const date = new Date(Number(ms));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

/** Maps a PostgREST or Edge Function error to one of ADMIN_ERRORS. */
export function adminErrorCode(error: { code?: string; message?: string } | null): AdminError | "failed" {
  if (!error) return "failed";
  if (error.code === "42501") return "not_admin";
  const message = error.message ?? "";
  return (ADMIN_ERRORS as readonly string[]).includes(message) ? (message as AdminError) : "failed";
}

/**
 * Groups open reports by the member they are about, and puts the accounts the
 * queue holds for other reasons alongside. Accounts with open reports come
 * first, oldest report first; then deleted accounts whose email hash 0016
 * kept (they wait for a ban or a close, whether or not anyone reported them),
 * oldest deletion first; then the other queued members, newest account first
 * (the order admin_profiles() returns).
 */
export function buildQueue(
  members: AdminMember[],
  reports: AdminReport[],
  deleted: DeletedIdentity[],
): QueueItem[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const deletedById = new Map(deleted.map((d) => [d.userId, d]));
  const reportsFor = new Map<string, AdminReport[]>();
  for (const r of [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const list = reportsFor.get(r.reported) ?? [];
    list.push(r);
    reportsFor.set(r.reported, list);
  }
  const items: QueueItem[] = [];
  for (const [id, list] of reportsFor) {
    items.push({ id, member: byId.get(id) ?? null, deleted: deletedById.get(id) ?? null, reports: list });
  }
  for (const d of [...deleted].sort((a, b) => a.deletedAt.localeCompare(b.deletedAt))) {
    if (!reportsFor.has(d.userId)) items.push({ id: d.userId, member: null, deleted: d, reports: [] });
  }
  for (const m of members) {
    if (m.inQueue && !reportsFor.has(m.id)) items.push({ id: m.id, member: m, deleted: null, reports: [] });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Rows from the database
// ---------------------------------------------------------------------------

interface MemberRow {
  id: string;
  handle: string;
  display_name: string;
  bio: string | null;
  visibility: string;
  account_created_at: string | null;
  last_active_at: string | null;
  review_status: ReviewStatus;
  review_reason: TriageReason | null;
  intake_note: string | null;
  moderation_hidden: boolean;
  requests_paused: boolean;
  text_hash: string;
  open_reports: number;
  needs_review: boolean;
  auto_hidden: boolean;
  auto_paused: boolean;
  in_queue: boolean;
}

function toMember(r: MemberRow): AdminMember {
  return {
    id: r.id,
    handle: r.handle,
    displayName: r.display_name,
    bio: r.bio,
    visibility: r.visibility,
    accountCreatedAt: r.account_created_at,
    lastActiveAt: r.last_active_at,
    reviewStatus: r.review_status,
    reviewReason: r.review_reason,
    intakeNote: r.intake_note,
    hidden: r.moderation_hidden,
    paused: r.requests_paused,
    textHash: r.text_hash,
    openReports: r.open_reports,
    needsReview: r.needs_review,
    autoHidden: r.auto_hidden,
    autoPaused: r.auto_paused,
    inQueue: r.in_queue,
  };
}

const REPORT_COLUMNS =
  "id, reporter, reported, kind, reason, notes, revealed_plaintext, message_ts_ms, franking_result, status, resolved_by, resolved_at, created_at";

interface ReportRow {
  id: string;
  reporter: string;
  reported: string;
  kind: ReportKind;
  reason: ReportReason;
  notes: string | null;
  revealed_plaintext: string | null;
  message_ts_ms: number | string | null;
  franking_result: FrankingResult | null;
  status: ReportStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

function toReport(r: ReportRow): AdminReport {
  return {
    id: r.id,
    reporter: r.reporter,
    reported: r.reported,
    kind: r.kind,
    reason: r.reason,
    notes: r.notes,
    text: decodeRevealed(r.revealed_plaintext),
    messageAt: messageTime(r.message_ts_ms),
    frankingResult: r.franking_result,
    status: r.status,
    resolvedBy: r.resolved_by,
    resolvedAt: r.resolved_at,
    createdAt: r.created_at,
  };
}

interface AuditRow {
  id: number;
  actor: string | null;
  target_user: string;
  action: AuditAction;
  report_id: string | null;
  note: string | null;
  created_at: string;
}

function toAudit(r: AuditRow): AuditEntry {
  return {
    id: r.id,
    actor: r.actor,
    targetUser: r.target_user,
    action: r.action,
    reportId: r.report_id,
    note: r.note,
    createdAt: r.created_at,
  };
}

function fail(error: { code?: string; message?: string } | null): never {
  throw new AdminActionError(adminErrorCode(error));
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** Members by id, queued or not, including hidden profiles. */
export async function loadMembers(ids: string[]): Promise<Map<string, AdminMember>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase.rpc("admin_profiles", { p_ids: unique });
  if (error) fail(error);
  return new Map((data as MemberRow[]).map((r) => [r.id, toMember(r)]));
}

export interface QueueData {
  items: QueueItem[];
  /** Every member the queue mentions (reporters included), for handles. */
  people: Map<string, AdminMember>;
}

export async function loadQueue(): Promise<QueueData> {
  const [queued, open, kept] = await Promise.all([
    supabase.rpc("admin_profiles"),
    supabase.from("reports").select(REPORT_COLUMNS).eq("status", "open"),
    // Every kept identity waits for a decision, reported or not (0019).
    supabase.from("deleted_account_identities").select("user_id, reason, deleted_at"),
  ]);
  if (queued.error) fail(queued.error);
  if (open.error) fail(open.error);
  if (kept.error) fail(kept.error);
  const members = (queued.data as MemberRow[]).map(toMember);
  const reports = (open.data as ReportRow[]).map(toReport);
  const deleted: DeletedIdentity[] = (kept.data ?? []).map((d) => ({
    userId: d.user_id,
    reason: d.reason,
    deletedAt: d.deleted_at,
  }));

  const people = new Map(members.map((m) => [m.id, m]));
  const missing = reports.flatMap((r) => [r.reporter, r.reported]).filter((id) => !people.has(id));
  for (const [id, m] of await loadMembers(missing)) people.set(id, m);

  return { items: buildQueue([...people.values()], reports, deleted), people };
}

export interface MemberRecord {
  member: AdminMember | null;
  deleted: DeletedIdentity | null;
  reports: AdminReport[];
  audit: AuditEntry[];
  people: Map<string, AdminMember>;
}

/** Everything on file about one account, whether or not it still exists. */
export async function loadMemberRecord(id: string): Promise<MemberRecord> {
  const [members, reports, audit, deleted] = await Promise.all([
    loadMembers([id]),
    supabase.from("reports").select(REPORT_COLUMNS).eq("reported", id).order("created_at", { ascending: false }),
    supabase.from("moderation_audit").select("*").eq("target_user", id).order("id", { ascending: false }),
    supabase.from("deleted_account_identities").select("user_id, reason, deleted_at").eq("user_id", id).maybeSingle(),
  ]);
  if (reports.error) fail(reports.error);
  if (audit.error) fail(audit.error);
  if (deleted.error) fail(deleted.error);
  const reportList = (reports.data as ReportRow[]).map(toReport);
  const auditList = (audit.data as AuditRow[]).map(toAudit);
  const people = await loadMembers([
    id,
    ...reportList.map((r) => r.reporter),
    ...auditList.flatMap((a) => (a.actor ? [a.actor] : [])),
  ]);
  return {
    member: members.get(id) ?? null,
    deleted: deleted.data
      ? { userId: deleted.data.user_id, reason: deleted.data.reason, deletedAt: deleted.data.deleted_at }
      : null,
    reports: reportList,
    audit: auditList,
    people,
  };
}

/** Finds an account by handle (of a member who still exists) or by id. */
export async function findMemberId(query: string): Promise<string | null> {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(q)) return q;
  if (!/^[a-z0-9_]{3,20}$/.test(q)) return null;
  const { data, error } = await supabase.rpc("admin_find_member", { p_handle: q });
  if (error) fail(error);
  return (data as string | null) ?? null;
}

export interface RecentActions {
  audit: AuditEntry[];
  people: Map<string, AdminMember>;
}

export async function loadRecentActions(limit = 100): Promise<RecentActions> {
  const { data, error } = await supabase
    .from("moderation_audit")
    .select("*")
    .order("id", { ascending: false })
    .limit(limit);
  if (error) fail(error);
  const audit = (data as AuditRow[]).map(toAudit);
  const people = await loadMembers(audit.flatMap((a) => (a.actor ? [a.actor, a.targetUser] : [a.targetUser])));
  return { audit, people };
}

// ---------------------------------------------------------------------------
// Actions (each writes its own audit row on the server)
// ---------------------------------------------------------------------------

const noteOrNull = (note: string) => note.trim() || null;

export async function dismissReport(reportId: string, note: string): Promise<void> {
  const { error } = await supabase.rpc("admin_dismiss_report", { p_report: reportId, p_note: noteOrNull(note) });
  if (error) fail(error);
}

export async function setReview(
  member: AdminMember,
  status: "approved" | "rejected",
  reason: TriageReason | null,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc("admin_set_review", {
    p_profile: member.id,
    p_status: status,
    p_text_hash: member.textHash,
    p_reason: reason,
    p_note: noteOrNull(note),
  });
  if (error) fail(error);
}

export async function setHidden(memberId: string, hidden: boolean, note: string): Promise<void> {
  const { error } = await supabase.rpc("admin_set_hidden", {
    p_profile: memberId,
    p_hidden: hidden,
    p_note: noteOrNull(note),
  });
  if (error) fail(error);
}

export async function setPaused(memberId: string, paused: boolean, note: string): Promise<void> {
  const { error } = await supabase.rpc("admin_set_paused", {
    p_profile: memberId,
    p_paused: paused,
    p_note: noteOrNull(note),
  });
  if (error) fail(error);
}

/** Closes a deleted account's case without a ban: its kept email hash is deleted. */
export async function releaseIdentity(accountId: string, note: string): Promise<void> {
  const { error } = await supabase.rpc("admin_release_identity", {
    p_target: accountId,
    p_note: noteOrNull(note),
  });
  if (error) fail(error);
}

export interface BanResult {
  /** False when the ban is recorded but the account could not be deleted yet (retry). */
  deleted: boolean;
  /** False when no email hash was on file for this account, so signup can't be blocked. */
  identityBanned: boolean;
}

/** Bans through the admin-ban Edge Function (it records, then deletes). */
export async function banMember(memberId: string, note: string): Promise<BanResult> {
  const { data, error } = await supabase.functions.invoke("admin-ban", {
    method: "POST",
    body: { target: memberId, note: note.trim() },
  });
  if (error) {
    // FunctionsHttpError carries the response; read our { error } code from it.
    const context = (error as { context?: Response }).context;
    let body: { error?: string; banned?: boolean; identityBanned?: boolean } | null = null;
    try {
      body = context ? await context.json() : null;
    } catch {
      body = null;
    }
    if (body?.banned) return { deleted: false, identityBanned: body.identityBanned === true };
    throw new AdminActionError(adminErrorCode({ message: body?.error }));
  }
  const result = data as { deleted?: boolean; identityBanned?: boolean };
  return { deleted: result.deleted === true, identityBanned: result.identityBanned === true };
}
