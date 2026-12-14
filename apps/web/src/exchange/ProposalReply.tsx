import { useState } from "react";
import type { Exchange } from "@exchange/shared";
import { useI18n } from "../i18n";
import { ExchangeSummary, SessionTime } from "./SessionTime";

export function ProposalReply({ proposal, zone, busy, respond }: {
  proposal: Exchange;
  zone: string;
  busy: boolean;
  respond: (action: "accept" | "decline" | "counter", startsAt?: number) => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);
  const past = proposal.startsAt <= Date.now();
  return <>
    <ExchangeSummary proposal={proposal} zone={zone} />
    {past && <p className="pref-hint">{t("ex.past")}</p>}
    {editing ? <fieldset className="proposal-editor" disabled={busy}>
      <legend>{t("ex.suggest")}</legend>
      <SessionTime zone={zone} value={choice} change={setChoice} previous={proposal.startsAt} />
      {choice && <ExchangeSummary proposal={{ ...proposal, startsAt: choice }} zone={zone} />}
      <div className="exchange-actions">
        <button type="button" className="btn-primary sm" disabled={!choice || choice <= Date.now()}
          onClick={() => choice && respond("counter", choice)}>{t("ex.sendTime")}</button>
        <button type="button" className="btn-quiet sm"
          onClick={() => { setEditing(false); setChoice(null); }}>{t("req.cancel")}</button>
      </div>
    </fieldset> : <div className="ract">
      <button type="button" className="btn-primary sm" disabled={busy || past}
        onClick={() => respond("accept")}>{t("ex.accept")}</button>
      <button type="button" className="btn-quiet sm34" disabled={busy}
        onClick={() => setEditing(true)}>{t("ex.suggest")}</button>
      <button type="button" className="link-inline" disabled={busy}
        onClick={() => respond("decline")}>{t("req.decline")}</button>
      <span className="rnote">{t("ex.free")}</span>
    </div>}
  </>;
}
