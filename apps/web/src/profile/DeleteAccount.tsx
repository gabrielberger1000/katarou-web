import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../i18n";
import { deleteAccount } from "../lib/account";
import { hasBoughtCredits, loadCreditStatus } from "../lib/credits";

/**
 * Delete account (TASK-15): a quiet row at the foot of the profile page and a
 * confirmation that says plainly what goes and what stays. No prototype
 * screen exists for it; it reuses the report dialog's shell.
 */
export function DeleteAccountSection({ uid, hasProfile }: { uid: string; hasProfile: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="danger-zone">
      <div>
        <div className="dz-title">{t("da.title")}</div>
        <p className="dz-blurb">{t("da.blurb")}</p>
      </div>
      <button type="button" className="btn-quiet sm34 danger" onClick={() => setOpen(true)}>
        {t("da.open")}
      </button>
      {open && <DeleteAccountDialog uid={uid} hasProfile={hasProfile} onClose={() => setOpen(false)} />}
    </div>
  );
}

function DeleteAccountDialog({
  uid,
  hasProfile,
  onClose,
}: {
  uid: string;
  hasProfile: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"confirm" | "deleting" | "failed">("confirm");
  // Unknown includes both loading and failure. Never imply a zero balance
  // before the member has had a chance to see the forfeiture warning.
  const [credits, setCredits] = useState<number | null>(null);
  const [bought, setBought] = useState<boolean | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    let live = true;
    void loadCreditStatus().catch(() => null).then((s) => live && setCredits(s?.balance ?? null));
    void hasBoughtCredits().catch(() => null).then((b) => live && setBought(b));
    return () => {
      live = false;
    };
  }, []);

  async function confirm() {
    if (state === "deleting") return;
    setState("deleting");
    try {
      const { cleanupPending } = await deleteAccount(uid);
      navigate("/", { replace: true, state: { accountDeleted: true, cleanupPending } });
    } catch {
      setState("failed");
    }
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      // Escape must not hide a deletion that is under way.
      onCancel={(e) => state === "deleting" && e.preventDefault()}
      aria-labelledby="da-title"
    >
      <h3 id="da-title">{t("da.dialogTitle")}</h3>
      <p className="dlabel">{t("da.removedLabel")}</p>
      <ul className="dlist">
        <li>{t("da.removed1")}</li>
        <li>{t("da.removed2")}</li>
        <li>{t("da.removed3")}</li>
        <li>{t("da.removed4")}</li>
        {credits === null ? <li>{t("da.unknownCredits")}</li>
          : credits > 0 && <li>{t("da.removedCredits", { n: credits })}</li>}
        {bought !== false && <li>{t("da.removedPurchases")}</li>}
      </ul>
      <p className="dlabel">{t("da.keptLabel")}</p>
      <ul className="dlist">
        <li>{t("da.kept1")}</li>
        <li>{t("da.kept2")}</li>
        {bought !== false && <li>{t("da.keptPayment")}</li>}
      </ul>
      {hasProfile && <p className="dbody dnote">{t("da.handleHeld")}</p>}
      <p className="dbody dnote">{t("da.final")}</p>

      {state === "failed" && <p className="field-err mt16" role="alert">{t("da.failed")}</p>}

      <div className="dactions">
        <button type="button" className="btn-quiet sm34" disabled={state === "deleting"} onClick={onClose}>
          {t("da.cancel")}
        </button>
        <button
          type="button"
          className="btn-danger sm"
          disabled={state === "deleting"}
          onClick={() => void confirm()}
        >
          {state === "deleting" ? t("da.deleting") : t("da.confirm")}
        </button>
      </div>
    </dialog>
  );
}
