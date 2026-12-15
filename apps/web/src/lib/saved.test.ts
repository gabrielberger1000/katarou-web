import { describe, expect, it, vi } from "vitest";
import { listSavedPartners, setSavedPartner } from "./saved";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("./supabase", () => ({ supabase: { rpc } }));
const id = "00123456-0000-4000-8000-000000000001";

describe("bookmark RPCs", () => {
  it("only sends a partner ID and desired state, never an owner or profile fields", async () => {
    rpc.mockResolvedValueOnce({ data: null });
    await setSavedPartner(id, true);
    expect(rpc).toHaveBeenCalledWith("set_saved_partner", { p_partner: id, p_saved: true });
    await expect(setSavedPartner("bad", false)).rejects.toThrow();
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("propagates read and write errors and rejects unrecognized list data", async () => {
    rpc.mockResolvedValueOnce({ data: [id] })
      .mockResolvedValueOnce({ data: [id, { display_name: "unexpected" }] })
      .mockResolvedValueOnce({ error: new Error("offline") })
      .mockResolvedValueOnce({ error: new Error("unavailable") });
    expect(await listSavedPartners()).toEqual([id]);
    expect(rpc).toHaveBeenCalledWith("list_saved_partners");
    await expect(listSavedPartners()).rejects.toThrow();
    await expect(listSavedPartners()).rejects.toThrow("offline");
    await expect(setSavedPartner(id, false)).rejects.toThrow("unavailable");
  });
});
