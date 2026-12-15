import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { DirectoryDialog } from "../directory/DirectoryDialog";
import { ExchangeSummary } from "../exchange/SessionTime";
import { useI18n } from "../i18n";
import { fitsInOneMessage } from "../lib/messaging";
import type { StoredMessage } from "../lib/mstore";
import { displayChat, encodeChat, sessionEvent } from "../lib/privateSession";
import { isReportableMessage } from "../lib/report";
import { findNudge } from "../lib/safetyNudge";
import { ReportDialog, type ReportTarget } from "../report/ReportDialog";
import { Icon, SignInPrompt } from "../ui/Editorial";
import { MessageFrame } from "./MessageFrame";
import { PartnerActions, PartnerInfo, PartnerName } from "./Partner";
import { EventTime, SessionPanel } from "./SessionPanel";
import { useThread } from "./useThread";

/** The safety notice, once dismissed, stays dismissed for that conversation on this device. */
const nudgeKey = (uid: string, peerId: string) => `katarou.nudgeDismissed.${uid}.${peerId}`;
function nudgeDismissedFor(uid: string, peerId: string): boolean {
  try {
    return localStorage.getItem(nudgeKey(uid, peerId)) === "1";
  } catch {
    return false;
  }
}
function dismissNudgeFor(uid: string, peerId: string): void {
  try {
    localStorage.setItem(nudgeKey(uid, peerId), "1");
  } catch {
    // storage unavailable: the notice is dismissed for this visit only
  }
}

export function ThreadPage() {
  const { peerId } = useParams<{ peerId: string }>();
  const { session, loading } = useAuth();
  const { t } = useI18n();
  if (loading || !peerId) return <p className="page-loading" role="status">{t("mg.loading")}</p>;
  if (!session) return <SignInPrompt title={t("nav.messages")} description={t("mg.signInPrompt")} />;
  return <Thread key={session.user.id + ":" + peerId} uid={session.user.id} peerId={peerId} />;
}

function Thread({ uid, peerId }: { uid: string; peerId: string }) {
  const { t } = useI18n();
  const { access, failed, retry, messages, changed, allowed, last, busy, send, changeBlock, error, generation } = useThread(uid, peerId);
  const [text, setText] = useState("");
  const [profile, setProfile] = useState(false);
  const [picking, setPicking] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [dismissed, setDismissed] = useState(() => nudgeDismissedFor(uid, peerId));
  const peer = access?.peer;
  const name = peer?.display_name ?? t("mg.partner");
  const body = encodeChat(text.trim());
  const tooLong = !fitsInOneMessage(body);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (body && !tooLong && await send(body)) setText("");
  }
  function report(message: StoredMessage) {
    setPicking(false);
    setReportTarget({ kind: "message", message, name });
  }
  return <MessageFrame key={generation} activePeer={peerId} changed={changed}>
    {failed ? <div className="pane-center" role="alert">
      <p>{t("mg.loadError")}</p><button className="btn-quiet" onClick={retry}>{t("dir.retry")}</button>
    </div> : !access ? <p className="pane-center">{t("mg.loading")}</p> : <>
      <header className="thread-head">
        <PartnerName peer={peer} />
        {peer && <button className="link-inline" onClick={() => setProfile(true)}>{t("mg.view")}</button>}
      </header>
      {profile && peer && <DirectoryDialog title={t("nav.profile")} close={() => setProfile(false)}>
        <div className="directory-confirm"><PartnerInfo peer={peer} /></div>
      </DirectoryDialog>}
      <div className="chat-body">
        {allowed && access.legacy && <details className="agreed" open={access.legacy.startsAt > Date.now()}>
          <summary>{t("ex.agreed")}</summary>
          <ExchangeSummary proposal={access.legacy} zone={access.zone} />
        </details>}
        {picking && <div className="pick-strip">
          <span>{t("rp.pickPrompt")}</span>
          <button type="button" className="link-inline" onClick={() => setPicking(false)}>{t("rp.pickCancel")}</button>
        </div>}
        {access.blocked && !picking ? <p className="blocked-note">{t("mg.blockedBody")}</p>
          : !messages.length ? <div className="pane-center">
            {allowed && <h2>{t("mg.newTitle")}</h2>}
            <p>{t(allowed ? "mg.newBody" : "mg.notContacts")}</p>
          </div>
          : <History {...{ messages, name, picking, report, dismissed }}
            dismiss={() => { dismissNudgeFor(uid, peerId); setDismissed(true); }} />}
        {!access.blocked && !access.accepted && messages.length > 0 && <p className="muted">{t("mg.notContacts")}</p>}
        {error && <p role="alert" className="row-err">{error}</p>}
        {allowed && !picking && <>
          <div className="chat-tools">
            <SessionPanel last={last} busy={busy} send={send} error={error} />
            <small><Icon name="lock" size={14} />{t("mg.encShort")}</small>
          </div>
          <form className="composer" onSubmit={submit}>
            <textarea dir="auto" rows={2} value={text} onChange={e => setText(e.target.value)}
              aria-label={t("mg.messageLabel", { name })} placeholder={t("mg.composer")}
              disabled={busy} aria-invalid={tooLong} />
            <button className="btn-primary" type="submit" disabled={busy || !body || tooLong}
              aria-label={t("mg.send")}><Icon name="send" size={19} />{t("mg.send")}</button>
          </form>
          {tooLong && <p className="row-err" role="alert">{t("mg.tooLong")}</p>}
        </>}
        {!picking && <PartnerActions id={peerId} name={name} disabled={busy} blocked={access.blocked}
          changeBlock={changeBlock} pick={messages.some(isReportableMessage) ? () => setPicking(true) : undefined} />}
      </div>
    </>}
    {reportTarget && <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />}
  </MessageFrame>;
}

