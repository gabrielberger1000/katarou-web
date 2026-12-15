import { afterEach, expect, it, vi } from "vitest";
import { MessagingClient } from "./messaging";
import { getMessaging, resetMessaging } from "./mclient";

const open = vi.spyOn(MessagingClient, "open");
vi.mock("./supabase", () => ({ supabase: {} }));

afterEach(() => {
  resetMessaging();
  open.mockReset();
});

it("shares startup for one member and cancels a delayed import on sign-out", async () => {
  const pending = getMessaging("alice");
  expect(getMessaging("alice")).toBe(pending);
  resetMessaging();
  await expect(pending).rejects.toThrow("session changed");
  expect(open).not.toHaveBeenCalled();
});

it("keeps a new session when the previous import is superseded, and retries a failed open", async () => {
  const previous = getMessaging("bob");
  const current = getMessaging("alice");
  const alice = Object.create(MessagingClient.prototype);
  const bob = Object.create(MessagingClient.prototype);
  open.mockResolvedValueOnce(alice);
  await expect(previous).rejects.toThrow("session changed");
  await expect(current).resolves.toBe(alice);
  expect(getMessaging("alice")).toBe(current);
  expect(open).toHaveBeenCalledWith(expect.anything(), "katarou-messaging-alice");
  open.mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce(bob);
  await expect(getMessaging("bob")).rejects.toThrow("offline");
  await expect(getMessaging("bob")).resolves.toBe(bob);
});
