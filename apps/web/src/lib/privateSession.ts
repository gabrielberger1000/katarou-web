import { PrivateSessionSchema, type SessionEvent } from "@exchange/shared";
import type { StoredMessage } from "./mstore";

// Keep the existing {t,kf} envelope and authenticate the entire event as t.
// Escape a literal pasted control message so it stays ordinary chat.
const prefix = "Katarou/1/";
const session = prefix + "session:";
const literal = prefix + "text:";
export const encodeChat = (text: string) => text.startsWith(prefix) ? literal + text : text;
export const displayChat = (text: string) => text.startsWith(literal) ? text.slice(literal.length) : text;
export const encodeSession = (event: SessionEvent) => session + JSON.stringify(PrivateSessionSchema.parse(event));

export function decodeSession(text: string): SessionEvent | null {
  if (!text.startsWith(session) || text.length > 256) return null;
  try {
    const parsed = PrivateSessionSchema.safeParse(JSON.parse(text.slice(session.length)));
    return parsed.success && encodeSession(parsed.data) === text ? parsed.data : null;
  } catch { return null; }
}

export function sessionEvent(m: StoredMessage) {
  if (m.unreadable || (m.direction === "in" && m.frankingValid !== true)) return null;
  return decodeSession(m.text);
}

export interface PrivateSession {
  offer: SessionEvent;
  mine: boolean;
  state: "pending" | "confirmed" | "closed";
}

function sameOffer(a: SessionEvent, b: SessionEvent) {
  return a.id === b.id && a.revision === b.revision && a.startsAt === b.startsAt && a.minutes === b.minutes;
}

// Arrival and device clocks can disagree. Each change creates a new offer.
// Simultaneous proposals use the same UUID ordering on both devices.
// A withdrawal/decline wins a race with acceptance. A stale reply never
// revives a superseded proposal. Direction comes from the encrypted thread.
export function currentSession(messages: readonly StoredMessage[]): PrivateSession | null {
  let latest: PrivateSession | null = null;
  let conflict = false;
  const replies: { event: SessionEvent; mine: boolean }[] = [];
  for (const message of messages) {
    const event = sessionEvent(message);
    if (!event) continue;
    const mine = message.direction === "out";
    if (event.action !== "suggest") {
      replies.push({ event, mine });
      continue;
    }
    if (!latest || event.revision > latest.offer.revision ||
        (event.revision === latest.offer.revision && event.id > latest.offer.id)) {
      latest = { offer: event, mine, state: "pending" };
      conflict = false;
    } else if (event.revision === latest.offer.revision && event.id === latest.offer.id &&
               (mine !== latest.mine || !sameOffer(event, latest.offer))) {
      // A reused ID with inconsistent terms or direction is never confirmable.
      conflict = true;
    }
  }
  if (!latest) return null;
  if (conflict) return { ...latest, state: "closed" };
  let cancelled = false;
  for (const { event, mine } of replies) {
    if (!sameOffer(event, latest.offer)) continue;
    const author = mine === latest.mine;
    if (event.action === "cancel") cancelled = true;
    if ((author && event.action === "withdraw") || (!author && event.action === "decline")) {
      latest.state = "closed";
      break;
    }
    if (!author && event.action === "accept") latest.state = "confirmed";
  }
  if (cancelled && latest.state === "confirmed") latest.state = "closed";
  return latest;
}

export function activeSession(last: PrivateSession | null, now: number) {
  if (!last || last.state === "closed") return null;
  const { startsAt, minutes } = last.offer;
  return now < startsAt + (last.state === "confirmed" ? minutes * 60_000 : 0) ? last : null;
}

// Start above older proposals even if this device has no local history.
// A counter must also advance past any clock skew on the other device.
export function nextRevision(last: PrivateSession | null, now: number) {
  return Math.max(now, (last?.offer.revision ?? 0) + 1);
}

export function canSendSession(event: SessionEvent, last: PrivateSession | null, now: number) {
  const active = activeSession(last, now);
  if (event.action === "suggest") {
    return event.startsAt > now && Number.isSafeInteger(event.revision) && event.revision > (last?.offer.revision ?? 0) &&
      event.id !== last?.offer.id &&
      (!active || event.startsAt !== active.offer.startsAt || event.minutes !== active.offer.minutes);
  }
  if (!active || !sameOffer(event, active.offer)) return false;
  if (active.state === "confirmed") return event.action === "cancel";
  return active.mine ? event.action === "withdraw" : event.action === "accept" || event.action === "decline";
}

export function sessionCalendar(plan: PrivateSession, now: number) {
  if (plan.state !== "confirmed" || !activeSession(plan, now)) return null;
  const { id, startsAt, minutes } = plan.offer;
  const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  // No profile text, names, handles, account IDs or conversation links.
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Katarou//Exchange//EN",
    "BEGIN:VEVENT", `UID:${id}@katarou.invalid`, `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(startsAt)}`, `DTEND:${utc(startsAt + minutes * 60_000)}`,
    "SUMMARY:Katarou", "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
