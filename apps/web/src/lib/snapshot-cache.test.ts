import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_PRACTICE } from "@exchange/shared";

const cache = vi.hoisted(() => vi.fn());
const download = vi.hoisted(() => vi.fn());
vi.mock("./db", () => ({ kvGet: cache }));
vi.mock("./supabase", () => ({
  SUPABASE_URL: "https://example.invalid",
  supabase: { storage: { from: () => ({ download }) } },
}));

afterEach(() => { vi.unstubAllEnvs(); });

it.each([true, false])("keeps formats but drops published hours from older cached directories (fresh %s)", async fresh => {
  vi.stubEnv("VITE_SNAPSHOT_PUBKEY_HEX", "test");
  const { loadSnapshot } = await import("./snapshot");
  const practice = { formats: ["text"], frequency: "weekly", duration: 30, slots: [[1, 60, 90]] };
  cache.mockResolvedValue({
    manifest: { tier: "members", format_version: 2, profiles: [{ practice }, { practice: null }] },
    fetched_at: fresh ? Date.now() : 0,
  });
  download.mockRejectedValue(new Error("Offline"));
  const result = await loadSnapshot("members");
  expect(result.stale).toBe(!fresh);
  expect(result.manifest.profiles).toEqual([
    { practice: { ...DEFAULT_PRACTICE, formats: ["text"] } }, { practice: null },
  ]);
});
