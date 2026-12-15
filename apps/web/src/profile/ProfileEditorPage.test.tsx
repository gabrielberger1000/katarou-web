import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PRACTICE, HANDLE_REGEX } from "@exchange/shared";
import { ProfileEditorPage } from "./ProfileEditorPage";

const db = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  save: vi.fn(),
  triage: vi.fn(),
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ session: { user: { id: "me", email: "private@example.org" } } }) }));
vi.mock("../lib/supabase", () => ({
  supabase: {
    from: (table: string) => ({ select: () => ({ eq: () => ({
      maybeSingle: async () => ({ data: db.rows[table] ?? null }),
    }) }) }),
    rpc: db.save, functions: { invoke: db.triage },
  },
}));
vi.mock("../credits/Credits", () => ({ CreditSection: () => null }));
vi.mock("./DeleteAccount", () => ({ DeleteAccountSection: () => null }));

const existing = {
  display_name: "Camille", handle: "camille", bio: "First line\nSecond line", country: "CA",
  timezone: "America/Toronto", native_langs: ["fr", "en"], learning_langs: [{ code: "es", level: "B1" }],
  visibility: "members", created_at: "2024-01-01T00:00:00Z",
};

async function render() {
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<MemoryRouter><ProfileEditorPage /></MemoryRouter>); });
  const change = (props: Record<string, string>, value: string) =>
    act(() => view.root.findByProps(props).props.onChange({ target: { value } }));
  const fill = () => {
    change({ name: "display_name" }, "  Camille  ");
    change({ "aria-label": "Native language 1" }, "fr");
    change({ "aria-label": "I’m learning 1" }, "es");
  };
  const submit = () => act(async () => {
    await view.root.findByType("form").props.onSubmit({ preventDefault() {} });
  });
  const preview = () => view.root.findByType("aside").findAllByType("p").flatMap(p => p.children).join(" ");
  return { change, fill, submit, preview, view };
}

