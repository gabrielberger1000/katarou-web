import { useEffect, useState } from "react";
import { SESSION_LENGTHS, type SessionEvent } from "@exchange/shared";
import { DirectoryDialog } from "../directory/DirectoryDialog";
import { SessionTime, sessionRange } from "../exchange/SessionTime";
import { useI18n } from "../i18n";
import { localZone } from "../lib/exchange";
import { activeSession, canSendSession, nextRevision, sessionCalendar, type PrivateSession } from "../lib/privateSession";
import { Icon } from "../ui/Editorial";

interface Props {
  last: PrivateSession | null;
  busy: boolean;
  send: (event: SessionEvent) => Promise<boolean>;
  error: string | null;
}

export function EventTime({ event }: { event: SessionEvent }) {
  const { locale } = useI18n();
  const { range, zoneLabel } = sessionRange(event.startsAt, event.minutes, localZone(), locale);
  return <time dateTime={new Date(event.startsAt).toISOString()}>{range} · {zoneLabel}</time>;
}

function download(plan: PrivateSession) {
  const calendar = sessionCalendar(plan, Date.now());
  if (!calendar) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
  a.download = "katarou.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function SessionPanel(props: Props) {
  const { last } = props;
  const [clock, tick] = useState(0);
  const active = activeSession(last, Date.now());
  useEffect(() => {
    if (!active) return;
    const end = active.offer.startsAt + (active.state === "confirmed" ? active.offer.minutes * 60_000 : 0);
    const timer = setTimeout(() => tick(n => n + 1), Math.max(1, Math.min(end - Date.now(), 60_000)));
    return () => clearTimeout(timer);
  }, [active, clock]);
  // Discard a stale form when a partner replies, counters or withdraws.
  return <Controls key={active ? active.offer.id + active.state : "new"} {...props} active={active} />;
}

function Controls({ last, active, busy, send, error }: Props & { active: PrivateSession | null }) {
  const { t } = useI18n();
  const [dialog, setDialog] = useState<"edit" | "cancel" | null>(null);
  const [startsAt, setStart] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<SessionEvent["minutes"]>(30);
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirmed = active?.state === "confirmed";
  const title = t(confirmed ? "plan.reschedule" : active ? "plan.change" : "plan.suggest");
  const zone = localZone();
  function close() { if (!busy) setDialog(null); }
  function edit() {
    setStart(active?.offer.startsAt ?? null);
    setMinutes(active?.offer.minutes ?? 30);
    setInvalid(false);
    setFailed(false);
    setDialog("edit");
  }
  async function submit(event: SessionEvent) {
    if (busy) return;
    if (!canSendSession(event, last, Date.now())) { setInvalid(true); return; }
    setInvalid(false);
    setFailed(false);
    if (await send(event)) setDialog(null);
    else setFailed(true);
  }
  const reply = (action: SessionEvent["action"]) => {
    if (active) void submit({ ...active.offer, action });
  };
  const change = <button className="link-inline" disabled={busy} onClick={edit}>
    <Icon name="calendar" size={17} />{title}
  </button>;
  const failure = failed && error && <p role="alert" className="row-err">{error}</p>;
  return <>
    {active ? <section className="private-plan" aria-live="polite">
      <strong>{t(confirmed ? "plan.agreed" : active.mine ? "plan.mine" : "plan.theirs")}
        {" · "}{t("practice.minutes", { n: active.offer.minutes })}</strong>
      <EventTime event={active.offer} />
      <div className="directory-actions">
        {confirmed ? <button className="btn-quiet sm" onClick={() => download(active)}>{t("plan.calendar")}</button>
          : !active.mine && <button className="btn-primary sm" disabled={busy} onClick={() => reply("accept")}>{t("plan.accept")}</button>}
        {change}
        {confirmed
          ? <button className="link-inline" disabled={busy} onClick={() => { setFailed(false); setDialog("cancel"); }}>{t("plan.cancel")}</button>
          : <button className="link-inline" disabled={busy} onClick={() => reply(active.mine ? "withdraw" : "decline")}>
            {t(active.mine ? "plan.withdraw" : "plan.decline")}
          </button>}
      </div>
      {confirmed && <small>{t("plan.exportNote")}</small>}
    </section> : change}
    {dialog === "edit" && <DirectoryDialog title={title} close={close}>
      <form className="directory-filters plan-form" onSubmit={e => {
        e.preventDefault();
        if (!startsAt) { setInvalid(true); return; }
        void submit({ action: "suggest", id: crypto.randomUUID(), startsAt, minutes,
          revision: nextRevision(last, Date.now()) });
      }}>
        <p>{t("plan.info")}</p>
        <SessionTime zone={zone} value={startsAt} change={setStart} label={t("plan.local", { zone })} />
        <label className="field"><span className="lab">{t("plan.duration")}</span>
          <select name="minutes" value={minutes} onChange={e => setMinutes(Number(e.target.value) as SessionEvent["minutes"])}>
            {SESSION_LENGTHS.map(n => <option key={n} value={n}>{t("practice.minutes", { n })}</option>)}
          </select>
        </label>
        {confirmed && <label className="filter-check"><input type="checkbox" required />{t("plan.replace")}</label>}
        {invalid && <p role="alert" className="row-err">{t("plan.invalid")}</p>}
        {failure}
        <button disabled={busy || !startsAt} type="submit" className="btn-primary">{t("plan.send")}</button>
      </form>
    </DirectoryDialog>}
    {dialog === "cancel" && active && <DirectoryDialog title={t("plan.cancelTitle")} close={close}>
      <div className="directory-confirm">
        <EventTime event={active.offer} />
        <p>{t("plan.cancelBody")}</p>
        {failure}
        <div className="directory-actions">
          <button className="btn-danger" disabled={busy} onClick={() => reply("cancel")}>{t("plan.cancel")}</button>
          <button className="link-inline" disabled={busy} onClick={close}>{t("plan.keep")}</button>
        </div>
      </div>
    </DirectoryDialog>}
  </>;
}
