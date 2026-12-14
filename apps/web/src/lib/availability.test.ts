import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE, PracticeSchema, type Practice, type SnapshotProfile } from "@exchange/shared";
import { compareSchedules } from "./availability";
import { rankPartners } from "./search";

const week = Date.parse("2026-12-14T00:00:00Z");
const hours = (timezone: string, ...slots: Practice["slots"]) =>
  ({ timezone, practice: { ...DEFAULT_PRACTICE, slots } });
const range = (start: string, end: string) => ({ start: Date.parse(start), end: Date.parse(end) });

describe("weekly practice hours", () => {
  it("matches on different local weekdays and supports quarter-hour offsets", () => {
    const compare = compareSchedules(hours("America/Los_Angeles", [1, 1080, 1170]), week);
    expect(compare(hours("Asia/Kathmandu", [2, 465, 525]))).toEqual([
      range("2026-12-15T02:00Z", "2026-12-15T03:00Z"),
    ]);
  });
  it("skips missing spring hours and handles repeated fall hours", () => {
    const sunday = hours("America/New_York", [0, 60, 180]);
    const utc = hours("UTC", [0, 0, 720]);
    expect(compareSchedules(sunday, Date.parse("2026-03-08T00:00Z"))(utc)).toEqual([
      range("2026-03-08T06:00Z", "2026-03-08T07:00Z"),
    ]);
    expect(compareSchedules(sunday, Date.parse("2026-11-01T00:00Z"))(utc)).toEqual([
      range("2026-11-01T05:00Z", "2026-11-01T08:00Z"),
    ]);
  });
  it("joins adjacent or duplicated ranges and respects both session lengths", () => {
    const mine = hours("UTC", [2, 60, 120], [2, 120, 150], [2, 90, 120]);
    mine.practice.duration = 60;
    const compare = compareSchedules(mine, week);
    expect(compare(hours("UTC", [2, 60, 105]))).toEqual([]);
    expect(compare(hours("UTC", [2, 45, 165]))).toEqual([
      range("2026-12-15T01:00Z", "2026-12-15T02:30Z"),
    ]);
    const long = hours("UTC", [2, 75, 150]);
    long.practice.duration = 90;
    expect(compare(long)).toEqual([]);
  });
  it("keeps unscheduled and legacy profiles distinct from conflicts", () => {
    const mine = hours("UTC", [2, 780, 900]);
    const compare = compareSchedules(mine, week);
    expect(compare({})).toBeNull();
    expect(compare(hours("bad/zone", [2, 780, 900]))).toBeNull();
    expect(compareSchedules(null, week)(mine)).toBeNull();
    expect(compare(hours("UTC", [2, 900, 960]))).toEqual([]);
  });
  it("validates shared types before submission", () => {
    expect(PracticeSchema.safeParse(hours("UTC", [6, 1425, 1440]).practice).success).toBe(true);
    for (const slots of [[[7, 0, 60]], [[0, 0, 65]], [[2, 60, 60]], [[3, 60, 1500]]]) {
      expect(PracticeSchema.safeParse({ ...DEFAULT_PRACTICE, slots }).success).toBe(false);
    }
    expect(PracticeSchema.safeParse({ ...DEFAULT_PRACTICE, formats: ["other"] }).success).toBe(false);
  });
});

const viewer = {
  id: "self", native_langs: ["es"], learning_langs: [{ code: "fr", level: "B2" as const }],
  ...hours("America/Argentina/Buenos_Aires", [2, 1080, 1140]),
};
viewer.practice.formats = ["voice"];
viewer.practice.duration = 45;
viewer.practice.frequency = "weekly";

function candidate(id: string, extra: Partial<SnapshotProfile> = {}): SnapshotProfile {
  return {
    id, handle: id, display_name: id, country: null, bio: null, native_langs: ["fr"],
    learning_langs: [{ code: "es", level: "B1" }], updated_at: "2026-11-01T12:00Z",
    activity: "week", ...hours("Europe/Paris", [2, 1320, 1380]), ...extra,
  };
}
describe("directory match quality", () => {
  const people = [
    candidate("conflict", { ...hours("UTC", [6, 60, 120]), updated_at: "2026-12-14T00:00Z" }),
    candidate("unknown", { practice: null }),
    candidate("today", { activity: "day" }),
    candidate("older", { activity: "fortnight" }),
    candidate("ideal", { practice: { ...viewer.practice, slots: [[2, 1320, 1380]] } }),
    candidate("one-way", { learning_langs: [] }),
    candidate("inactive", { activity: "month" }),
  ];
  it("ranks reciprocal, compatible hours, preferences and activity before profile edit dates", () => {
    const result = rankPartners(people, viewer, {}, week);
    expect(result.map(r => r.profile.id)).toEqual(["ideal","today","older","unknown","conflict","one-way"]);
  });
  it("combines mutual, time, activity, format, duration and frequency filters", () => {
    const result = rankPartners(people, viewer, {
      mutualOnly: true, overlapOnly: true, activity: "week", format: "voice", duration: 45, frequency: "weekly",
    }, week);
    expect(result.map(r => r.profile.id)).toEqual(["ideal"]);
    expect(rankPartners(people, viewer, { overlapOnly: true }, week)).toHaveLength(4);
    expect(rankPartners(people, viewer, { activity: "month" }, week)).toHaveLength(7);
    expect(rankPartners(people, null, { activity: "week" }, week)).toHaveLength(5);
  });
});
