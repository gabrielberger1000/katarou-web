import { describe, expect, it } from "vitest";
import type { SessionEvent } from "@exchange/shared";
import type { StoredMessage } from "./mstore";
import {
  activeSession, canSendSession, currentSession, decodeSession, displayChat, encodeChat,
  encodeSession, nextRevision, sessionCalendar,
} from "./privateSession";
import { sessionRange } from "../exchange/SessionTime";

const now = Date.UTC(2026, 9, 30);
const offer: SessionEvent = {
  action: "suggest", id: crypto.randomUUID(), revision: 1, minutes: 60,
  startsAt: Date.UTC(2026, 10, 1, 5, 30),
};
const counter = { ...offer, revision: 2, id: crypto.randomUUID(), startsAt: offer.startsAt + 3600000 };
function message(direction: "in" | "out", action: SessionEvent["action"] = "suggest", base = offer): StoredMessage {
  return { peerId: "other", createdAt: new Date(now).toISOString(), direction, frankingValid: true,
    text: encodeSession({ ...base, action }) };
}

describe("private session messages", () => {
  it("keeps pasted commands inert and leaves ordinary text alone", () => {
    for (const text of ["مرحبا", "Katarou/1/text:hello", encodeSession(offer)]) {
      expect(decodeSession(encodeChat(text))).toBeNull();
      expect(displayChat(encodeChat(text))).toBe(text);
    }
  });

  it("ignores malformed, unverified and unreadable events", () => {
    const incoming = message("in");
    for (const bad of [
      { frankingValid: false }, { frankingValid: undefined }, { unreadable: true },
      { text: incoming.text.slice(0, -1) }, { text: incoming.text.replace("60}", "65}") },
      { text: incoming.text.replace("suggest", "confirm") }, { text: incoming.text + " " },
    ]) expect(currentSession([{ ...incoming, ...bad }])).toBeNull();
    expect(() => encodeSession({ ...offer, startsAt: NaN })).toThrow();
    expect(() => encodeSession({ ...offer, startsAt: Date.UTC(10000, 0, 1) })).toThrow();
    expect(() => encodeSession({ ...offer, minutes: 0 } as unknown as SessionEvent)).toThrow();
  });

  it("only the recipient can accept or decline, only the author can withdraw", () => {
    const sent = currentSession([message("out")]);
    const received = currentSession([message("in")]);
    for (const action of ["decline", "accept", "withdraw", "cancel"] as const) {
      expect(canSendSession({ ...offer, action }, sent, now)).toBe(action === "withdraw");
      expect(canSendSession({ ...offer, action }, received, now)).toBe(action === "accept" || action === "decline");
    }
    expect(currentSession([message("in"), message("in", "accept"), message("out", "withdraw")])?.state).toBe("pending");
    expect(currentSession([message("in"), message("out", "decline")])?.state).toBe("closed");
    expect(currentSession([message("out"), message("out", "withdraw")])?.state).toBe("closed");
  });

  it("binds confirmation to one exact offer and rejects reused identities", () => {
    const mine = message("out");
    for (const changed of [{ minutes: 30 as const }, { id: crypto.randomUUID() },
      { revision: 4 }, { startsAt: counter.startsAt }]) {
      expect(currentSession([mine, message("in", "accept", { ...offer, ...changed })])?.state).toBe("pending");
    }
    expect(currentSession([mine, message("in"), message("in", "accept")])?.state).toBe("closed");
    expect(currentSession([message("in", "accept")])).toBeNull();
  });

  it("keeps newer suggestions pending despite older replies, even in reverse delivery order", () => {
    const messages = [message("out"), message("in", "suggest", counter), message("in", "accept")];
    for (const list of [messages, [...messages].reverse()]) {
      const current = currentSession(list);
      expect(current).toMatchObject({ state: "pending", mine: false, offer: counter });
      expect(canSendSession({ ...offer, action: "accept" }, current, now)).toBe(false);
    }
    const agreed = currentSession([...messages, message("out", "accept", counter)]);
    expect(agreed?.state).toBe("confirmed");
    expect(canSendSession({ ...counter, action: "cancel" }, agreed, now)).toBe(true);
    expect(canSendSession({ ...counter, action: "withdraw" }, agreed, now)).toBe(false);
  });

  it("resolves concurrent suggestions consistently and gives withdrawal and cancellation priority", () => {
    const simultaneous = { ...counter, revision: 1 };
    const a = currentSession([message("out"), message("in", "suggest", simultaneous)]);
    const b = currentSession([message("out", "suggest", simultaneous), message("in")]);
    expect(a?.offer).toEqual(b?.offer);
    expect(a?.mine).toBe(!b?.mine);
    for (const closing of [message("out", "withdraw"), message("in", "cancel"), message("out", "cancel")]) {
      expect(currentSession([closing, message("out"), message("in", "accept")])?.state).toBe("closed");
    }
  });

  it("advances across clock skew and can suggest again after local history was cleared", () => {
    const older = { ...offer, revision: now };
    const first = currentSession([message("in", "suggest", older)]);
    expect(nextRevision(first, now - 20000)).toBe(now + 1);
    const fresh = { ...counter, revision: nextRevision(null, now + 60000) };
    expect(currentSession([message("in", "suggest", older), message("out", "suggest", fresh)])?.offer).toEqual(fresh);
  });

  it("requires a new future time or duration and expires controls without deleting chat", () => {
    const pending = currentSession([message("in")]);
    const agreed = currentSession([message("in"), message("out", "accept")]);
    expect(canSendSession(offer, null, offer.startsAt)).toBe(false);
    expect(canSendSession(counter, agreed, now)).toBe(true);
    expect(canSendSession({ ...counter, startsAt: offer.startsAt }, agreed, now)).toBe(false);
    expect(activeSession(pending, offer.startsAt)).toBeNull();
    expect(activeSession(agreed, offer.startsAt)).toEqual(agreed);
    expect(activeSession(agreed, offer.startsAt + 3600000)).toBeNull();
  });

  it("shows both offsets in a repeated hour and exports only an agreed session as UTC", () => {
    const { range } = sessionRange(offer.startsAt, 60, "America/Toronto", "en");
    expect(range).toContain("GMT-4");
    expect(range).toContain("GMT-5");
    expect(sessionCalendar(currentSession([message("in")])!, now)).toBeNull();
    const agreed = currentSession([message("in"), message("out", "accept")])!;
    const calendar = sessionCalendar(agreed, now);
    expect(calendar).toContain("DTSTART:20261101T053000Z\r\nDTEND:20261101T063000Z");
    expect(calendar).toContain("SUMMARY:Katarou\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n");
    expect(sessionCalendar(agreed, counter.startsAt)).toBeNull();
  });
});
