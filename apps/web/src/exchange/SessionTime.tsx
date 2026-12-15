import { useMemo, useState } from "react";
import { languageName, type Exchange } from "@exchange/shared";
import { useI18n } from "../i18n";
import { localDate, timesOnDate } from "../lib/exchange";

export function sessionRange(startsAt: number, minutes: number, zone: string, locale: string) {
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone, year: "numeric", month: "short", weekday: "short", day: "numeric",
    hour: "numeric", minute: "2-digit",
  });
  const end = startsAt + minutes * 60_000;
  const zoneClock = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "shortOffset" });
  const offset = (ms: number) => zoneClock.formatToParts(ms).find(part => part.type === "timeZoneName")?.value;
  const from = offset(startsAt);
  const to = offset(end);
  // formatRange can collapse a one-hour session to a single time when
  // clocks go back. Show both offsets whenever a session spans a change.
  const range = from === to
    ? clock.formatRange(startsAt, end)
    : `${clock.format(startsAt)} ${from} – ${clock.format(end)} ${to}`;
  return { range, zoneLabel: zone + (from === to ? " (" + from + ")" : "") };
}

export function ExchangeSummary({ proposal: p, zone }: { proposal: Exchange; zone: string }) {
  const { t, locale } = useI18n();
  const { range, zoneLabel } = sessionRange(p.startsAt, p.minutes, zone, locale);
  return <div className="exchange-summary">
    <strong>{range}</strong>
    <div className="exchange-details">
      <span>{zoneLabel}</span>
      <span>{t(`practice.${p.format}`)}</span>
      <span>{p.frequency === "once" ? t("ex.once") : t(`practice.${p.frequency}`)}</span>
    </div>
    <div className="exchange-split">
      <span>{languageName(p.first, locale)} · {t("practice.minutes", { n: p.firstMinutes })}</span>
      <span>{languageName(p.second, locale)} · {t("practice.minutes", { n: p.minutes - p.firstMinutes })}</span>
    </div>
  </div>;
}

// Reuse the same DST-aware picker for legacy requests and private chat.
export function SessionTime({ zone, value, change, previous, label }: {
  zone: string;
  value: number | null;
  change: (value: number | null) => void;
  previous?: number;
  label?: string;
}) {
  const { t, locale } = useI18n();
  const [day, setDay] = useState(() => localDate(Math.max(previous ?? value ?? 0, Date.now()), zone));
  const options = useMemo(() =>
    timesOnDate(day, zone, Date.now()).filter(ms => ms !== previous), [day, zone, previous]);
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone, hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset",
  });
  return <div className="exchange-time">
    <strong>{label ?? t("ex.yourTime", { zone })}</strong>
    <div className="exchange-fields">
      <label className="field"><span className="lab">{t("ex.date")}</span>
        <input className="input" type="date" value={day} min={localDate(Date.now(), zone)}
          onChange={e => { setDay(e.target.value); change(null); }} />
      </label>
      <label className="field"><span className="lab">{t("practice.from")}</span>
        <span className="sel h38"><select value={value ?? ""}
          onChange={e => change(+e.target.value || null)}>
          <option value="">{t(options.length ? "ex.choose" : "ex.otherDay")}</option>
          {options.map(ms => <option key={ms} value={ms}>{clock.format(ms)}</option>)}
        </select></span>
      </label>
    </div>
  </div>;
}
