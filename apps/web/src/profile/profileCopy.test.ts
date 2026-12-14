import { describe, expect, it } from "vitest";
import { profileTextViolation } from "@exchange/shared";
import { MESSAGES } from "../i18n";
import { BIO_MAX } from "./limits";

// The guided bio prompts and the no-photos note (TASK-2, decision-3).

describe("the bio prompts", () => {
  for (const locale of ["en", "ja"] as const) {
    const m = MESSAGES[locale];

    it(`${locale}: the example bio fits the counter and would pass the text checks`, () => {
      expect(m["pr.bioPlaceholder"].length).toBeLessThanOrEqual(BIO_MAX);
      expect(profileTextViolation(m["pr.bioPlaceholder"])).toBeNull();
    });

    it(`${locale}: the hint states the limit`, () => {
      expect(m["pr.bioHint"]).toContain("{max}");
    });

    it(`${locale}: the new copy does not name the product`, () => {
      for (const k of ["pr.bioHint", "pr.bioPlaceholder", "pr.noPhotos"] as const) {
        expect(m[k], k).not.toMatch(/katarou|語ろう/i);
      }
    });
  }

  it("covers studying, topics and call rhythm", () => {
    const hint = MESSAGES.en["pr.bioHint"];
    expect(hint).toMatch(/studying/);
    expect(hint).toMatch(/topics/);
    expect(hint).toMatch(/how often/);
  });
});
