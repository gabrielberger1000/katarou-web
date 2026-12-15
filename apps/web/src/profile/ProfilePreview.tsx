import { languageName, type ProfileInput, type PartnerSettings } from "@exchange/shared";
import { useI18n } from "../i18n";
import { Icon } from "../ui/Editorial";
import { locationLabel } from "./location";
import { ProfileAvatar } from "./ProfileAvatar";

export function ProfilePreview({ profile, settings }: { profile: ProfileInput; settings: PartnerSettings }) {
  const { locale, t } = useI18n();
  const name = profile.display_name.trim();
  const location = locationLabel(profile, locale);
  const speaks = profile.native_langs.filter(Boolean).map(c => languageName(c, locale));
  const learns = profile.learning_langs.filter(l => l.code)
    .map(l => [languageName(l.code, locale), l.level].filter(Boolean).join(" "));
  const formats = settings.practice.formats.map(f => t(`practice.${f}`));
  const interests = settings.interests.map(i => t(`interest.${i}`));

  return <article className="ep-preview">
    <div className="ep-person">
      <ProfileAvatar avatar={profile.avatar} name={name} />
      <div>
        <h2 dir="auto">{name || t("pr.name")}</h2>
        <p className="ep-handle" dir="ltr">@{profile.handle}</p>
        {location && <p dir="auto">{location}</p>}
      </div>
    </div>
    {(speaks.length > 0 || learns.length > 0) && <div className="ep-pair">
      {speaks.length > 0 && <div><span>{t("pr.speaks")}</span>{speaks.join(" · ")}</div>}
      {speaks.length > 0 && learns.length > 0 && <Icon name="swap" />}
      {learns.length > 0 && <div><span>{t("pr.learning")}</span>{learns.join(" · ")}</div>}
    </div>}
    {profile.bio?.trim() && <p className="ep-bio" dir="auto">{profile.bio.trim()}</p>}
    {(formats.length > 0 || interests.length > 0 || settings.welcomes_beginners) &&
      <div className="ep-member">
        <span>{t("pr.visMembers")}</span>
        {formats.length > 0 && <p>{formats.join(" · ")}</p>}
        {interests.length > 0 && <p>{interests.join(" · ")}</p>}
        {settings.welcomes_beginners && <p>{t("pr.beginners")}</p>}
      </div>}
  </article>;
}
