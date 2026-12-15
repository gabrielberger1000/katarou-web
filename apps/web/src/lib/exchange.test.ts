import { describe, expect, it } from "vitest";
import { ExchangeSchema, type Exchange } from "@exchange/shared";
import type { ContactRequest } from "./contacts";
import { awaitingMe, localDate, peerIdFor, timesOnDate } from "./exchange";

const start = Date.parse("2027-01-05T23:30:00Z");
const proposal: Exchange = {
  first: "pl", second: "tr", minutes: 60, firstMinutes: 30,
  format: "voice", frequency: "weekly", startsAt: start,
};
const row: ContactRequest = {
  id: "one", from_user: "sender", to_user: "recipient", proposal, proposal_revision: 1,
  status: "pending", created_at: "2027-01-01T00:00:00Z",
};

describe("exchange proposals", () => {
  it("can only be answered by the other party, even after repeated counters", () => {
    for (const revision of [1, 2, 3, 4]) {
      const r = { ...row, proposal_revision: revision };
      expect(awaitingMe(r, "sender")).toBe(revision % 2 === 0);
      expect(awaitingMe(r, "recipient")).toBe(revision % 2 === 1);
      expect(awaitingMe(r, "third")).toBe(false);
      expect(peerIdFor(r, "sender")).toBe("recipient");
      expect(peerIdFor(r, "recipient")).toBe("sender");
    }
    expect(awaitingMe({ ...row, proposal: null, proposal_revision: 0 }, "recipient")).toBe(true);
    expect(awaitingMe({ ...row, status: "accepted" }, "recipient")).toBe(false);
    expect(awaitingMe({ ...row, status: "declined" }, "recipient")).toBe(false);
  });
  it("converts the same instant across midnight, with non-hour offsets", () => {
    expect(localDate(start, "America/Lima")).toBe("2027-01-05");
    expect(localDate(start, "Asia/Kathmandu")).toBe("2027-01-06");
    expect(timesOnDate("2027-01-06", "Asia/Kathmandu", start - 1)).toContain(start);
  });
  it("skips spring gaps and offers both UTC instants in the fall fold", () => {
    const zone = "America/New_York";
    expect(timesOnDate("2027-03-14", zone, 0)).toHaveLength(92);
    const fold = timesOnDate("2027-11-07", zone, 0);
    expect(fold).toHaveLength(100);
    expect(fold).toContain(Date.parse("2027-11-07T05:30Z"));
    expect(fold).toContain(Date.parse("2027-11-07T06:30Z"));
    expect(timesOnDate("", zone, start)).toEqual([]);
  });
  it("rejects extra content, invalid language splits, formats and arbitrary timestamp precision", () => {
    expect(ExchangeSchema.parse(proposal)).toEqual(proposal);
    for (const patch of [{ note: "contact" }, { firstMinutes: 60 }, { firstMinutes: 1 }, { startsAt: start+1 },
      { format: "other" }, { frequency: "any" }, { first: "tr" }, { first: "zz1" }, { minutes: 25 }]) {
      expect(ExchangeSchema.safeParse({ ...proposal, ...patch }).success).toBe(false);
    }
  });
});
