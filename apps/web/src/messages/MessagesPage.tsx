import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n";
import { supabase } from "../lib/supabase";
import { listContactRequests } from "../lib/contacts";
import { ConversationsPane } from "./ConversationsPane";

/**
 * /messages — two-pane home. Right pane: select-a-conversation, or the
 * prototype's empty state (title, body, browse-the-directory) when there are
 * no conversations and no requests at all.
 */
export function MessagesPage() {
  const { session, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  const [hasAny, setHasAny] = useState<boolean | null>(null);

  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    supabase
      .from("profiles")
      .select("id")
      .eq("id", uid)
      .maybeSingle()
      .then(({ data }) => setHasProfile(data !== null));
  }, [uid]);

  useEffect(() => {
    if (!uid || !hasProfile) return;
    void listContactRequests().then((rs) => setHasAny(rs.length > 0));
  }, [uid, hasProfile]);

  if (authLoading)
    return (
      <div className="dir-pad">
        <p className="muted">{t("mg.loading")}</p>
      </div>
    );
  if (!session)
    return (
      <div className="dir-pad">
        <p className="muted">{t("mg.signInPrompt")}</p>
      </div>
    );
  if (hasProfile === false)
    return (
      <div className="strip notice">
        {t("mg.needProfile.pre")}
        <Link to="/me">{t("mg.needProfile.link")}</Link>
        {t("mg.needProfile.post")}
      </div>
    );
  if (hasProfile === null)
    return (
      <div className="dir-pad">
        <p className="muted">{t("mg.loading")}</p>
      </div>
    );

  return (
    <div className="msg-shell show-list">
      <ConversationsPane />
      <div className="thread-pane">
        {hasAny === false ? (
          <div className="pane-center">
            <span className="pt">{t("mg.emptyTitle")}</span>
            <span className="pb">{t("mg.emptyBody")}</span>
            <button className="btn-quiet" style={{ marginTop: 10, height: 36 }} onClick={() => navigate("/")}>
              {t("mg.viewDir")}
            </button>
          </div>
        ) : (
          <div className="pane-center">
            <span className="pb">{t("mg.select")}</span>
          </div>
        )}
      </div>
    </div>
  );
}
