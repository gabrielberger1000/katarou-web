import { useEffect, useState } from "react";
import { ACTIVITY_METRICS, languageName, type ActivityMetric, type ExchangeReport } from "@exchange/shared";
import { useI18n } from "../i18n";
import {
  dateRange, filterPairs, loadExchangeReport, metricValue, reportPeriods, total, utcDate, type Period,
} from "../lib/exchangeReport";
import "./exchangeActivity.css";

type Periods = ReturnType<typeof reportPeriods>;
const groups = [
  ["introductions", ["sent", "accepted", "declined", "expired", "withdrawn"]],
  ["exchanges", ["proposed", "countered", "agreed"]],
  ["credits", ["purchases", "purchased", "spent", "reversed"]],
] as const;

function Overview({ report, prior }: { report: ExchangeReport; prior: Periods["prior"] }) {
  const { t, locale } = useI18n();
  const { active, mutual, overlap, scheduled } = report.directory;
  const pct = (n: number) => active ? (n / active).toLocaleString(locale, { style: "percent" }) : "—";
  const tiles = [
    ["active", active, t("stats.listed", { n: report.window })],
    ["mutual", mutual, t("stats.ofActive", { pct: pct(mutual) })],
    ["overlap", overlap, t("stats.withHours", { n: scheduled.toLocaleString(locale) })],
    ["conversations", report.conversations, prior
      ? t("stats.priorCount", { n: report.priorConversations.toLocaleString(locale) })
      : t("stats.bothSent")],
  ] as const;
  return <>
    <dl className="stats-overview">
      {tiles.map(([key, value, detail]) => (
        <div key={key}>
          <dt>{t(`stats.${key}`)}</dt>
          <dd>{value.toLocaleString(locale)}<small>{detail}</small></dd>
        </div>
      ))}
    </dl>
    <p className="stats-note">{t("stats.chatNote")}</p>
  </>;
}

function DailyChart({ current, prior, metric, change }: Periods & {
  metric: ActivityMetric; change: (m: ActivityMetric) => void;
}) {
  const { t, locale } = useI18n();
  const [chosen, setChosen] = useState(current.length - 1);
  const peak = Math.max(1, ...current.map(d => metricValue(d, metric) ?? 0));
  const label = (d: typeof current[number]) => {
    const n = metricValue(d, metric);
    return `${utcDate(d.day, locale)} · ${n === null ? t("stats.noData") : n.toLocaleString(locale)}`;
  };
  return <div className="stats-chart">
    <div className="stats-line">
      <label className="stats-picker">
        <span className="sel h38">
          <select aria-label={t("stats.daily")} value={metric}
            onChange={e => change(e.target.value as ActivityMetric)}>
            {ACTIVITY_METRICS.map(m => <option key={m} value={m}>{t(`stats.${m}`)}</option>)}
          </select>
        </span>
      </label>
      <output aria-live="polite">{label(current[chosen]!)}</output>
    </div>
    <div className="stats-bars" role="group" aria-label={t("stats.daily")}>
      {current.map((d, i) => {
        const count = metricValue(d, metric);
        return <button type="button" key={d.day} aria-label={label(d)} aria-pressed={chosen === i}
          className={count === null ? "unknown" : undefined}
          onMouseEnter={() => setChosen(i)} onFocus={() => setChosen(i)} onClick={() => setChosen(i)}>
          <span style={{ height: count === null ? "100%" : count ? `${100 * count / peak}%` : 2 }} />
        </button>;
      })}
    </div>
    <div className="stats-axis">
      {current.map((d,i) => <span key={d.day}>
        {(current.length === 7 || !i || i === current.length - 1) && utcDate(d.day, locale)}
      </span>)}
    </div>
    <p className="stats-note">{prior
      ? t("stats.compare", { dates: dateRange(prior, locale) })
      : t("stats.noPrior")}</p>
  </div>;
}

function ActivityTotals({ periods, paid }: { periods: Periods; paid: boolean }) {
  const { t, locale } = useI18n();
  const [metric, setMetric] = useState<ActivityMetric>("sent");
  const { current, prior } = periods;
  return <section className="adm-card stats-events">
    <div className="stats-line">
      <h3>{t("stats.daily")}</h3>
      <span className="stats-mode">{t(paid ? "stats.paid" : "stats.free")}</span>
    </div>
    <DailyChart {...periods} metric={metric} change={setMetric} />
    <div className="stats-groups">
      {groups.map(([name, metrics]) => <div key={name}>
        <h4>{t(`stats.${name}`)}</h4>
        {metrics.map(m => {
          const n = total(current, m);
          const before = prior ? total(prior, m) : null;
          return <button type="button" key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>
            <span>{t(`stats.${m}`)}</span>
            <strong>{n.toLocaleString(locale)}</strong>
            {before !== null && <small title={t("stats.priorCount", { n: before.toLocaleString(locale) })}>
              {(n - before).toLocaleString(locale, { signDisplay: "exceptZero" })}
            </small>}
          </button>;
        })}
      </div>)}
    </div>
    <p className="stats-note">{t("stats.eventsNote")}</p>
  </section>;
}

