import { useCallback, useEffect, useState } from "react";
import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import { loadQueue, type QueueData } from "../lib/admin";
import { MemberPanel } from "./MemberPanel";

/** Everything waiting for an admin: open reports, flagged and rejected profiles, automatic holds. */
export function Queue({
  onOpenRecord,
  onCount,
}: {
  onOpenRecord: (id: string) => void;
  onCount: (n: number) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<QueueData | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await loadQueue();
      setData(next);
      setFailed(false);
      onCount(next.items.length);
    } catch {
      setFailed(true);
    }
  }, [onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section>
      <div className="adm-bar">
        <button
          type="button"
          className="btn-quiet sm"
          onClick={() => {
            setNotice(null);
            void load();
          }}
        >
          {t("adm.refresh")}
        </button>
      </div>
      {notice && (
        <p className="err-banner" role="status">
          {t(notice)}
        </p>
      )}
      {failed && <p className="err-banner" role="alert">{t("adm.loadFailed")}</p>}
      {!data && !failed && <p className="muted" role="status">{t("adm.loading")}</p>}
      {data && data.items.length === 0 && <p className="adm-plain">{t("adm.queueEmpty")}</p>}
      {data?.items.map((item) => (
        <MemberPanel
          key={item.id}
          id={item.id}
          member={item.member}
          deleted={item.deleted}
          reports={item.reports}
          people={data.people}
          showStatus={false}
          onChanged={load}
          onOpenRecord={() => onOpenRecord(item.id)}
          onNotice={setNotice}
        />
      ))}
    </section>
  );
}
