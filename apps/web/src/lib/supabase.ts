import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — set both public values in apps/web/.env.local.",
  );
}

/**
 * The anon key is public by design; every privacy guarantee lives in RLS and
 * storage policies, never in this client. The service-role key must never
 * appear anywhere under apps/.
 */
export const supabase = createClient(url, anonKey);

export const SUPABASE_URL = url;
