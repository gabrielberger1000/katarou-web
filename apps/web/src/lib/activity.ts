import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";

/**
 * Tell the server this member is active, so their profile stays in the
 * directory (profiles inactive for 30 days drop out of the snapshot). The
 * server stamps the time itself and writes at most once a day
 * (touch_last_active in 0012), so calling this whenever a signed-in page opens
 * is cheap. Profile saves are stamped server-side without it.
 *
 * Since 0020 the server also says whether this visit brought the profile back
 * into the directory after 30 days away; then the return notice shows
 * (TASK-16). Only one call can say so, however many run at once.
 * Fire-and-forget: a failure here must never block the page.
 */
export function touchLastActive(): void {
  void supabase.rpc("touch_last_active").then(({ data, error }) => {
    if (error) console.warn("[activity] touch_last_active failed:", error.message);
    else if (data === true) setReturned(true);
  });
}

// The return notice, shared by every page until the member closes it. The
// server says it only once, so it is kept for this tab across reloads.
const STORAGE_KEY = "return-notice";
let returned = readStored();
const listeners = new Set<() => void>();

function setReturned(value: boolean) {
  returned = value;
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, "1");
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the notice still shows until this page closes.
  }
  for (const l of listeners) l();
}

function readStored(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets the notice, so the next person on this browser does not see it. */
export function clearReturnNotice(): void {
  setReturned(false);
}

/** Whether to show "your profile is back in the directory", and how to close it. */
export function useReturnNotice(): [boolean, () => void] {
  const shown = useSyncExternalStore(subscribe, () => returned);
  return [shown, () => setReturned(false)];
}
