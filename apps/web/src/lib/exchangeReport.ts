import { ExchangeReportSchema, type ActivityMetric, type ExchangeReport } from "@exchange/shared";
import { supabase } from "./supabase";

export type Period = ExchangeReport["window"];
type Days = ExchangeReport["days"];
type Pair = ExchangeReport["directory"]["pairs"][number];
const DAY = 86_400_000;

export async function loadExchangeReport(period: Period) {
  const { data, error } = await supabase.rpc("admin_exchange_report", { p_days: period });
  if (error) throw error;
  const report = ExchangeReportSchema.parse(data);
  if (report.window !== period) throw new Error("Unexpected reporting window");
  return report;
}

export function reportPeriods(r: ExchangeReport) {
  const current = r.days.slice(r.window);
  const prior = r.days.slice(0, r.window);
  // Never compare against an incomplete baseline, even if tracking began
  // halfway through its first date. The current day is labelled as partial.
  const started = Date.parse(r.startedAt);
  return {
    current,
    prior: started <= Date.parse(prior[0]!.day) ? prior : null,
    partial: started > Date.parse(current[0]!.day),
  };
}

export function metricValue(entry: Days[number], metric: ActivityMetric) {
  return entry.counts === null ? null : entry.counts[metric] ?? 0;
}

export function total(days: Days, metric: ActivityMetric): number {
  return days.reduce((sum, d) => sum + (metricValue(d, metric) ?? 0), 0);
}

export function utcDate(value: string, locale: string, includeYear = false) {
  return new Date(value).toLocaleDateString(locale, {
    month: "short", day: "numeric", year: includeYear ? "numeric" : undefined, timeZone: "UTC",
  });
}

export function dateRange(days: Days, locale: string) {
  const start = Date.parse(days[0]!.day);
  return new Intl.DateTimeFormat(locale, {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  }).formatRange(start, start + (days.length - 1) * DAY);
}

// A member can appear in more than one row. The server computes the
// deduplicated headline counts, which must never be derived from row sums.
export function filterPairs(pairs: Pair[], language: string, gaps: boolean) {
  return pairs.filter(p => !language || p.native === language || p.learning === language)
    .filter(p => !gaps || p.active > p.mutual)
    .sort((a, b) => gaps ? (b.active - b.mutual) - (a.active - a.mutual) : b.active - a.active);
}
