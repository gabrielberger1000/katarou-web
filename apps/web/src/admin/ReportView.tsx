import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import { isProof, type AdminMember, type AdminReport } from "../lib/admin";
import { formatWhen, whoLabel } from "./format";

/**
 * One report. A message report shows the revealed text with the server's
 * franking result beside it: only `verified` is presented as what the sender
 * wrote. Anything else is labelled the reporter's claim, with a warning that
 * it may have been altered (TASK-1: the reporter controls the text and key).
 */
export function ReportView({
  report,
  people,
  showStatus,
  busy,
  onDismiss,
}: {
  report: AdminReport;
  people: Map<string, AdminMember>;
  showStatus: boolean;
  busy: boolean;
  onDismiss?: () => void;
}) {
  const { t, locale } = useI18n();
  const proof = isProof(report.frankingResult);
  return (
    <div className="adm-report">
      <div className="adm-rline">
        <span>
          {t("adm.reportLine", {
            reason: t(`rp.reason.${report.reason}` as MessageKey),
            kind: t(`adm.kind.${report.kind}` as MessageKey),
            reporter: whoLabel(report.reporter, people),
            date: formatWhen(report.createdAt, locale),
          })}
        </span>
        {showStatus && (
          <span className={`adm-status ${report.status}`}>{t(`adm.status.${report.status}` as MessageKey)}</span>
        )}
        {onDismiss && report.status === "open" && (
          <button type="button" className="btn-quiet sm" disabled={busy} onClick={onDismiss}>
            {t("adm.dismiss")}
          </button>
        )}
      </div>
      {report.notes && (
        <p className="adm-rnote">
          <span className="adm-k">{t("adm.reporterNote")}</span> {report.notes}
        </p>
      )}
      {report.kind === "message" && (
        <div className={`adm-proof ${proof ? "proof" : "claim"}`}>
          <p className="adm-proof-label" role={proof ? undefined : "note"}>
            {proof
              ? t("adm.proofVerified")
              : report.frankingResult === "tag_mismatch"
                ? t("adm.proofMismatch", { time: formatWhen(report.messageAt, locale) })
                : t("adm.proofNone")}
          </p>
          <blockquote className="adm-quote">
            {report.text ?? <span className="adm-undecodable">{t("adm.undecodable")}</span>}
          </blockquote>
        </div>
      )}
    </div>
  );
}
