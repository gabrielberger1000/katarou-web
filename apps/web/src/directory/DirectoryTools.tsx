import { useState } from "react";
import { LANGUAGES, languageName } from "@exchange/shared";
import { useI18n } from "../i18n";
import type { DirectoryFilters } from "../lib/search";
import { Icon, PageHeading } from "../ui/Editorial";
import { AppliedFilters, PracticeFilters } from "./PracticeFilters";

export function LanguageSelectors({ filters, change, emptyLabel }: {
  emptyLabel?: string;
  filters: DirectoryFilters;
  change: (next: DirectoryFilters) => void;
}) {
  const { t, locale } = useI18n();
  const { theySpeak, theyWant } = filters;
  const unselected = emptyLabel ?? t("dir.filterAny");
  // The search service expresses each language from the partner's perspective.
  function languageField(key: "theyWant" | "theySpeak") {
    const selected = filters[key];
    return (
      <label className="field">
        <span className="lab">{t(key === "theyWant" ? "dir.iSpeak" : "dir.iLearn")}</span>
        <span className="sel">
          {/* Native selects truncate long language names. Let the visible value wrap. */}
          <span aria-hidden="true">{selected ? languageName(selected, locale) : unselected}</span>
          <select value={selected ?? ""}
            onChange={e => change({ ...filters, [key]: e.target.value || undefined })}>
            <option value="">{unselected}</option>
            {LANGUAGES.map(({ code }) => (
              <option key={code} value={code}>{languageName(code, locale)}</option>
            ))}
          </select>
        </span>
      </label>
    );
  }

  return (
    <div className="language-pair">
      {languageField("theyWant")}
      <button type="button" aria-label={t("dir.swap")} className="swap-languages"
        onClick={() => change({ ...filters, theyWant: theySpeak, theySpeak: theyWant })}>
        <Icon name="swap" size={18} />
      </button>
      {languageField("theySpeak")}
    </div>
  );
}

export function DirectoryTools({ filters, change, count, members, hasProfile, countries, cities }: {
  filters: DirectoryFilters;
  change: (next: DirectoryFilters) => void;
  count: number | null;
  members: boolean;
  hasProfile: boolean;
  countries: string[];
  cities: string[];
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const { theyWant, theySpeak, text, ...extra } = filters;
  const active = Object.values(extra).filter(Boolean).length;
  const mutualOnly = hasProfile && !!filters.mutualOnly;

  return <>
    <PageHeading title={t("dir.title")} description={t("dir.intro")}>
      <LanguageSelectors filters={filters} change={change} />
    </PageHeading>
    <div className="directory-bar">
      <h2 aria-live="polite">
        {count === null ? "…" : mutualOnly ? t("dir.metaMutual", { count })
          : count === 1 ? t("dir.singleProfile") : t("dir.metaProfiles", { count })}
      </h2>
      <div className="search-tools">
        <label className="search-box">
          <Icon name="search" size={18} />
          <input type="search" aria-label={t(members ? "dir.filterSearch" : "dir.guestSearch")} placeholder={t(members ? "dir.searchPlaceholder" : "dir.guestPlaceholder")}
            value={text ?? ""} onChange={e => change({ ...filters, text: e.target.value || undefined })} />
        </label>
        <button type="button" className="btn-quiet" aria-expanded={expanded}
          aria-haspopup="dialog" onClick={() => setExpanded(!expanded)}>
          <Icon name="filters" size={17} />
          {t("dir.filterButton")}{active > 0 && ` (${active})`}
        </button>
      </div>
    </div>
    {active > 0 && <AppliedFilters filters={filters} change={change} />}
    {expanded && <PracticeFilters filters={filters} change={change} members={members}
      hasProfile={hasProfile} countries={countries} cities={cities} close={() => setExpanded(false)} />}
  </>;
}
