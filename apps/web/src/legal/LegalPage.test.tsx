import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider, type Locale } from "../i18n";
import { NUDGE_WINDOW } from "../lib/safetyNudge";
import { LegalPage } from "./LegalPage";
import { OPERATOR, POLICY_LINKS } from "./legal";

const configured = { ...OPERATOR };
afterEach(() => {
  Object.assign(OPERATOR, configured);
  vi.unstubAllGlobals();
});

function render(locale: Locale) {
  vi.stubGlobal("navigator", { language: locale });
  return renderToStaticMarkup(
    <StaticRouter location="/privacy">
      <LocaleProvider><LegalPage /></LocaleProvider>
    </StaticRouter>,
  );
}

describe.each(["en", "ja"] as const)("Privacy and Terms in %s", locale => {
  it("links every section to a single focusable target, including existing deep links", () => {
    const page = render(locale);
    const ids = [...page.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
    expect(ids).toHaveLength(18);
    expect(ids).toEqual(expect.arrayContaining(["screening", "source", "delete", "contact"]));
    for (const id of ["privacy", "terms", ...ids]) {
      expect(page).toContain('href="/privacy#' + id + '"');
      expect(page.match(new RegExp(' id="' + id + '"', "g"))).toHaveLength(1);
      expect(page).toMatch(new RegExp('<(?:section|h2)(?=[^>]*id="' + id + '")[^>]*tabindex="-1"', "i"));
    }
    expect(page).toContain('href="/privacy#top"');
  });

  it("shows the operator, localized law and a working contact link when supplied", () => {
    const governingLaw = { en: "the laws of Example", ja: "サンプル国の法律" };
    Object.assign(OPERATOR, { name: "A & B", contact: "hello+privacy@example.org", governingLaw });
    const page = render(locale);
    expect(page).toContain("A &amp; B");
    expect(page).toContain(governingLaw[locale]);
    expect(page).toContain('href="mailto:hello+privacy@example.org">hello+privacy@example.org</a>');
    expect(page).not.toContain('class="tbd"');
  });

  it("shows visible markers for incomplete fields without exposing an invalid link", () => {
    Object.assign(OPERATOR, { name: " ", contact: "unset", governingLaw: { en: "Law", ja: "" } });
    const page = render(locale);
    expect(page.match(/class="tbd"/g)).toHaveLength(3);
    expect(page).not.toContain("mailto:");
  });

  it("distinguishes local checks, server-readable proposals and reported content", () => {
    const page = render(locale);
    expect(page).toContain(locale === "en" ? `first ${NUDGE_WINDOW} incoming` : `最大${NUDGE_WINDOW}件`);
    expect(page).toContain(locale === "en" ? "runs on your device" : "端末内で");
    expect(page).toContain(locale === "en" ? "Time suggestions and replies in chat are end-to-end encrypted" : "チャットでの日時の提案と返事");
    expect(page).toContain(locale === "en" ? "calendar file" : "カレンダーファイル");
    expect(page).toContain(locale === "en" ? "server can read the session details" : "サーバーで読み取れます");
    expect(page).toContain(locale === "en" ? "reason and any note" : "理由と任意で書いたメモ");
    expect(page).toContain(locale === "en" ? "integrity check failed" : "整合性チェックに失敗");
    expect(page).not.toMatch(/messages are never screened|メッセージがチェックされることはありません/);
  });

  it("links the active provider policies and omits the retired font provider", () => {
    const page = render(locale);
    expect(page).not.toContain("Google Fonts");
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    for (const url of Object.values(POLICY_LINKS)) expect(page).toContain(`href="${url}"`);
  });
});
