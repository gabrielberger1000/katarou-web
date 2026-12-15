import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import { findMemberId, loadRecentActions, type RecentActions } from "../lib/admin";
import { AuditTable } from "./AuditTable";

/** Find any account's record, and the latest moderation actions. */
export function History({ onOpenRecord }: { onOpenRecord: (id: string) => void }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [none, setNone] = useState(false);
  const [recent, setRecent] = useState<RecentActions | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setRecent(await loadRecentActions());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function find(e: FormEvent) {
    e.preventDefault();
    setNone(false);
    try {
      const id = await findMemberId(query);
      if (id) onOpenRecord(id);
      else setNone(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section>
      <form className="adm-lookup" onSubmit={find}>
        <label className="field">
          <span className="lab">{t("adm.lookup")}</span>
          <input
            className="input mono"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setNone(false);
            }}
          />
          <span className={`hint${none ? " err" : ""}`}>{none ? t("adm.lookupNone") : t("adm.lookupHint")}</span>
        </label>
        <button className="btn-quiet sm34" disabled={!query.trim()}>
          {t("adm.lookupGo")}
        </button>
      </form>

      <div className="adm-bar">
        <h3 className="adm-sub">{t("adm.recentTitle")}</h3>
        <button type="button" className="btn-quiet sm" onClick={() => void load()}>
          {t("adm.refresh")}
        </button>
      </div>
      {failed && <p className="err-banner" role="alert">{t("adm.loadFailed")}</p>}
      {!recent && !failed && <p className="muted" role="status">{t("adm.loading")}</p>}
      {recent && <AuditTable rows={recent.audit} people={recent.people} showMember onOpenRecord={onOpenRecord} />}
    </section>
  );
}
