import { useState } from "react";
import { CEFR_LEVELS, FORMATS, INTERESTS, languageName } from "@exchange/shared";
import { useI18n } from "../i18n";
import type { DirectoryFilters } from "../lib/search";
import { countryName } from "../profile/location";
import { DirectoryDialog } from "./DirectoryDialog";

export type Refinements = Omit<DirectoryFilters, "theyWant" | "theySpeak" | "text">;

interface Props {
  filters: DirectoryFilters;
  change: (next: DirectoryFilters) => void;
  members: boolean;
  hasProfile: boolean;
  countries: string[];
  cities: string[];
}

export function AppliedFilters({ filters, change }: Pick<Props, "filters" | "change">) {
  const { t, locale } = useI18n();
  const labels: Record<keyof Refinements, string | undefined> = {
    country: filters.country && t("dir.countryBadge", { country: countryName(filters.country, locale) }),
    city: filters.city && t("dir.cityBadge", { city: filters.city }),
    format: filters.format && t(`practice.${filters.format}`),
    minLevel: filters.minLevel && filters.minLevel + "+",
    interest: filters.interest && t(`interest.${filters.interest}`),
    beginner: filters.beginner ? t("pr.beginners") : undefined,
    activity: filters.activity && t(filters.activity === "week" ? "match.showWeek" : "match.showMonth"),
    mutualOnly: filters.mutualOnly ? t("dir.mutualOnly") : undefined,
  };
  return <div className="applied-filters">
    {(Object.keys(labels) as (keyof Refinements)[]).map(key => {
      const label = labels[key];
      return label && <button key={key} type="button" aria-label={t("dir.remove", { label })}
        onClick={() => change({ ...filters, [key]: undefined })}>{label}<span aria-hidden="true">×</span></button>;
    })}
  </div>;
}

export function PracticeFilters({ filters, change, members, hasProfile, countries, cities, close }: Props & {
  close: () => void;
}) {
  const { t, locale } = useI18n();
  const { theySpeak, theyWant, text, ...rest } = filters;
  const [draft, setDraft] = useState<Refinements>(rest);
  const options = (key: keyof Refinements, label: string, items: readonly string[], name: (value: string) => string,
    any = t("dir.filterAny")) => (
    <label className="field">
      <span className="lab">{label}</span>
      <select name={key} value={String(draft[key] ?? "")}
        onChange={e => setDraft({ ...draft, [key]: e.target.value || undefined })}>
        <option value="">{any}</option>
        {items.map(x => <option value={x} key={x}>{name(x)}</option>)}
      </select>
    </label>
  );
  return <DirectoryDialog title={t("dir.filterTitle")} close={close}>
    <form className="directory-filters" onSubmit={e => {
      e.preventDefault();
      change({ theySpeak, theyWant, text, ...draft });
      close();
    }}>
      <div className="filter-location">
        {options("country", t("pr.country"), countries, code => countryName(code, locale))}
        {options("city", t("pr.city"), cities, c => c)}
      </div>
      {options("minLevel", theyWant ? t("dir.levelIn", { language: languageName(theyWant, locale) })
        : t("dir.filterLevel"), CEFR_LEVELS, l => l + "+")}
      {members && <>
        {options("format", t("match.format"), FORMATS, f => t(`practice.${f as typeof FORMATS[number]}`))}
        {options("interest", t("pr.interests"), INTERESTS, i => t(`interest.${i as typeof INTERESTS[number]}`))}
      </>}
      {options("activity", t("match.activity"), ["week", "month"], a =>
        t(a === "week" ? "match.showWeek" : "match.showMonth"), t("match.showFortnight"))}
      {members && <label className="filter-check"><input name="beginner" type="checkbox"
        checked={!!draft.beginner} onChange={e => setDraft({ ...draft, beginner: e.target.checked })} />
        {t("pr.beginners")}
      </label>}
      {hasProfile && <label className="filter-check"><input name="mutualOnly" type="checkbox"
        checked={!!draft.mutualOnly} onChange={e => setDraft({ ...draft, mutualOnly: e.target.checked })} />
        {t("dir.mutualOnly")}
      </label>}
      <div className="directory-actions">
        <button type="submit" className="btn-primary">{t("dir.apply")}</button>
        <button type="button" className="link-inline" onClick={() => setDraft({})}>{t("dir.reset")}</button>
      </div>
    </form>
  </DirectoryDialog>;
}
