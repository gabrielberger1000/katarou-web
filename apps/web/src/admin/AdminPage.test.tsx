import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AdminPage } from "./AdminPage";

const auth = vi.hoisted(() => ({
  session: { user: { id: "a", app_metadata: { role: "admin" } } },
  mfa: {
    getAuthenticatorAssuranceLevel: vi.fn(), listFactors: vi.fn(), enroll: vi.fn(), challengeAndVerify: vi.fn(),
  },
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("../lib/supabase", () => ({ supabase: { auth } }));
vi.mock("./Queue", () => ({ Queue: () => <p>Private queue</p> }));
vi.mock("./History", () => ({ History: () => null }));
vi.mock("./MemberRecord", () => ({ MemberRecordView: () => null }));

let view: ReactTestRenderer;
const page = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminPage /></MemoryRouter>;
const content = () => JSON.stringify(view.toJSON());
const retry = () => act(async () => { view.root.findByType("button").props.onClick(); });
const { mfa } = auth;
beforeEach(() => {
  vi.resetAllMocks();
  auth.session = { user: { id: "a", app_metadata: { role: "admin" } } };
  mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: "aal1" } });
  mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "verified" }] } });
});
afterEach(() => act(() => view.unmount()));

it("fails closed on errors, never treating a failed factor lookup as permission to enroll", async () => {
  mfa.getAuthenticatorAssuranceLevel.mockRejectedValueOnce(Error("secret"));
  mfa.listFactors.mockResolvedValueOnce({ data: null, error: Error("secret") });
  await act(async () => { view = create(page()); });
  expect(mfa.listFactors).not.toHaveBeenCalled();
  await retry();
  expect(content()).toContain("couldn’t verify");
  expect(content()).not.toMatch(/secret|Private queue/);
  expect(mfa.enroll).not.toHaveBeenCalled();
  await retry();
  expect(view.root.findByType("input").props.autoComplete).toBe("one-time-code");
  mfa.challengeAndVerify.mockRejectedValueOnce(Error("offline"));
  act(() => view.root.findByType("input").props.onChange({ target: { value: "000000" } }));
  await act(async () => { await view.root.findByType("form").props.onSubmit({ preventDefault() {} }); });
  expect(content()).toContain("Try verification again");
  await retry();
  expect(view.root.findByType("input").props.value).toBe("");
  expect(content()).not.toContain("Private queue");
});

it("removes the queue immediately on a changed session and skips checks for ordinary members", async () => {
  mfa.getAuthenticatorAssuranceLevel.mockResolvedValueOnce({ data: { currentLevel: "aal2" } });
  await act(async () => { view = create(page()); });
  expect(content()).toContain("Private queue");
  mfa.getAuthenticatorAssuranceLevel.mockReturnValueOnce(new Promise(() => {}));
  auth.session = { ...auth.session };
  act(() => view.update(page()));
  expect(content()).not.toContain("Private queue");
  auth.session = { user: { id: "b", app_metadata: { role: "member" } } };
  act(() => view.update(page()));
  expect(view.root.findByType("a").props.href).toBe("/");
  expect(mfa.getAuthenticatorAssuranceLevel).toHaveBeenCalledTimes(2);
});
