import { useEffect, useRef, useState } from "react";
import {
  REPORT_NOTES_MAX,
  REPORT_REASONS,
  REPORTS_PER_DAY,
  type ReportReason,
} from "@exchange/shared";
import { useI18n } from "../i18n";
import { fileReport } from "../lib/contacts";
import type { StoredMessage } from "../lib/mstore";
import { buildMessageReport, buildProfileReport } from "../lib/report";

/** What is being reported. `name` is the reported member's display name. */
export type ReportTarget =
  | { kind: "message"; message: StoredMessage; name: string }
  | { kind: "profile"; userId: string; name: string };

/**
 * The report dialog (TASK-6), opened from the thread's ⋯ menu, the safety
 * notice, or a directory card's ⋯ menu. Before anything is sent it says what
 * the operator will see. No prototype screen exists for it; it uses the Sunset
 * tokens and the profile editor's radio cards.
 */
export function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [notes, setNotes] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent">("editing");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // A message that failed its integrity check is never shown, here included.
  const hidden = target.kind === "message" && target.message.frankingValid === false;

  async function send() {
    if (!reason || state !== "editing") return;
    setState("sending");
    setError(null);
    try {
      await fileReport(
        target.kind === "message"
          ? buildMessageReport(target.message, reason, notes)
          : buildProfileReport(target.userId, reason, notes),
      );
      setState("sent");
    } catch (e) {
      const message = String((e as Error).message ?? e);
      setError(
        message.includes("report_limit_reached")
          ? t("rp.limit", { max: REPORTS_PER_DAY })
          : t("rp.failed", { error: message }),
      );
      setState("editing");
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="rp-title">
      {state === "sent" ? (
        <>
          <h3 id="rp-title">{t("rp.sentTitle")}</h3>
          <p className="dbody">{t("rp.sentBody")}</p>
          <div className="dactions">
            <button type="button" className="btn-primary sm" onClick={onClose}>
              {t("rp.close")}
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 id="rp-title">
            {target.kind === "message" ? t("rp.titleMessage") : t("rp.titleProfile", { name: target.name })}
          </h3>
          <p className="dbody">
            {target.kind === "profile"
              ? t("rp.revealProfile", { name: target.name })
              : hidden
                ? t("rp.revealHidden", { name: target.name })
                : t("rp.revealMessage", { name: target.name })}
          </p>
          {target.kind === "message" && !hidden && <div className="dquote">{target.message.text}</div>}

          <fieldset className="dfield">
            <legend className="lab">{t("rp.reasonLabel")}</legend>
            <div className="reason-col">
              {REPORT_REASONS.map((r) => (
                <label key={r} className={`vis-card compact${reason === r ? " on" : ""}`}>
                  <input
                    type="radio"
                    name="report-reason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                  />
                  <span className="vt">{t(`rp.reason.${r}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="field mt16">
            <span className="lab">{t("rp.noteLabel")}</span>
            <textarea
              className="input"
              value={notes}
              maxLength={REPORT_NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
            />
            <span className="hint">{t("rp.noteHint", { max: REPORT_NOTES_MAX.toLocaleString() })}</span>
          </label>

          {error && <p className="field-err mt16">{error}</p>}

          <div className="dactions">
            <button type="button" className="btn-quiet sm34" onClick={onClose}>
              {t("rp.cancel")}
            </button>
            <button
              type="button"
              className="btn-primary sm"
              disabled={!reason || state === "sending"}
              onClick={() => void send()}
            >
              {state === "sending" ? t("rp.sending") : t("rp.send")}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
