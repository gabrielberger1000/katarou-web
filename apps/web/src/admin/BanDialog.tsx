import { useEffect, useRef, useState } from "react";
import { AUDIT_NOTE_MAX } from "@exchange/shared";
import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import { AdminActionError, banMember, type BanResult } from "../lib/admin";

/**
 * Confirms a ban and says what it does. The admin-ban Edge Function records
 * the ban (as this admin) and then deletes the account.
 */
export function BanDialog({
  memberId,
  who,
  onClose,
  onBanned,
}: {
  memberId: string;
  who: string;
  onClose: () => void;
  onBanned: (result: BanResult) => void;
}) {
  const { t } = useI18n();
  const pending = useRef(false);
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("#adm-ban-title")?.focus();
    }
  }, []);

  async function confirm() {
    if (pending.current || !reason.trim()) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      onBanned(await banMember(memberId, reason));
    } catch (e) {
      setError(e instanceof AdminActionError ? e.code : "failed");
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      onCancel={(e) => pending.current && e.preventDefault()}
      aria-labelledby="adm-ban-title"
    >
      <h3 id="adm-ban-title" tabIndex={-1}>{t("adm.banTitle", { who })}</h3>
      <p className="dlabel">{t("adm.banWhat")}</p>
      <ul className="dlist">
        <li>{t("adm.ban1")}</li>
        <li>{t("adm.ban2")}</li>
        <li>{t("adm.ban3")}</li>
      </ul>
      <p className="dbody dnote">{t("adm.banKept")}</p>
      <label className="field mt16">
        <span className="lab">{t("adm.banReason")}</span>
        <textarea
          className="input"
          disabled={busy}
          rows={3}
          maxLength={AUDIT_NOTE_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {error && (
        <p className="field-err mt16" role="alert">
          {t(`adm.err.${error}` as MessageKey)}
        </p>
      )}
      <div className="dactions">
        <button type="button" className="btn-quiet sm34" disabled={busy} onClick={() => ref.current?.close()}>
          {t("adm.cancel")}
        </button>
        <button
          type="button"
          className="btn-danger sm"
          disabled={busy || !reason.trim()}
          onClick={() => void confirm()}
        >
          {busy ? t("adm.banning") : t("adm.banConfirm")}
        </button>
      </div>
    </dialog>
  );
}
