import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { SIGNUP_REFUSED } from "@exchange/shared";
import { MIN_AGE } from "../legal/legal";
import { supabase } from "../lib/supabase";
import { useI18n, type MessageKey } from "../i18n";
import { useTurnstile } from "./turnstile";

type SignInFailure = Extract<MessageKey, "si.errBanner" | "si.refused" | "si.captchaFailed">;

/**
 * Passwordless email sign-in (per the design prototype: idle / sending /
 * sent / error states inside one 420px card carrying the wordmark). The
 * link-validity copy (15 minutes) matches the auth config's otp expiry.
 *
 * In production every request carries a Turnstile token, and the server may
 * refuse to create an account (banned or disposable address, TASK-14). That
 * refusal gets one plain message that does not say which rule fired.
 */
export function SignInPage() {
  const { t, locale } = useI18n();
  const captcha = useTurnstile(locale);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [failure, setFailure] = useState<{ banner: SignInFailure; detail: string | null } | null>(null);

  async function send(target: string) {
    setStatus("sending");
    setFailure(null);
    let captchaToken: string | undefined;
    try {
      captchaToken = await captcha.getToken();
    } catch {
      setStatus("error");
      setFailure({ banner: "si.captchaFailed", detail: null });
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: target,
      options: { emailRedirectTo: window.location.origin, captchaToken },
    });
    if (!error) {
      setStatus("sent");
      return;
    }
    setStatus("error");
    if (error.message === SIGNUP_REFUSED) {
      setFailure({ banner: "si.refused", detail: null });
    } else if (error.code === "captcha_failed") {
      setFailure({ banner: "si.captchaFailed", detail: null });
    } else {
      setFailure({ banner: "si.errBanner", detail: error.message });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    await send(email);
  }

  return (
    <div className="center-wrap">
      <div className="auth-card">
        <div className="wm">
          <span className="jp" lang="ja">
            語ろう
          </span>
          <span className="kicker">KATAROU</span>
        </div>

        {status === "sent" ? (
          <>
            <div className="ok-panel">
              <div className="ot">{t("si.sentTitle")}</div>
              <p className="ob">{t("si.sentBody", { email })}</p>
            </div>
            <p className="aux">
              {t("si.notArrived")}{" "}
              <button className="link-inline" onClick={() => void send(email)}>
                {t("si.resend")}
              </button>{" "}
              ·{" "}
              <button
                className="link-inline"
                onClick={() => {
                  setEmail("");
                  setStatus("idle");
                }}
              >
                {t("si.useAnother")}
              </button>
            </p>
          </>
        ) : (
          <>
            <h3>{t("si.title")}</h3>
            <p className="blurb">{t("si.blurb")}</p>
            {status === "error" && failure && (
              <div className="err-banner" role="alert">
                {t(failure.banner)}
              </div>
            )}
            <form onSubmit={submit}>
              <label className="field">
                <span className="lab">{t("si.email")}</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  className={`input si-input${status === "error" ? " err" : ""}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {status === "error" && failure?.detail && (
                  <span className="field-err">{failure.detail}</span>
                )}
              </label>
              <button
                className={`btn-primary si-btn${status === "sending" ? " sending" : ""}`}
                disabled={status === "sending"}
              >
                {status === "sending" && <span className="spinner" aria-hidden="true" />}
                {status === "sending"
                  ? t("si.sending")
                  : status === "error"
                    ? t("si.retry")
                    : t("si.send")}
              </button>
            </form>
            {status === "idle" && <p className="subnote">{t("si.newAcct")}</p>}
            <p className="subnote">
              {t("si.terms.pre", { age: MIN_AGE })}
              <Link to="/privacy">{t("si.terms.link")}</Link>
              {t("si.terms.post")}
            </p>
          </>
        )}
        {/* Stays mounted across states, so "resend" can get a fresh token. */}
        <div ref={captcha.ref} className="turnstile-slot" />
      </div>
    </div>
  );
}
