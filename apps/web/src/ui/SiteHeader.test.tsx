import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../i18n";
import { SiteHeader } from "./SiteHeader";

function header(path: string, signedIn: boolean, language = "en") {
  vi.stubGlobal("navigator", { language });
  vi.stubGlobal("document", { documentElement: { lang: "" } });
  const onSignOut = vi.fn();
  const view = create(
    <MemoryRouter initialEntries={[path]}>
      <LocaleProvider>
        <SiteHeader signedIn={signedIn} onSignOut={onSignOut} />
      </LocaleProvider>
    </MemoryRouter>,
  );
  return { view, onSignOut };
}

function links(view: ReactTestRenderer) {
  return view.root.findByType("nav").findAllByType("a");
}

describe("Editorial navigation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["/", "/"], ["/matches", "/matches"], ["/saved", "/saved"], ["/me", "/me"], ["/messages", "/messages"],
    ["/messages/requests", "/messages"], ["/messages/peer", "/messages"],
  ])("marks just the current destination on %s", (path, current) => {
    const { view } = header(path, true);
    const active = links(view).filter(link => link.props["aria-current"] === "page");
    expect(active.map(link => link.props.href)).toEqual([current]);
    expect(view.root.findByProps({ className: "wordmark" }).props.to).toBe("/");
    view.unmount();
  });

  it("keeps the same destinations for guests and members and offers the correct account action", () => {
    const guest = header("/", false).view;
    const { view, onSignOut } = header("/", true);
    const destinations = links(view).map(a => a.props.href);
    expect(destinations).toEqual(["/", "/matches", "/saved", "/messages", "/me"]);
    expect(links(guest).map(a => a.props.href)).toEqual(destinations);
    expect(guest.root.findByProps({ to: "/signin" })).toBeDefined();
    expect(view.root.findAllByProps({ to: "/signin" })).toHaveLength(0);
    act(() => view.root.findByType("button").props.onClick());
    expect(onSignOut).toHaveBeenCalledOnce();
    guest.unmount();
    view.unmount();
  });

  it("localizes navigation and avoids linking the sign-in form to itself", () => {
    const { view } = header("/signin", false, "ja-JP");
    expect(view.root.findAllByProps({ to: "/signin" })).toHaveLength(0);
    expect(view.root.findByType("select").props["aria-label"]).toBe("表示言語");
    expect(links(view).map(a => a.children.at(-1))).toEqual(["探す", "マッチ", "保存済み", "メッセージ", "プロフィール"]);
    view.unmount();
  });
});
