import { describe, expect, it } from "vitest";
import { AVATARS, BIO_MAX, INTERESTS, ProfileInputSchema, cefrAtLeast } from "@exchange/shared";
import { MESSAGES } from "../i18n";
import { COUNTRY_CODES, locationLabel } from "./location";

const base = {
  display_name: "M", handle: "m_1", bio: null, native_langs: ["fr"],
  learning_langs: [{ code: "es", level: null }], country: null, timezone: null, visibility: "hidden",
};

describe("Editorial profiles", () => {
  it("allows a private profile with no prose or estimated proficiency", () => {
    expect(ProfileInputSchema.parse(base)).toEqual({ ...base, city: null, avatar: null });
    expect(cefrAtLeast(null, "A1")).toBe(false);
    expect(ProfileInputSchema.safeParse({ ...base, native_langs: ["es"] }).success).toBe(false);
  });

  it("accepts existing longer descriptions up to the database limit", () => {
    expect(ProfileInputSchema.safeParse({ ...base, bio: "文".repeat(BIO_MAX) }).success).toBe(true);
    expect(ProfileInputSchema.safeParse({ ...base, bio: "文".repeat(BIO_MAX + 1) }).success).toBe(false);
  });

  it.each(["www.example.com", "@contact", "5551234567", "a\nb", "a".repeat(81)])("rejects invalid city %s", city => {
    expect(ProfileInputSchema.safeParse({ ...base, city }).success).toBe(false);
  });

  it("accepts city and country independently and displays either in the interface language", () => {
    expect(new Set(COUNTRY_CODES).size).toBe(249);
    expect(locationLabel(ProfileInputSchema.parse({ ...base, city: "京都" }), "en")).toBe("京都");
    expect(locationLabel(ProfileInputSchema.parse({ ...base, country: "CA" }), "ja")).toBe("カナダ");
    expect(locationLabel(ProfileInputSchema.parse(base), "en")).toBe("");
  });

  it.each(["en", "ja"] as const)("explains location privacy and labels every choice in %s", locale => {
    const strings = MESSAGES[locale];
    expect(strings["pr.copies"]).toMatch(/download|ダウンロード/);
    expect(strings["pr.locationHint"]).toMatch(/profile|プロフィール/);
    for (const a of AVATARS) expect(strings[`avatar.${a}`]).toBeTruthy();
    for (const i of INTERESTS) expect(strings[`interest.${i}`]).toBeTruthy();
  });
});
