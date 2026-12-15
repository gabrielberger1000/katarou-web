import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredMessage } from "../lib/mstore";
import { encodeSession } from "../lib/privateSession";
import { ThreadPage } from "./ThreadPage";

const api = vi.hoisted(() => ({
  uid: "me", peer: "other", contact: vi.fn(), blocks: vi.fn(), names: vi.fn(), block: vi.fn(),
  client: {
    send: vi.fn(), sync: vi.fn(), conversation: vi.fn(), markRead: vi.fn(), listen: vi.fn(),
  },
}));
vi.mock("react-router-dom", async importActual => ({
  ...await importActual<typeof import("react-router-dom")>(), useParams: () => ({ peerId: api.peer }),
}));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ session: api.uid ? { user: { id: api.uid } } : null }),
}));
vi.mock("../lib/mclient", () => ({ getMessaging: async () => api.client }));
vi.mock("../lib/contacts", () => ({
  acceptedContact: api.contact, listBlocks: api.blocks, fetchProfiles: api.names, blockUser: api.block,
}));
vi.mock("./ConversationsPane", () => ({ ConversationsPane: () => null }));

const offer = { id: crypto.randomUUID(), action: "suggest", minutes: 30,
  startsAt: Math.ceil(Date.now() / 60000) * 60000 + 3600000, revision: 1 } as const;
const message = (text: string): StoredMessage => ({
  peerId: "other", text, direction: "in", frankingValid: true, createdAt: new Date().toISOString(),
  frankingTag: "tag", serverMac: "proof", kf: "key",
});
const proposal = message(encodeSession(offer));

let view: ReactTestRenderer;
const page = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
  <ThreadPage />
</MemoryRouter>;
const content = () => JSON.stringify(view.toJSON());
const button = (label: string) => view.root.findAllByType("button").find(b => b.children.includes(label));
const mount = async () => { await act(async () => { view = create(page()); }); };
const update = async () => { await act(async () => view.update(page())); };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("localStorage", { getItem: () => null });
  api.uid = "me";
  api.peer = "other";
  api.names.mockResolvedValue(new Map());
  api.blocks.mockResolvedValue(new Set());
  api.contact.mockResolvedValue({ id: "accepted", proposal: null });
  api.client.conversation.mockResolvedValue([]);
});
afterEach(() => { act(() => view.unmount()); vi.unstubAllGlobals(); });

describe("conversation privacy and controls", () => {
  it.each(["guest", "not accepted", "blocked", "lookup failed"])("withholds sending and planning when %s", async reason => {
    if (reason === "guest") api.uid = "";
    if (reason === "not accepted") api.contact.mockResolvedValue(null);
    if (reason === "blocked") api.blocks.mockResolvedValue(new Set(["other"]));
    if (reason === "lookup failed") api.blocks.mockRejectedValue(new Error("offline"));
    api.client.conversation.mockResolvedValue([proposal]);
    await mount();
    expect(view.root.findAllByType("textarea")).toHaveLength(0);
    expect(button("Accept time")).toBeUndefined();
    expect(button("Suggest a time")).toBeUndefined();
    if (reason === "guest") expect(api.contact).not.toHaveBeenCalled();
    if (reason === "lookup failed") expect(button("Try again")).toBeDefined();
    if (reason === "blocked") expect(button("Unblock")).toBeDefined();
  });

  it("does not carry draft, history or open forms into a different thread or account", async () => {
    const stop = vi.fn();
    api.client.listen.mockReturnValue(stop);
    api.client.conversation.mockResolvedValueOnce([message("first conversation")]);
    await mount();
    await act(async () => view.root.findByType("textarea").props.onChange({ target: { value: "private draft" } }));
    await act(async () => button("Suggest a time")!.props.onClick());
    expect(content()).toContain("first conversation");
    api.peer = "another";
    await update();
    expect(stop).toHaveBeenCalledOnce();
    expect(content()).not.toMatch(/first conversation|private draft|plan-form/);
    await act(async () => view.root.findByType("textarea").props.onChange({ target: { value: "second draft" } }));
    api.uid = "new account";
    await update();
    expect(content()).not.toContain("second draft");
    expect(api.contact).toHaveBeenLastCalledWith("new account", "another");
  });

  it("checks for a counterproposal before sending and never accepts a stale time", async () => {
    const newer = { ...offer, id: crypto.randomUUID(), revision: 2, startsAt: offer.startsAt + 60000 };
    api.client.conversation.mockResolvedValueOnce([proposal])
      .mockResolvedValue([proposal, message(encodeSession(newer))]);
    await mount();
    await act(async () => button("Accept time")!.props.onClick());
    expect(api.client.send).not.toHaveBeenCalled();
    expect(content()).toContain("The plan changed");
    await act(async () => button("Accept time")!.props.onClick());
    expect(api.client.send).toHaveBeenCalledWith("other", encodeSession({ ...newer, action: "accept" }));
  });

  it("keeps an outgoing suggestion pending on failure and prevents duplicate writes", async () => {
    api.client.conversation.mockResolvedValue([{ ...proposal, direction: "out" }]);
    api.client.send.mockRejectedValueOnce(new Error("offline"));
    await mount();
    expect(button("Accept time")).toBeUndefined();
    const withdraw = button("Withdraw suggestion")!.props.onClick;
    await act(async () => { withdraw(); withdraw(); });
    expect(api.client.send).toHaveBeenCalledOnce();
    expect(content()).toContain("Couldn’t send");
    expect(button("Withdraw suggestion")).toBeDefined();
    expect(button("Save to calendar")).toBeUndefined();
  });

  it("preserves profile and message reporting, hides invalid content and skips time events in safety checks", async () => {
    api.client.conversation.mockResolvedValue([
      ...Array(8).fill(proposal), { ...message("invisible"), frankingValid: false },
      message("Can you send me money?"),
    ]);
    await mount();
    expect(content()).not.toMatch(/invisible|Katarou\/1\//);
    expect(view.root.findByProps({ className: "nudge" })).toBeDefined();
    expect(button("Report profile")).toBeDefined();
    await act(async () => button("Report a message…")!.props.onClick());
    expect(view.root.findAllByType("button").filter(b => b.props.className?.includes("pickable"))).toHaveLength(10);
  });
});
