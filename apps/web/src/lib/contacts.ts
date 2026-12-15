import { ContactRequestInsertSchema, type Avatar, type Exchange, type ReportInsert } from "@exchange/shared";
import { supabase } from "./supabase";

/**
 * Request writes use RLS, server-side eligibility checks and an atomic debit.
 * The directory supplies the displayed price to request_introduction (0030).
 * Blocks and replies do not require credits.
 */
export interface ContactRequest {
  id: string;
  from_user: string;
  to_user: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  proposal: Exchange | null;
  proposal_revision: number;
}

export interface PeerProfile {
  id: string;
  handle: string;
  display_name: string;
  bio: string | null;
  country: string | null;
  city?: string | null;
  avatar?: Avatar | null;
  timezone: string | null;
  native_langs: string[];
  learning_langs: { code: string; level: string | null }[];
}

async function myId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("not signed in");
  return user.id;
}

export async function listContactRequests(): Promise<ContactRequest[]> {
  const { data, error } = await supabase
    .from("contact_requests")
    .select("id, from_user, to_user, status, created_at, proposal, proposal_revision")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as ContactRequest[];
}

/** Check the actual pair even when there is no legacy proposal. */
export async function acceptedContact(uid: string, peer: string): Promise<ContactRequest | null> {
  if (uid === peer) return null;
  const { data, error } = await supabase.from("contact_requests")
    .select("id, from_user, to_user, status, created_at, proposal, proposal_revision")
    .eq("status", "accepted").in("from_user", [uid, peer]).in("to_user", [uid, peer])
    .limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * A refused request action. Keeps the Postgres code, so the UI can tell a
 * gate's P0001 (lib/accountState.ts) or a repeat request (23505) from a
 * failure it should not explain.
 */
export class ContactActionError extends Error {
  constructor(
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export async function sendContactRequest(toUser: string, paid: boolean): Promise<void> {
  const { to_user } = ContactRequestInsertSchema.parse({ to_user: toUser });
  const { error } = await supabase.rpc("request_introduction", {
    p_to: to_user, p_paid: paid, p_proposal: null,
  });
  if (error) throw new ContactActionError(error.code, error.message);
}

export async function respondExchange(
  request: ContactRequest,
  action: "accept" | "decline" | "counter",
  startsAt?: number,
): Promise<void> {
  const { error } = await supabase.rpc("respond_exchange", {
    p_id: request.id, p_revision: request.proposal_revision, p_action: action, p_starts_at: startsAt ?? null,
  });
  if (error) throw new ContactActionError(error.code, error.message);
}

export async function respondContactRequest(
  id: string,
  status: "accepted" | "declined",
): Promise<void> {
  const { data, error } = await supabase.from("contact_requests").update({ status })
    .eq("id", id).eq("status", "pending").select("id").maybeSingle();
  if (!data && !error) throw new ContactActionError("P0001", "request_unavailable");
  if (error) throw new ContactActionError(error.code, error.message);
}

/** A stale inbox must never withdraw an accepted contact or a newer proposal. */
export async function withdrawContactRequest(request: ContactRequest): Promise<void> {
  const { data, error } = await supabase.from("contact_requests").delete()
    .eq("id", request.id).eq("status", "pending").eq("proposal_revision", request.proposal_revision)
    .select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ContactActionError("P0001", "request_unavailable");
}

export async function listBlocks(): Promise<Set<string>> {
  const { data, error } = await supabase.from("blocks").select("blocked");
  if (error) throw new Error(error.message);
  return new Set((data as { blocked: string }[]).map((b) => b.blocked));
}

export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.from("blocks").insert({ blocker: await myId(), blocked: userId });
  if (error) throw new Error(error.message);
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker", await myId())
    .eq("blocked", userId);
  if (error) throw new Error(error.message);
}

/**
 * File a report built by lib/report.ts. The "reporter files a report" policy
 * requires reporter = auth.uid(); the reports_server_fields trigger (0010) sets
 * id, status and created_at, computes franking_result from the proof, and
 * raises P0001 "report_limit_reached" past REPORTS_PER_DAY. Insert only: a
 * member can read their own reports but there is nothing to read back here.
 */
export async function fileReport(report: ReportInsert): Promise<void> {
  const { error } = await supabase.from("reports").insert({ reporter: await myId(), ...report });
  if (error) throw new Error(error.message);
}

/** Resolve profile details for a set of user ids (RLS: visible ones only). */
export async function fetchProfiles(ids: string[]): Promise<Map<string, PeerProfile>> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, handle, display_name, bio, country, city, avatar, timezone, native_langs, learning_langs")
    .in("id", unique);
  if (error) throw new Error(error.message);
  return new Map((data as PeerProfile[]).map((p) => [p.id, p]));
}
