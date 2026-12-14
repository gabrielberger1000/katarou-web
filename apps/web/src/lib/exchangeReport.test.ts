import { describe, expect, it, vi } from "vitest";
import type { ExchangeReport } from "@exchange/shared";
import { filterPairs, loadExchangeReport, metricValue, reportPeriods, total, utcDate } from "./exchangeReport";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("./supabase", () => ({ supabase: { rpc } }));

function report(startedAt: string): ExchangeReport {
  const days = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 11, i + 1)).toISOString().slice(0, 10);
    return { day, counts: day < startedAt.slice(0,10) ? null : i % 2 ? { sent: 2 } : {} };
  });
  return {
    startedAt, asOf: "2026-12-14T14:00:00+00:00", window: 7, days, paid: false,
    conversations: 0, priorConversations: 0,
    directory: { active: 0, mutual: 0, scheduled: 0, overlap: 0, pairs: [] },
  };
}

describe("admin report data", () => {
  it("rejects extra identifiers, incomplete days and a response for another period", async () => {
    const data = report("2026-12-01T00:00:00Z");
    rpc.mockResolvedValueOnce({ data: { ...data, directory: { ...data.directory, user_id: "private" } } })
      .mockResolvedValueOnce({ data: { ...data, days: data.days.slice(1) } })
      .mockResolvedValueOnce({ data });
    await expect(loadExchangeReport(7)).rejects.toThrow();
    await expect(loadExchangeReport(7)).rejects.toThrow();
    await expect(loadExchangeReport(30)).rejects.toThrow("Unexpected reporting window");
  });

  it("distinguishes missing history from zero events and totals recorded dates only", () => {
    const { current, partial, prior } = reportPeriods(report("2026-12-11T00:30:00Z"));
    expect(partial).toBe(true);
    expect(prior).toBeNull();
    expect(metricValue(current[2]!, "sent")).toBeNull();
    expect(metricValue(current[3]!, "sent")).toBe(0);
    expect(total(current, "sent")).toBe(4);
    expect(total(current, "agreed")).toBe(0);
  });

  it("compares only a fully tracked baseline, using midnight UTC even in other locales", () => {
    expect(reportPeriods(report("2026-12-01T00:00:01Z")).prior).toBeNull();
    const periods = reportPeriods(report("2026-12-01T00:00:00Z"));
    expect(periods.prior).toHaveLength(7);
    expect(periods.partial).toBe(false);
    expect(total(periods.prior!, "sent")).toBe(6);
    expect(total(periods.current, "sent")).toBe(8);
    expect(utcDate("2026-12-31T16:30:00-08:00", "en", true)).toBe("Jan 1, 2027");
  });

  it("matches either side of a language direction and sorts gaps by unmatched members", () => {
    const pair = (native: string, learning: string, active: number, mutual: number) =>
      ({ native, learning, active, mutual, scheduled: 0, overlap: 0 });
    const rows = [pair("es", "fr", 20, 19), pair("fr", "es", 8, 4), pair("en", "fr", 3, 3), pair("de", "it", 9, 0)];
    expect(filterPairs(rows, "fr", false)).toEqual(rows.slice(0,3));
    expect(filterPairs(rows, "fr", true)).toEqual([rows[1], rows[0]]);
    expect(filterPairs(rows, "", true)).toEqual([rows[3], rows[1], rows[0]]);
  });
});
