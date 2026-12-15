import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import type { AdminMember, AuditEntry } from "../lib/admin";
import { formatWhen, whoLabel } from "./format";

/** Audit rows, newest first. Members open their record when given onOpenRecord. */
export function AuditTable({
  rows,
  people,
  showMember,
  onOpenRecord,
}: {
  rows: AuditEntry[];
  people: Map<string, AdminMember>;
  showMember: boolean;
  onOpenRecord?: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  if (rows.length === 0) return <p className="muted">{t("adm.none")}</p>;
  return (
    <table className="adm-table">
      <thead>
        <tr>
          <th>{t("adm.colWhen")}</th>
          <th>{t("adm.colAction")}</th>
          {showMember && <th>{t("adm.colMember")}</th>}
          <th>{t("adm.colBy")}</th>
          <th>{t("adm.colNote")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="mono" data-label={t("adm.colWhen")}>{formatWhen(a.createdAt, locale)}</td>
            <td data-label={t("adm.colAction")}>
              {/* A dismiss with no report closed a deleted account's case (0019). */}
              {t(a.action === "dismiss" && !a.reportId ? "adm.action.release" : (`adm.action.${a.action}` as MessageKey))}
            </td>
            {showMember && (
              <td data-label={t("adm.colMember")}>
                {onOpenRecord ? (
                  <button type="button" className="adm-link mono" onClick={() => onOpenRecord(a.targetUser)}>
                    {whoLabel(a.targetUser, people)}
                  </button>
                ) : (
                  <span className="mono">{whoLabel(a.targetUser, people)}</span>
                )}
              </td>
            )}
            <td data-label={t("adm.colBy")} className={a.actor ? "mono" : "muted"}>{a.actor ? whoLabel(a.actor, people) : t("adm.auto")}</td>
            <td data-label={t("adm.colNote")}>{a.note || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