function LanguagePairs({ directory }: { directory: ExchangeReport["directory"] }) {
  const { t, locale } = useI18n();
  const [language, setLanguage] = useState("");
  const [gaps, setGaps] = useState(false);
  const [limit, setLimit] = useState(10);
  const name = (code: string) => languageName(code, locale);
  const codes = [...new Set(directory.pairs.flatMap(p => [p.native, p.learning]))]
    .sort((a,b) => name(a).localeCompare(name(b),locale));
  const rows = filterPairs(directory.pairs, language, gaps);
  return <section className="adm-card stats-pairs">
    <div className="stats-line">
      <h3>{t("stats.pairs")}</h3>
      <div className="stats-controls">
        <label><input type="checkbox" checked={gaps}
          onChange={e => { setGaps(e.target.checked); setLimit(10); }} />{t("stats.gaps")}</label>
        <span className="sel h38">
          <select aria-label={t("stats.language")} value={language}
            onChange={e => { setLanguage(e.target.value); setLimit(10); }}>
            <option value="">{t("stats.all")}</option>
            {codes.map(c => <option key={c} value={c}>{name(c)}</option>)}
          </select>
        </span>
      </div>
    </div>
    <p className="stats-note">{t("stats.pairsNote")}</p>
    {rows.length ? <>
      <table>
        <thead><tr>
          <th scope="col">{t("stats.direction")}</th>
          <th scope="col">{t("stats.members")}</th>
          <th scope="col">{t("stats.matched")}</th>
          <th scope="col">{t("stats.scheduled")}</th>
          <th scope="col">{t("stats.compatible")}</th>
        </tr></thead>
        <tbody>{rows.slice(0,limit).map(p => <tr key={p.native + p.learning}>
          <th scope="row"><span>{name(p.native)}</span> → <span>{name(p.learning)}</span></th>
          <td>{p.active.toLocaleString(locale)}</td>
          <td><span className="stats-ratio">{p.mutual.toLocaleString(locale)}
            <span aria-hidden="true"><i style={{width: `${100*p.mutual/p.active}%`}} /></span>
          </span></td>
          <td>{p.scheduled.toLocaleString(locale)}</td>
          <td>{p.overlap.toLocaleString(locale)}</td>
        </tr>)}</tbody>
      </table>
      {limit < rows.length && <button className="adm-link" onClick={() => setLimit(limit + 10)}>
        {t("stats.more", { n: rows.length - limit })}
      </button>}
    </> : <p className="stats-empty">{t(gaps ? "stats.noGaps" : "stats.noPairs")}</p>}
  </section>;
}

export default function ExchangeActivity() {
  const { t, locale } = useI18n();
  const [period, setPeriod] = useState<Period>(7);
  const [reload, setReload] = useState(0);
  const [report, setReport] = useState<ExchangeReport | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    setReport(null);
    loadExchangeReport(period).then(data => {
      if (live) setReport(data);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [period, reload]);
  const data = report?.window === period ? report : null;
  const periods = data && reportPeriods(data);
  return <section className="stats" aria-label={t("stats.tab")}>
    <div className="stats-line stats-heading">
      <div className="stats-period">
        {([7, 30] as const).map(n => <button type="button" key={n}
          aria-pressed={period === n} onClick={() => setPeriod(n)}>{t("stats.days", { n })}</button>)}
      </div>
      {periods && <span>{dateRange(periods.current, locale)} · {t("stats.utc")}</span>}
      <button type="button" className="btn-quiet sm" disabled={!data && !failed}
        onClick={() => setReload(n => n + 1)}>{t("adm.refresh")}</button>
    </div>
    {failed ? <p className="err-banner" role="alert">{t("adm.loadFailed")}</p> :
      !data || !periods ? <p role="status">{t("adm.loading")}</p> : <>
        {periods.partial && <p className="stats-coverage">{t("stats.since", {
          date: new Date(data.startedAt).toLocaleString(locale, {
            dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
          }),
        })}</p>}
        <Overview report={data} prior={periods.prior} />
        <ActivityTotals periods={periods} paid={data.paid} />
        <LanguagePairs directory={data.directory} />
      </>}
  </section>;
}
