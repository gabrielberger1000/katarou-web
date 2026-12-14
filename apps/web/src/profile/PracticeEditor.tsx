import { DURATIONS, FORMATS, FREQUENCIES, type PartnerSettings, type Practice } from "@exchange/shared";
import { useI18n } from "../i18n";

const minutes = Array.from({ length: 97 }, (_, i) => i * 15);
const hhmm = (n: number) => [Math.floor(n / 60), n % 60].map(x => String(x).padStart(2, "0")).join(":");

export function PracticeEditor({ settings, zone, onChange }: {
  settings: PartnerSettings;
  zone: string | null;
  onChange: (value: PartnerSettings) => void;
}) {
  const { t, locale } = useI18n();
  const p = settings.practice;
  const set = (patch: Partial<Practice>) => onChange({ ...settings, practice: { ...p, ...patch } });
  const changeSlot = (i: number, slot: Practice["slots"][number]) =>
    set({ slots: p.slots.map((old, j) => i === j ? slot : old) });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });

  return <fieldset className="practice-editor">
    <legend>{t("practice.title")}</legend>
    <label className="pref-check">
      <input type="checkbox" checked={settings.looking}
        onChange={e => onChange({ ...settings, looking: e.target.checked })} />
      {t("practice.looking")}
    </label>
    <p className="pref-hint">{t("practice.pauseHint")}</p>
    <label className="pref-check">
      <input type="checkbox" checked={!!settings.email_locale}
        onChange={e => onChange({ ...settings, email_locale: e.target.checked ? locale : null })} />
      {t("practice.mail")}
    </label>
    <p className="pref-hint">{t("practice.mailHint")}</p>

    <div className="pref-section">
      <strong>{t("practice.weeklyHours")}</strong>
      <p className="pref-hint">{t("practice.private")}</p>
      {zone ? <p className="pref-zone">{zone}</p> : <p className="pref-hint">{t("practice.needZone")}</p>}
      {p.slots.map(([day, start, end], i) => (
        <div key={i} className="slot-row">
          <span className="sel h38">
            <select value={day} aria-label={t("practice.day")} onChange={e => changeSlot(i, [+e.target.value, start, end])}>
              {[1,2,3,4,5,6,0].map(d =>
                <option key={d} value={d}>{weekday.format(Date.UTC(2023, 0, 1 + d))}</option>)}
            </select>
          </span>
          <span className="sel h38">
            <select value={start} aria-label={t("practice.from")} onChange={e => {
              const next = +e.target.value;
              changeSlot(i, [day, next, next >= end ? Math.min(next + 60, 1440) : end]);
            }}>
              {minutes.slice(0, -1).map(n => <option key={n} value={n}>{hhmm(n)}</option>)}
            </select>
          </span>
          <span aria-hidden="true">–</span>
          <span className="sel h38">
            <select value={end} aria-label={t("practice.until")} onChange={e => changeSlot(i, [day, start, +e.target.value])}>
              {minutes.filter(n => n > start).map(n => <option key={n} value={n}>{hhmm(n)}</option>)}
            </select>
          </span>
          <button type="button" className="btn-quiet sm" aria-label={t("practice.remove")}
            onClick={() => set({ slots: p.slots.filter((_, j) => i !== j) })}>×</button>
        </div>
      ))}
      <button type="button" className="btn-quiet sm" disabled={!zone || p.slots.length >= 21}
        onClick={() => {
          const last = p.slots.at(-1);
          set({ slots: [...p.slots, last ? [(last[0]+1)%7, last[1], last[2]] : [1, 1080, 1140]] });
        }}>{t("practice.add")}</button>
      <div className="pref-formats">
        {FORMATS.map(f => <label key={f} className="pref-check">
          <input type="checkbox" checked={p.formats.includes(f)} onChange={e =>
            set({ formats: e.target.checked ? [...p.formats, f] : p.formats.filter(x => x !== f) })} />
          {t(`practice.${f}`)}
        </label>)}
      </div>
      <div className="pref-choices">
        <label className="field"><span className="lab">{t("practice.frequency")}</span>
          <span className="sel h38"><select value={p.frequency}
            onChange={e => set({ frequency: e.target.value as Practice["frequency"] })}>
            {FREQUENCIES.map(f => <option key={f} value={f}>{t(`practice.${f}`)}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{t("practice.duration")}</span>
          <span className="sel h38"><select value={p.duration} onChange={e => set({ duration: +e.target.value })}>
            {DURATIONS.map(n => <option key={n} value={n}>
              {n ? t("practice.minutes", { n }) : t("practice.any")}
            </option>)}
          </select></span>
        </label>
      </div>
    </div>
  </fieldset>;
}
