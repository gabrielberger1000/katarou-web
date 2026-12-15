import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE, PracticeSchema, type Practice, type SnapshotProfile } from "@exchange/shared";
import { rankPartners } from "./search";

const week = Date.parse("2026-12-14T00:00:00Z");
const hours = (timezone: string, ...slots: Practice["slots"]) =>
  ({ timezone, practice: { ...DEFAULT_PRACTICE, slots } });
describe("legacy practice data", () => {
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
  it("orders by reciprocal languages and activity, ignoring previous schedules and format fit", () => {
    const result = rankPartners(people, viewer, {}, week);
    expect(result[0]!.profile.id).toBe("today");
    expect(result.slice(1, 4).map(r => r.profile.id).sort()).toEqual(["conflict", "ideal", "unknown"]);
    expect(result.slice(4).map(r => r.profile.id)).toEqual(["older", "one-way"]);
    const withoutPreferences = people.map(p => ({ ...p, practice: null, timezone: null }));
    expect(rankPartners(withoutPreferences, viewer, {}, week).map(r => r.profile.id)).toEqual(result.map(r => r.profile.id));
  });
  it("keeps explicit activity and format filters independent of scheduling", () => {
    const result = rankPartners(people, viewer, { mutualOnly: true, activity: "week", format: "voice" }, week);
    expect(result.map(r => r.profile.id)).toEqual(["ideal"]);
    expect(rankPartners(people, viewer, { activity: "month" }, week)).toHaveLength(7);
    expect(rankPartners(people, null, { activity: "week" }, week)).toHaveLength(5);
  });
});
