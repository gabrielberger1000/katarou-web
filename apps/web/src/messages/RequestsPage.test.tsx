import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactRequest } from "../lib/contacts";
import { MESSAGES } from "../i18n";
import { RequestsPage } from "./RequestsPage";

const api = vi.hoisted(() => ({
  listContactRequests: vi.fn(),
  listBlocks: async () => new Set<string>(), blockUser: vi.fn(),
  respondContactRequest: vi.fn(),
  withdrawContactRequest: vi.fn(),
  respondExchange: vi.fn(),
  fetchProfiles: async () => new Map(),
}));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ session: { user: { id: "me" } } }) }));
vi.mock("../lib/contacts", () => api);
vi.mock("../credits/Credits", () => ({ RequestCreditHeader: () => null }));
vi.mock("./ConversationsPane", () => ({ ConversationsPane: () => null }));

const request: ContactRequest = {
  id: "request", from_user: "other", to_user: "me", status: "pending",
  created_at: new Date().toISOString(), proposal: null, proposal_revision: 0,
};
const proposal: ContactRequest = {
  ...request, proposal_revision: 1,
  proposal: {
    first: "es", second: "fr", startsAt: Date.now() + 86400000,
    minutes: 30, firstMinutes: 15, format: "voice", frequency: "once",
  },
};

let view: ReactTestRenderer;
async function mount(row: ContactRequest) {
  api.listContactRequests.mockResolvedValue([row]);
  await act(async () => {
    view = create(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <RequestsPage />
    </MemoryRouter>);
  });
}
const button = (label: string) => view.root.findAllByType("button").find(b => b.children.includes(label))!;
beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => { act(() => view.unmount()); });

describe("request actions", () => {
  it("can block or report a sender before accepting without replying or spending", async () => {
    await mount(request);
    expect(button("Report profile")).toBeDefined();
    await act(async () => button("Block").props.onClick());
    expect(api.blockUser).not.toHaveBeenCalled();
    api.listContactRequests.mockResolvedValue([]);
    await act(async () => view.root.findByProps({ className: "btn-danger" }).props.onClick());
    expect(api.blockUser).toHaveBeenCalledWith("other");
    expect(api.respondContactRequest).not.toHaveBeenCalled();
    expect(api.respondExchange).not.toHaveBeenCalled();
    expect(button("Accept")).toBeUndefined();
  });
  it.each(["Accept", "Decline", "Cancel", "Withdraw request", "Accept exchange"])(
    "sends just one write for two quick clicks on %s and unlocks after a failure", async label => {
      const withdrawing = label === "Cancel" || label === "Withdraw request";
      const exchange = label === "Withdraw request" || label === "Accept exchange";
      const row = exchange ? proposal : request;
      await mount(withdrawing ? { ...row, from_user: "me", to_user: "other" } : row);
      const write = withdrawing ? api.withdrawContactRequest :
        exchange ? api.respondExchange : api.respondContactRequest;
      let reject!: (error: Error) => void;
      write.mockReturnValueOnce(new Promise<void>((_, fail) => { reject = fail; }));
      // Dispatch both events before the disabled state has rendered.
      const click = button(label).props.onClick;
      act(() => { click(); click(); });
      expect(write).toHaveBeenCalledTimes(1);
      expect(button(label).props.disabled).toBe(true);
      if (label === "Accept") expect(button("Decline").props.disabled).toBe(true);
      await act(async () => { reject(new Error("offline")); });
      expect(button(label).props.disabled).toBe(false);
      expect(view.root.findByProps({ role: "alert" })).toBeTruthy();
    },
  );

  it.each([
    ["profile_not_approved", "ct.err.acceptNotApproved"],
    ["account_hidden", "ct.err.acceptHidden"],
  ] as const)("explains the caller's %s on both kinds of acceptance", async (code, key) => {
    for (const row of [request, proposal]) {
      if (row === proposal) act(() => view.unmount());
      await mount(row);
      const write = row.proposal ? api.respondExchange : api.respondContactRequest;
      write.mockRejectedValueOnce(new Error(code));
      await act(async () => { button(row.proposal ? "Accept exchange" : "Accept").props.onClick(); });
      const alert = view.root.findByProps({ role: "alert" });
      expect(alert.children).toContain(MESSAGES.en[key]);
      expect(alert.findByType("a").props.href).toBe("/me");
      expect(alert.findAllByType("button")).toHaveLength(0);
    }
  });

  it("keeps the peer's reason private and offers a refresh on stale exchanges", async () => {
    await mount(proposal);
    api.respondExchange.mockRejectedValueOnce(new Error("request_unavailable"));
    await act(async () => { button("Accept exchange").props.onClick(); });
    const alert = view.root.findByProps({ role: "alert" });
    expect(alert.children).toContain(MESSAGES.en["ex.stale"]);
    expect(alert.findAllByType("a")).toHaveLength(0);
    expect(button("Reload requests")).toBeTruthy();
  });

  it("links to the caller's profile when a time change requires approval", async () => {
    await mount(proposal);
    api.respondExchange.mockRejectedValueOnce(new Error("profile_not_approved"));
    act(() => button("Suggest another time").props.onClick());
    const select = view.root.findByType("select");
    const value = select.findAllByType("option")[1]!.props.value;
    act(() => select.props.onChange({ target: { value } }));
    await act(async () => { button("Send new time").props.onClick(); });
    expect(api.respondExchange).toHaveBeenCalledWith(proposal, "counter", value);
    const alert = view.root.findByProps({ role: "alert" });
    expect(alert.children).toContain(MESSAGES.en["ct.err.acceptNotApproved"]);
    expect(alert.findByType("a").props.href).toBe("/me");
    expect(view.root.findByProps({ className: "proposal-editor" }).props.disabled).toBe(false);
  });
});
