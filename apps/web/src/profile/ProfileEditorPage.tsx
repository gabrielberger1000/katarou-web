import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  CEFR_LEVELS,
  DEFAULT_PRACTICE,
  PracticeSchema,
  type PartnerSettings,
  INTAKE_NOTE_MAX,
  LANGUAGES,
  NATIVE_LANGS_COOLDOWN_DAYS,
  NATIVE_LANGS_GRACE_HOURS,
  PROFILE_VALIDATION_CODES,
  ProfileInputSchema,
  VISIBILITY,
  languageName,
  type CefrLevel,
  type LearningLang,
  type ProfileInput,
  type Visibility,
} from "@exchange/shared";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type MessageKey } from "../i18n";
import { DeleteAccountSection } from "./DeleteAccount";
import { CreditSection } from "../credits/Credits";
import { moderationErrorCode, nativeLangsLock } from "../lib/accountState";
import {
  loadModeration,
  requestTriage,
  reviewMessageKey,
  saveIntakeNote,
  type ReviewState,
} from "../lib/triage";
import { PracticeEditor } from "./PracticeEditor";
import { BIO_MAX } from "./limits";

/** Compact ISO 3166-1 set for the country select; labels via Intl.DisplayNames. */
const COUNTRY_CODES = [
  "JP", "US", "GB", "FR", "DE", "ES", "IT", "PT", "BR", "AR", "MX", "CA", "AU",
  "NZ", "KR", "CN", "TW", "HK", "SG", "TH", "VN", "ID", "IN", "PH", "MY", "RU",
  "UA", "PL", "CZ", "AT", "CH", "NL", "BE", "SE", "NO", "DK", "FI", "IE", "GR",
  "TR", "IL", "AE", "SA", "EG", "ZA", "NG", "KE", "CL", "CO", "PE",
];

const emptyProfile: ProfileInput = {
  handle: "",
  display_name: "",
  bio: null,
  country: null,
  timezone: null,
  native_langs: [],
  learning_langs: [{ code: "en", level: "A2" }],
  visibility: "public",
};

