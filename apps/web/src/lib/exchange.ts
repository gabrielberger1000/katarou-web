import { QUARTER_MS } from "@exchange/shared";
import type { ContactRequest } from "./contacts";

export function peerIdFor(r: ContactRequest, uid: string) {
  return r.from_user === uid ? r.to_user : r.from_user;
}

/** The original sender and recipient never swap database identities. */
export function proposalAuthor(r: ContactRequest) {
  return r.proposal && r.proposal_revision % 2 === 0 ? r.to_user : r.from_user;
}

export function awaitingMe(r: ContactRequest, uid: string) {
  return r.status === "pending" && uid === peerIdFor(r, proposalAuthor(r));
}

export function localZone(zone?: string | null) {
  try { return new Intl.DateTimeFormat("en", { timeZone: zone || undefined }).resolvedOptions().timeZone; }
  catch { return new Intl.DateTimeFormat().resolvedOptions().timeZone; }
}

function dateClock(zone: string) {
  const clock = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone,
  });
  return (ms: number) => {
    const parts = clock.formatToParts(ms);
    const get = (type: string) => parts.find(p => p.type === type)!.value;
    return [get("year"), get("month"), get("day")].join("-");
  };
}

export const localDate = (ms: number, zone: string) => dateClock(zone)(ms);

// Enumerate actual instants, including both instances of a repeated hour.
// Never interpret a manually selected date in the browser's own zone.
export function timesOnDate(day: string, zone: string, now: number) {
  const base = Date.parse(day + "T00:00:00Z");
  const result: number[] = [];
  if (!Number.isFinite(base)) return result;
  const date = dateClock(zone);
  const hour = 3_600_000;
  for (let ms = base - 14 * hour; ms < base + 36 * hour; ms += QUARTER_MS) {
    if (ms > now && date(ms) === day) result.push(ms);
  }
  return result;
}
