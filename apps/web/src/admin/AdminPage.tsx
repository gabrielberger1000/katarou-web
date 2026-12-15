import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "../ui/Editorial";
import type { Session } from "@supabase/supabase-js";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n";
import { supabase } from "../lib/supabase";
import { SecondFactor } from "./SecondFactor";
import { Queue } from "./Queue";
import { History } from "./History";
import { MemberRecordView } from "./MemberRecord";

const ExchangeActivity = lazy(() => import("./ExchangeActivity"));

/**
 * /admin (TASK-7): the operator's moderation page. Not linked from the nav.
 * What it checks here only decides what to draw: every read and action is
 * authorized by the database (is_admin(): the admin role in app_metadata,
 * which only the service role can set, plus a second factor) or by the
 * admin-ban Edge Function, which asks the database the same question.
 */
type Gate =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "secondFactor"; userId: string; factorId: string | null }
  | { kind: "ready" };

async function checkGate(session: Session): Promise<Gate> {
  const { data: level, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !level) throw new Error("Assurance level unavailable");
  if (level.currentLevel === "aal2") return { kind: "ready" };
  const { data: factors, error: failed } = await supabase.auth.mfa.listFactors();
  if (failed || !factors) throw new Error("Factors unavailable");
  // totp lists verified factors only; with none, SecondFactor enrolls one.
  return { kind: "secondFactor", userId: session.user.id, factorId: factors.totp[0]?.id ?? null };
}

type View = { kind: "queue" } | { kind: "history" } | { kind: "activity" }
  | { kind: "record"; id: string; back: "queue" | "history" };

export function AdminPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  return <div className="adm-page">
    <PageHeading title={t("adm.title")} />
    {loading ? <p role="status">{t("adm.loading")}</p>
      : !session ? <div className="adm-access">
        <p>{t("adm.signIn")}</p><Link to="/signin" className="btn-primary">{t("nav.signin")}</Link>
      </div>
      : session.user.app_metadata?.role !== "admin" ? <div className="adm-access">
        <p>{t("adm.notAdmin")}</p><Link to="/" className="link-inline">{t("mg.viewDir")}</Link>
      </div>
      : <Operator key={session.user.id} session={session} />}
  </div>;
}

function Operator({ session }: { session: Session }) {
  const { t } = useI18n();
  const [checked, setChecked] = useState<{ session: Session; gate: Gate } | null>(null);
  const gate: Gate = checked?.session === session ? checked.gate : { kind: "loading" };
  const [recheck, setRecheck] = useState(0);
  const [view, setView] = useState<View>({ kind: "queue" });
  const [queueCount, setQueueCount] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void checkGate(session).then(
      gate => { if (live) setChecked({ session, gate }); },
      () => { if (live) setChecked({ session, gate: { kind: "failed" } }); },
    );
    return () => { live = false; };
  }, [session, recheck]);

  function retry() {
    setChecked(null);
    setRecheck(n => n + 1);
  }

  let body;
  if (gate.kind === "loading") body = <p role="status">{t("adm.loading")}</p>;
  else if (gate.kind === "failed") body = <div className="adm-access">
    <p role="alert">{t("support.admin")}</p>
    <button type="button" className="btn-quiet" onClick={retry}>{t("dir.retry")}</button>
  </div>;
  else if (gate.kind === "secondFactor")
    body = (
      <SecondFactor
        userId={gate.userId}
        factorId={gate.factorId}
        onVerified={retry} onRetry={retry}
      />
    );
  else {
    const open = (back: "queue" | "history") => (id: string) => setView({ kind: "record", id, back });
    body = (
      <>
        <div className="adm-tabs" role="group" aria-label={t("support.operatorTabs")}>
          <button
            aria-pressed={view.kind === "queue"}
            className={view.kind === "queue" ? "on" : ""}
            onClick={() => setView({ kind: "queue" })}
          >
            {t("adm.tabQueue", { n: queueCount ?? "…" })}
          </button>
          <button
            aria-pressed={view.kind === "history"}
            className={view.kind === "history" ? "on" : ""}
            onClick={() => setView({ kind: "history" })}
          >
            {t("adm.tabHistory")}
          </button>
          <button
            aria-pressed={view.kind === "activity"}
            className={view.kind === "activity" ? "on" : ""}
            onClick={() => setView({ kind: "activity" })}
          >
            {t("stats.tab")}
          </button>
        </div>
        {view.kind === "queue" && <Queue onOpenRecord={open("queue")} onCount={setQueueCount} />}
        {view.kind === "history" && <History onOpenRecord={open("history")} />}
        {view.kind === "activity" && (
          <Suspense fallback={<p role="status">{t("adm.loading")}</p>}>
            <ExchangeActivity />
          </Suspense>
        )}
        {view.kind === "record" && (
          <MemberRecordView
            key={view.id}
            id={view.id}
            onBack={() => setView({ kind: view.back })}
            backLabel={view.back === "queue" ? t("adm.back") : t("adm.tabHistory")}
          />
        )}
      </>
    );
  }

  return body;
}
