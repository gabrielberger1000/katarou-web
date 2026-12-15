import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { languageName, type SnapshotProfile } from "@exchange/shared";
import { useI18n, type MessageKey } from "../i18n";
import { CreditCount, PackOption } from "../credits/Credits";
import type { CreditStatus } from "../lib/credits";
import type { PartnerRow, Preferences } from "../lib/matches";
import { MatchReasons } from "./MatchTools";
import { locationLabel } from "../profile/location";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { ReportDialog } from "../report/ReportDialog";
import { Icon } from "../ui/Editorial";
import { DirectoryDialog } from "./DirectoryDialog";

export type Relation = "none" | "outgoing" | "incoming" | "contact" | "closed" | "review" | "exchangeClosed" | "declined";

function Formats({ profile }: { profile: SnapshotProfile }) {
  const { t } = useI18n();
  return <span className="practice-formats">
    {profile.practice?.formats.map(f => <span key={f}>
      <Icon name={f === "text" ? "messages" : f} size={16} />{t(`practice.${f}`)}
    </span>)}
  </span>;
}

function Languages({ profile }: { profile: SnapshotProfile }) {
  const { t, locale } = useI18n();
  return <span className="partner-languages">
    <span><span className="partner-caption">{t("pr.speaks")}</span>
      {profile.native_langs.map(code => languageName(code, locale)).join(" · ")}
    </span>
    <span className="partner-direction" aria-hidden="true">→</span>
    <span><span className="partner-caption">{t("pr.learning")}</span>
      {profile.learning_langs.map(({ code, level }, i) => <span key={i}>
        {i > 0 && " · "}{languageName(code, locale)}{level && <small> {level}</small>}
      </span>)}
    </span>
  </span>;
}

function Identity({ profile: p }: { profile: SnapshotProfile }) {
  const { locale } = useI18n();
  const place = locationLabel({ ...p, timezone: null }, locale);
  return <span className="partner-identity">
    <ProfileAvatar avatar={p.avatar} name={p.display_name} />
    <span>
      <strong dir="auto">{p.display_name}</strong>
      {place && <span className="partner-location" dir="auto">{place}</span>}
    </span>
  </span>;
}

interface Props {
  ranked: PartnerRow;
  prefs?: Preferences;
  backLabel: string;
  saved: boolean;
  saveDisabled: boolean;
  saveFailed: boolean;
  onSave: (id: string) => void;
  guest: boolean;
  needsProfile: boolean;
  relation?: Relation;
  hidden: boolean;
  credits: CreditStatus | null;
  sending: boolean;
  actionError?: MessageKey;
  expanded: boolean;
  toggle: () => void;
  onRequest: (id: string) => void;
  onRespond: (id: string, answer: "accepted" | "declined") => void;
  onBlock: (id: string) => void;
}

const relationships = {
  incoming: "dir.incoming", outgoing: "card.requested", contact: "dir.connected",
  review: "ex.review", closed: "match.closed", exchangeClosed: "ex.closed", declined: "req.declinedTag",
} as const;

