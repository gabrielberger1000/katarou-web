import { sessionEvent, displayChat } from "../lib/privateSession";
import { EventTime } from "../messages/SessionPanel";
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
 * The report dialog (TASK-6), opened from a profile, introduction,
 * conversation or safety notice. Before anything is sent it says
 * what the operator will see.
 */
export function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [notes, setNotes] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent">("editing");
  const pending = useRef(false);
  const [error, setError] = useState<"rp.limit" | "rp.failed" | null>(null);

  const sent = state === "sent";
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>("#rp-title")?.focus();
  }, [sent]);

  // A message that failed its integrity check is never shown, here included.
  const event = target.kind === "message" && sessionEvent(target.message);
  const hidden = target.kind === "message" && target.message.frankingValid === false;

  async function send() {
    if (!reason || state !== "editing" || pending.current) return;
    pending.current = true;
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
      const message = e instanceof Error ? e.message : String(e);
      setError(message.includes("report_limit_reached") ? "rp.limit" : "rp.failed");
      pending.current = false;
      setState("editing");
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose}
      onCancel={e => { if (pending.current && !sent) e.preventDefault(); }} aria-labelledby="rp-title">
      {sent ? (
        <>
          <h3 id="rp-title" tabIndex={-1}>{t("rp.sentTitle")}</h3>
          <p className="dbody">{t("rp.sentBody")}</p>
          <div className="dactions">
            <button type="button" className="btn-primary sm" onClick={() => ref.current?.close()}>
              {t("rp.close")}
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 id="rp-title" tabIndex={-1}>
            {target.kind === "message" ? t("rp.titleMessage") : t("rp.titleProfile", { name: target.name })}
          </h3>
          <p className="dbody">
            {target.kind === "profile"
              ? t("rp.revealProfile", { name: target.name })
              : hidden
                ? t("rp.revealHidden", { name: target.name })
                : t("rp.revealMessage", { name: target.name })}
          </p>
          {target.kind === "message" && !hidden && <div className="dquote" dir="auto">
            {event ? <>{t(`plan.event.${event.action}`)} · <EventTime event={event} /></> : displayChat(target.message.text)}
          </div>}

          <fieldset className="dfield" disabled={state === "sending"}>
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
              disabled={state === "sending"} value={notes}
              maxLength={REPORT_NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
            />
            <span className="hint">{t("rp.noteHint", { max: REPORT_NOTES_MAX.toLocaleString() })}</span>
          </label>

          {error && <p className="field-err mt16" role="alert">{t(error, { max: REPORTS_PER_DAY })}</p>}

          <div className="dactions">
            <button type="button" className="btn-quiet sm34" disabled={state === "sending"} onClick={() => ref.current?.close()}>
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
