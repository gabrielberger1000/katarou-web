import { useState } from "react";
import { Link } from "react-router-dom";
import { CEFR_LEVELS, FORMATS, INTERESTS, languageName } from "@exchange/shared";
import { useI18n } from "../i18n";
import { criteria, removePreference, type Criterion, type Evidence, type Preferences } from "../lib/matches";
import type { DirectoryFilters } from "../lib/search";
import { Icon, PageHeading } from "../ui/Editorial";
import { DirectoryDialog } from "./DirectoryDialog";
import { LanguageSelectors } from "./DirectoryTools";

type Translate = ReturnType<typeof useI18n>["t"];

function choice(key: Criterion, p: Preferences, t: Translate) {
  switch (key) {
    case "format": return p.format ? t(`practice.${p.format}`) : "";
    case "interest": return p.interest ? t(`interest.${p.interest}`) : "";
    case "level": return p.level ?? "";
    case "beginner": return t("pr.beginners");
  }
}

export function MatchReasons({ evidence, prefs }: { evidence: Evidence; prefs: Preferences }) {
  const { t, locale } = useI18n();
  function reason(key: Criterion, met: boolean) {
    const { level } = evidence;
    if (key === "level") {
      const language = languageName(evidence.language, locale);
      if (!level) return t("rec.unknown", { language });
      return met ? t("rec.at", { language, level }) : t("rec.other", { language, level, chosen: prefs.level! });
    }
    const label = choice(key, prefs, t);
    if (met) return label;
    return key === "beginner" ? t("rec.unspecified") : t("rec.notListed", { label });
  }
  return <span className="match-reasons">
    {evidence.matches.map(k => <span key={k}><Icon name="check" size={15} />{reason(k, true)}</span>)}
    {evidence.gaps.map(k => <span key={k} className="gap"><Icon name="info" size={14} />{reason(k, false)}</span>)}
  </span>;
}

interface Props {
  filters: DirectoryFilters;
  change: (next: DirectoryFilters) => void;
  count: number | null;
  members: boolean;
  prefs: Preferences;
  apply: (next: Preferences) => void;
}

function PreferencesDialog({ filters, members, prefs, apply, close }: Omit<Props, "count" | "change"> & {
  close: () => void;
}) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState(prefs);
  const level = filters.theyWant ? t("rec.levelIn", { language: languageName(filters.theyWant, locale) })
    : t("rec.level");
  function required(key: Criterion, label: string) {
    return <label className="filter-check">
      <input type="checkbox" name={key + "Required"} disabled={!draft[key]}
        aria-label={label + " · " + t("rec.required")} checked={draft.required.includes(key)}
        onChange={e => setDraft({ ...draft, required: e.target.checked
          ? [...draft.required, key] : draft.required.filter(k => k !== key) })} />
      {t("rec.required")}
    </label>;
  }
  function options<T extends string>(key: Exclude<Criterion, "beginner">, label: string,
    items: readonly T[], name: (value: T) => string) {
    return <div className="match-option">
      <label className="field">
        <span className="lab">{label}</span>
        <select name={key} value={draft[key] ?? ""} onChange={e => setDraft(e.target.value
          ? { ...draft, [key]: e.target.value } : removePreference(draft, key))}>
          <option value="">{t("dir.filterAny")}</option>
          {items.map(item => <option key={item} value={item}>{name(item)}</option>)}
        </select>
      </label>
      {required(key, label)}
    </div>;
  }
  return <DirectoryDialog title={t("rec.prefs")} close={close}>
    <form className="directory-filters" onSubmit={e => { e.preventDefault(); apply(draft); close(); }}>
      <p>{t("rec.optional")}</p>
      {members && options("format", t("match.format"), FORMATS, f => t(`practice.${f}`))}
      {options("level", level, CEFR_LEVELS, l => l)}
      {members && <>
        {options("interest", t("rec.interest"), INTERESTS, i => t(`interest.${i}`))}
        <div className="match-option">
          <label className="filter-check"><input type="checkbox" name="beginner" checked={!!draft.beginner}
            onChange={e => setDraft(e.target.checked ? { ...draft, beginner: true } : removePreference(draft, "beginner"))} />
            {t("pr.beginners")}
          </label>
          {required("beginner", t("pr.beginners"))}
        </div>
      </>}
      <div className="directory-actions">
        <button type="submit" className="btn-primary">{t("rec.apply")}</button>
        <button type="button" className="link-inline" onClick={() => setDraft({ required: [] })}>{t("dir.reset")}</button>
      </div>
    </form>
  </DirectoryDialog>;
}

export function MatchTools({ filters, change, members, prefs, apply, count, hasProfile }: Props & { hasProfile: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<"help" | "prefs" | null>(null);
  const close = () => setOpen(null);
  const active = criteria.filter(k => prefs[k]);
  return <>
    <PageHeading title={t("rec.title")} description={t("rec.intro")}>
      <LanguageSelectors filters={filters} change={change} emptyLabel={t(hasProfile ? "rec.mine" : "rec.select")} />
    </PageHeading>
    <div className="directory-bar match-bar">
      <h2 aria-live="polite">{count === null ? "…" : count === 1 ? t("dir.singleProfile") : t("dir.metaProfiles", { count })}</h2>
      <div className="directory-actions">
        <button className="link-inline" type="button" aria-haspopup="dialog" onClick={() => setOpen("help")}>
          {t("rec.how")} <Icon name="info" size={16} />
        </button>
        <button className="btn-quiet" type="button" aria-haspopup="dialog" onClick={() => setOpen("prefs")}>
          <Icon name="filters" size={17} />{t("rec.prefs")}
        </button>
      </div>
    </div>
    {active.length ? <div className="applied-filters">
      {active.map(key => {
        const label = choice(key, prefs, t) + (prefs.required.includes(key) ? " · " + t("rec.required") : "");
        return <button type="button" key={key} aria-label={t("dir.remove", { label })}
          onClick={() => apply(removePreference(prefs, key))}>{label}<span aria-hidden="true">×</span></button>;
      })}
    </div> : members && <div className="applied-filters match-shortcuts">
      <span>{t("rec.prefer")}</span>
      {(["text", "voice", "video"] as const).map(format => <button type="button" key={format}
        onClick={() => apply({ ...prefs, format })}>{t(`practice.${format}`)}</button>)}
      <button type="button" onClick={() => apply({ ...prefs, beginner: true })}>{t("pr.beginners")}</button>
    </div>}
    {!members && <p className="match-signin"><Link to="/signin">{t("rec.guest")}</Link></p>}
    {open === "help" && <DirectoryDialog title={t("rec.how")} close={close}>
      <div className="directory-confirm">
        <p>{t("rec.reciprocal")}</p>
        <p>{t("rec.rules")}</p>
        <p>{t("rec.optional")}</p>
      </div>
    </DirectoryDialog>}
    {open === "prefs" && <PreferencesDialog {...{ filters, members, prefs, apply, close }} />}
  </>;
}
