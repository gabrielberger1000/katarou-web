import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE, type SnapshotProfile } from "@exchange/shared";
import { criteria, matchPartners, removePreference, savedPartners, type Preferences } from "./matches";

const me = {
  id: "me", native_langs: ["fr", "pt"],
  learning_langs: [{ code: "es", level: null }, { code: "de", level: null }],
};
const person = (id: string, extra: Partial<SnapshotProfile> = {}): SnapshotProfile => ({
  id, handle: id, display_name: id, native_langs: ["es"], learning_langs: [{ code: "fr", level: null }],
  country: null, bio: null, timezone: null, updated_at: "2026-01-01T00:00:00Z", ...extra,
});
const empty: Preferences = { required: [] };
const prefs: Preferences = { format: "text", level: "B1", interest: "reading", beginner: true, required: [] };
const all = person("all", {
  learning_langs: [{ code: "fr", level: "B1" }],
  practice: { ...DEFAULT_PRACTICE, formats: ["text", "voice"] },
  interests: ["reading"], welcomes_beginners: true,
});
const oneEach = [
  person("format", { practice: all.practice }), person("level", { learning_langs: all.learning_langs }),
  person("interest", { interests: all.interests }), person("beginner", { welcomes_beginners: true }),
];
const pool = [person("unknown"), ...oneEach, all];
const ids = (rows: { profile: SnapshotProfile }[]) => rows.map(r => r.profile.id);

describe("reciprocal recommendations", () => {
  it("uses all real combinations and never suggests a one-way match or the viewer", () => {
    const people = [person("me"), person("one"), person("two", { native_langs: ["de"],
      learning_langs: [{ code: "pt", level: null }] }), person("partial", { native_langs: ["ar"] })];
    expect(ids(matchPartners(people, me, {}, empty)).sort()).toEqual(["one", "two"]);
    expect(ids(matchPartners(people, me, { theyWant: "pt" }, empty))).toEqual(["two"]);
    expect(ids(matchPartners(people, me, { theySpeak: "ar" }, empty))).toEqual(["partial"]);
    expect(matchPartners(people, null, { theySpeak: "ar" }, empty)).toEqual([]);
    expect(ids(matchPartners(people, null, { theySpeak: "ar", theyWant: "fr" }, empty))).toEqual(["partial"]);
  });

  it("compares exact levels only in reciprocal languages and explains the chosen pair", () => {
    const speaker = person("speaker", { learning_langs: [
      { code: "fr", level: "C1" }, { code: "pt", level: "B1" }, { code: "it", level: "A1" },
    ] });
    const rows = matchPartners([speaker], me, {}, prefs);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pair: { you: "pt" }, evidence: { matches: ["level"], language: "pt", level: "B1" } });
    const selected = matchPartners([speaker], me, { theyWant: "fr" }, prefs);
    expect(selected[0]?.evidence).toMatchObject({ matches: [], language: "fr", level: "C1" });
    expect(matchPartners([speaker], me, {}, { level: "A1", required: ["level"] })).toHaveLength(0);
  });

  it("gives exactly one point per explicit preference and keeps incomplete profiles", () => {
    const rows = matchPartners(pool, me, {}, prefs, 0);
    expect(rows.map(r => r.evidence.matches.length)).toEqual([4, 1, 1, 1, 1, 0]);
    expect(rows.at(-1)?.evidence).toMatchObject({ gaps: criteria, level: null });
    expect(ids(rows.slice(1, 5))).toEqual(ids(matchPartners(oneEach, me, {}, empty, 0)));
    expect(matchPartners([all], me, {}, empty)[0]?.evidence).toMatchObject({ matches: [], gaps: [] });
  });

  it.each(criteria)("excludes only by explicit requirement for %s and clears that requirement on removal", key => {
    const required: Preferences = { ...prefs, required: [key] };
    expect(ids(matchPartners(pool, me, {}, required))).toEqual(["all", key]);
    const relaxed = removePreference(required, key);
    expect(relaxed[key]).toBeUndefined();
    expect(relaxed.required).toEqual([]);
    expect(matchPartners(pool, me, {}, relaxed)).toHaveLength(pool.length);
  });

  it("ignores location, prose, illustrations, activity, schedule, edits and publication order", () => {
    const changed = pool.map(p => ({ ...p, bio: "Reading", city: "Tunis", country: "TN", avatar: "map" as const,
      activity: p.id === "level" ? "day" as const : "month" as const,
      practice: { ...(p.practice ?? DEFAULT_PRACTICE), slots: [[0, 0, 60] as [number, number, number]] },
      updated_at: "2026-10-01T00:00:00Z",
    })).reverse();
    expect(ids(matchPartners(changed, me, {}, prefs, 42000))).toEqual(ids(matchPartners(pool, me, {}, prefs, 0)));
  });

  it("resolves saved IDs against current profiles in save order across languages and all activity bands", () => {
    const other = person("other", { native_langs: ["ko"], activity: "month", display_name: "Renamed" });
    const rows = savedPartners([...pool, other, person("me")], me, ["missing", "other", "me", "all"]);
    expect(ids(rows)).toEqual(["other", "all"]);
    expect(rows[0]?.profile.display_name).toBe("Renamed");
    expect(rows[0]?.pair).toBeNull();
  });
});
