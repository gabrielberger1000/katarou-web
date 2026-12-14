import { useState } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, it, expect } from "vitest";
import { DEFAULT_PRACTICE, type PartnerSettings } from "@exchange/shared";
import { PracticeEditor } from "./PracticeEditor";

describe("partner preferences", () => {
  it("keeps mail opt-in separate from pausing introductions and editing practice times", () => {
    let latest!: PartnerSettings;
    function Editor() {
      const [settings, set] = useState<PartnerSettings>({
        practice: DEFAULT_PRACTICE, looking: true, email_locale: null,
      });
      latest = settings;
      return <PracticeEditor settings={settings} onChange={set} zone="Europe/Lisbon" />;
    }
    let view!: ReactTestRenderer;
    act(() => { view = create(<Editor />); });
    const inputs = () => view.root.findAllByType("input");
    const buttons = () => view.root.findAllByType("button");
    act(() => inputs()[1]!.props.onChange({ target: { checked: true } }));
    expect(latest.email_locale).toBe("en");
    act(() => inputs()[0]!.props.onChange({ target: { checked: false } }));
    expect(latest.looking).toBe(false);
    act(() => buttons().at(-1)!.props.onClick());
    act(() => view.root.findByProps({ "aria-label": "Start time" }).props.onChange({ target: { value: "1410" } }));
    expect(latest.practice.slots).toEqual([[1, 1410, 1440]]);
    act(() => inputs()[2]!.props.onChange({ target: { checked: true } }));
    expect(latest.practice.formats).toEqual(["voice"]);
    act(() => view.root.findByProps({ "aria-label": "Remove time" }).props.onClick());
    expect(latest.practice.slots).toEqual([]);
    expect(latest.email_locale).toBe("en");
    expect(latest.looking).toBe(false);
    act(() => view.unmount());
  });
});
