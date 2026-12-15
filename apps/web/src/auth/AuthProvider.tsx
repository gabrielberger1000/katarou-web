import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { clearReturnNotice, touchLastActive } from "../lib/activity";

interface AuthState {
  session: Session | null;
  loading: boolean;
  failed?: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, loading: true });

/**
 * Local-dev only: sign in automatically with the dev account so every screen is
 * reachable without the magic-link round trip. Double-gated — `import.meta.env.DEV`
 * is false in production builds, and the credentials only exist in .env.local.
 * Run `pnpm dev:login` once to create the account. Returns true if a sign-in
 * was attempted (onAuthStateChange then delivers the session).
 */
async function devAutoLogin(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;
  const email = import.meta.env.VITE_DEV_LOGIN_EMAIL as string | undefined;
  const password = import.meta.env.VITE_DEV_LOGIN_PASSWORD as string | undefined;
  if (!email || !password) return false;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.warn("[dev auto-login] failed — run `pnpm dev:login`:", error.message);
    return false;
  }
  return true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    let live = true;
    let authChanged = false;
    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (!live || authChanged) return;
      if (error) throw error;
      if (!data.session && (await devAutoLogin())) return; // onAuthStateChange sets state
      if (live && !authChanged) setState({ session: data.session, loading: false });
    }).catch(() => {
      if (live && !authChanged) setState({ session: null, loading: false, failed: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // A null INITIAL_SESSION also follows a failed restore. Let getSession
      // distinguish it from an ordinary guest visit.
      if (!live || (event === "INITIAL_SESSION" && (!session || authChanged))) return;
      authChanged = true;
      setState({ session, loading: false });
      // Signing in, or opening the app with a saved session, counts as
      // activity for directory freshness (0012). A member back after 30 days
      // may open any page first, so this is where the return is noticed (0020).
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) touchLastActive();
      if (event === "SIGNED_OUT") clearReturnNotice();
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
