import { FORMATS, INTERESTS, type PartnerSettings } from "@exchange/shared";
import { useI18n } from "../i18n";

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

interface Props {
  settings: PartnerSettings;
  onChange: (value: PartnerSettings) => void;
}

export function PracticeEditor({ settings, onChange }: Props) {
  const { t } = useI18n();
  const { practice, interests } = settings;
  return <>
    <p className="ep-hint">{t("pr.membersHint")}</p>
    <fieldset>
      <legend>{t("pr.formats")}</legend>
      <div className="ep-choices">
        {FORMATS.map(f => <label key={f}>
          <input type="checkbox" checked={practice.formats.includes(f)}
            onChange={() => onChange({ ...settings, practice: { ...practice, formats: toggle(practice.formats, f) } })} />
          {t(`practice.${f}`)}
        </label>)}
      </div>
    </fieldset>
    <fieldset>
      <legend>{t("pr.interests")}</legend>
      <div className="ep-choices">
        {INTERESTS.map(i => <label key={i}>
          <input type="checkbox" checked={interests.includes(i)}
            onChange={() => onChange({ ...settings, interests: toggle(interests, i) })} />
          {t(`interest.${i}`)}
        </label>)}
      </div>
    </fieldset>
    <label className="ep-check">
      <input type="checkbox" checked={settings.welcomes_beginners}
        onChange={e => onChange({ ...settings, welcomes_beginners: e.target.checked })} />
      {t("pr.beginners")}
    </label>
  </>;
}

export function AccountPreferences({ settings, onChange }: Props) {
  const { t, locale } = useI18n();
  return <>
    <label className="ep-check">
      <input type="checkbox" checked={settings.looking}
        onChange={e => onChange({ ...settings, looking: e.target.checked })} />
      {t("practice.looking")}
    </label>
    <p className="ep-hint">{t("practice.pauseHint")}</p>
    <h3 className="account-mail">{t("account.mail")}</h3>
    <label className="ep-check">
      <input type="checkbox" checked={!!settings.email_locale}
        onChange={e => onChange({ ...settings, email_locale: e.target.checked ? locale : null })} />
      {t("practice.mail")}
    </label>
    <p className="ep-hint">{t("practice.mailHint")}</p>
    {settings.email_locale && <label className="ep-field">
      {t("account.alertLanguage")}
      <select name="email_locale" value={settings.email_locale}
        onChange={e => onChange({ ...settings, email_locale: e.target.value === "ja" ? "ja" : "en" })}>
        <option value="en" lang="en">English</option>
        <option value="ja" lang="ja">日本語</option>
      </select>
    </label>}
  </>;
}
