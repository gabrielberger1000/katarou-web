import { supabase } from "./supabase";
import type { CreditStatus } from "./creditsView";

export type { CreditStatus } from "./creditsView";

/**
 * Request credits (TASK-8, migration 0022; payments TASK-9, 0023). The
 * database decides everything: whether credits are required (app_settings),
 * the balance (the sum of the member's own ledger rows) and who may buy
 * (request_pack_blocker). The client only shows it. What to draw from these
 * answers is in creditsView.ts.
 */

/** The signed-in member's own credit status, or null if it can't be read. */
export async function loadCreditStatus(): Promise<CreditStatus | null> {
  const { data, error } = await supabase.rpc("get_request_credit_status").single();
  if (error || !data) return null;
  const row = data as { required?: unknown; balance?: unknown };
  if (typeof row.required !== "boolean" || !Number.isSafeInteger(row.balance)) return null;
  return { required: row.required, balance: row.balance as number };
}

/**
 * Whether the signed-in member has bought a pack: a purchase row in their own
 * ledger (RLS shows them only theirs). The delete dialog names the purchase
 * record (request_pack_purchases, 0023) only then.
 */
export async function hasBoughtCredits(): Promise<boolean | null> {
  const { count, error } = await supabase
    .from("request_credit_ledger")
    .select("id", { count: "exact", head: true })
    .eq("kind", "purchase");
  return error || count == null ? null : count > 0;
}

/**
 * Why the member may not buy a pack right now (credits_not_required,
 * no_profile, account_hidden, requests_paused), null if they may, or
 * undefined if it can't be read.
 */
export async function loadPackBlocker(): Promise<string | null | undefined> {
  const { data, error } = await supabase.rpc("request_pack_blocker");
  if (error) return undefined;
  return typeof data === "string" ? data : null;
}

export interface PurchaseStatus extends CreditStatus {
  state: "pending" | "credited" | "reversed" | "refunded";
  added: number;
}

/** One caller-scoped database snapshot of the outcome and usable balance. */
export async function loadPurchaseStatus(sessionId: string): Promise<PurchaseStatus | null> {
  const { data, error } = await supabase.rpc("request_pack_status", { p_session: sessionId });
  if (error || !data || typeof data.required !== "boolean" || !Number.isSafeInteger(data.balance)
    || !Number.isSafeInteger(data.added) || data.added < 0
    || !["pending", "credited", "reversed", "refunded"].includes(data.state)) return null;
  return data as PurchaseStatus;
}

/**
 * Starts a Stripe Checkout for the pack through the create-checkout Edge
 * Function, which takes the member from their access token. Answers the URL
 * to send the browser to, or the function's error code.
 */
export async function startCheckout(): Promise<{ url: string } | { error: string }> {
  const { data, error } = await supabase.functions.invoke("create-checkout", { method: "POST" });
  if (!error) {
    const url = (data as { url?: unknown } | null)?.url;
    return typeof url === "string" && url.startsWith("https://") ? { url } : { error: "stripe_failed" };
  }
  // A non-2xx answer: the code is in its JSON body.
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    if (typeof body?.error === "string") return { error: body.error };
  }
  return { error: "stripe_failed" };
}
