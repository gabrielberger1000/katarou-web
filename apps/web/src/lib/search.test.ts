import { describe, expect, it } from "vitest";
import type { SnapshotProfile } from "@exchange/shared";
import { initialLanguages, rankPartners, searchKey, type ViewerLangs } from "./search";

const person = (over: Partial<SnapshotProfile>): SnapshotProfile => ({
  id: crypto.randomUUID(),
  handle: "someone",
  display_name: "Someone",
  bio: null,
  country: null,
  timezone: null,
  native_langs: ["en"],
  learning_langs: [],
  updated_at: "2026-01-01T00:00:00.000Z",
  ...over,
});

// Viewer: native English, learning Japanese (B1).
const viewer: ViewerLangs = {
  id: "viewer-id",
  native_langs: ["en"],
  learning_langs: [{ code: "ja", level: "B1" }],
};

describe("rankPartners", () => {
  it("ranks reciprocal matches above one-way matches above unrelated", () => {
    const reciprocal = person({
      handle: "aiko",
      native_langs: ["ja"],
      learning_langs: [{ code: "en", level: "B2" }],
    });
    const oneWay = person({ handle: "kenji", native_langs: ["ja"] }); // teaches, learns nothing of mine
    const unrelated = person({ handle: "marta", native_langs: ["pl"] });

    const out = rankPartners([unrelated, oneWay, reciprocal], viewer);
    expect(out.map((r) => r.profile.handle)).toEqual(["aiko", "kenji", "marta"]);
    expect(out[0]?.score).toBe(2);
    expect(out[0]?.theyTeach).toEqual(["ja"]);
    expect(out[0]?.youTeach).toEqual(["en"]);
  });

  it("excludes the viewer's own profile", () => {
    const me = person({ id: "viewer-id", handle: "me" });
    expect(rankPartners([me], viewer)).toHaveLength(0);
  });

  it("applies theyWant with a minimum CEFR level", () => {
    const beginner = person({ handle: "b", learning_langs: [{ code: "en", level: "A1" }] });
    const advanced = person({ handle: "a", learning_langs: [{ code: "en", level: "C1" }] });

    const out = rankPartners([beginner, advanced], viewer, { theyWant: "en", minLevel: "B2" });
    expect(out.map((r) => r.profile.handle)).toEqual(["a"]);
  });

  it("mutualOnly keeps only score-2 results", () => {
    const reciprocal = person({
      handle: "aiko",
      native_langs: ["ja"],
      learning_langs: [{ code: "en", level: "B2" }],
    });
    const oneWay = person({ handle: "kenji", native_langs: ["ja"] });

    const out = rankPartners([reciprocal, oneWay], viewer, { mutualOnly: true });
    expect(out.map((r) => r.profile.handle)).toEqual(["aiko"]);
  });

  it("pairs any two languages, not only Japanese and English", () => {
    const pl = { id: "v2", native_langs: ["pl"], learning_langs: [{ code: "es", level: "A2" as const }] };
    const ines = person({ handle: "ines", native_langs: ["es"], learning_langs: [{ code: "pl", level: "A1" }] });
    expect(rankPartners([ines], pl)[0]?.pair).toEqual({ they: "es", you: "pl" });
  });

  it("assumes no languages for a visitor with no profile: no pairs, and mutualOnly is ignored", () => {
    // A ja/en profile used to get a 日本語 ⇄ English chip for signed-out
    // visitors (decision-2 drops that corridor default).
    const aiko = person({ handle: "aiko", native_langs: ["ja"], learning_langs: [{ code: "en", level: "B2" }] });
    const marta = person({ handle: "marta", native_langs: ["pl"] });

    const out = rankPartners([aiko, marta], null, { mutualOnly: true });
    expect(out.map((r) => r.profile.handle).sort()).toEqual(["aiko", "marta"]);
    expect(out.every((r) => r.pair === null && r.score === 0)).toBe(true);
  });

  it("free-text search matches bios case-insensitively", () => {
    const hit = person({ handle: "hit", bio: "I love Ghibli films and hiking." });
    const miss = person({ handle: "miss", bio: "Football and cooking." });
    const out = rankPartners([hit, miss], null, { text: "ghibli" });
    expect(out.map((r) => r.profile.handle)).toEqual(["hit"]);
  });
});

