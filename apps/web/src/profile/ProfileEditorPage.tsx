import { PageHeading, SignInPrompt } from "../ui/Editorial";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PageState } from "../ui/PageState";
import { Link, useLocation } from "react-router-dom";
import {
  AVATARS, BIO_MAX, CITY_MAX, CEFR_LEVELS,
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
  type ReviewState,
} from "../lib/triage";
import { AccountPreferences, PracticeEditor } from "./PracticeEditor";
import { ProfilePreview } from "./ProfilePreview";
import { ProfileAvatar } from "./ProfileAvatar";
import { countryName, COUNTRY_CODES } from "./location";
import "./profile.css";

function newProfile(): ProfileInput {
  return {
    handle: "p_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14),
    display_name: "", bio: null, country: null, city: null, avatar: null, timezone: null,
    native_langs: [""], learning_langs: [{ code: "", level: null }], visibility: "hidden",
  };
}

const defaults: PartnerSettings = {
  practice: DEFAULT_PRACTICE, looking: true, email_locale: null, interests: [], welcomes_beginners: false,
};

export function ProfileEditorPage() {
  const { t } = useI18n();
  const { session, loading } = useAuth();
  const [attempt, setAttempt] = useState(0);
  if (loading) return <p className="page-loading" role="status">{t("pr.loading")}</p>;
  if (!session) return <SignInPrompt title={t("pr.title")} description={t("pr.signInPrompt")} />;
  return <Editor key={session.user.id + ":" + attempt} uid={session.user.id}
    email={session.user.email} retry={() => setAttempt(n => n + 1)} />;
}

