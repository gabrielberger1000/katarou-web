import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { DirectoryDialog } from "../directory/DirectoryDialog";
import { useI18n } from "../i18n";
import { Icon, PageHeading } from "../ui/Editorial";
import { ConversationsPane, type InboxStatus } from "./ConversationsPane";
import "./messages.css";

export function MessageFrame({ children, activePeer, pending, home, changed, refreshKey, onStatus }: {
  children: ReactNode;
  activePeer?: string;
  pending?: number;
  home?: boolean;
  changed?: number;
  refreshKey?: number;
  onStatus?: (status: InboxStatus) => void;
}) {
  const { t } = useI18n();
  const [safety, setSafety] = useState(false);
  return <div className={home ? "mailbox" : "mailbox detail-open"}>
    <PageHeading title={t("nav.messages")} description={t("mg.intro")}>
      <button className="link-inline" onClick={() => setSafety(true)}><Icon name="info" size={17} />{t("mg.safety")}</button>
    </PageHeading>
    {safety && <DirectoryDialog title={t("mg.safety")} close={() => setSafety(false)}>
      <div className="directory-confirm"><p>{t("mg.safetyNote")}</p><p>{t("mg.advice")}</p></div>
    </DirectoryDialog>}
    <div className="msg-shell">
      <ConversationsPane key={refreshKey} {...{ activePeer, pending, changed, onStatus }} />
      <section className="thread-pane">
        {!home && <Link to="/messages" className="back-link">← {t("nav.messages")}</Link>}
        {children}
      </section>
    </div>
  </div>;
}
