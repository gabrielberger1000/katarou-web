import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExchangeReport } from "@exchange/shared";
import ExchangeActivity from "./ExchangeActivity";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ supabase: { rpc } }));

function sample(window: 7 | 30): ExchangeReport {
  return {
    startedAt: "2026-01-01T00:00:00Z", asOf: "2026-12-13T18:00:00Z", window,
    conversations: 6, priorConversations: 4, paid: true,
    days: Array.from({ length: 2 * window }, (_, i) => ({
      day: new Date(Date.UTC(2026, 11, 14 - window * 2 + i)).toISOString().slice(0,10),
      counts: { sent: i < window ? 2 : 3, agreed: 1 },
    })),
    directory: {
      active: 8, mutual: 6, scheduled: 3, overlap: 2,
      pairs: [
        { native: "es", learning: "fr", active: 5, mutual: 3, scheduled: 2, overlap: 1 },
        { native: "fr", learning: "es", active: 3, mutual: 3, scheduled: 1, overlap: 1 },
        { native: "es", learning: "de", active: 1, mutual: 0, scheduled: 0, overlap: 0 },
      ],
    },
  };
}

describe("Exchange activity", () => {
  let view: ReactTestRenderer;
  const mount = async () => { await act(async () => { view = create(<ExchangeActivity />); }); };
  const section = (className: string) => view.root.findByProps({ className });
  const text = () => JSON.stringify(view.toJSON());
  afterEach(() => {
    act(() => view.unmount());
    rpc.mockReset();
  });

  it("plots selected days, compares totals and filters rows without changing the unique member count", async () => {
    rpc.mockResolvedValue({ data: sample(7) });
    await mount();
    expect(rpc).toHaveBeenCalledWith("admin_exchange_report", { p_days: 7 });
    expect(text()).toContain("Credits required");
    expect(text()).toContain("Previous period · 4");
    const groups = section("stats-groups");
    expect(groups.findAllByType("strong")[0]!.children).toEqual(["21"]);
    expect(groups.findAllByType("small")[0]!.children).toEqual(["+7"]);
    const agreements = groups.findAllByType("button").find(b => b.findByType("span").children[0] === "Agreements")!;
    act(() => agreements.props.onClick());
    expect(section("stats-chart").findByType("select").props.value).toBe("agreed");
    act(() => section("stats-bars").findAllByType("button")[0]!.props.onFocus());
    expect(view.root.findByType("output").children).toEqual(["Dec 7 · 1"]);
    act(() => section("stats-controls").findByType("select").props.onChange({ target: { value: "fr" } }));
    expect(view.root.findByType("tbody").findAllByType("tr")).toHaveLength(2);
    act(() => view.root.findByType("input").props.onChange({ target: { checked: true } }));
    expect(view.root.findByType("tbody").findAllByType("tr")).toHaveLength(1);
    expect(section("stats-overview").findAllByType("dd")[0]!.children[0]).toBe("8");
  });

  it("keeps the 30-day report when a stale week arrives later", async () => {
    let resolve!: (r: unknown) => void;
    rpc.mockReturnValueOnce(new Promise(r => { resolve = r; })).mockResolvedValueOnce({ data: sample(30) });
    await mount();
    await act(async () => section("stats-period").findAllByType("button")[1]!.props.onClick());
    expect(rpc).toHaveBeenLastCalledWith("admin_exchange_report", { p_days: 30 });
    await act(async () => resolve({ data: sample(7) }));
    expect(section("stats-bars").findAllByType("button")).toHaveLength(30);
    expect(section("stats-groups").findAllByType("strong")[0]!.children).toEqual(["90"]);
  });

  it("retries a failed load and shows partial coverage, free mode and an empty directory", async () => {
    const data = sample(7);
    data.startedAt = data.asOf;
    data.days.slice(0,-1).forEach(d => { d.counts = null; });
    data.paid = false;
    data.directory = { active: 0, mutual: 0, scheduled: 0, overlap: 0, pairs: [] };
    rpc.mockResolvedValueOnce({ error: new Error("private failure details") }).mockResolvedValueOnce({ data });
    await mount();
    expect(view.root.findByProps({ role: "alert" })).toBeTruthy();
    expect(text()).not.toContain("private failure details");
    await act(async () => view.root.findAllByType("button").find(b => b.children[0] === "Refresh")!.props.onClick());
    expect(text()).toContain("Activity tracking began");
    expect(text()).toContain("Free introductions");
    expect(text()).toContain("No active language pairs");
    expect(section("stats-bars").findAllByProps({ className: "unknown" })).toHaveLength(6);
    expect(section("stats-groups").findAllByType("small")).toHaveLength(0);
    expect(text()).not.toContain("Previous period");
  });
});
