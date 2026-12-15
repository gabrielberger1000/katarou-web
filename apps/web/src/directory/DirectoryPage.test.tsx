import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DirectoryPage } from "./DirectoryPage";

const state = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
  load: vi.fn(),
  saved: vi.fn(async (): Promise<string[]> => []), save: vi.fn(),
  requests: vi.fn(async (): Promise<unknown[]> => []),
  send: vi.fn(),
  credit: vi.fn(),
  blocks: vi.fn(async () => new Set<string>()),
  block: vi.fn(), unblock: vi.fn(), respond: vi.fn(),
  profile: null as unknown,
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ session: state.session, loading: false }) }));
vi.mock("../lib/saved", () => ({ listSavedPartners: state.saved, setSavedPartner: state.save }));
vi.mock("../lib/snapshot", () => ({ loadSnapshot: state.load }));
vi.mock("../lib/activity", () => ({ touchLastActive: vi.fn() }));
vi.mock("../lib/contacts", () => ({
  listContactRequests: state.requests, listBlocks: state.blocks,
  blockUser: state.block, unblockUser: state.unblock, respondContactRequest: state.respond, sendContactRequest: state.send,
}));
vi.mock("../lib/credits", () => ({ loadCreditStatus: state.credit, loadPackBlocker: async () => null }));
vi.mock("../lib/supabase", () => ({
  supabase: { from: (table: string) => ({ select: () => ({ eq: () => ({
    maybeSingle: async () => ({ data: table === "profiles" ? state.profile : null }),
  }) }) }) },
}));

function snapshot(tier: string) {
  return { manifest: { tier, count: 1, generated_at: new Date().toISOString(), profiles: [{
    id: "other", handle: tier, display_name: tier, bio: tier + " bio", native_langs: ["fr"], learning_langs: [{ code: "es", level: null }], city: "Lyon", country: "FR",
  }] } };
}

it("offers a clean retry after a snapshot error without showing technical details", async () => {
  state.session = null;
  state.load.mockRejectedValueOnce(Error("internal detail")).mockResolvedValueOnce(snapshot("public"));
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><DirectoryPage /></MemoryRouter>); });
  expect(JSON.stringify(view.toJSON())).not.toContain("internal detail");
  expect(view.root.findByProps({ role: "alert" }).children.join("")).toContain("couldn’t load");
  await act(async () => { view.root.findByType("button").props.onClick(); });
  expect(JSON.stringify(view.toJSON())).toContain("Lyon");
  act(() => view.unmount());
});

describe("directory sign-out", () => {
  it("discards a late Saved response on account switches and prompts guests without fetching a list", async () => {
    let finish!: (ids: string[]) => void;
    state.saved.mockClear().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    state.session = { user: { id: "first" } };
    state.load.mockResolvedValue(snapshot("members"));
    const page = () => <MemoryRouter initialEntries={["/saved"]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><DirectoryPage /></MemoryRouter>;
    let view!: ReactTestRenderer;
    await act(async () => { view = create(page()); });
    state.session = { user: { id: "second" } };
    await act(async () => view.update(page()));
    await act(async () => finish(["other"]));
    expect(JSON.stringify(view.toJSON())).not.toContain("Lyon");
    state.session = null;
    await act(async () => view.update(page()));
    expect(view.root.findByProps({ to: "/signin" })).toBeDefined();
    expect(state.saved).toHaveBeenCalledTimes(2);
    act(() => view.unmount());
  });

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
      await act(async () => view.root.findByProps({ "data-partner": "other" }).props.onClick());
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
    if (order.endsWith("first")) {
      expect(content()).not.toContain("public bio");
      await act(async () => view.root.findByProps({ "data-partner": "other" }).props.onClick());
      expect(content()).toContain("public bio");
    }
    act(() => view.unmount());
  });
});

