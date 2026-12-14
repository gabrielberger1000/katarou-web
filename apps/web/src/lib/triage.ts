import {
  REVIEW_STATUS,
  TRIAGE_REASONS,
  TRIAGE_REJECT_REASONS,
  type ReviewStatus,
  type TriageReason,
} from "@exchange/shared";
import type { MessageKey } from "../i18n";
import { supabase } from "./supabase";

// The member's side of profile screening (TASK-5). The database decides the
// review status (migration 0017); this only reads it, saves the intake note
// and asks the triage-profile Edge Function to screen the member's own
// profile right after a save. The sweep screens it anyway if that call fails.

export interface ReviewState {
  status: ReviewStatus;
  reason: TriageReason | null;
}

export interface ModerationView extends ReviewState {
  intakeNote: string | null;
  intakeRequired: boolean;
  /** Held by moderation (TASK-16 notices): out of the directory, no requests or messages. */
  hidden: boolean;
  /** No new outbound contact requests while a moderator reviews the account. */
  paused: boolean;
  /** The native_langs cooldown clock (0011). */
  nativeLangsClock: string | null;
}

/** Reads a status and reason defensively: unknown values become pending / none. */
export function toReviewState(status: unknown, reason: unknown): ReviewState {
  return {
    status: (REVIEW_STATUS as readonly unknown[]).includes(status) ? (status as ReviewStatus) : "pending",
    reason: (TRIAGE_REASONS as readonly unknown[]).includes(reason) ? (reason as TriageReason) : null,
  };
}

/** The member's own moderation row (RLS: owner reads it), or null before the first save. */
export async function loadModeration(uid: string): Promise<ModerationView | null> {
  const { data } = await supabase
    .from("profile_moderation")
    .select(
      "review_status, review_reason, intake_note, intake_required, moderation_hidden, requests_paused, native_langs_updated_at",
    )
    .eq("profile_id", uid)
    .maybeSingle();
  if (!data) return null;
  return {
    ...toReviewState(data.review_status, data.review_reason),
    intakeNote: data.intake_note ?? null,
    intakeRequired: data.intake_required !== false,
    hidden: data.moderation_hidden === true,
    paused: data.requests_paused === true,
    nativeLangsClock: data.native_langs_updated_at ?? null,
  };
}

/** The one moderation column a member writes (0010's column grant). */
export async function saveIntakeNote(uid: string, note: string | null) {
  return supabase.from("profile_moderation").update({ intake_note: note }).eq("profile_id", uid);
}

/** Screens the caller's own profile now. Null when the call failed (the sweep will retry). */
export async function requestTriage(): Promise<ReviewState | null> {
  const { data, error } = await supabase.functions.invoke("triage-profile", { method: "POST" });
  if (error || !data) return null;
  return toReviewState(data.status, data.reason);
}

/** The message a member sees for a review state. Never model text. */
export function reviewMessageKey(s: ReviewState): MessageKey {
  switch (s.status) {
    case "approved":
      return "rv.approved";
    case "flagged":
      return "rv.flagged";
    case "rejected":
      return (TRIAGE_REJECT_REASONS as readonly string[]).includes(s.reason ?? "")
        ? (`rv.rejected_${s.reason}` as MessageKey)
        : "rv.rejected";
    case "pending":
      return s.reason === "daily_limit"
        ? "rv.dailyLimit"
        : s.reason === "intake_missing"
          ? "rv.intakeMissing"
          : "rv.pending";
  }
}
