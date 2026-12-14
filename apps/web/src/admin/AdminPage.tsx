import { lazy, Suspense, useEffect, useState } from "react";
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
  | { kind: "signedOut" }
  | { kind: "notAdmin" }
  | { kind: "secondFactor"; userId: string; factorId: string | null }
  | { kind: "ready" };

async function checkGate(session: Session | null): Promise<Gate> {
  if (!session) return { kind: "signedOut" };
  if (session.user.app_metadata?.role !== "admin") return { kind: "notAdmin" };
  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.currentLevel === "aal2") return { kind: "ready" };
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // totp lists verified factors only; with none, SecondFactor enrolls one.
  return { kind: "secondFactor", userId: session.user.id, factorId: factors?.totp[0]?.id ?? null };
}

type View = { kind: "queue" } | { kind: "history" } | { kind: "activity" }
  | { kind: "record"; id: string; back: "queue" | "history" };

export function AdminPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  const [gate, setGate] = useState<Gate>({ kind: "loading" });
  const [recheck, setRecheck] = useState(0);
  const [view, setView] = useState<View>({ kind: "queue" });
  const [queueCount, setQueueCount] = useState<number | null>(null);

  useEffect(() => {
    if (loading) return;
    let live = true;
    void checkGate(session).then((g) => live && setGate(g));
    return () => {
      live = false;
    };
  }, [session, loading, recheck]);

  let body;
  if (gate.kind === "loading") body = <p className="muted">{t("adm.loading")}</p>;
  else if (gate.kind === "signedOut") body = <p className="adm-plain">{t("adm.signIn")}</p>;
  else if (gate.kind === "notAdmin") body = <p className="adm-plain">{t("adm.notAdmin")}</p>;
  else if (gate.kind === "secondFactor")
    body = (
      <SecondFactor
        userId={gate.userId}
        factorId={gate.factorId}
        onVerified={() => setRecheck((n) => n + 1)}
      />
    );
  else {
    const open = (back: "queue" | "history") => (id: string) => setView({ kind: "record", id, back });
    body = (
      <>
        <div className="adm-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={view.kind === "queue"}
            className={view.kind === "queue" ? "on" : ""}
            onClick={() => setView({ kind: "queue" })}
          >
            {t("adm.tabQueue", { n: queueCount ?? "…" })}
          </button>
          <button
            role="tab"
            aria-selected={view.kind === "history"}
            className={view.kind === "history" ? "on" : ""}
            onClick={() => setView({ kind: "history" })}
          >
            {t("adm.tabHistory")}
          </button>
          <button
            role="tab"
            aria-selected={view.kind === "activity"}
            className={view.kind === "activity" ? "on" : ""}
            onClick={() => setView({ kind: "activity" })}
          >
            {t("stats.tab")}
          </button>
        </div>
        {view.kind === "queue" && <Queue onOpenRecord={open("queue")} onCount={setQueueCount} />}
        {view.kind === "history" && <History onOpenRecord={open("history")} />}
        {view.kind === "activity" && (
          <Suspense fallback={<p className="muted">{t("adm.loading")}</p>}>
            <ExchangeActivity key={session?.user.id} />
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

  return (
    <div className="adm-wrap">
      <div className="adm-page">
        <h2 className="adm-title">{t("adm.title")}</h2>
        {body}
      </div>
    </div>
  );
}
