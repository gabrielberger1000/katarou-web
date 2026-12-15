import type { MessagingClient } from "./messaging";
import { deleteMessagingDb } from "./mstore";
import { SupabaseTransport } from "./transport";
import { supabase } from "./supabase";

/**
 * Browser-side singleton for the messaging engine. One client per signed-in
 * user; the IndexedDB name is keyed by user id so two accounts signing in on
 * the same browser (or the same person testing with two profiles) never read
 * each other's identity or history.
 */

let cached: { uid: string; client: Promise<MessagingClient> } | null = null;

export const messagingDbName = (uid: string) => `katarou-messaging-${uid}`;

export function getMessaging(uid: string): Promise<MessagingClient> {
  if (cached && cached.uid === uid) return cached.client;
  // Signing out and deleting local data also use this module. Load the
  // libsignal bindings only when a member actually opens messaging.
  const client: Promise<MessagingClient> = import("./messaging").then(({ MessagingClient }) => {
    if (cached?.client !== client) throw new Error("Messaging session changed");
    return MessagingClient.open(new SupabaseTransport(supabase, uid), messagingDbName(uid));
  });
  cached = { uid, client };
  // A transient registration failure must not poison every retry.
  void client.catch(() => { if (cached?.client === client) cached = null; });
  return client;
}

/** Forget the cached client (sign-out). Local data stays in IndexedDB. */
export function resetMessaging(): void {
  cached = null;
}

/**
 * Close and delete this browser's messaging database for `uid`: identity,
 * keys, sessions and message history (account deletion, TASK-15).
 */
export async function deleteLocalMessaging(uid: string): Promise<"deleted" | "pending"> {
  if (cached && cached.uid === uid) {
    const pending = cached.client;
    cached = null;
    try {
      (await pending).close();
    } catch {
      // It never opened; there is nothing to close.
    }
  }
  return deleteMessagingDb(messagingDbName(uid));
}
