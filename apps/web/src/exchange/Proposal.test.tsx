import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rankPartners } from "../lib/search";
import { ProposalEditor } from "./ProposalEditor";
import { ProposalReply } from "./ProposalReply";
import { ExchangeSummary } from "./SessionTime";

const start = Date.parse("2027-01-04T15:00:00Z");
const viewer = {
  id: "v", timezone: "Europe/London", native_langs: ["fr"],
  learning_langs: [{code:"es",level:"A2" as const}],
};
const ranked = rankPartners([{
  id: "p", handle: "sol", display_name: "Sol", native_langs: ["es"],
  learning_langs: [{ code:"fr",level:"B1" }], timezone:"America/Lima", country:null, bio:null, updated_at:"",
}],viewer)[0]!;
ranked.windows = [{start, end:start + 5400000}];
const proposal = { startsAt:start, first:"es", second:"fr", minutes:60, firstMinutes:30,
  frequency:"weekly" as const, format:"voice" as const };

let view: ReactTestRenderer;
const text = () => JSON.stringify(view.toJSON());
const button = (label: string) => view.root.findAllByType("button").find(b => b.children[0] === label)!;
const click = (label: string) => act(() => { button(label).props.onClick(); });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(start - 3600000); });
afterEach(() => { act(() => view.unmount()); vi.useRealTimers(); });

describe("proposal controls", () => {
  it("previews the exact split, format and time before sending a paid introduction", () => {
    const send = vi.fn();
    act(() => { view = create(<ProposalEditor ranked={ranked} viewer={viewer} paid busy={false}
      close={vi.fn()} onSend={send} />); });
    expect(text()).toContain("1 credit");
    expect(text()).toContain("Spanish");
    expect(text()).toContain("French");
    expect(send).not.toHaveBeenCalled();
    click("Send proposal");
    expect(send).toHaveBeenCalledWith(proposal);
  });
  it("keeps a plain request available and hides billing when free", () => {
    const send = vi.fn();
    act(() => { view = create(<ProposalEditor ranked={ranked} viewer={viewer} paid={false} busy={false}
      close={vi.fn()} onSend={send} />); });
    click("Arrange in chat");
    expect(text()).not.toMatch(/credit|Shared start times/);
    click("Request contact");
    expect(send).toHaveBeenCalledWith(undefined);
  });
  it("requires a time when there are no shared windows", () => {
    act(() => { view = create(<ProposalEditor ranked={{...ranked, windows:null}} viewer={viewer}
      paid={false} busy={false} close={vi.fn()} onSend={vi.fn()} />); });
    expect(button("Send proposal").props.disabled).toBe(true);
    expect(text()).toContain("Choose a time");
  });
  it("preserves a custom time when the session length changes", () => {
    const send = vi.fn();
    act(() => { view = create(<ProposalEditor ranked={ranked} viewer={viewer} paid={false} busy={false}
      close={vi.fn()} onSend={send} />); });
    const select = (i: number, value: number | string) =>
      act(() => { view.root.findAllByType("select")[i]!.props.onChange({ target: { value: String(value) } }); });
    select(4, "");
    const custom = start + 3 * 3600000;
    select(5, custom);
    select(0, 30);
    expect(view.root.findAllByType("select")[5]!.props.value).toBe(custom);
    click("Send proposal");
    expect(send).toHaveBeenCalledWith({ ...proposal, minutes: 30, firstMinutes: 15, startsAt: custom });
  });
  it("requires a new choice if the original time no longer fits the shared window", () => {
    act(() => { view = create(<ProposalEditor ranked={ranked} viewer={viewer} paid={false} busy={false}
      close={vi.fn()} onSend={vi.fn()} />); });
    const select = (i: number, value: number) =>
      act(() => { view.root.findAllByType("select")[i]!.props.onChange({ target: { value: String(value) } }); });
    select(4, start + 900000);
    select(0, 30);
    expect(view.root.findAllByType("select")[4]!.props.value).toBe(start + 900000);
    select(0, 90);
    expect(button("Send proposal").props.disabled).toBe(true);
    expect(text()).toContain("Choose a time");
  });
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
