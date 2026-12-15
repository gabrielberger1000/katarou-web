import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendContactRequest, respondExchange, withdrawContactRequest, type ContactRequest } from "./contacts";

const db = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
}));
vi.mock("./supabase", () => ({ supabase: db }));

const request: ContactRequest = {
  id: "request", from_user: "sender", to_user: "recipient", status: "pending",
  proposal_revision: 3, created_at: "2027-01-01T00:00:00Z",
  proposal: {
    first: "el", second: "it", startsAt: Date.parse("2027-01-05T18:00Z"),
    minutes: 30, firstMinutes: 15, format: "voice", frequency: "once",
  },
};

describe("exchange request writes", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("sends the revision displayed to the member with a time change", async () => {
    const next = Date.parse("2027-01-05T19:00Z");
    db.rpc.mockResolvedValueOnce({ error: null });
    await respondExchange(request, "counter", next);
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.rpc).toHaveBeenCalledWith("respond_exchange", {
      p_id: request.id, p_revision: 3, p_action: "counter", p_starts_at: next,
    });
  });

  it("limits withdrawal to the pending revision and reports a stale inbox", async () => {
    db.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(withdrawContactRequest(request)).rejects.toThrow("request_unavailable");
    expect(db.from).toHaveBeenCalledWith("contact_requests");
    expect(db.eq).toHaveBeenCalledWith("id", request.id);
    expect(db.eq).toHaveBeenCalledWith("status", "pending");
    expect(db.eq).toHaveBeenCalledWith("proposal_revision", 3);
  });

  it("can still withdraw an ordinary pending request", async () => {
    db.maybeSingle.mockResolvedValueOnce({ data: { id: request.id }, error: null });
    await withdrawContactRequest({ ...request, proposal: null, proposal_revision: 0 });
    expect(db.eq).toHaveBeenCalledWith("proposal_revision", 0);
  });
});

it("sends only a recipient and the reviewed price, with no proposed time or note", async () => {
  const id = "00000000-0000-4000-8000-000000000123";
  db.rpc.mockResolvedValueOnce({ error: null });
  await sendContactRequest(id, true);
  expect(db.rpc).toHaveBeenCalledWith("request_introduction", { p_to: id, p_paid: true, p_proposal: null });
});