function History({ messages, name, picking, report, dismissed, dismiss }: {
  messages: StoredMessage[];
  name: string;
  picking: boolean;
  report: (message: StoredMessage) => void;
  dismissed: boolean;
  dismiss: () => void;
}) {
  const { t, locale } = useI18n();
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current && !picking) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, picking]);
  // Time proposals must not use up the early-message safety window.
  const nudge = dismissed ? null : findNudge(messages, i => !!sessionEvent(messages[i]!));
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", year: "numeric", month: "short", day: "numeric" });
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  return <div className="thread-scroll" ref={log} role="log" aria-label={t("mg.thread", { name })} tabIndex={0}>
    {messages.map((m, i) => {
      const prev = messages[i - 1];
      const stamp = new Date(m.createdAt);
      const event = sessionEvent(m);
      const hidden = m.unreadable || m.frankingValid === false;
      const content = hidden ? t(m.unreadable ? "mg.unreadableBody" : "mg.hiddenBody")
        : event ? <><strong>{t(`plan.event.${event.action}`)}</strong><EventTime event={event} /></>
        : displayChat(m.text);
      const style = "bubble" + (hidden ? " hidden-msg" : "") + (event ? " session-event" : "");
      return <Fragment key={m.localId ?? i}>
        {(!prev || day.format(new Date(prev.createdAt)) !== day.format(stamp)) &&
          <div className="day-sep">{day.format(stamp)}</div>}
        {m.identityChanged && <div className="knotice">{t("mg.keyChanged", { name })}</div>}
        <div className={`msg ${m.direction}`}>
          {picking && isReportableMessage(m) ?
            <button type="button" dir="auto" className={style + " pickable"} onClick={() => report(m)}>{content}</button>
            : <span className={style} dir="auto">{content}</span>}
          <time dateTime={m.createdAt} className="mtime">{time.format(stamp)}</time>
        </div>
        {nudge?.index === i && !picking && <div className="nudge" role="note">
          <span>{t("nudge.body")}{" "}
            <button className="link-inline" onClick={() => report(m)}>{t("nudge.report")}</button>
          </span>
          <button className="nx" aria-label={t("nudge.dismiss")} onClick={dismiss}>✕</button>
        </div>}
      </Fragment>;
    })}
  </div>;
}
