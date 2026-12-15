import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SIGNUP_REFUSED } from "@exchange/shared";
import { MIN_AGE } from "../legal/legal";
import { supabase } from "../lib/supabase";
import { useI18n, type MessageKey } from "../i18n";
import { Icon, PageHeading } from "../ui/Editorial";
import { useAuth } from "./AuthProvider";
import { useTurnstile } from "./turnstile";

export function SignInPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="page-loading" role="status">{t("mg.loading")}</p>;
  if (!session) return <EmailForm />;
  return <section className="page-state">
    <PageHeading title={t("si.signedIn")} />
    <div className="state-actions">
      <Link to="/" className="btn-primary">{t("mg.viewDir")}</Link>
      <Link to="/me" className="link-inline">{t("nav.profile")}</Link>
    </div>
  </section>;
}

function EmailForm() {
  const navigate = useNavigate();
  const { t, locale } = useI18n();
  const captcha = useTurnstile(locale);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [resent, setResent] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const pending = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sent) notice.current?.focus();
  }, [sent]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const target = sent || email.trim();
    if (!target || pending.current) return;
    pending.current = true;
    setSending(true);
    setResent(false);
    setFailure(null);
    try {
      let captchaToken: string | undefined;
      try { captchaToken = await captcha.getToken(); }
      catch { setFailure("si.captchaFailed"); return; }
      const { error } = await supabase.auth.signInWithOtp({
        email: target,
        options: { emailRedirectTo: window.location.origin, captchaToken },
      });
      if (error) {
        // Do not expose raw provider errors or the reason signup was refused.
        if (error.message === SIGNUP_REFUSED) setFailure("si.refused");
        else if (error.code === "captcha_failed") setFailure("si.captchaFailed");
        else if (error.status === 429) setFailure("si.limit");
        else setFailure("si.errBanner");
        return;
      }
      setResent(!!sent);
      setSent(target);
      // The expired-link warning belongs to the old callback.
      if (!sent && (window.location.hash || window.location.search)) navigate("/signin", { replace: true });
    } catch {
      setFailure("si.errBanner");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  function changeAddress() {
    setSent("");
    setResent(false);
    setEmail("");
    setFailure(null);
    requestAnimationFrame(() => field.current?.focus());
  }

  return <section className="signin-page">
    <PageHeading title={t(sent ? "si.sentTitle" : "si.title")} />
    <div className="signin-layout">
      <div className="signin-copy" ref={notice} tabIndex={-1}>
        <p role={sent ? "status" : undefined}>{sent ? t("si.sentBody", { email: sent }) : t("si.blurb")}</p>
        <p>{t(sent ? "si.sentHint" : "si.newAcct")}</p>
      </div>
      <form onSubmit={send} className="signin-form" aria-busy={sending}>
        {!sent && <label className="field">
          <span className="lab">{t("si.email")}</span>
          <input ref={field} type="email" dir="ltr" required autoComplete="email"
            autoCapitalize="none" spellCheck={false} className="input" readOnly={sending}
            aria-invalid={failure === "si.refused"} aria-describedby={failure ? "signin-error" : undefined}
            value={email} onChange={e => { setEmail(e.target.value); setFailure(null); }} />
        </label>}
        {sent && <p role="status">{t(resent ? "si.resent" : "si.notArrived")}</p>}
        {/* Keep the challenge mounted for fresh tokens on retry and resend. */}
        <div ref={captcha.ref} className="turnstile-slot" />
        {failure && <p id="signin-error" className="err-banner" role="alert">{t(failure)}</p>}
        {failure === "si.captchaFailed" ?
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>{t("support.reload")}</button>
          : <button className="btn-primary" type="submit" disabled={sending}>
            <Icon name="mail" size={18} />
            {t(sending ? "si.sending" : sent ? "si.resend" : failure ? "si.retry" : "si.send")}
          </button>}
        {sent ? <button type="button" disabled={sending} className="link-inline" onClick={changeAddress}>
          {t("si.useAnother")}
        </button> : <p className="signin-terms">
          {t("si.terms.pre", { age: MIN_AGE })}<Link to="/privacy">{t("si.terms.link")}</Link>{t("si.terms.post")}
        </p>}
      </form>
    </div>
  </section>;
}
