import { describe, expect, it } from "vitest";
import type { SnapshotProfile } from "@exchange/shared";
import { rankPartners, type ViewerLangs } from "./search";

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
