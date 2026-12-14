import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DirectoryPage } from "./DirectoryPage";

const state = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
  load: vi.fn(),
  requests: vi.fn(async (): Promise<unknown[]> => []),
  send: vi.fn(),
  credit: vi.fn(),
  profile: null as unknown,
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ session: state.session, loading: false }) }));
vi.mock("../lib/snapshot", () => ({ loadSnapshot: state.load }));
vi.mock("../lib/activity", () => ({ touchLastActive: vi.fn() }));
vi.mock("../lib/contacts", () => ({
  listContactRequests: state.requests, listBlocks: async () => new Set(), sendContactRequest: state.send,
}));
vi.mock("../lib/credits", () => ({ loadCreditStatus: state.credit, loadPackBlocker: async () => null }));
vi.mock("../lib/supabase", () => ({
  supabase: { from: (table: string) => ({ select: () => ({ eq: () => ({
    maybeSingle: async () => ({ data: table === "profiles" ? state.profile : null }),
  }) }) }) },
}));

function snapshot(tier: string) {
  return { manifest: { tier, count: 1, generated_at: new Date().toISOString(), profiles: [{
    id: "other", handle: tier, display_name: tier, bio: tier + " bio", native_langs: [] as string[], learning_langs: [],
  }] } };
}

describe("directory sign-out", () => {
  it("shows completed deletion even if browser sign-out failed", async () => {
    state.session = { user: { id: "deleted" } };
    state.load.mockClear();
    let view!: ReactTestRenderer;
    await act(async () => {
      view = create(
        <MemoryRouter initialEntries={[{ pathname: "/", state: { accountDeleted: true, cleanupPending: true } }]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <DirectoryPage />
        </MemoryRouter>,
      );
    });
    const text = JSON.stringify(view.toJSON());
    expect(text).toContain("Your account was deleted");
    expect(text).toContain("clear this site's data");
    expect(state.load).not.toHaveBeenCalled();
    act(() => view.unmount());
  });

  it.each(["members first", "public first", "offline", "wrong tier"])("%s", async (order) => {
    let members!: (r: unknown) => void;
    let guests!: (r: unknown) => void;
    let offline!: (e: Error) => void;
    const privateLoad = new Promise(resolve => { members = resolve; });
    const publicLoad = new Promise((resolve, reject) => { guests = resolve; offline = reject; });
    state.load.mockImplementation((tier: string) => tier === "members" ? privateLoad : publicLoad);
    state.session = { user: { id: "me" } };
    const page = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DirectoryPage />
    </MemoryRouter>;
    let view!: ReactTestRenderer;
    await act(async () => { view = create(page()); });
    const content = () => JSON.stringify(view.toJSON());
    if (order !== "public first") {
      await act(async () => { members(snapshot("members")); });
      expect(content()).toContain("members bio");
    }
    state.session = null;
    await act(async () => { view.update(page()); });
    expect(content()).not.toContain("members bio");
    await act(async () => {
      if (order === "offline") offline(new Error("offline"));
      else guests(snapshot(order === "wrong tier" ? "members" : "public"));
    });
    await act(async () => { members(snapshot("members")); });
    expect(content()).not.toContain("members bio");
    if (order.endsWith("first")) expect(content()).toContain("public bio");
    act(() => view.unmount());
  });
});

describe("introductions from a directory card", () => {
  function exchangeListing() {
    const listing = snapshot("members");
    listing.manifest.profiles[0]!.native_langs = ["fr"];
    return listing;
  }

  async function mount(listing = snapshot("members")) {
    state.session = { user: { id: "me" } };
    state.profile = { id: "me", native_langs: ["es"], learning_langs: [{ code: "fr", level: "B1" }] };
    state.load.mockResolvedValue(listing);
    state.send.mockClear();
    let view!: ReactTestRenderer;
    await act(async () => {
      view = create(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DirectoryPage />
      </MemoryRouter>);
    });
    const button = () => view.root.findAllByType("button")
      .find(b => b.children[0] === "Request contact" || b.children[0] === "Request · 1 credit");
    return { view, button, text: () => JSON.stringify(view.toJSON()), close: () => act(() => view.unmount()) };
  }

  it("shows price and balance before sending and refreshes after success", async () => {
    state.credit.mockResolvedValueOnce({ required: true, balance: 3 }).mockResolvedValue({ required: true, balance: 2 });
    const page = await mount();
    expect(page.text()).toContain("3 requests left");
    expect(page.text()).toContain("Request · 1 credit");
    await act(async () => page.button()!.props.onClick());
    expect(state.send).toHaveBeenCalledWith("other", true);
    expect(page.text()).toContain("2 requests left");
    expect(page.button()).toBeUndefined();
    page.close();
  });
  it("keeps free introductions free of credit prompts", async () => {
    state.credit.mockResolvedValue({ required: false, balance: 14 });
    const page = await mount();
    expect(page.text()).not.toMatch(/credit|requests left|\$5/i);
    await act(async () => page.button()!.props.onClick());
    expect(state.send).toHaveBeenCalledWith("other", false);
    page.close();
  });
  it("does not offer to pay twice after a decline", async () => {
    state.requests.mockResolvedValueOnce([{ status: "declined", from_user: "me", to_user: "other" }]);
    state.credit.mockResolvedValue({ required: true, balance: 2 });
    const page = await mount();
    expect(page.text()).toContain("Already requested");
    expect(page.button()).toBeUndefined();
    page.close();
  });
  it.each(["me", "other"])("closes a declined counter for both members (original sender %s)", async sender => {
    state.requests.mockResolvedValueOnce([{
      status: "declined", from_user: sender, to_user: sender === "me" ? "other" : "me",
      proposal: { startsAt: Date.now() }, proposal_revision: 2,
    }]);
    state.credit.mockResolvedValue({ required: true, balance: 2 });
    const page = await mount(exchangeListing());
    expect(page.text()).toContain("Exchange closed");
    expect(page.text()).not.toMatch(/Propose an exchange|Request · 1 credit/);
    page.close();
  });
  it.each(["request_unavailable", "request_price_changed"])(
    "can close the editor without resending after %s", async error => {
      const initial = { required: false, balance: 0 };
      state.credit.mockResolvedValueOnce(initial).mockResolvedValue({
        required: error === "request_price_changed", balance: 0,
      });
      state.send.mockRejectedValueOnce(new Error(error));
      const page = await mount(exchangeListing());
      const button = (label: string) =>
        page.view.root.findAllByType("button").find(b => b.children[0] === label)!;
      const click = async (label: string) => {
        const control = button(label);
        expect(control.props.disabled).toBeFalsy();
        await act(async () => { control.props.onClick(); });
      };
      const pickTime = () => {
        const time = page.view.root.findByProps({ className: "exchange-time" });
        const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
        act(() => time.findByType("input").props.onChange({ target: { value: day } }));
        const select = time.findByType("select");
        const value = select.findAllByType("option")[1]!.props.value;
        act(() => select.props.onChange({ target: { value } }));
      };
      await click("Propose an exchange");
      pickTime();
      await click("Send proposal");
      const editor = page.view.root.findByProps({ className: "proposal-editor" });
      expect(editor.props.disabled).toBe(false);
      pickTime();
      expect(button("Send proposal").props.disabled).toBe(true);
      await click("Arrange in chat");
      expect(button("Request contact").props.disabled).toBe(true);
      expect(button("Propose an exchange").props.disabled).toBe(false);
      await click(error === "request_unavailable" ? "Cancel" : "Propose an exchange");
      expect(page.text()).not.toContain("proposal-editor");
      expect(button("Propose an exchange").props.disabled).toBe(true);
      expect(state.send).toHaveBeenCalledTimes(1);
      page.close();
    },
  );
  it("keeps Cancel available in a second editor after spending the last credit", async () => {
    const listing = exchangeListing();
    listing.manifest.profiles.push({ ...listing.manifest.profiles[0]!, id: "second", handle: "second" });
    listing.manifest.count = 2;
    state.credit.mockResolvedValueOnce({ required: true, balance: 1 }).mockResolvedValue({ required: true, balance: 0 });
    const page = await mount(listing);
    const buttons = (label: string) => page.view.root.findAllByType("button").filter(b => b.children[0] === label);
    const click = async (label: string, index = 0) => {
      await act(async () => { buttons(label)[index]!.props.onClick(); });
    };
    await click("Propose an exchange");
    await click("Propose an exchange", 1);
    await click("Arrange in chat");
    await click("Arrange in chat", 1);
    await click("Request contact");
    expect(buttons("Request contact")).toHaveLength(1);
    expect(buttons("Request contact")[0]!.props.disabled).toBe(true);
    expect(page.view.root.findByProps({ className: "proposal-editor" }).props.disabled).toBe(false);
    await click("Cancel");
    expect(buttons("Cancel")).toHaveLength(0);
    expect(state.send).toHaveBeenCalledTimes(1);
    page.close();
  });
  it("offers the existing pack at zero, without attempting a send", async () => {
    state.credit.mockResolvedValue({ required: true, balance: 0 });
    const page = await mount();
    expect(page.text()).toContain("Get 20 contact requests");
    expect(page.button()!.props.disabled).toBe(true);
    expect(state.send).not.toHaveBeenCalled();
    page.close();
  });
  it("withholds sending when the price is unknown", async () => {
    state.credit.mockResolvedValue(null);
    const page = await mount();
    expect(page.text()).toContain("Reload requests");
    expect(page.button()).toBeUndefined();
    page.close();
  });
  it("stops on a stale recipient and leaves the balance intact", async () => {
    state.credit.mockResolvedValue({ required: true, balance: 7 });
    state.send.mockRejectedValueOnce(new Error("request_unavailable"));
    const page = await mount();
    await act(async () => page.button()!.props.onClick());
    expect(page.text()).toContain("Nothing was spent");
    expect(page.text()).toContain("7 requests left");
    expect(page.button()!.props.disabled).toBe(true);
    page.close();
  });
  it("rechecks price instead of silently retrying on a switch change", async () => {
    state.credit.mockResolvedValueOnce({ required: false, balance: 0 }).mockResolvedValue({ required: true, balance: 2 });
    state.send.mockRejectedValueOnce(new Error("request_price_changed"));
    const page = await mount();
    await act(async () => page.button()!.props.onClick());
    expect(page.text()).toContain("price changed");
    expect(page.text()).toContain("Request · 1 credit");
    expect(state.send).toHaveBeenCalledTimes(1);
    page.close();
  });
});
