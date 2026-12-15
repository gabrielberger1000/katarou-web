import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppLayout } from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import { PageBoundary } from "./ui/PageState";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn() }));
const reset = vi.hoisted(() => vi.fn());
vi.mock("./lib/supabase", () => ({ supabase: { auth } }));
vi.mock("./lib/mclient", () => ({ resetMessaging: reset }));
vi.mock("./lib/activity", () => ({
  clearReturnNotice: vi.fn(), touchLastActive: vi.fn(), useReturnNotice: () => [false, vi.fn()],
}));

let view: ReactTestRenderer;
let change: (event: string, session: unknown) => void;
const member = { user: { id: "reader" } };
const content = () => JSON.stringify(view.toJSON());

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VITE_DEV_LOGIN_EMAIL", "");
  auth.onAuthStateChange.mockImplementation(fn => {
    change = fn;
    return { data: { subscription: { unsubscribe() {} } } };
  });
});
afterEach(() => {
  act(() => view.unmount());
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function open(path = "/unknown") {
  await act(async () => {
    view = create(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }} initialEntries={[path]}><AuthProvider><AppLayout /></AuthProvider></MemoryRouter>);
  });
}

it("handles a failed session lookup and a late initial event without hiding recovery", async () => {
  auth.getSession.mockRejectedValue(Error("private detail"));
  await open();
  act(() => change("INITIAL_SESSION", null));
  expect(content()).toContain("couldn’t check your sign-in status");
  expect(content()).not.toContain("private detail");
  expect(content()).toContain("Page not found");
  expect(view.root.findByType("main").findByType("a").props.href).toBe("/");
});

it("does not restore a stale member after a newer sign-out", async () => {
  let finish!: () => void;
  auth.getSession.mockReturnValue(new Promise(resolve => { finish = () => resolve({ data: { session: member } }); }));
  await open();
  act(() => change("SIGNED_OUT", null));
  await act(async () => finish());
  expect(view.root.findAllByProps({ className: "signout" })).toHaveLength(0);
});

it("keeps messaging on a failed sign-out and allows a single retry", async () => {
  auth.getSession.mockResolvedValue({ data: { session: member } });
  auth.signOut.mockResolvedValueOnce({ error: Error("private detail") }).mockResolvedValueOnce({ error: null });
  await open();
  const leave = view.root.findByProps({ className: "signout" }).props.onClick;
  await act(async () => { await Promise.all([leave(), leave()]); });
  expect(auth.signOut).toHaveBeenCalledOnce();
  expect(reset).not.toHaveBeenCalled();
  expect(content()).not.toContain("private detail");
  await act(async () => { await view.root.findByProps({ role: "alert" }).findByType("button").props.onClick(); });
  expect(reset).toHaveBeenCalledOnce();
  expect(view.root.findAllByProps({ role: "alert" })).toHaveLength(0);
});

it.each(["?", "#"])("offers a fresh link for expired callbacks using %s", async prefix => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  await open("/unknown" + prefix + "error_code=otp_expired&error_description=hidden");
  const alert = view.root.findByProps({ role: "alert" });
  expect(alert.findByType("a").props.href).toBe("/signin");
  expect(content()).toContain("expired");
  expect(content()).not.toContain("error_description");
});

it("recovers from a render failure on navigation without exposing the exception", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function Crash(): never { throw Error("internal detail"); }
  const page = (key: string) => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><PageBoundary entry={key}>
    {key === "first" ? <Crash /> : <p>Working page</p>}
  </PageBoundary></MemoryRouter>;
  act(() => { view = create(page("first")); });
  expect(content()).toContain("couldn’t open");
  expect(content()).not.toContain("internal detail");
  act(() => view.update(page("next")));
  expect(content()).toContain("Working page");
});
