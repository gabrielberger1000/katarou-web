import { useCallback, useEffect, useState } from "react";
import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import { loadMemberRecord, type MemberRecord } from "../lib/admin";
import { AuditTable } from "./AuditTable";
import { MemberPanel } from "./MemberPanel";

/**
 * Everything on file about one account: every report about it, resolved or
 * not, and its audit log. Works after a ban or deletion too, since reports
 * and the audit log have no foreign keys to the account.
 */
export function MemberRecordView({ id, onBack, backLabel }: { id: string; onBack: () => void; backLabel: string }) {
  const { t } = useI18n();
  const [record, setRecord] = useState<MemberRecord | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const load = useCallback(async () => {
    try {
      setRecord(await loadMemberRecord(id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section>
      <div className="adm-bar">
        <button type="button" className="adm-link" onClick={onBack}>
          ← {backLabel}
        </button>
        <button type="button" className="btn-quiet sm" onClick={() => void load()}>
          {t("adm.refresh")}
        </button>
      </div>
      {notice && (
        <p className="err-banner" role="status">
          {t(notice)}
        </p>
      )}
      {failed && <p className="err-banner" role="alert">{t("adm.loadFailed")}</p>}
      {!record && !failed && <p className="muted" role="status">{t("adm.loading")}</p>}
      {record && (
        <>
          <MemberPanel
            id={id}
            member={record.member}
            deleted={record.deleted}
            reports={record.reports}
            people={record.people}
            showStatus
            onChanged={load}
            onNotice={setNotice}
            reportsTitle={t("adm.recordReports", { n: record.reports.length })}
            bannedAt={record.audit.find((a) => a.action === "ban")?.createdAt ?? null}
          />
          <h3 className="adm-sub">{t("adm.recordAudit", { n: record.audit.length })}</h3>
          <AuditTable rows={record.audit} people={record.people} showMember={false} />
        </>
      )}
    </section>
  );
}