export function ProfileCard({
  ranked, prefs, backLabel, saved, saveDisabled, saveFailed, onSave,
  guest, needsProfile, relation, hidden, credits, sending, actionError, expanded, toggle, onRequest, onRespond, onBlock,
}: Props) {
  const { t, locale } = useI18n();
  const { profile: p, pair } = ranked;
  const [dialog, setDialog] = useState<"intro" | "report" | "block" | null>(null);
  const detailsId = useId();
  const disabled = sending || !credits || (credits.required && credits.balance <= 0) ||
    actionError === "match.unavailable" || actionError === "ct.err.alreadySent";
  const status = relation && relation !== "none" ? t(relationships[relation]) : null;
  const formats = !!p.practice?.formats.length;
  const preferences = formats || !!p.interests?.length || p.welcomes_beginners;
  const close = () => setDialog(null);

  const label = t(guest ? "saved.signin" : saved ? "saved.remove" : "saved.add", { name: p.display_name });
  const reasons = prefs && ranked.evidence && <MatchReasons evidence={ranked.evidence} prefs={prefs} />;
  const bookmark = (full: boolean) => {
    const style = full ? "btn-quiet bookmark" : "row-bookmark bookmark";
    const icon = <Icon name="bookmark" size={19} />;
    return guest ? <Link className={style} to="/signin" aria-label={label} title={label}>
      {icon}{full && t("saved.save")}
    </Link> : <button type="button" className={style} aria-label={label} title={label}
      aria-pressed={saved} disabled={saveDisabled} onClick={() => onSave(p.id)}>
      {icon}{full && t(saved ? "saved.removeAction" : "saved.save")}
    </button>;
  };

  return <article className={expanded ? "partner expanded" : "partner"}>
    <button type="button" className="partner-row" data-partner={p.id} aria-expanded={expanded}
      aria-controls={expanded ? detailsId : undefined} onClick={toggle}>
      <Identity profile={p} />
      <Languages profile={p} />
      <span className="partner-extra">
        {reasons || (!guest && formats && <Formats profile={p} />)}
        {status && <span className="partner-status">{status}</span>}
      </span>
      <Icon name="chevron" size={18} />
    </button>
    {bookmark(false)}
    {saveFailed && <p className="row-err" role="alert">{t("saved.writeError")}</p>}
    {expanded && <section id={detailsId} className="partner-detail" aria-label={p.display_name}>
      <div className="partner-mobile">
        <button type="button" className="link-inline" onClick={toggle}>← {backLabel}</button>
        <Identity profile={p} />
        <Languages profile={p} />
        {reasons}
      </div>
      <div className="partner-actions">
        {guest ? <Link to="/signin" className="btn-primary">{t("dir.signIn")}</Link>
          : needsProfile ? <Link to="/me" className="btn-quiet">{t("dir.createProfile.link")}</Link>
          : !relation ? null : relation === "contact" ? <Link to={`/messages/${p.id}`} className="btn-primary">
            <Icon name="messages" size={18} />{t("card.message")}</Link>
          : relation === "review" ? <Link className="btn-primary" to="/messages/requests">{t("ex.review")}</Link>
          : relation === "incoming" ? <>
            <button className="btn-primary" disabled={sending} onClick={() => onRespond(p.id, "accepted")}>{t("card.acceptRequest")}</button>
            <button className="btn-quiet" disabled={sending} onClick={() => onRespond(p.id, "declined")}>{t("req.decline")}</button>
          </> : relation === "none" ? credits && <button type="button" className="btn-primary"
            disabled={disabled} onClick={() => setDialog("intro")}>
            <Icon name="mail" size={18} />{t(credits.required ? "dir.paidIntro" : "dir.introduce")}
          </button> : <span role="status">{status}</span>}
        {bookmark(true)}
      </div>
      <div className="partner-meta">
        <span dir="ltr">@{p.handle}</span>
        {p.activity && <span>{t(`match.${p.activity}`)}</span>}
        {p.timezone && <span>{p.timezone}</span>}
      </div>
      {relation === "none" && <PackOption status={credits} />}
      {actionError && <p className="row-err" role="alert">{t(actionError)}</p>}
      {!guest && preferences && <div className="partner-preferences">
        <h3>{t("pr.preferences")}</h3>
        <dl>
          {formats && <><dt>{t("dir.practice")}</dt><dd><Formats profile={p} /></dd></>}
          {!!p.interests?.length && <><dt>{t("pr.interests")}</dt>
            <dd>{p.interests.map(i => t(`interest.${i}`)).join(" · ")}</dd></>}
          {p.welcomes_beginners && <><dt>{t("dir.beginners")}</dt><dd>{t("pr.beginners")}</dd></>}
        </dl>
      </div>}
      {!guest && <div className="partner-safety">
        <span>{relation === "none" && credits && (credits.required
          ? <CreditCount status={credits} updating={sending} /> : t("dir.freeIntro"))}</span>
        <button className="link-inline" onClick={() => setDialog("report")}><Icon name="flag" size={15} />{t("rp.menuProfile")}</button>
        <button className="link-inline" disabled={sending} onClick={() => setDialog("block")}><Icon name="block" size={15} />{t("mg.block")}</button>
      </div>}
      {p.bio?.trim() && <div className="partner-about">
        <h3>{t("pr.bio")}</h3><p dir="auto">{p.bio.trim()}</p>
      </div>}
      {dialog === "report" && <ReportDialog target={{ kind: "profile", userId: p.id, name: p.display_name }} onClose={close} />}
      {dialog === "block" && <DirectoryDialog title={t("dir.blockTitle", { name: p.display_name })} close={close}>
        <div className="directory-confirm">
          <p>{t("dir.blockBody")}</p>
          <div className="directory-actions">
            <button className="btn-danger" disabled={sending} onClick={() => { close(); onBlock(p.id); }}>{t("mg.block")}</button>
            <button className="btn-quiet" onClick={close}>{t("req.cancel")}</button>
          </div>
        </div>
      </DirectoryDialog>}
      {dialog === "intro" && relation === "none" && credits && <DirectoryDialog title={t("dir.reviewIntro")} close={close}>
        <div className="directory-confirm">
          <Identity profile={p} />
          {pair && <p>{t("dir.exchange", { offer: languageName(pair.you, locale), learn: languageName(pair.they, locale) })}</p>}
          <p>{t("dir.introBody", { name: p.display_name })}</p>
          {hidden && <p>{t("dir.hiddenNote")}</p>}
          <div className="intro-price">
            <strong>{t(credits.required ? "dir.oneCredit" : "dir.freeIntro")}</strong>
            {credits.required && <><CreditCount status={credits} /><p>{t("dir.noRefund")}</p></>}
            <p>{t("dir.expires")}</p>
          </div>
          <div className="directory-actions">
            <button type="button" className="btn-primary" disabled={disabled}
              onClick={() => { close(); onRequest(p.id); }}>{t(credits.required ? "dir.sendPaid" : "dir.send")}</button>
            <button type="button" className="btn-quiet" onClick={close}>{t("req.cancel")}</button>
          </div>
        </div>
      </DirectoryDialog>}
    </section>}
  </article>;
}
