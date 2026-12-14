import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "../App";
import { LocaleProvider } from "../i18n";
import { LegalPage } from "./LegalPage";
import { CLIENT_SOURCE_URL } from "./legal";

vi.mock("../lib/supabase", () => ({ supabase: {} }));

describe("public client source", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["en", "Source code", "View the source code on GitHub"],
    ["ja", "ソースコード", "GitHubでソースコードを見る"],
  ])("links the footer and terms to the same client in %s", (language, footer, link) => {
    vi.stubGlobal("navigator", { language });
    const render = (body: React.ReactNode) => renderToStaticMarkup(
      <StaticRouter location="/privacy"><LocaleProvider>{body}</LocaleProvider></StaticRouter>,
    );
    expect(CLIENT_SOURCE_URL).toBe("https://github.com/gabrielberger1000/katarou-web");
    const anchor = (label: string) =>
      `<a href="${CLIENT_SOURCE_URL}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    const foot = render(<SiteFooter />);
    expect(foot).toContain(anchor(footer));
    expect(foot).toContain('href="/privacy"');
    const page = render(<LegalPage />);
    expect(page).toContain('id="source"');
    expect(page).toContain("AGPL-3.0-only");
    expect(page).toContain(anchor(link));
  });
});
