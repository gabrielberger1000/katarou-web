import { useCallback, useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile on the sign-in form (TASK-14). It is on only when the
 * build sets VITE_TURNSTILE_SITE_KEY (production, where Supabase Auth has
 * captcha protection on). Local dev has no key and captcha off in
 * supabase/config.toml, so nothing loads and no token is sent.
 *
 * Cloudflare's script loads on the sign-in page only. The check runs when the
 * member presses Send ("execute" mode) and the widget stays invisible unless
 * Cloudflare wants them to interact ("interaction-only").
 */
const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || undefined;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface RenderOptions {
  sitekey: string;
  size: "compact" | "normal";
  appearance: "always" | "execute" | "interaction-only";
  execution: "render" | "execute";
  language: string;
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
  "timeout-callback": () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: RenderOptions): string | undefined;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptLoad: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  scriptLoad ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    // A script that fails to load, or loads without defining turnstile (a
    // content blocker answering with an empty file), is not cached: a later
    // visit to the page tries again.
    const fail = () => {
      scriptLoad = null;
      script.remove();
      reject(new Error("captcha_unavailable"));
    };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return scriptLoad;
}

/**
 * Renders the widget into `ref` (keep that element mounted) and hands out one
 * fresh token per getToken() call, since a token works only once. Without a
 * site key, getToken() resolves to undefined. It rejects when Cloudflare's
 * script cannot load or the check fails.
 */
export function useTurnstile(language: string) {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef<Promise<{ api: TurnstileApi; id: string }> | null>(null);
  const waiting = useRef<{ resolve: (token: string) => void; reject: (e: Error) => void } | null>(null);

  useEffect(() => {
    const container = ref.current;
    if (!SITE_KEY || !container) return;
    const settle = (token: string | null) => {
      const w = waiting.current;
      waiting.current = null;
      if (!w) return;
      if (token) w.resolve(token);
      else w.reject(new Error("captcha_failed"));
    };
    // Cleared before the script finishes loading (React's dev double mount,
    // or leaving the page): render nothing, or the next mount's widget is
    // refused for a container that already has one.
    let cancelled = false;
    const rendered = loadTurnstile().then((api) => {
      if (cancelled) throw new Error("captcha_unavailable");
      const id = api.render(container, {
        sitekey: SITE_KEY,
        size: container.clientWidth < 300 ? "compact" : "normal",
        appearance: "interaction-only",
        execution: "execute",
        language,
        callback: (token) => settle(token),
        "error-callback": () => settle(null),
        "expired-callback": () => settle(null),
        "timeout-callback": () => settle(null),
      });
      if (!id) throw new Error("captcha_unavailable"); // render refused
      return { api, id };
    });
    rendered.catch(() => {}); // getToken() reports it
    widget.current = rendered;
    return () => {
      cancelled = true;
      widget.current = null;
      settle(null);
      void rendered.then(({ api, id }) => api.remove(id), () => {});
    };
  }, [language]);

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!SITE_KEY) return undefined;
    if (!widget.current) throw new Error("captcha_unavailable");
    const { api, id } = await widget.current;
    return new Promise<string>((resolve, reject) => {
      waiting.current?.reject(new Error("captcha_failed"));
      waiting.current = { resolve, reject };
      api.reset(id); // start a fresh check: the last token is spent
      api.execute(id);
    });
  }, []);

  return { ref, getToken };
}
