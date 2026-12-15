import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SIGNUP_REFUSED } from "@exchange/shared";
import { SignInPage } from "./SignInPage";

const auth = vi.hoisted(() => ({ otp: vi.fn(), token: vi.fn(), member: false }));
vi.mock("../lib/supabase", () => ({ supabase: { auth: { signInWithOtp: auth.otp } } }));
vi.mock("./AuthProvider", () => ({ useAuth: () => ({ session: auth.member ? {} : null }) }));
vi.mock("./turnstile", () => ({ useTurnstile: () => ({ getToken: auth.token }) }));

let view: ReactTestRenderer;
const content = () => JSON.stringify(view.toJSON());
function render() {
  act(() => { view = create(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SignInPage /></MemoryRouter>); });
  if (!auth.member) act(() => view.root.findByType("input").props.onChange({ target: { value: " alex@example.org " } }));
}
function submit() {
  return view.root.findByType("form").props.onSubmit({ preventDefault() {} });
}

beforeEach(() => {
  vi.stubGlobal("window", { location: { origin: "https://example.org" } });
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => fn());
  auth.member = false;
  auth.otp.mockReset().mockResolvedValue({ error: null });
  auth.token.mockReset().mockResolvedValue("fresh");
});
afterEach(() => {
  act(() => view.unmount());
  vi.unstubAllGlobals();
});

it("sends once per submission, checks each resend and clears the address on request", async () => {
  render();
  expect(view.root.findByType("a").props.href).toBe("/privacy");
  await act(async () => { await Promise.all([submit(), submit()]); });
  expect(auth.otp).toHaveBeenCalledTimes(1);
  expect(auth.otp).toHaveBeenCalledWith({
    email: "alex@example.org", options: { emailRedirectTo: "https://example.org", captchaToken: "fresh" },
  });
  expect(content()).toContain("Link sent");
  await act(submit);
  expect(auth.token).toHaveBeenCalledTimes(2);
  expect(content()).toContain("We sent a new link");
  act(() => view.root.findByProps({ className: "link-inline" }).props.onClick());
  expect(view.root.findByType("input").props.value).toBe("");
});

it("keeps the form usable without echoing provider errors", async () => {
  render();
  auth.otp.mockRejectedValueOnce(Error("private diagnostic"))
    .mockResolvedValueOnce({ error: { status: 429, message: "private diagnostic" } })
    .mockResolvedValueOnce({ error: { message: SIGNUP_REFUSED } });
  for (const copy of ["Check your connection", "Please wait", "different one"]) {
    await act(submit);
    expect(content()).toContain(copy);
    expect(content()).not.toContain("private diagnostic");
    expect(view.root.findByType("button").props.disabled).toBe(false);
  }
  await act(submit);
  expect(content()).toContain("Link sent");
});

it("does not send when the challenge fails", async () => {
  render();
  auth.token.mockRejectedValueOnce(Error("failed"));
  await act(submit);
  expect(auth.otp).not.toHaveBeenCalled();
  expect(view.root.findByType("button").props.type).toBe("button");
  expect(content()).toContain("Reload page");
});

it("offers destinations instead of another sign-in to a member", () => {
  auth.member = true;
  render();
  expect(view.root.findAllByType("form")).toHaveLength(0);
  expect(view.root.findAllByType("a").map(link => link.props.href)).toEqual(["/", "/me"]);
});
