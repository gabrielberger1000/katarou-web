import { useState } from "react";
import { act, create } from "react-test-renderer";
import { describe, expect, it } from "vitest";
import type { DirectoryFilters } from "../lib/search";
import { DirectoryTools } from "./DirectoryTools";

function setup(member = false) {
  let current: DirectoryFilters = {};
  function Harness() {
    const [filters, change] = useState<DirectoryFilters>({});
    current = filters;
    return <DirectoryTools filters={filters} change={change} count={1}
      members={member} hasProfile={member} countries={["CO", "ES"]} cities={["Bogotá", "Sevilla"]} />;
  }
  const view = create(<Harness />);
  const root = view.root;
  const pair = root.findByProps({ className: "language-pair" });
  const choose = (index: number, value: string) => {
    act(() => pair.findAllByType("select")[index]!.props.onChange({ target: { value } }));
  };
  return { view, root, pair, choose, filters: () => current };
}

describe("Editorial directory controls", () => {
  it("maps the viewer's choices to the partner's languages and swaps them without losing the query", () => {
    const { view, root, pair, choose, filters } = setup();
    expect(pair.findAllByProps({ className: "lab" }).map(l => l.children[0])).toEqual(["I speak", "I’m learning"]);
    expect(pair.findAllByType("select").map(s => s.props.value)).toEqual(["", ""]);
    choose(0, "en");
    choose(1, "cy");
    act(() => root.findByProps({ type: "search" }).props.onChange({ target: { value: "Ceri" } }));
    expect(filters()).toEqual({ theyWant: "en", theySpeak: "cy", text: "Ceri" });
    act(() => pair.findByType("button").props.onClick());
    expect(filters()).toEqual({ theyWant: "cy", theySpeak: "en", text: "Ceri" });
    choose(0, "");
    expect(filters().theyWant).toBeUndefined();
    view.unmount();
  });

  it("applies independent refinements, removes one at a time and resets without changing the pair or query", () => {
    const { view, root, choose, filters } = setup(true);
    const open = () => act(() => root.findByProps({ "aria-haspopup": "dialog" }).props.onClick());
    const input = (name: string, value: string) =>
      act(() => root.findByProps({ name }).props.onChange({ target: { value } }));
    const apply = () => act(() => root.findByType("form").props.onSubmit({ preventDefault() {} }));
    choose(0, "fr");
    choose(1, "es");
    act(() => root.findByProps({ type: "search" }).props.onChange({ target: { value: "Inés" } }));
    open();
    input("city", "Bogotá");
    input("country", "ES");
    input("minLevel", "B1");
    expect(filters().country).toBeUndefined();
    expect(root.findByProps({ name: "city" }).props.value).toBe("Bogotá");
    apply();
    expect(filters()).toMatchObject({ city: "Bogotá", country: "ES", minLevel: "B1" });
    act(() => root.findByProps({ "aria-label": "Remove Country · Spain" }).props.onClick());
    expect(filters().country).toBeUndefined();
    expect(filters().city).toBe("Bogotá");
    open();
    input("city", "Sevilla");
    act(() => root.findByProps({ "aria-label": "Close" }).props.onClick());
    expect(filters().city).toBe("Bogotá");
    open();
    act(() => root.findByType("form").findByProps({ type: "button" }).props.onClick());
    apply();
    expect(filters()).toEqual({ theyWant: "fr", theySpeak: "es", text: "Inés" });
    view.unmount();
  });

  it.each([false, true])("respects the directory tier and has no schedule controls (member %s)", member => {
    const { view, root } = setup(member);
    act(() => root.findByProps({ "aria-haspopup": "dialog" }).props.onClick());
    const dialog = root.findByType("dialog");
    const names = dialog.findAll(n => !!n.props.name).map(n => n.props.name);
    expect(names).toEqual(member
      ? ["country", "city", "minLevel", "format", "interest", "activity", "beginner", "mutualOnly"]
      : ["country", "city", "minLevel", "activity"]);
    view.unmount();
  });
});
