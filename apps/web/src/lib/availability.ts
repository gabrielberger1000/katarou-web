import type { Practice } from "@exchange/shared";

type Schedule = { timezone?: string | null; practice?: Practice | null };
export interface Window { start: number; end: number }
const QUARTER = 15 * 60_000;
const WEEK = 7 * 96;

// Walk real instants, never parse a possibly missing or repeated local time.
// Each time zone needs just one translation per relevant instant per search.
function localMinute(zone: string) {
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, weekday: "short", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
  });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (ms: number) => {
    const parts = clock.formatToParts(ms);
    const get = (type: string) => parts.find(p => p.type === type)!.value;
    return days.indexOf(get("weekday")) * 1440 + Number(get("hour")) * 60 + Number(get("minute"));
  };
}

function available(slots: Practice["slots"], minute: number) {
  return slots.some(([day, start, end]) => minute >= day * 1440 + start && minute < day * 1440 + end);
}

/** null = unspecified schedule, [] = known conflict. Results are UTC instants. */
export function compareSchedules(viewer: Schedule | null, now: number) {
  const times: number[] = [];
  const zones = new Map<string, number[] | null>();
  const mine = viewer?.practice;
  if (viewer?.timezone && mine?.slots.length) {
    try {
      const local = localMinute(viewer.timezone);
      const start = Math.ceil(now / QUARTER) * QUARTER;
      for (let i = 0; i < WEEK; i++) {
        const ms = start + i * QUARTER;
        if (available(mine.slots, local(ms))) times.push(ms);
      }
    } catch { return () => null; } // Legacy time zone unsupported by this browser.
  }
  return (other: Schedule): Window[] | null => {
    const zone = other.timezone;
    const theirs = other.practice;
    if (!zone || !theirs?.slots.length || !viewer?.timezone || !mine?.slots.length) return null;
    if (!zones.has(zone)) {
      try { zones.set(zone, times.map(localMinute(zone))); }
      catch { zones.set(zone, null); }
    }
    const minutes = zones.get(zone);
    if (!minutes) return null;
    const windows: Window[] = [];
    for (let i = 0; i < times.length; i++) {
      if (!available(theirs.slots, minutes[i]!)) continue;
      const ms = times[i]!;
      const previous = windows.at(-1);
      if (previous?.end === ms) previous.end += QUARTER;
      else windows.push({ start: ms, end: ms + QUARTER });
    }
    const needed = Math.max(mine.duration, theirs.duration, 15) * 60_000;
    return windows.filter(w => w.end - w.start >= needed);
  };
}

export function preferenceFit(a?: Practice | null, b?: Practice | null) {
  if (!a || !b) return 0;
  let fit = 0;
  if (a.frequency !== "any" && b.frequency !== "any") fit += a.frequency === b.frequency ? 1 : -1;
  if (a.duration && b.duration) fit += a.duration === b.duration ? 1 : -1;
  if (a.formats.length && b.formats.length) fit += a.formats.some(f => b.formats.includes(f)) ? 1 : -1;
  return fit;
}
