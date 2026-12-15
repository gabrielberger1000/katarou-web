import { useState } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, it, expect } from "vitest";
import { DEFAULT_PRACTICE, type PartnerSettings } from "@exchange/shared";
import { AccountPreferences, PracticeEditor } from "./PracticeEditor";

describe("partner preferences", () => {
  it("keeps notifications and pausing independent of optional interests and formats", () => {
    let latest!: PartnerSettings;
    function Editor() {
      const [settings, set] = useState<PartnerSettings>({
        practice: DEFAULT_PRACTICE, looking: true, email_locale: null, interests: [], welcomes_beginners: false,
      });
      latest = settings;
      return <>
        <AccountPreferences settings={settings} onChange={set} />
        <PracticeEditor settings={settings} onChange={set} />
      </>;
    }
    let view!: ReactTestRenderer;
    act(() => { view = create(<Editor />); });
    function click(label: string) {
      const input = view.root.findAllByType("label").find(l => l.children.includes(label))!.findByType("input");
      act(() => input.props.onChange({ target: { checked: !input.props.checked } }));
    }
    expect(view.root.findAllByType("select")).toHaveLength(0);
    click("Email me about new and accepted requests");
    click("Looking for partners");
    click("Voice");
    click("Music");
    click("Travel");
    click("Music");
    click("Beginners welcome");
    expect(latest).toEqual({
      practice: { ...DEFAULT_PRACTICE, formats: ["voice"] }, looking: false,
      email_locale: "en", interests: ["travel"], welcomes_beginners: true,
    });
    const language = view.root.findByType("select");
    expect(language.props.name).toBe("email_locale");
    act(() => language.props.onChange({ target: { value: "ja" } }));
    expect(latest.email_locale).toBe("ja");
    click("Email me about new and accepted requests");
    expect(latest.email_locale).toBeNull();
    expect(view.root.findAllByType("select")).toHaveLength(0);
    expect(latest.looking).toBe(false);
    expect(latest.interests).toEqual(["travel"]);
    act(() => view.unmount());
  });
});