export function ProfileEditorPage() {
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const [form, setForm] = useState<ProfileInput>(emptyProfile);
  const [settings, setSettings] = useState<PartnerSettings>({
    practice: DEFAULT_PRACTICE, looking: true, email_locale: null,
  });
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNow, setSavedNow] = useState(false);
  const [handleTaken, setHandleTaken] = useState(false);
  const [zodErrors, setZodErrors] = useState<string[]>([]);
  const [hasProfile, setHasProfile] = useState(false);
  // Profile screening (TASK-5). The intake note is required before a new
  // profile's first screening; profiles from before screening may skip it.
  const [intake, setIntake] = useState("");
  const [savedIntake, setSavedIntake] = useState<string | null>(null);
  const [intakeRequired, setIntakeRequired] = useState(true);
  const [intakeErr, setIntakeErr] = useState(false);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [checking, setChecking] = useState(false);
  // After a save in this visit the result shows by the Save button, and an
  // approval is worth saying; on arrival only a problem is.
  const [checkedThisVisit, setCheckedThisVisit] = useState(false);
  // Account state (TASK-16): holds a moderator placed, and the native-language
  // cooldown (0011), which needs the profile's creation time and the clock.
  const [hold, setHold] = useState({ hidden: false, paused: false });
  const [profileCreatedAt, setProfileCreatedAt] = useState<string | null>(null);
  const [nativesClock, setNativesClock] = useState<string | null>(null);
  const [savedNatives, setSavedNatives] = useState<string[] | null>(null);
  const [nativesCooldown, setNativesCooldown] = useState(false);

  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    // Both before the form opens: a moderation row arriving after the person
    // started typing would overwrite their intake note.
    void Promise.all([
      loadModeration(uid),
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("partner_settings").select("practice,looking,email_locale").eq("profile_id", uid).maybeSingle(),
    ]).then(([m, { data, error }, prefs]) => {
      if (cancelled) return;
      if (error || prefs.error) { setLoadFailed(true); return; }
      setSettings(prefs.data ?? { practice: DEFAULT_PRACTICE, looking: true, email_locale: null });
      if (m) {
        setIntake(m.intakeNote ?? "");
        setSavedIntake(m.intakeNote);
        setIntakeRequired(m.intakeRequired);
        setReview({ status: m.status, reason: m.reason });
        setHold({ hidden: m.hidden, paused: m.paused });
        setNativesClock(m.nativeLangsClock);
      }
      if (data) {
        setHasProfile(true);
        setProfileCreatedAt(data.created_at);
        setSavedNatives(data.native_langs);
        setForm({
          handle: data.handle,
          display_name: data.display_name,
          bio: data.bio,
          country: data.country,
          timezone: data.timezone,
          native_langs: data.native_langs,
          learning_langs: data.learning_langs,
          visibility: data.visibility,
        });
      } else {
        // First visit: prefill from the browser; the person can clear it.
        setForm((f) => ({
          ...f,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
        }));
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(locale === "ja" ? "ja" : "en", { type: "region" });
    return COUNTRY_CODES.map((c) => ({ code: c, label: names.of(c) ?? c })).sort((a, b) =>
      a.label.localeCompare(b.label, locale === "ja" ? "ja" : "en"),
    );
  }, [locale]);

  const timezones = useMemo(() => Array.from(new Set([
    "UTC", ...Intl.supportedValuesOf("timeZone"), ...(form.timezone ? [form.timezone] : []),
  ])), [form.timezone]);

  const bioLen = (form.bio ?? "").length;
  const bioOver = bioLen > BIO_MAX;
  const handleBad =
    zodErrors.includes("handle_format") || handleTaken;
  const nativesBad =
    zodErrors.includes("native_required") || zodErrors.includes("native_too_many") || nativesCooldown;
  // Display only: the trigger in 0011 decides.
  const nativesLock = profileCreatedAt ? nativeLangsLock(profileCreatedAt, nativesClock) : null;
  const nativesChanged = savedNatives !== null && !sameSet(form.native_langs, savedNatives);
  const intakeLen = intake.trim().length;
  const intakeOver = intakeLen > INTAKE_NOTE_MAX;
  const fieldErrCount = [handleBad, bioOver, nativesBad, intakeErr || intakeOver].filter(Boolean).length;

  function toggleNative(code: string) {
    setForm((f) => ({
      ...f,
      native_langs: f.native_langs.includes(code)
        ? f.native_langs.filter((c) => c !== code)
        : [...f.native_langs, code],
    }));
    setNativesCooldown(false);
    setSavedNow(false);
  }

  function restoreNatives() {
    if (savedNatives) setForm((f) => ({ ...f, native_langs: savedNatives }));
    setNativesCooldown(false);
  }

  function setLearning(i: number, patch: Partial<LearningLang>) {
    setForm((f) => ({
      ...f,
      learning_langs: f.learning_langs.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }));
    setSavedNow(false);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!uid || bioOver) return;
    setZodErrors([]);
    setHandleTaken(false);
    setNativesCooldown(false);

    const cleaned: ProfileInput = {
      ...form,
      bio: form.bio?.trim() ? form.bio.trim() : null,
      country: form.country?.trim() ? form.country.trim().toUpperCase() : null,
      timezone: form.timezone?.trim() ? form.timezone.trim() : null,
    };
    const parsed = ProfileInputSchema.safeParse(cleaned);
    const note = intake.trim();
    const noteBad = (intakeRequired && !note) || note.length > INTAKE_NOTE_MAX;
    setIntakeErr(noteBad);
    if (!parsed.success) {
      setZodErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    if (noteBad) return;
    if (settings.practice.slots.length && !cleaned.timezone) {
      setZodErrors([t("practice.needZone")]);
      return;
    }
    if (!PracticeSchema.safeParse(settings.practice).success) {
      setZodErrors([t("practice.invalid")]);
      return;
    }

    setSaving(true);
    try {
      const { data: saved, error } = await supabase.rpc("save_partner_profile", {
        p_profile: parsed.data, p_settings: settings,
      });
      if (error) {
        // 23505: the handle is in use, or was retired with a deleted account
        // in the last 6 months (0016). Both read as "already taken".
        if (error.code === "23505") setHandleTaken(true);
        // The whole row was refused, so nothing else was saved either. The
        // clock may have moved since the page loaded: read it for the date.
        else if (moderationErrorCode(error) === "native_langs_cooldown") {
          setNativesCooldown(true);
          const fresh = await loadModeration(uid);
          if (fresh) setNativesClock(fresh.nativeLangsClock);
        } else setZodErrors([error.message]);
        return;
      }
      setHasProfile(true);
      if (saved) setProfileCreatedAt(saved);
      setSavedNatives(parsed.data.native_langs);

      // The moderation row exists once the profile does (0010's trigger).
      const newNote = note || null;
      if (newNote !== savedIntake) {
        const { error: noteError } = await saveIntakeNote(uid, newNote);
        if (noteError) {
          setZodErrors([noteError.message]);
          return;
        }
        setSavedIntake(newNote);
      }
      setSavedNow(true);

      // A text change sent the profile back to pending (0017). Ask for the
      // screening now; if this call fails, the sweep screens it shortly.
      const m = await loadModeration(uid);
      let state: ReviewState | null = m && { status: m.status, reason: m.reason };
      if (m) {
        setIntakeRequired(m.intakeRequired);
        setHold({ hidden: m.hidden, paused: m.paused });
        setNativesClock(m.nativeLangsClock);
      }
      if (state?.status === "pending" && state.reason !== "intake_missing") {
        setChecking(true);
        state = (await requestTriage()) ?? state;
      }
      setReview(state);
      setCheckedThisVisit(true);
    } finally {
      setChecking(false);
      setSaving(false);
    }
  }

  if (!session)
    return (
      <div className="profile-wrap">
        <p className="muted">{t("pr.signInPrompt")}</p>
      </div>
    );
  if (loadFailed) return <p className="profile-wrap" role="alert">{t("practice.loadError")}</p>;
  if (loading)
    return (
      <div className="profile-wrap">
        <p className="muted">{t("pr.loading")}</p>
      </div>
    );

  // Deduplicated: the name and the bio can break the same text rule.
  const genericErrors = [
    ...new Set(
      zodErrors.filter((m) => !["handle_format", "native_required", "native_too_many"].includes(m)),
    ),
  ];

  // The screening result. Only a problem is worth showing on arrival; after a
  // save in this visit, it shows by the Save button, approval included.
  const reviewNote = checking ? (
    <div className="review-note mt16" role="status">
      {t("rv.checking")}
    </div>
  ) : review && (checkedThisVisit || review.status !== "approved") ? (
    <div className={`review-note ${review.status} mt16`} role="status">
      {t(reviewMessageKey(review))}
    </div>
  ) : null;

  // A moderator's hold, always shown. It never says who reported or blocked
  // the member, or why: only what it means and that nothing is needed.
  const holdNote = hold.hidden ? (
    <div className="review-note hold mt16" role="status">
      {t("st.hidden")}
    </div>
  ) : hold.paused ? (
    <div className="review-note hold mt16" role="status">
      {t("st.paused")}
    </div>
  ) : null;

  const when = (d: Date) => d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const days = NATIVE_LANGS_COOLDOWN_DAYS;
  const nativesHint = !hasProfile
    ? t("pr.nativesHintNew", { hours: NATIVE_LANGS_GRACE_HOURS, days })
    : nativesLock?.kind === "grace" && nativesLock.next
      ? t("pr.nativesHintGrace", { until: when(nativesLock.until), next: when(nativesLock.next), days })
      : nativesLock?.kind === "locked"
        ? t("pr.nativesHintLocked", { until: when(nativesLock.until), days })
        : t("pr.nativesHintOpen", { days });
  // While the cooldown runs the boxes are locked, unless a refused save left
  // them changed: then "Put them back" is the way out.
  const nativesLocked = nativesLock?.kind === "locked" && !nativesChanged;
  const cooldownUntil =
    nativesLock?.kind === "locked" ? nativesLock.until : nativesLock?.kind === "grace" ? nativesLock.next : null;

  return (
    <div className="profile-wrap">
      <form className="profile-card" onSubmit={save}>
        <div className="phead">
          <h3>{t("pr.title")}</h3>
          {fieldErrCount > 0 ? (
            <span className="err-note">{t("pr.errCount", { n: fieldErrCount })}</span>
          ) : savedNow ? (
            <span className="saved-note">✓ {t("pr.saved")}</span>
          ) : null}
        </div>
        {holdNote}
        {!checkedThisVisit && reviewNote}

        <div className="grid-2 mt22">
          <label className="field">
            <span className="lab">{t("pr.handle")}</span>
            <span className={`handle-box${handleBad ? " err" : ""}`}>
              <span className="at" aria-hidden="true">
                @
              </span>
              <input
                value={form.handle}
                onChange={(e) => {
                  setForm({ ...form, handle: e.target.value.toLowerCase() });
                  setHandleTaken(false);
                  setSavedNow(false);
                }}
                placeholder="aiko_tanaka"
              />
            </span>
            <span className={`hint${handleBad ? " err" : ""}`}>
              {handleTaken
                ? t("pr.handleTaken")
                : zodErrors.includes("handle_format")
                  ? t("validation.handle_format")
                  : t("pr.handleHint")}
            </span>
          </label>
          <label className="field">
            <span className="lab">{t("pr.name")}</span>
            <input
              className="input"
              value={form.display_name}
              onChange={(e) => {
                setForm({ ...form, display_name: e.target.value });
                setSavedNow(false);
              }}
            />
            <span className="hint">{t("pr.nameHint")}</span>
          </label>
        </div>

        {/* decision-3: no photo upload, and the profile says why. */}
        <p className="photo-note">{t("pr.noPhotos")}</p>

        <label className="field mt16">
          <span className="lab">{t("pr.bio")}</span>
          <textarea
            className={`input${bioOver ? " err" : ""}`}
            value={form.bio ?? ""}
            placeholder={t("pr.bioPlaceholder")}
            onChange={(e) => {
              setForm({ ...form, bio: e.target.value });
              setSavedNow(false);
            }}
          />
          <span className={`bio-count${bioOver ? " over" : ""}`}>
            {bioLen}/{BIO_MAX}
          </span>
          {bioOver ? (
            <span className="field-err">{t("pr.bioErr", { max: BIO_MAX })}</span>
          ) : (
            <span className="hint">{t("pr.bioHint", { max: BIO_MAX })}</span>
          )}
        </label>

        <label className="field mt16">
          <span className="lab">
            {t("pr.intake")}
            {!intakeRequired && <span className="lab-opt"> {t("pr.intakeOptional")}</span>}
          </span>
          <textarea
            className={`input${intakeErr || intakeOver ? " err" : ""}`}
            value={intake}
            onChange={(e) => {
              setIntake(e.target.value);
              setIntakeErr(false);
              setSavedNow(false);
            }}
          />
          <span className={`bio-count${intakeOver ? " over" : ""}`}>
            {intakeLen}/{INTAKE_NOTE_MAX}
          </span>
          <span className={`hint${intakeErr || intakeOver ? " err" : ""}`}>
            {intakeErr || intakeOver ? t("pr.intakeErr", { max: INTAKE_NOTE_MAX }) : t("pr.intakeHint")}
          </span>
        </label>

        <div className="grid-2 mt16">
          <label className="field">
            <span className="lab">{t("pr.country")}</span>
            <span className="sel">
              <select
                value={form.country ?? ""}
                onChange={(e) => {
                  setForm({ ...form, country: e.target.value || null });
                  setSavedNow(false);
                }}
              >
                <option value="">{t("pr.countryNone")}</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field">
            <span className="lab">{t("pr.tz")}</span>
            <span className="sel">
              <select
                value={form.timezone ?? ""}
                onChange={(e) => {
                  setForm({ ...form, timezone: e.target.value || null });
                  setSavedNow(false);
                }}
              >
                <option value="">{t("pr.tzNone")}</option>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>

        <div className="mt20">
          <span className="lab" style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink-2)" }}>
            {t("pr.natives")}
          </span>
          <span className="natives-hint">{nativesHint}</span>
          <div className={`natives-grid${nativesLocked ? " locked" : ""}`}>
            {LANGUAGES.map((l) => (
              <label className="native-card" key={l.code}>
                <input
                  type="checkbox"
                  checked={form.native_langs.includes(l.code)}
                  disabled={nativesLocked}
                  onChange={() => toggleNative(l.code)}
                />
                <span lang={l.code}>{l.autonym}</span>
              </label>
            ))}
          </div>
          {nativesCooldown ? (
            <span className="field-err">
              {cooldownUntil
                ? t("pr.nativesCooldownErr", { until: when(cooldownUntil) })
                : t("pr.nativesCooldownErrNoDate")}{" "}
              <button type="button" className="link-inline" onClick={restoreNatives}>
                {t("pr.nativesRestore")}
              </button>
            </span>
          ) : (
            nativesBad && (
              <span className="field-err">
                {t(
                  `validation.${zodErrors.includes("native_too_many") ? "native_too_many" : "native_required"}` as MessageKey,
                )}
              </span>
            )
          )}
        </div>

        <div className="mt20">
          <span className="lab" style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink-2)" }}>
            {t("pr.learn")}
          </span>
          <div className="learn-col">
            {form.learning_langs.map((l, i) => (
              <div className="learn-row" key={i}>
                <span className="sel lang">
                  <select value={l.code} onChange={(e) => setLearning(i, { code: e.target.value })}>
                    {LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {languageLabel(lang.code, locale)}
                      </option>
                    ))}
                  </select>
                </span>
                <span className="sel lvl">
                  <select
                    value={l.level}
                    onChange={(e) => setLearning(i, { level: e.target.value as CefrLevel })}
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </span>
                {form.learning_langs.length > 1 && (
                  <button
                    type="button"
                    className="x-btn"
                    aria-label="remove"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        learning_langs: f.learning_langs.filter((_, idx) => idx !== i),
                      }));
                      setSavedNow(false);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {form.learning_langs.length < 6 && (
              <button
                type="button"
                className="btn-quiet"
                style={{ alignSelf: "flex-start", height: 36 }}
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    learning_langs: [...f.learning_langs, { code: "es", level: "A1" }],
                  }));
                  setSavedNow(false);
                }}
              >
                ＋ {t("pr.addLang")}
              </button>
            )}
          </div>
        </div>

        <PracticeEditor settings={settings} zone={form.timezone}
          onChange={value => { setSettings(value); setSavedNow(false); }} />

        <div className="mt20">
          <span className="lab" style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink-2)" }}>
            {t("pr.vis")}
          </span>
          <div className="vis-col">
            {VISIBILITY.map((v) => (
              <label key={v} className={`vis-card${form.visibility === v ? " on" : ""}`}>
                <input
                  type="radio"
                  name="visibility"
                  checked={form.visibility === v}
                  onChange={() => {
                    setForm({ ...form, visibility: v });
                    setSavedNow(false);
                  }}
                />
                <span>
                  <span className="vt">{t(visName(v))}</span>
                  <span className="vd">{t(visDesc(v))}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {genericErrors.length > 0 && (
          <div className="err-banner mt20">
            {genericErrors.map((m) => (
              <div key={m}>{mapGeneric(m, t)}</div>
            ))}
          </div>
        )}

        <p className="screen-notice">
          {t("pr.screenNotice")} <Link to="/privacy#screening">{t("pr.screenMore")}</Link>
        </p>

        <div className="save-row">
          <button className="btn-primary" disabled={saving || bioOver || intakeOver}>
            {t("pr.save")}
          </button>
          <span className="save-hint">
            {bioOver || fieldErrCount > 0
              ? t("pr.fixErrors")
              : savedNow
                ? t("pr.savedJustNow")
                : ""}
          </span>
        </div>
        {checkedThisVisit && reviewNote}

        {/* Request credits (TASK-10): nothing unless credits are required. */}
        {uid && hasProfile && <CreditSection />}

        {uid && <DeleteAccountSection uid={uid} hasProfile={hasProfile} />}
      </form>
    </div>
  );
}

/** The same languages, in any order (0011 compares sets). */
function sameSet(a: string[], b: string[]) {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

function visName(v: Visibility): MessageKey {
  return v === "public" ? "pr.visPublic" : v === "members" ? "pr.visMembers" : "pr.visHidden";
}
function visDesc(v: Visibility): MessageKey {
  return v === "public"
    ? "pr.visPublicDesc"
    : v === "members"
      ? "pr.visMembersDesc"
      : "pr.visHiddenDesc";
}

const CODES = new Set<string>(PROFILE_VALIDATION_CODES);
function mapGeneric(message: string, t: (k: MessageKey, p?: Record<string, string | number>) => string) {
  return CODES.has(message) ? t(`validation.${message}` as MessageKey) : message;
}
function languageLabel(code: string, locale: "ja" | "en") {
  return languageName(code, locale);
}
