import type { MessageKey } from "../i18n";

// What the request-credit screens show (TASK-10). The database decides
// everything (require_request_credits, the balance, who may buy); this only
// picks what to draw and which words to use. No imports beyond a type, so
// Vitest can test it without a Supabase client.

/** get_request_credit_status() for the signed-in member (0022). */
export interface CreditStatus {
  /** app_settings.require_request_credits */
  required: boolean;
  /** Sum of the member's ledger rows; can be below 0 after a refund. */
  balance: number;
}

/** The count shown, or null when nothing about credits may be shown. */
export function shownBalance(status: CreditStatus | null): number | null {
  if (!status?.required) return null;
  // A refund or dispute can take the sum below zero. That is not a debt to
  // show anyone: the member simply has none left.
  return Math.max(0, Math.floor(status.balance));
}

/** Offer the pack only while credits are required and none are left. */
export function offerPack(status: CreditStatus | null): boolean {
  return status?.required === true && status.balance === 0;
}

/** The counter's words for a shown balance ("18 requests left"). */
export function balanceCopy(n: number): { key: MessageKey; params?: { n: number } } {
  if (n <= 0) return { key: "cr.leftNone" };
  if (n === 1) return { key: "cr.leftOne" };
  return { key: "cr.left", params: { n } };
}

/** Codes create-checkout answers with (TASK-9), besides a url. */
export const CHECKOUT_ERRORS = [
  "not_signed_in",
  "credits_not_required",
  "no_profile",
  "account_hidden",
  "requests_paused",
  "profile_not_approved",
  "negative_balance",
  "stripe_failed",
] as const;

/** The words for a checkout that could not start. */
export function checkoutErrorKey(code: string | null | undefined): MessageKey {
  switch (code) {
    case "not_signed_in":
      return "cr.err.signIn";
    case "credits_not_required":
      return "cr.err.off";
    case "negative_balance":
      return "cr.err.offset";
    case "no_profile":
      return "cr.err.noProfile";
    // Never says which hold, or why: the profile page explains holds.
    case "account_hidden":
    case "requests_paused":
      return "cr.err.hold";
    // As for requests (0024 follows the request gate).
    case "profile_not_approved":
      return "cr.err.notApproved";
    default:
      return "cr.err.failed";
  }
}

/** request_pack_blocker() codes under which the buy button is not drawn. */
export function blockerKey(blocker: string | null | undefined): MessageKey | null {
  if (!blocker || blocker === "credits_not_required") return null;
  return checkoutErrorKey(blocker);
}

export type CheckoutReturn = { kind: "success"; sessionId: string } | { kind: "cancel" } | null;

const SESSION_ID = /^cs_[A-Za-z0-9_]{1,250}$/;

/**
 * Coming back from Stripe Checkout: /messages/requests?checkout=success
 * &session_id=cs_… or ?checkout=cancel (TASK-9's create-checkout). A success
 * without a well-formed session id is ignored: there is nothing to wait for.
 */
export function readCheckoutReturn(search: string): CheckoutReturn {
  const q = new URLSearchParams(search);
  const kind = q.get("checkout");
  if (kind === "cancel") return { kind: "cancel" };
  if (kind !== "success") return null;
  const sessionId = q.get("session_id") ?? "";
  return SESSION_ID.test(sessionId) ? { kind: "success", sessionId } : null;
}

/** How long the return banner keeps re-checking for the webhook's row. */
export const ARRIVAL_POLL_MS = 2_000;
export const ARRIVAL_POLL_TRIES = 30;
