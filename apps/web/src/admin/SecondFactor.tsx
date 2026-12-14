import { useEffect, useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../lib/supabase";

interface Enrolment {
  id: string;
  qr: string;
  secret: string;
}

// One enrolment per user at a time, shared by every mount: React can mount
// this twice (StrictMode in development), and two enrolments would collide on
// the factor's name.
let pending: { userId: string; enrolment: Promise<Enrolment> } | null = null;

function enrolOnce(userId: string): Promise<Enrolment> {
  if (!pending || pending.userId !== userId) {
    const enrolment = (async () => {
      // A factor left unverified by an earlier visit is replaced.
      const { data: factors } = await supabase.auth.mfa.listFactors();
      for (const f of factors?.all ?? []) {
        if (f.factor_type === "totp" && f.status === "unverified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Katarou admin",
      });
      if (error || !data) throw error ?? new Error("enroll failed");
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    })();
    enrolment.catch(() => {
      if (pending?.enrolment === enrolment) pending = null;
    });
    pending = { userId, enrolment };
  }
  return pending.enrolment;
}

/**
 * The admin's second factor: an authenticator app (TOTP). With no verified
 * factor yet it enrolls one, showing the QR code and the key; then, or on
 * every later visit, it asks for the current 6-digit code. Verifying raises
 * the session to aal2, which is what is_admin() requires.
 */
export function SecondFactor({
  userId,
  factorId,
  onVerified,
}: {
  userId: string;
  factorId: string | null;
  onVerified: () => void;
}) {
  const { t } = useI18n();
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (factorId) return;
    let live = true;
    enrolOnce(userId).then(
      (e) => live && setEnrolment(e),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [factorId, userId]);

  const id = factorId ?? enrolment?.id ?? null;

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!id || busy) return;
    setBusy(true);
    setWrong(false);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() });
    setBusy(false);
    if (error) {
      setWrong(true);
      return;
    }
    pending = null;
    onVerified();
  }

  if (failed) return <p className="field-err">{t("adm.mfaFailed")}</p>;
  if (!id) return <p className="muted">{t("adm.loading")}</p>;

  return (
    <form className="adm-mfa" onSubmit={verify}>
      <h3>{t("adm.mfaTitle")}</h3>
      <p className="adm-plain">{factorId ? t("adm.mfaVerifyBody") : t("adm.mfaEnrollBody")}</p>
      {enrolment && (
        <div className="adm-enrol">
          <img src={enrolment.qr} alt="" width={180} height={180} />
          <div>
            <span className="lab">{t("adm.mfaKey")}</span>
            <code className="mono adm-secret">{enrolment.secret}</code>
          </div>
        </div>
      )}
      <label className="field mt16">
        <span className="lab">{t("adm.mfaCode")}</span>
        <input
          className={`input mono adm-code${wrong ? " err" : ""}`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
        {wrong && <span className="hint err">{t("adm.mfaWrong")}</span>}
      </label>
      <div className="save-row">
        <button className="btn-primary sm" disabled={busy || code.length !== 6}>
          {t("adm.mfaSubmit")}
        </button>
      </div>
    </form>
  );
}