function Editor({ uid, email, retry }: { uid: string; email?: string; retry: () => void }) {
  const { hash, key } = useLocation();
  const { t, locale } = useI18n();
  const [form, setForm] = useState<ProfileInput>(newProfile);
  const [settings, setSettings] = useState<PartnerSettings>(defaults);
  const preview = useRef<HTMLDialogElement>(null);
  const errors = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const account = useRef<HTMLDetailsElement>(null);
  const location = useRef<HTMLDetailsElement>(null);
  const about = useRef<HTMLDetailsElement>(null);
  const original = useRef({ form, settings });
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


  useEffect(() => {
    let cancelled = false;
    // Both before the form opens: a moderation row arriving after the person
    // started typing would overwrite their intake note.
    void Promise.all([
      loadModeration(uid),
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("partner_settings").select("practice,looking,email_locale,interests,welcomes_beginners").eq("profile_id", uid).maybeSingle(),
    ]).then(([m, { data, error }, prefs]) => {
      if (cancelled) return;
      if (error || prefs.error || (data && !m)) { setLoadFailed(true); return; }
      const loaded = prefs.data ? {
        ...prefs.data, practice: { ...DEFAULT_PRACTICE, formats: prefs.data.practice.formats },
      } : defaults;
      original.current.settings = loaded;
      setSettings(loaded);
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
        const profile: ProfileInput = {
          handle: data.handle,
          display_name: data.display_name,
          bio: data.bio,
          country: data.country, city: data.city ?? null, avatar: data.avatar ?? null,
          timezone: data.timezone,
          native_langs: data.native_langs,
          learning_langs: data.learning_langs,
          visibility: data.visibility,
        };
        original.current.form = profile;
        setForm(profile);
      }
      setLoading(false);
    }).catch(() => { if (!cancelled) setLoadFailed(true); });
    return () => { cancelled = true; };
  }, [uid]);

  const countries = useMemo(() => COUNTRY_CODES.map(code => ({ code, label: countryName(code, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale)), [locale]);
  const languages = useMemo(() => LANGUAGES.map(({ code }) => ({ code, label: languageName(code, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale)), [locale]);
  const selected = new Set([...form.native_langs, ...form.learning_langs.map(l => l.code)]);
  const bioLen = form.bio?.length ?? 0;
  const handleBad =
    zodErrors.includes("handle_format") || handleTaken;
  // Display only: the trigger in 0011 decides.
  const nativesLock = profileCreatedAt ? nativeLangsLock(profileCreatedAt, nativesClock) : null;
  const nativesChanged = savedNatives !== null && !sameSet(form.native_langs, savedNatives);
  const intakeLen = intake.trim().length;
  const needsNote = intakeRequired && form.visibility !== "hidden";
  const hasError = zodErrors.length > 0 || handleTaken || nativesCooldown || intakeErr;
  useEffect(() => {
    if (!hasError) return;
    if ((handleBad || (intakeErr && savedIntake)) && account.current) account.current.open = true;
    if (zodErrors.includes("city_format") && location.current) location.current.open = true;
    errors.current?.focus();
  }, [hasError, handleBad, intakeErr, savedIntake, zodErrors]);

  function patch(fields: Partial<ProfileInput>) {
    setForm({ ...form, ...fields });
  }

  function clearFeedback() {
    setSavedNow(false);
    setCheckedThisVisit(false);
    setZodErrors([]);
    setIntakeErr(false);
    setHandleTaken(false);
  }

  function discard() {
    clearFeedback();
    setNativesCooldown(false);
    setForm(original.current.form);
    setSettings(original.current.settings);
    setIntake(savedIntake ?? "");
  }

  function restoreNatives() {
    if (savedNatives) setForm((f) => ({ ...f, native_langs: savedNatives }));
    setNativesCooldown(false);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setZodErrors([]);
    setHandleTaken(false);
    setNativesCooldown(false);

    const cleaned: ProfileInput = {
      ...form,
      display_name: form.display_name.trim(),
      city: form.city?.trim() || null,
      native_langs: form.native_langs.filter(Boolean),
      learning_langs: form.learning_langs.filter(l => l.code),
      bio: form.bio?.trim() ? form.bio.trim() : null,
      country: form.country?.trim() ? form.country.trim().toUpperCase() : null,
      timezone: form.timezone?.trim() ? form.timezone.trim() : null,
    };
    const parsed = ProfileInputSchema.safeParse(cleaned);
    const note = intake.trim();
    const noteBad = (needsNote && !note) || note.length > INTAKE_NOTE_MAX;
    setIntakeErr(noteBad);
    if (!parsed.success) {
      if (parsed.error.issues.some(issue => issue.path[0] === "bio") && about.current) about.current.open = true;
      setZodErrors(parsed.error.issues.map(issue => issue.path[0] === "city" ? "city_format" : issue.message));
      return;
    }
    if (noteBad) return;
    if (!PracticeSchema.safeParse(settings.practice).success) {
      setZodErrors(["practice.invalid"]);
      return;
    }

    setSaving(true);
    try {
      const { data: saved, error } = await supabase.rpc("save_partner_profile", {
        p_profile: parsed.data,
        p_settings: { ...settings, ...((note || null) !== savedIntake && { intake_note: note || null }) },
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
        } else setZodErrors(["pr.saveFailed"]);
        return;
      }
      setHasProfile(true);
      if (saved) setProfileCreatedAt(saved);
      setSavedNatives(parsed.data.native_langs);

      original.current = { form: parsed.data, settings };
      setForm(parsed.data);
      setIntake(note);
      setSavedIntake(note || null);
      setSavedNow(true);

      // A text change sent the profile back to pending (0017). Ask for the
      // screening now; if this call fails, the sweep screens it shortly.
      const m = await loadModeration(uid).catch(() => null);
      let state: ReviewState | null = m && { status: m.status, reason: m.reason };
      if (m) {
        setIntakeRequired(m.intakeRequired);
        setHold({ hidden: m.hidden, paused: m.paused });
        setNativesClock(m.nativeLangsClock);
      }
      if ((note || !m?.intakeRequired) && state?.status === "pending" && state.reason !== "intake_missing") {
        setChecking(true);
        state = (await requestTriage().catch(() => null)) ?? state;
      }
      setReview(state);
      setCheckedThisVisit(true);
    } catch {
      setZodErrors(["pr.saveFailed"]);
    } finally {
      setChecking(false);
      setSaving(false);
    }
  }

  useEffect(() => {
    if (loading || hash !== "#account" || !account.current) return;
    account.current.open = true;
    const summary = account.current.querySelector("summary");
    summary?.focus({ preventScroll: true });
    // Center the heading, not the entire open disclosure. Leave room for
    // keyboard navigation back through the preceding optional controls.
    summary?.scrollIntoView({ block: "center" });
  }, [loading, hash, key]);

  if (loadFailed) return <PageState title={t("pr.title")} message={t("support.profile")} retry={retry} />;
  if (loading) return <p className="page-loading" role="status">{t("pr.loading")}</p>;

  // The screening result. Only a problem is worth showing on arrival; after a
  // save in this visit, it shows by the Save button, approval included.
  const reviewNote = checking ? (
    <div className="review-note mt16" role="status">
      {t("rv.checking")}
    </div>
  ) : review && !(review.status === "pending" && intakeRequired && !savedIntake) && (checkedThisVisit || review.status !== "approved") ? (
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

  function languageFields(native: boolean) {
    const codes = native ? form.native_langs : form.learning_langs.map(l => l.code);
    const locked = native && nativesLocked;
    const label = t(native ? "pr.natives" : "pr.learn");
    function change(index: number, code: string | null) {
      const next = [...codes];
      if (code === null) next.splice(index, 1);
      else next[index] = code;
      if (native) {
        setNativesCooldown(false);
        patch({ native_langs: next });
      } else {
        patch({ learning_langs: next.map(c => form.learning_langs.find(l => l.code === c) ?? { code: c, level: null }) });
      }
    }
    return <fieldset disabled={locked}>
      <legend>{label}</legend>
      {codes.map((code, i) => <div key={i} className="ep-row">
        <select aria-label={label + " " + (i + 1)} value={code} onChange={e => change(i, e.target.value)}>
          <option value="">{t("pr.choose")}</option>
          {languages.map(l => <option disabled={l.code !== code && selected.has(l.code)}
            key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        {!locked && codes.length > 1 && <button type="button" className="ep-remove"
          aria-label={t("pr.removeLanguage", { language: languageName(code, locale) || label })}
          onClick={() => { clearFeedback(); change(i, null); }}>×</button>}
      </div>)}
      {!locked && codes.length < (native ? 4 : 6) && !codes.includes("") &&
        <button type="button" className="ep-link" onClick={() => change(codes.length, "")}>
          + {t("pr.addLang")}
        </button>}
    </fieldset>;
  }

  const option = (label: MessageKey) => <summary>{t(label)}<small>{t("pr.optional")}</small></summary>;
  const noteField = <label className="ep-field">
    {t("pr.intake")}
    <span className="ep-hint">{t("pr.intakeHint")}</span>
    <textarea name="intake" value={intake} rows={3} dir="auto" maxLength={INTAKE_NOTE_MAX}
      aria-invalid={intakeErr} onChange={e => setIntake(e.target.value)} />
    <span className="ep-counter">{intakeLen} / {INTAKE_NOTE_MAX}</span>
  </label>;
  const previewCard = <ProfilePreview profile={form} settings={settings} />;
  const visible = form.visibility !== "hidden";
  const explainCopies = visible || original.current.form.visibility !== "hidden";
  const askForNote = needsNote && !savedIntake;
  return <div className="editorial-profile">
    <PageHeading title={t("pr.title")} description={t("pr.intro")}>
      <Link className="link-inline" to="#account">{t("pr.account")} <span aria-hidden="true">↓</span></Link>
    </PageHeading>
    <div className="ep-layout">
      <div>
        <form className="ep-panel" onSubmit={save} onChange={clearFeedback}
          onFocus={event => {
            const bar = actions.current;
            const field = event.target;
            if (!bar || bar.contains(field) || !field.matches(":focus-visible")) return;
            // Browsers can tab to a control that is in the viewport but
            // obscured by the sticky Save row, especially on a short phone.
            const { top, bottom } = bar.getBoundingClientRect();
            const bounds = field.getBoundingClientRect();
            if (bounds.top < bottom && bounds.bottom > top) field.scrollIntoView({ block: "center" });
          }}>
          <fieldset disabled={saving}>
            {holdNote}
            {!checkedThisVisit && reviewNote}
            <label className="ep-field">
              {t("pr.name")}
              <input name="display_name" dir="auto" autoComplete="nickname" maxLength={50}
                value={form.display_name} onChange={e => patch({ display_name: e.target.value })} />
            </label>
            <div className="ep-columns">{languageFields(true)}{languageFields(false)}</div>
            <p className="ep-hint">{nativesHint}</p>
            <label className="ep-field">
              {t("pr.vis")}
              <select name="visibility" value={form.visibility}
                onChange={e => patch({ visibility: e.target.value as Visibility })}>
                {[...VISIBILITY].reverse().map(v => <option key={v} value={v}>{t(visName(v))}</option>)}
              </select>
            </label>
            <p className="ep-hint">{t(visDesc(form.visibility))} {explainCopies && t("pr.copies")}</p>
            {visible && !settings.looking && <p className="review-note">{t("pr.paused")}</p>}
            {askForNote && noteField}
            {hasError && <div role="alert" className="err-banner mt16" tabIndex={-1} ref={errors}>
              {handleTaken && <p>{t("pr.handleTaken")}</p>}
              {intakeErr && <p>{t("pr.intakeErr", { max: INTAKE_NOTE_MAX })}</p>}
              {nativesCooldown && <p>{cooldownUntil
                ? t("pr.nativesCooldownErr", { until: when(cooldownUntil) })
                : t("pr.nativesCooldownErrNoDate")}{" "}
                <button type="button" className="ep-link" onClick={restoreNatives}>{t("pr.nativesRestore")}</button>
              </p>}
              {[...new Set(zodErrors)].map(m => <p key={m}>{mapGeneric(m, t)}</p>)}
            </div>}
            <div className="ep-actions" ref={actions}>
              <button type="button" className="btn-quiet ep-mobile" onClick={() => preview.current?.showModal()}>
                {t("pr.preview")}
              </button>
              <button type="submit" className="btn-primary">{t(savedNow ? "pr.saved" : "pr.save")}</button>
              <button type="button" className="ep-link" onClick={discard}>{t("pr.discard")}</button>
            </div>
            {savedNow && <p className="ep-saved" role="status">{t(!visible && intakeRequired && !savedIntake ? "pr.privateSaved" : "pr.savedJustNow")}</p>}
            {checkedThisVisit && reviewNote}
            <details ref={location}>
              {option("pr.location")}
              <p className="ep-hint">{t("pr.locationHint")} {!explainCopies && t("pr.copies")}</p>
              <div className="ep-columns">
                <label className="ep-field">{t("pr.country")}
                  <select name="country" value={form.country ?? ""} onChange={e => patch({ country: e.target.value || null })}>
                    <option value="">{t("pr.countryNone")}</option>
                    {form.country && !COUNTRY_CODES.includes(form.country) && <option>{form.country}</option>}
                    {countries.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </label>
                <label className="ep-field">{t("pr.city")}
                  <input name="city" maxLength={CITY_MAX} dir="auto" value={form.city ?? ""}
                    onChange={e => patch({ city: e.target.value || null })} />
                </label>
              </div>
              {original.current.form.timezone && <label className="ep-field">{t("pr.tz")}
                <select name="timezone" value={form.timezone ?? ""} onChange={e => patch({ timezone: e.target.value || null })}>
                  <option value="">{t("pr.tzNone")}</option>
                  {[...new Set([original.current.form.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")])]
                    .map(zone => <option key={zone}>{zone}</option>)}
                </select>
              </label>}
            </details>
            <details>
              {option("pr.preferences")}
              <PracticeEditor settings={settings} onChange={setSettings} />
              {form.learning_langs.map(({ code, level }, i) => code && <label key={code} className="ep-field">
                {t("pr.learningLevel", { language: languageName(code, locale) })}
                <select value={level ?? ""} onChange={e => patch({ learning_langs: form.learning_langs.map((l, j) =>
                  j === i ? { ...l, level: (e.target.value || null) as CefrLevel | null } : l) })}>
                  <option value="">{t("pr.noLevel")}</option>
                  {CEFR_LEVELS.map(l => <option key={l}>{l}</option>)}
                </select>
              </label>)}
            </details>
            <details ref={about}>
              {option("pr.bio")}
              <label className="ep-field">
                <textarea name="bio" aria-label={t("pr.bio")} dir="auto" rows={6} value={form.bio ?? ""}
                  maxLength={BIO_MAX} onChange={e => patch({ bio: e.target.value || null })} />
                <span className="ep-counter">{bioLen} / {BIO_MAX}</span>
              </label>
            </details>
            <details>
              {option("pr.avatar")}
              <div className="ep-avatars">
                {[null, ...AVATARS].map(a => <label key={a ?? "initial"}>
                  <input type="radio" name="avatar" checked={form.avatar === a}
                    aria-label={t(`avatar.${a ?? "initial"}`)} onChange={() => patch({ avatar: a })} />
                  <ProfileAvatar avatar={a} name={form.display_name} />
                </label>)}
              </div>
            </details>
            <details id="account" ref={account}>
              <summary>{t("pr.account")}</summary>
              {email && <div className="account-email">
                <strong>{t("account.email")}</strong>
                <div dir="ltr">{email}</div>
                <p className="ep-hint">{t("account.private")}</p>
              </div>}
              <label className="ep-field">{t("pr.handle")}
                <input name="handle" dir="ltr" autoCapitalize="none" autoCorrect="off" aria-invalid={handleBad}
                  value={form.handle} onChange={e => patch({ handle: e.target.value })} />
              </label>
              <p className="ep-hint">{t("pr.handleHint")}</p>
              <AccountPreferences settings={settings} onChange={setSettings} />
              {!askForNote && noteField}
            </details>
            <p className="ep-hint ep-notice">{t("pr.screenNotice")} <Link to="/privacy#screening">{t("pr.screenMore")}</Link></p>
          </fieldset>
        </form>
        {hasProfile && <CreditSection />}
        <DeleteAccountSection uid={uid} hasProfile={hasProfile} />
      </div>
      <aside className="ep-desktop" aria-label={t("pr.preview")}>
        <p>{t("pr.preview")}</p>
        {previewCard}
      </aside>
    </div>
    <dialog className="ep-dialog" ref={preview} aria-label={t("pr.preview")}>
      <div className="ep-row">{t("pr.preview")}
        <button type="button" className="btn-quiet" onClick={() => preview.current?.close()}>{t("pr.close")}</button>
      </div>
      {previewCard}
    </dialog>
  </div>;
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
  if (message === "pr.saveFailed" || message === "practice.invalid") return t(message);
  return CODES.has(message) ? t(`validation.${message}` as MessageKey) : t("validation.generic");
}
