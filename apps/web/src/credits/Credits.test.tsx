import { CreditSection } from "./Credits";
import { Profiler } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ARRIVAL_POLL_MS, ARRIVAL_POLL_TRIES } from "../lib/creditsView";
import { RequestsPage } from "../messages/RequestsPage";

const mocks = vi.hoisted(() => ({ poll: vi.fn(), regular: vi.fn(), blocker: vi.fn(), checkout: vi.fn() }));
vi.mock("../lib/credits", () => ({
  startCheckout: mocks.checkout, loadCreditStatus: mocks.regular, loadPackBlocker: mocks.blocker, loadPurchaseStatus: mocks.poll,
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ session: { user: { id: "buyer" } } }) }));
vi.mock("../messages/ConversationsPane", () => ({ ConversationsPane: () => null }));
vi.mock("../lib/contacts", () => ({ listContactRequests: async () => [], listBlocks: async () => new Set(), fetchProfiles: async () => new Map() }));

let view: ReactTestRenderer;
let navigate: ReturnType<typeof useNavigate>;
const frames: string[] = [];
const content = () => JSON.stringify(view.toJSON());
const success = "/messages/requests?checkout=success&session_id=cs_test";
const pending = { required: true, balance: 0, state: "pending", added: 0 };
const credited = { ...pending, state: "credited", balance: 20, added: 20 };

function Page() {
  navigate = useNavigate();
  return <RequestsPage />;
}

async function open(url = success) {
  await act(async () => {
    view = create(
      <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Profiler id="requests" onRender={() => { frames.push(content()); }}><Page /></Profiler>
      </MemoryRouter>,
    );
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  frames.length = 0;
  mocks.regular.mockResolvedValue({ required: true, balance: 0 });
  mocks.blocker.mockResolvedValue(null);
});

afterEach(() => {
  act(() => view.unmount());
  vi.useRealTimers();
});

it("never offers another pack or flashes zero across delayed payment and obsolete balance responses", async () => {
  let resolveOld!: (s: unknown) => void;
  let resolvePayment!: (s: unknown) => void;
  mocks.regular.mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }));
  mocks.poll.mockResolvedValueOnce(pending).mockReturnValueOnce(new Promise((resolve) => { resolvePayment = resolve; }));
  await open("/messages/requests");
  await act(async () => { navigate(success); });
  expect(content()).toContain("Updating");
  await act(async () => { await vi.advanceTimersByTimeAsync(ARRIVAL_POLL_MS); });
  await act(async () => { resolvePayment(credited); });
  await act(async () => { resolveOld({ required: true, balance: 0 }); });
  expect(content()).toContain("20 requests left");
  expect(content()).toContain("20 contact requests were added");
  expect(frames.join(" ")).not.toMatch(/No requests left|Get 20 contact requests/);
  expect(mocks.blocker).not.toHaveBeenCalled();
  expect(mocks.poll).toHaveBeenCalledWith("cs_test");
});

it.each(["error", "timeout"])("keeps the sale hidden on %s and retries the entire status", async (mode) => {
  if (mode === "timeout") mocks.poll.mockResolvedValue(pending);
  else mocks.poll.mockRejectedValue(new Error("offline"));
  await open();
  await act(async () => { await vi.advanceTimersByTimeAsync(ARRIVAL_POLL_MS * ARRIVAL_POLL_TRIES); });
  expect(content()).toContain("Check again");
  let finish!: () => void;
  mocks.poll.mockReturnValueOnce(new Promise((resolve) => {
    finish = () => resolve({ ...credited, balance: 14, added: 15 });
  }));
  await act(async () => { view.root.findAllByType("button").find(b => b.children.includes("Check again"))!.props.onClick(); });
  expect(content()).toContain("Checking your payment");
  expect(content()).not.toContain("Check again");
  await act(async () => { finish(); });
  expect(content()).toContain("15 contact requests were added");
  expect(content()).toContain("14 requests left");
  expect(frames.join(" ")).not.toMatch(/No requests left|Get 20 contact requests/);
});

it.each(["error", "timeout"])("can dismiss the Checkout URL after a lookup %s", async (mode) => {
  mocks.poll.mockResolvedValue(mode === "timeout" ? pending : null);
  await open();
  await act(async () => { await vi.advanceTimersByTimeAsync(ARRIVAL_POLL_MS * ARRIVAL_POLL_TRIES); });
  expect(content()).toContain("Check again");
  expect(mocks.regular).not.toHaveBeenCalled();
  await act(async () => { view.root.findByProps({ "aria-label": "Close" }).props.onClick(); });
  expect(content()).not.toContain("Check again");
  expect(mocks.regular).toHaveBeenCalledOnce();
});

it("uses singular copy when a partial refund leaves one request", async () => {
  mocks.poll.mockResolvedValue({ ...credited, balance: 1, added: 1 });
  await open();
  expect(content()).toContain("1 contact request was added");
  expect(content()).toContain("1 request left");
});

it.each(["refunded", "reversed"])("stops polling and explains a %s payment", async (state) => {
  mocks.poll.mockResolvedValueOnce(pending).mockResolvedValue({ ...pending, state });
  await open();
  await act(async () => { await vi.advanceTimersByTimeAsync(ARRIVAL_POLL_MS * 4); });
  expect(content()).toContain("payment was " + state);
  expect(content()).not.toMatch(/Payment received|Check again|Get 20 contact requests/);
  expect(mocks.poll).toHaveBeenCalledTimes(2);
});

it("shows no billing details when credits are disabled", async () => {
  mocks.poll.mockResolvedValue({ ...pending, required: false });
  await open();
  expect(content()).not.toMatch(/payment|Updating|requests left|Get 20 contact requests/);
});

it.each([-20, -1, 0])("offers a pack only at a true zero balance (%i)", async (balance) => {
  mocks.regular.mockResolvedValue({ required: true, balance });
  await open("/messages/requests");
  expect(content()).toContain("No requests left");
  expect(content().includes("Get 20 contact requests")).toBe(balance === 0);
});
it("offers the existing one-time pack only when enabled, and recovers from a failed checkout", async () => {
  mocks.regular.mockResolvedValueOnce({ required: false, balance: 0 });
  mocks.checkout.mockRejectedValueOnce(Error("internal detail"));
  await act(async () => { view = create(<CreditSection />); });
  expect(view.toJSON()).toBeNull();
  expect(mocks.blocker).not.toHaveBeenCalled();
  await act(async () => { view.update(<CreditSection key="enabled" />); });
  expect(content()).toContain("Get 20 contact requests — $5");
  expect(content()).toContain("never renews");
  const buy = view.root.findByType("button").props.onClick;
  await act(async () => { buy(); buy(); });
  expect(mocks.checkout).toHaveBeenCalledOnce();
  expect(view.root.findByType("button").props.disabled).toBe(false);
  expect(content()).toContain("nothing was charged");
  expect(content()).not.toContain("internal detail");
});
