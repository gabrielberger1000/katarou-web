import { supabase } from "./supabase";
import { deleteLocalMessaging } from "./mclient";
import { forgetSnapshot } from "./snapshot";

/**
 * Delete the signed-in member's account (TASK-15).
 *
 * The delete-account Edge Function deletes the account the access token
 * belongs to; the client sends no account id, and the server would ignore
 * one. Only after the server has deleted it does this browser drop its
 * messaging database (keys, sessions, history), drop the directory caches
 * and sign out locally (the server session is already gone).
 * If the server call fails, nothing local is touched, so the member can try
 * again.
 */
export async function deleteAccount(uid: string): Promise<{ cleanupPending: boolean }> {
  const { error } = await supabase.functions.invoke("delete-account", { method: "POST" });
  if (error) throw new Error(error.message);

  // The irreversible part succeeded. Each local task must still run even
  // when another store is unavailable or blocked by an open tab.
  const tasks = [
    async () => (await deleteLocalMessaging(uid)) === "deleted",
    async () => { await forgetSnapshot("members"); return true; },
    async () => { await forgetSnapshot("public"); return true; },
    async () => !(await supabase.auth.signOut({ scope: "local" })).error,
  ];
  const results = await Promise.allSettled(tasks.map((run) => run()));
  return { cleanupPending: results.some((r) => r.status === "rejected" || !r.value) };
}
