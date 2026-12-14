import { useMemo, useState } from "react";
import { languageName, type Exchange } from "@exchange/shared";
import { useI18n } from "../i18n";
import { localDate, timesOnDate } from "../lib/exchange";

export function ExchangeSummary({ proposal: p, zone }: { proposal: Exchange; zone: string }) {
  const { t, locale } = useI18n();
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone, year: "numeric", month: "short", weekday: "short", day: "numeric",
    hour: "numeric", minute: "2-digit",
  });
  const end = p.startsAt + p.minutes * 60_000;
  const zoneClock = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "shortOffset" });
  const offset = (ms: number) => zoneClock.formatToParts(ms).find(part => part.type === "timeZoneName")?.value;
  const from = offset(p.startsAt);
  const to = offset(end);
  // formatRange can collapse a one-hour session to a single time when
  // clocks go back. Show both offsets whenever a session spans a change.
  const range = from === to
    ? clock.formatRange(p.startsAt, end)
    : `${clock.format(p.startsAt)} ${from} – ${clock.format(end)} ${to}`;
  return <div className="exchange-summary">
    <strong>{range}</strong>
    <div className="exchange-details">
      <span>{zone}{from === to && ` (${from})`}</span>
      <span>{t(`practice.${p.format}`)}</span>
      <span>{p.frequency === "once" ? t("ex.once") : t(`practice.${p.frequency}`)}</span>
    </div>
    <div className="exchange-split">
      <span>{languageName(p.first, locale)} · {t("practice.minutes", { n: p.firstMinutes })}</span>
      <span>{languageName(p.second, locale)} · {t("practice.minutes", { n: p.minutes - p.firstMinutes })}</span>
    </div>
  </div>;
}

/** Shared instants already account for both zones. A custom time can also
 * be suggested, including when neither member has listed weekly hours. */
export function SessionTime({ zone, starts, value, change, previous }: {
  zone: string;
  starts?: number[];
  value: number | null;
  change: (value: number | null) => void;
  previous?: number;
}) {
  const { t, locale } = useI18n();
  const [custom, setCustom] = useState(!value || !starts?.includes(value));
  const [day, setDay] = useState(() => localDate(Math.max(previous ?? value ?? 0, Date.now()), zone));
  const options = useMemo(() =>
    timesOnDate(day, zone, Date.now()).filter(ms => ms !== previous), [day, zone, previous]);
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: zone, weekday: "short", month: "short", day: "numeric", hour: "numeric",
    minute: "2-digit", timeZoneName: "short",
  });
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: zone, hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset",
  });
  return <div className="exchange-time">
    <strong>{t("ex.yourTime", { zone })}</strong>
    {!!starts?.length && <label className="field">
      <span className="lab">{t("ex.shared")}</span>
      <span className="sel h38">
        <select value={custom ? "" : value ?? ""} onChange={e => {
          if (!e.target.value && value) setDay(localDate(value, zone));
          setCustom(!e.target.value);
          change(+e.target.value || null);
        }}>
          {starts.map(ms => <option key={ms} value={ms}>{date.format(ms)}</option>)}
          <option value="">{t("ex.custom")}</option>
        </select>
      </span>
    </label>}
    {(custom || !starts?.length) && <div className="exchange-fields">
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
    </div>}
  </div>;
}
