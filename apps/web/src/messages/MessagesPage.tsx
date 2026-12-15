import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n";
import { supabase } from "../lib/supabase";
import { SignInPrompt } from "../ui/Editorial";
import type { InboxStatus } from "./ConversationsPane";
import { MessageFrame } from "./MessageFrame";

export function MessagesPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="page-loading" role="status">{t("mg.loading")}</p>;
  if (!session) return <SignInPrompt title={t("nav.messages")} description={t("mg.signInPrompt")} />;
  return <Inbox key={session.user.id} uid={session.user.id} />;
}

function Inbox({ uid }: { uid: string }) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [status, setStatus] = useState<InboxStatus | null>(null);
  useEffect(() => {
    if (profile !== "loading") return;
    let live = true;
    void (async () => {
      const { data, error } = await supabase.from("profiles").select("id").eq("id", uid).maybeSingle();
      if (live) setProfile(error ? "error" : data ? "ready" : "missing");
    })().catch(() => { if (live) setProfile("error"); });
    return () => { live = false; };
  }, [uid, profile]);

  if (profile === "loading") return <p className="muted">{t("mg.loading")}</p>;
  if (profile === "error") return <p role="alert">{t("mg.loadError")}{" "}
    <button className="link-inline" onClick={() => setProfile("loading")}>{t("dir.retry")}</button>
  </p>;
  if (profile === "missing") return <div className="strip notice">
    {t("mg.needProfile.pre")}<Link to="/me">{t("mg.needProfile.link")}</Link>{t("mg.needProfile.post")}
  </div>;
  const empty = status === "empty";
  return <MessageFrame home onStatus={setStatus}>
    {status && <div className="pane-center">
      <h2>{t(empty ? "mg.emptyTitle" : status === "chats" ? "mg.inbox" : "mg.introductions")}</h2>
      <p>{t(empty ? "mg.emptyBody" : status === "chats" ? "mg.select" : "mg.awaiting")}</p>
      {empty ? <Link className="btn-quiet" to="/">{t("mg.viewDir")}</Link>
        : <Link className="btn-quiet" to="/messages/requests">{t("mg.review")}</Link>}
    </div>}
  </MessageFrame>;
}