describe("introductions from a directory card", () => {
  async function mount(listing = snapshot("members"), expand = true, path = "/") {
    state.session = { user: { id: "me" } };
    state.profile = { id: "me", native_langs: ["es"], learning_langs: [{ code: "fr", level: "B1" }] };
    state.load.mockResolvedValue(listing);
    state.send.mockClear();
    let view!: ReactTestRenderer;
    await act(async () => {
      view = create(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DirectoryPage />
      </MemoryRouter>);
    });
    const open = async () => act(async () => view.root.findByProps({ "data-partner": "other" }).props.onClick());
    if (expand) await open();
    const find = (label: string) => view.root.findAllByType("button").find(b => b.children.includes(label));
    const button = () => find("Send introduction") ?? find("Introduce · 1 credit");
    const confirm = async () => {
      await act(async () => button()!.props.onClick());
      expect(state.send).not.toHaveBeenCalled();
      await act(async () => (find("Send · 1 credit") ?? find("Send for free"))!.props.onClick());
    };
    return { view, find, open, button, confirm, text: () => JSON.stringify(view.toJSON()), close: () => act(() => view.unmount()) };
  }

  it("keeps a failed save unpressed and shares confirmed state across both controls, with no debit", async () => {
    state.credit.mockResolvedValue({ required: true, balance: 0 });
    state.save.mockClear().mockRejectedValueOnce(new Error("network")).mockResolvedValue(undefined);
    const page = await mount();
    const bookmarks = () => page.view.root.findAllByType("button").filter(b => b.props["aria-pressed"] !== undefined);
    const press = (index: number) => act(async () => bookmarks()[index]!.props.onClick());
    const flags = () => bookmarks().map(b => b.props["aria-pressed"]);
    expect(flags()).toEqual([false, false]);
    await press(0);
    expect(page.text()).toContain("Couldn’t update Saved");
    expect(flags()).toEqual([false, false]);
    await press(1);
    expect(page.text()).not.toContain("Couldn’t update Saved");
    expect(flags()).toEqual([true, true]);
    await press(0);
    expect(flags()).toEqual([false, false]);
    expect(state.save.mock.calls).toEqual([["other", true], ["other", true], ["other", false]]);
    expect(state.send).not.toHaveBeenCalled();
    page.close();
  });

  it("withholds Saved on a read failure and retries without exposing stale IDs", async () => {
    state.saved.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(["other", "unlisted"]);
    const page = await mount(snapshot("members"), false, "/saved");
    expect(page.text()).toContain("Couldn’t load your saved partners");
    expect(page.text()).not.toContain("Lyon");
    await act(async () => page.find("Try again")!.props.onClick());
    expect(page.text()).toContain("Lyon");
    expect(page.text()).not.toContain("unlisted");
    const remove = page.view.root.findByProps({ "aria-pressed": true });
    await act(async () => remove.props.onClick());
    expect(page.text()).toContain("No saved partners to show");
    page.close();
  });

  it("can require a level, relax it while keeping its explanation, then remove it", async () => {
    const page = await mount(snapshot("members"), false, "/matches");
    const open = () => act(async () => page.find("Preferences")!.props.onClick());
    const option = (name: string) => page.view.root.findByProps({ name });
    await open();
    expect(option("levelRequired").props.disabled).toBe(true);
    await act(async () => option("level").props.onChange({ target: { value: "B1" } }));
    await act(async () => option("levelRequired").props.onChange({ target: { checked: true } }));
    await act(async () => page.view.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    expect(page.text()).not.toContain("Lyon");
    const changeLanguage = (value: string) => act(async () =>
      page.view.root.findAllByType("select")[1]!.props.onChange({ target: { value } }));
    await changeLanguage("pt");
    expect(page.text()).toContain("No partners for these languages yet");
    expect(page.find("Use preferences only")).toBeUndefined();
    await changeLanguage("fr");
    await act(async () => page.find("Use preferences only")!.props.onClick());
    expect(page.text()).toContain("Spanish level unspecified");
    expect(page.text()).toContain("Lyon");
    await open();
    expect(option("level").props.value).toBe("B1");
    expect(option("levelRequired").props.checked).toBe(false);
    await act(async () => page.view.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    await act(async () => page.view.root.findByProps({ "aria-label": "Remove B1" }).props.onClick());
    expect(page.text()).not.toContain("level unspecified");
    expect(page.text()).toContain("Lyon");
    page.close();
  });

  it("shows price and balance before sending and refreshes after success", async () => {
    state.credit.mockResolvedValueOnce({ required: true, balance: 3 }).mockResolvedValue({ required: true, balance: 2 });
    const page = await mount();
    expect(page.text()).toContain("3 requests left");
    expect(page.text()).toContain("Introduce · 1 credit");
    await page.confirm();
    expect(state.send).toHaveBeenCalledWith("other", true);
    expect(page.text()).toContain("2 requests left");
    expect(page.button()).toBeUndefined();
    page.close();
  });
  it("keeps free introductions free of credit prompts", async () => {
    state.credit.mockResolvedValue({ required: false, balance: 14 });
    const page = await mount();
    expect(page.text()).not.toMatch(/credit|requests left|\$5/i);
    await page.confirm();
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
    const page = await mount();
    expect(page.text()).toContain("Exchange closed");
    expect(page.text()).not.toMatch(/Propose an exchange|Introduce · 1 credit/);
    page.close();
  });
  it("keeps schedule fields out of the review and lets the sender cancel without spending", async () => {
    state.credit.mockResolvedValue({ required: true, balance: 1 });
    const page = await mount();
    await act(async () => page.button()!.props.onClick());
    expect(page.text()).toContain("You can offer Spanish and practise French.");
    expect(page.text()).toContain("aren’t refunded");
    expect(page.text()).not.toMatch(/Suggest a time|Send proposal|Shared times|weekly|Start time/);
    await act(async () => page.find("Cancel")!.props.onClick());
    expect(page.view.root.findAllByType("dialog")).toHaveLength(0);
    expect(state.send).not.toHaveBeenCalled();
    page.close();
  });

  it("disables another introduction after spending the final credit", async () => {
    const listing = snapshot("members");
    listing.manifest.profiles.push({ ...listing.manifest.profiles[0]!, id: "second" });
    state.credit.mockResolvedValueOnce({ required: true, balance: 1 }).mockResolvedValue({ required: true, balance: 0 });
    const page = await mount(listing);
    await page.confirm();
    await act(async () => page.view.root.findByProps({ "data-partner": "second" }).props.onClick());
    expect(page.button()!.props.disabled).toBe(true);
    expect(state.send).toHaveBeenCalledTimes(1);
    page.close();
  });

  it("keeps a prior proposal in Messages and never exposes a second send", async () => {
    state.requests.mockResolvedValueOnce([{ id: "req", status: "pending", from_user: "other",
      to_user: "me", proposal: { startsAt: Date.now() }, proposal_revision: 1 }]);
    state.credit.mockResolvedValue({ required: true, balance: 1 });
    const page = await mount();
    expect(page.text()).toContain("Review proposal");
    expect(page.text()).toContain("/messages/requests");
    expect(page.button()).toBeUndefined();
    page.close();
  });

  it.each(["accepted", "declined"])("handles an incoming request as %s without spending", async answer => {
    state.requests.mockResolvedValueOnce([{ id: "req", status: "pending", from_user: "other",
      to_user: "me", proposal: null, proposal_revision: 0 }]);
    state.credit.mockResolvedValue({ required: false, balance: 0 });
    const page = await mount();
    expect(page.button()).toBeUndefined();
    await act(async () => page.find(answer === "accepted" ? "Accept request" : "Decline")!.props.onClick());
    expect(state.respond).toHaveBeenCalledWith("req", answer);
    expect(state.send).not.toHaveBeenCalled();
    expect(page.text()).toContain(answer === "accepted" ? "/messages/other" : "Declined");
    page.close();
  });

  it("does not show a name or suggest its city until the block list is known", async () => {
    state.blocks.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(new Set(["other"]));
    const page = await mount(snapshot("members"), false);
    expect(page.text()).toContain("Reload requests");
    expect(page.text()).not.toContain("Lyon");
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(0);
    await act(async () => page.find("Reload requests")!.props.onClick());
    await act(async () => page.view.root.findByProps({ "aria-haspopup": "dialog" }).props.onClick());
    expect(page.text()).not.toContain("Lyon");
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(0);
    page.close();
  });

  it("requires confirmation to block and supports unblocking without an introduction", async () => {
    state.credit.mockResolvedValue({ required: false, balance: 0 });
    const page = await mount();
    await act(async () => page.find("Block")!.props.onClick());
    expect(state.block).not.toHaveBeenCalled();
    await act(async () => page.view.root.findByProps({ className: "btn-danger" }).props.onClick());
    expect(state.block).toHaveBeenCalledWith("other");
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(0);
    await act(async () => page.find("Blocked partners in this directory")!.props.onClick());
    await act(async () => page.find("Unblock")!.props.onClick());
    expect(state.unblock).toHaveBeenCalledWith("other");
    expect(state.send).not.toHaveBeenCalled();
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(1);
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
  it("does not offer another purchase after a payment reversal", async () => {
    state.credit.mockResolvedValue({ required: true, balance: -1 });
    const page = await mount();
    expect(page.text()).toContain("Purchases are unavailable after a payment reversal");
    expect(page.text()).not.toContain("Get 20 contact requests");
    expect(page.button()!.props.disabled).toBe(true);
    page.close();
  });

  it("does not expose biographies or give extra space to longer descriptions in the list", async () => {
    const listing = snapshot("members");
    listing.manifest.profiles.push({ ...listing.manifest.profiles[0]!, id: "short", bio: "" });
    listing.manifest.profiles.push({ ...listing.manifest.profiles[0]!, id: "long", bio: "A".repeat(1000) });
    state.credit.mockResolvedValue({ required: false, balance: 0 });
    const page = await mount(listing, false);
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(3);
    expect(page.text()).not.toContain("members bio");
    expect(page.text()).not.toContain("A".repeat(1000));
    await act(async () => page.view.root.findByProps({ "data-partner": "short" }).props.onClick());
    expect(page.text()).not.toContain("About me");
    expect(page.button()!.props.disabled).toBe(false);
    await act(async () => page.view.root.findByProps({ "data-partner": "long" }).props.onClick());
    expect(page.text()).toContain("A".repeat(1000));
    expect(page.button()!.props.disabled).toBe(false);
    page.close();
  });

  it("recovers from an empty place search without clearing the language choices", async () => {
    state.credit.mockResolvedValue({ required: false, balance: 0 });
    const page = await mount(snapshot("members"), false);
    const search = page.view.root.findByProps({ type: "search" });
    act(() => search.props.onChange({ target: { value: "Oslo" } }));
    expect(page.text()).toContain("No results with these filters");
    act(() => page.find("Clear filters")!.props.onClick());
    expect(page.view.root.findAllByType("select").map(n => n.props.value)).toEqual(["es", "fr"]);
    expect(page.view.root.findAllByProps({ className: "partner-row" })).toHaveLength(1);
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
    await page.confirm();
    expect(page.text()).toContain("Nothing was spent");
    expect(page.text()).toContain("7 requests left");
    expect(page.button()!.props.disabled).toBe(true);
    page.close();
  });
  it("rechecks price instead of silently retrying on a switch change", async () => {
    state.credit.mockResolvedValueOnce({ required: false, balance: 0 }).mockResolvedValue({ required: true, balance: 2 });
    state.send.mockRejectedValueOnce(new Error("request_price_changed"));
    const page = await mount();
    await page.confirm();
    expect(page.text()).toContain("price changed");
    expect(page.text()).toContain("Introduce · 1 credit");
    expect(state.send).toHaveBeenCalledTimes(1);
    page.close();
  });
});