describe("Discover", () => {
  const me: ViewerLangs = { id: "me", native_langs: ["fr"], learning_langs: [{ code: "es", level: null }] };
  const base = person({
    native_langs: ["es"], learning_langs: [{ code: "fr", level: null }], activity: "week",
    practice: { slots: [], formats: ["text"], frequency: "any", duration: 0 },
  });
  const people: SnapshotProfile[] = [
    { ...base, id: "a", display_name: "Inés", city: "Bogotá", country: "CO", interests: ["reading"], welcomes_beginners: true },
    { ...base, id: "b", city: "Bogotá" },
    { ...base, id: "c", country: "CO", learning_langs: [{ code: "fr", level: "A1" }, { code: "de", level: "B2" }] },
    { ...base, id: "d", country: "ES", city: "Sevilla", interests: ["reading"], practice: null },
  ];
  const ids = (filter: Parameters<typeof rankPartners>[2], locale: "en" | "ja" = "en") =>
    rankPartners(people, me, filter, 0, locale).map(r => r.profile.id).sort();

  it("starts from the full saved language set, leaving guest choices open", () => {
    expect(initialLanguages(me)).toEqual({ theySpeak: "es", theyWant: "fr" });
    expect(initialLanguages({ ...me, native_langs: ["fr", "de"] })).toEqual({ mutualOnly: true });
    expect(initialLanguages(null)).toEqual({});
  });
  it("supports either location alone, both together, and mismatched combinations", () => {
    expect(ids({ city: " Bogota " })).toEqual(["a", "b"]);
    expect(ids({ country: "CO" })).toEqual(["a", "c"]);
    expect(ids({ country: "CO", city: "Bogotá" })).toEqual(["a"]);
    expect(ids({ country: "ES", city: "Bogotá" })).toEqual([]);
  });
  it("searches published text, localised names and interests, folding Latin accents only", () => {
    expect(ids({ text: "ines" })).toEqual(["a"]);
    expect(ids({ text: " BOGOTA " })).toEqual(["a", "b"]);
    expect(ids({ text: "colombia" })).toEqual(["a", "c"]);
    expect(ids({ text: "スペイン " }, "ja")).toEqual(["a", "b", "c", "d"]);
    expect(ids({ text: "コロンビア" }, "ja")).toEqual(["a", "c"]);
    expect(ids({ text: "読書" }, "ja")).toEqual(["a", "d"]);
    expect(searchKey("が")).not.toBe(searchKey("か"));
  });
  it("requires explicit preferences when filtering, without inferring a missing level", () => {
    expect(ids({ format: "text", interest: "reading", beginner: true })).toEqual(["a"]);
    expect(ids({ interest: "reading" })).toEqual(["a", "d"]);
    expect(ids({ minLevel: "B1", theyWant: "fr" })).toEqual([]);
    expect(ids({ minLevel: "B1", theyWant: "de" })).toEqual(["c"]);
  });
  it("gives the same eligibility and order with no prose, short prose and long prose, even if location and old hours change", () => {
    const order = (profiles: SnapshotProfile[]) => rankPartners(profiles, me, {}, 12345).map(r => r.profile.id);
    const variants = people.map((p, i) => ({
      ...p, bio: [null, "Hello", "Long ".repeat(200), null][i] ?? null,
      country: null, city: "Tokyo", avatar: "cup" as const, timezone: "UTC",
      practice: { ...base.practice!, slots: [[2, 60, 120] as [number, number, number]], duration: 60 },
    }));
    expect(order(variants)).toEqual(order(people));
    expect(order(variants.map((p, i) => ({ ...p, bio: variants[3 - i]!.bio })))).toEqual(order(people));
  });
  it("uses the selected reciprocal exchange for multilingual introductions", () => {
    const viewer = { ...me, native_langs: ["en", "fr"], learning_langs: [{ code: "de", level: null }, ...me.learning_langs] };
    const other = { ...base, native_langs: ["de", "es"], learning_langs: [{ code: "en", level: null }, ...base.learning_langs] };
    expect(rankPartners([other], viewer, { theySpeak: "es", theyWant: "fr" })[0]!.pair).toEqual({ they: "es", you: "fr" });
  });
});
