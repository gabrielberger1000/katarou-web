import {
  MODERATION_ERRORS,
  NATIVE_LANGS_COOLDOWN_DAYS,
  NATIVE_LANGS_GRACE_HOURS,
  type ModerationError,
} from "@exchange/shared";
import type { MessageKey } from "../i18n";

// What a member is told about their own account state (TASK-16). The
// database decides every one of these; this only picks the words. No message
// may say who reported or blocked the member, or that a block was the reason
// something failed: a refusal by the block policy reads as an ordinary failure.

/** The gate code (MODERATION_ERRORS, P0001) behind an error, if it is one. */
export function moderationErrorCode(error: unknown): ModerationError | null {
  const message = errorMessage(error);
  return (
    MODERATION_ERRORS.find((c) => message === c) ?? MODERATION_ERRORS.find((c) => message.includes(c)) ?? null
  );
}

/** Sending a contact request failed. */
export function sendRequestErrorKey(error: unknown): MessageKey {
  if (errorMessage(error) === "invalid_exchange") return "ex.invalid";
  if (errorMessage(error) === "request_price_changed") return "match.changed";
  switch (moderationErrorCode(error)) {
    case "request_unavailable":
      return "match.unavailable";
    case "profile_not_approved":
      return "ct.err.notApproved";
    case "account_hidden":
      return "ct.err.hidden";
    case "requests_paused":
      return "ct.err.paused";
    case "request_limit_reached":
      return "ct.err.dailyLimit";
    case "pending_limit_reached":
      return "ct.err.pendingLimit";
    case "INSUFFICIENT_REQUEST_CREDITS":
      return "ct.err.noCredits";
  }
  // unique (from_user, to_user): this member already asked once (0004).
  if (errorCode(error) === "23505") return "ct.err.alreadySent";
  // The insert policy refused it. A block is one reason, and it must not be
  // named, so this says only that it can't be sent (not "try again").
  if (errorCode(error) === "42501") return "ct.err.notSent";
  return "ct.err.sendFailed";
}

/** Ordinary accepts and exchange replies share the same moderation gate. */
export function acceptRequestErrorKey(error: unknown, exchange = false): MessageKey {
  if (exchange && errorMessage(error) === "invalid_exchange") return "ex.invalid";
  switch (moderationErrorCode(error)) {
    case "profile_not_approved":
      return "ct.err.acceptNotApproved";
    case "account_hidden":
      return "ct.err.acceptHidden";
    case "request_unavailable":
      return exchange ? "ex.stale" : "ct.err.unavailable";
  }
  return exchange ? "ex.failed" : "ct.err.acceptFailed";
}

/**
 * When native languages can next change, by 0011's rule: free for the
 * profile's first NATIVE_LANGS_GRACE_HOURS (the clock is left alone), then once
 * per NATIVE_LANGS_COOLDOWN_DAYS counted from the clock
 * (profile_moderation.native_langs_updated_at, which starts when the profile
 * is created). Display only: the trigger decides.
 */
export type NativeLangsLock =
  | { kind: "grace"; until: Date; next: Date | null }
  | { kind: "locked"; until: Date }
  | { kind: "open" };

export function nativeLangsLock(
  profileCreatedAt: string,
  clock: string | null,
  now: Date = new Date(),
): NativeLangsLock {
  const graceEnd = Date.parse(profileCreatedAt) + NATIVE_LANGS_GRACE_HOURS * 3_600_000;
  const next = clock === null ? null : Date.parse(clock) + NATIVE_LANGS_COOLDOWN_DAYS * 86_400_000;
  if (now.getTime() < graceEnd) {
    return { kind: "grace", until: new Date(graceEnd), next: next === null ? null : new Date(next) };
  }
  if (next !== null && now.getTime() < next) return { kind: "locked", until: new Date(next) };
  return { kind: "open" };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) return String(error.message);
  return String(error);
}

function errorCode(error: unknown): unknown {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}
