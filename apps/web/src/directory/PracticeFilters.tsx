import { useState } from "react";
import { DURATIONS, FORMATS, FREQUENCIES } from "@exchange/shared";
import { useI18n } from "../i18n";
import type { DirectoryFilters } from "../lib/search";

export function PracticeFilters({ filters: f, change, members, hasHours }: {
  filters: DirectoryFilters;
  change: (f: DirectoryFilters) => void;
  members: boolean;
  hasHours: boolean;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const count = [f.activity, f.format, f.frequency, f.duration, f.overlapOnly].filter(Boolean).length;
  return <>
    <button type="button" className="more-filters link-inline" aria-expanded={expanded}
      aria-controls="practice-filters" onClick={() => setExpanded(v => !v)}>
      {t(expanded ? "match.less" : "match.more")}{count > 0 && ` (${count})`}
    </button>
    <div id="practice-filters" className={`filters practice-filters${expanded ? " expanded" : ""}`}>
      <label className="field"><span className="lab">{t("match.activity")}</span>
        <span className="sel h38">
          <select value={f.activity ?? ""} onChange={e =>
            change({ ...f, activity: e.target.value as DirectoryFilters["activity"] || undefined })}>
            <option value="week">{t("match.showWeek")}</option>
            <option value="">{t("match.showFortnight")}</option>
            <option value="month">{t("match.showMonth")}</option>
          </select>
        </span>
      </label>
      {members && <>
        <label className="field"><span className="lab">{t("match.format")}</span>
          <span className="sel h38"><select value={f.format ?? ""} onChange={e =>
            change({ ...f, format: e.target.value as DirectoryFilters["format"] || undefined })}>
            <option value="">{t("dir.filterAny")}</option>
            {FORMATS.map(x => <option key={x} value={x}>{t(`practice.${x}`)}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{t("practice.frequency")}</span>
          <span className="sel h38"><select value={f.frequency ?? ""} onChange={e =>
            change({ ...f, frequency: e.target.value as DirectoryFilters["frequency"] || undefined })}>
            <option value="">{t("dir.filterAny")}</option>
            {FREQUENCIES.slice(1).map(x => <option key={x} value={x}>{t(`practice.${x}`)}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{t("practice.duration")}</span>
          <span className="sel h38"><select value={f.duration ?? 0}
            onChange={e => change({ ...f, duration: +e.target.value || undefined })}>
            <option value={0}>{t("dir.filterAny")}</option>
            {DURATIONS.slice(1).map(n => <option key={n} value={n}>{t("practice.minutes", { n })}</option>)}
          </select></span>
        </label>
        {hasHours && <button className={`toggle${f.overlapOnly ? " on" : ""}`} type="button"
          aria-pressed={!!f.overlapOnly} onClick={() => change({ ...f, overlapOnly: !f.overlapOnly })}>
          <span className="track"><span className="knob" /></span>
          <span className="tlabel">{t("match.overlap")}</span>
        </button>}
      </>}
      {Object.values(f).some(Boolean) &&
        <button type="button" className="link-inline" onClick={() => change({})}>{t("dir.clearFilters")}</button>}
    </div>
  </>;
}
