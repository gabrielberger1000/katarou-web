import { useState } from "react";
import { languageName } from "@exchange/shared";
import { DirectoryDialog } from "../directory/DirectoryDialog";
import { useI18n } from "../i18n";
import type { PeerProfile } from "../lib/contacts";
import { locationLabel } from "../profile/location";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { ReportDialog } from "../report/ReportDialog";
import { Icon } from "../ui/Editorial";

export function PartnerName({ peer, levels = false }: { peer?: PeerProfile; levels?: boolean }) {
  const { t, locale } = useI18n();
  const name = peer?.display_name ?? t("mg.partner");
  return <span className="chat-partner">
    <ProfileAvatar name={name} avatar={peer?.avatar} />
    <span><strong dir="auto">{name}</strong>
      {peer && <small>{peer.native_langs.map(c => languageName(c, locale)).join(" · ")}
        {" → "}{peer.learning_langs.map(l => languageName(l.code, locale) + (levels && l.level ? " " + l.level : "")).join(" · ")}</small>}
    </span>
  </span>;
}

export function PartnerInfo({ peer }: { peer?: PeerProfile }) {
  const { locale } = useI18n();
  const place = peer && locationLabel({ ...peer, timezone: null }, locale);
  return <div className="chat-profile">
    <PartnerName peer={peer} levels />
    {peer && <>
      <p className="profile-byline"><span dir="ltr">@{peer.handle}</span>{place && <span dir="auto">{place}</span>}</p>
      {peer.bio?.trim() && <p dir="auto" className="chat-bio">{peer.bio}</p>}
    </>}
  </div>;
}

export function PartnerActions({ id, name, blocked, disabled, changeBlock, pick }: {
  id: string;
  name: string;
  blocked?: boolean;
  disabled: boolean;
  changeBlock: () => Promise<void>;
  pick?: () => void;
}) {
  const { t } = useI18n();
  const [dialog, setDialog] = useState<"block" | "report" | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => { if (!busy) setDialog(null); };
  async function update() {
    setFailed(false);
    setBusy(true);
    try {
      await changeBlock();
      setDialog(null);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <div className="chat-safety">
    {pick && <button className="link-inline" onClick={pick}>{t("rp.menuMessage")}</button>}
    <button className="link-inline" onClick={() => setDialog("report")}>
      <Icon name="flag" size={15} />{t("rp.menuProfile")}
    </button>
    <button className="link-inline" disabled={disabled || busy}
      onClick={() => { setFailed(false); if (blocked) void update(); else setDialog("block"); }}>
      <Icon name="block" size={15} />{t(blocked ? "mg.unblock" : "mg.block")}
    </button>
    {failed && blocked && <p role="alert">{t("mg.blockFailed")}</p>}
    {dialog === "report" && <ReportDialog target={{ kind: "profile", userId: id, name }} onClose={close} />}
    {dialog === "block" && <DirectoryDialog title={t("dir.blockTitle", { name })} close={close}>
      <div className="directory-confirm">
        <p>{t("dir.blockBody")}</p>
        {failed && <p role="alert" className="row-err">{t("mg.blockFailed")}</p>}
        <div className="directory-actions">
          <button className="btn-danger" disabled={busy || disabled} onClick={update}>{t("mg.block")}</button>
          <button className="link-inline" disabled={busy} onClick={close}>{t("rp.cancel")}</button>
        </div>
      </div>
    </DirectoryDialog>}
  </div>;
}
