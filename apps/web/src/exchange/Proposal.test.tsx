import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProposalReply } from "./ProposalReply";
import { ExchangeSummary } from "./SessionTime";

const start = Date.parse("2027-01-04T15:00:00Z");
const proposal = { startsAt:start, first:"es", second:"fr", minutes:60, firstMinutes:30,
  frequency:"weekly" as const, format:"voice" as const };

let view: ReactTestRenderer;
const text = () => JSON.stringify(view.toJSON());
const button = (label: string) => view.root.findAllByType("button").find(b => b.children[0] === label)!;
const click = (label: string) => act(() => { button(label).props.onClick(); });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(start - 3600000); });
afterEach(() => { act(() => view.unmount()); vi.useRealTimers(); });

describe("proposal controls", () => {
  it("shows the recipient’s local time and only sends the changed instant on a counter", () => {
    const respond = vi.fn();
    act(() => { view = create(<ProposalReply proposal={proposal} zone="America/Lima" busy={false} respond={respond} />); });
    expect(text()).toContain("America/Lima");
    expect(text()).toContain("10:00");
    click("Suggest another time");
    expect(button("Send new time").props.disabled).toBe(true);
    const select = view.root.findByType("select");
    expect(select.findAllByType("option").map(o => o.props.value)).not.toContain(start);
    act(() => select.props.onChange({ target:{ value:String(start+900000) } }));
    click("Send new time");
    expect(respond).toHaveBeenCalledWith("counter", start+900000);
    expect(text()).not.toMatch(/credit/);
  });
  it("keeps countering and declining available if the proposed time has passed", () => {
    const respond = vi.fn();
    vi.setSystemTime(start + 1);
    act(() => { view = create(<ProposalReply proposal={proposal} zone="UTC" busy={false} respond={respond} />); });
    expect(button("Accept exchange").props.disabled).toBe(true);
    expect(button("Suggest another time").props.disabled).toBe(false);
    click("Decline");
    expect(respond).toHaveBeenCalledWith("decline");
  });
  it("shows both offsets for a session spanning a repeated hour", () => {
    const fold = { ...proposal, startsAt: Date.parse("2027-11-07T05:30:00Z") };
    act(() => { view = create(<ExchangeSummary proposal={fold} zone="America/New_York" />); });
    expect(text()).toContain("GMT-4");
    expect(text()).toContain("GMT-5");
  });
});