describe("Editorial profile form", () => {
  beforeEach(() => {
    db.rows = {};
    db.save.mockReset().mockResolvedValue({ data: existing.created_at });
    db.triage.mockReset().mockResolvedValue({ data: { status: "approved" } });
  });

  it("recovers from a partial profile load without exposing the email in the preview or saved profile", async () => {
    db.rows = { profiles: existing };
    const { view, change, submit } = await render();
    expect(view.root.findAllByType("form")).toHaveLength(0);
    expect(view.root.findByProps({ role: "alert" }).children.join("")).toContain("couldn’t load");
    db.rows.profile_moderation = { intake_required: false, review_status: "approved" };
    await act(async () => { view.root.findByType("button").props.onClick(); });
    expect(view.root.findByProps({ id: "account" }).findByProps({ className: "account-email" })
      .findByProps({ dir: "ltr" }).children).toEqual(["private@example.org"]);
    expect(view.root.findByType("aside").findAllByProps({ className: "account-email" })).toHaveLength(0);
    change({ name: "display_name" }, "Camille B");
    await submit();
    expect(db.save).toHaveBeenCalledOnce();
    expect(JSON.stringify(db.save.mock.calls)).not.toContain("private@example.org");
    act(() => view.unmount());
  });

  it("saves only the minimum in a hidden profile, without a default language, level or location", async () => {
    const { view, fill, submit } = await render();
    expect(view.root.findByProps({ name: "bio" }).props.placeholder).toBeUndefined();
    expect(view.root.findByProps({ "aria-label": "I’m learning 1" }).props.value).toBe("");
    await submit();
    expect(db.save).not.toHaveBeenCalled();
    fill();
    expect(view.root.findByType("aside").findAllByProps({ className: "ep-bio" })).toHaveLength(0);
    expect(view.root.findByType("aside").findAllByProps({ className: "ep-member" })).toHaveLength(0);
    await submit();
    expect(db.save).toHaveBeenCalledWith("save_partner_profile", {
      p_profile: {
        handle: expect.stringMatching(HANDLE_REGEX), display_name: "Camille", native_langs: ["fr"],
        learning_langs: [{ code: "es", level: null }], bio: null, country: null, city: null, avatar: null,
        timezone: null, visibility: "hidden",
      },
      p_settings: { practice: DEFAULT_PRACTICE, looking: true, email_locale: null, interests: [], welcomes_beginners: false },
    });
    expect(db.triage).not.toHaveBeenCalled();
  });

  it("requires a private note to list a new profile, saves it atomically and requests screening", async () => {
    const { fill, change, submit, preview } = await render();
    fill();
    change({ name: "visibility" }, "members");
    change({ name: "city" }, "  Montréal  ");
    await submit();
    expect(db.save).not.toHaveBeenCalled();
    change({ name: "intake" }, "My private answer");
    expect(preview()).toContain("Montréal");
    expect(preview()).not.toContain("private answer");
    db.rows.profile_moderation = { intake_required: true, review_status: "pending" };
    await submit();
    expect(db.save).toHaveBeenCalledTimes(1);
    const { p_profile, p_settings } = db.save.mock.calls[0]![1];
    expect(p_profile).toMatchObject({ country: null, city: "Montréal", visibility: "members" });
    expect(p_profile).not.toHaveProperty("intake_note");
    expect(p_settings.intake_note).toBe("My private answer");
    expect(db.triage).toHaveBeenCalledWith("triage-profile", { method: "POST" });
  });

  it("points to the city when contact details appear there and leaves all edits unsaved", async () => {
    const { fill, view, change, submit } = await render();
    fill();
    change({ name: "city" }, "example.com");
    await submit();
    expect(db.save).not.toHaveBeenCalled();
    const alert = view.root.findByProps({ role: "alert" });
    expect(alert.findByType("p").children.join("")).toMatch(/city name/i);
  });

  it("preserves distinct language choices and optional levels when another row is removed", async () => {
    const { fill, view, change, submit } = await render();
    fill();
    const add = () => view.root.findAllByType("button").filter(b => b.children.includes("Add a language"));
    act(() => add()[0]!.props.onClick());
    change({ "aria-label": "Native language 2" }, "en");
    act(() => add()[1]!.props.onClick());
    change({ "aria-label": "I’m learning 2" }, "de");
    const level = view.root.findAllByType("label").find(l => l.children.includes("Your level in German"))!;
    act(() => level.findByType("select").props.onChange({ target: { value: "B2" } }));
    act(() => view.root.findByProps({ "aria-label": "Remove Spanish" }).props.onClick());
    await submit();
    expect(db.save.mock.calls[0]![1].p_profile).toMatchObject({
      native_langs: ["fr", "en"], learning_langs: [{ code: "de", level: "B2" }],
    });
  });

  it("keeps legacy accounts, languages and opt-ins while retiring old schedules", async () => {
    db.rows = {
      profiles: existing, profile_moderation: { intake_required: false, review_status: "approved" },
      partner_settings: {
        practice: { formats: ["text"], slots: [[3, 60, 120]], duration: 30, frequency: "weekly" },
        looking: false, email_locale: "ja", interests: ["music"], welcomes_beginners: true,
      },
    };
    const { preview, change, submit } = await render();
    expect(preview()).toContain("First line\nSecond line");
    expect(preview()).toContain("Beginners welcome");
    change({ name: "country" }, "");
    await submit();
    const { p_profile, p_settings } = db.save.mock.calls[0]![1];
    expect(p_profile).toMatchObject({
      handle: existing.handle, country: null, timezone: existing.timezone, visibility: existing.visibility,
      native_langs: existing.native_langs, learning_langs: existing.learning_langs,
    });
    expect(p_settings).toEqual({
      practice: { ...DEFAULT_PRACTICE, formats: ["text"] },
      looking: false, email_locale: "ja", interests: ["music"], welcomes_beginners: true,
    });
    expect(db.triage).not.toHaveBeenCalled();
  });

  it("does not open an existing profile with missing moderation data", async () => {
    db.rows.profiles = existing;
    const { view } = await render();
    expect(view.root.findAllByType("form")).toHaveLength(0);
    expect(view.root.findByProps({ role: "alert" })).toBeTruthy();
  });

  it("preserves edits and allows recovery from a retired handle", async () => {
    db.save.mockResolvedValueOnce({ error: { code: "23505" } });
    const { fill, view, submit, change } = await render();
    fill();
    await submit();
    expect(view.root.findByProps({ name: "handle" }).props["aria-invalid"]).toBe(true);
    change({ name: "handle" }, "new_handle");
    await submit();
    expect(db.save.mock.calls[1]![1].p_profile).toMatchObject({ handle: "new_handle", display_name: "Camille" });
  });
});
