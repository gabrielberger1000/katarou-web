import { beforeEach, expect, it, vi } from "vitest";
import { deleteAccount } from "./account";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(), signOut: vi.fn(), forget: vi.fn(), remove: vi.fn(),
}));
vi.mock("./supabase", () => ({ supabase: {
  functions: { invoke: mocks.invoke }, auth: { signOut: mocks.signOut },
} }));
vi.mock("./mclient", () => ({ deleteLocalMessaging: mocks.remove }));
vi.mock("./snapshot", () => ({ forgetSnapshot: mocks.forget }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.invoke.mockResolvedValue({ error: null });
  mocks.remove.mockResolvedValue("deleted");
  mocks.signOut.mockResolvedValue({ error: null });
});

it.each(["ok", "db", "pending", "cache", "signOut", "signOutThrows"])("server deletion succeeds with %s cleanup", async (failure) => {
  if (failure === "db") mocks.remove.mockRejectedValue(new Error("storage"));
  if (failure === "pending") mocks.remove.mockResolvedValue("pending");
  if (failure === "cache") mocks.forget.mockImplementationOnce(() => { throw new Error("storage"); });
  if (failure === "signOut") mocks.signOut.mockResolvedValue({ error: new Error("auth") });
  if (failure === "signOutThrows") mocks.signOut.mockRejectedValue(new Error("auth"));
  expect(await deleteAccount("me")).toEqual({ cleanupPending: failure !== "ok" });
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  expect(mocks.remove).toHaveBeenCalledWith("me");
  expect(mocks.forget).toHaveBeenCalledWith("members");
  expect(mocks.forget).toHaveBeenCalledWith("public");
  expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
});

it("keeps local data when deletion fails", async () => {
  mocks.invoke.mockResolvedValue({ error: { message: "offline" } });
  await expect(deleteAccount("me")).rejects.toThrow("offline");
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.forget).not.toHaveBeenCalled();
  expect(mocks.signOut).not.toHaveBeenCalled();
});
