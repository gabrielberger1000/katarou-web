import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { SignInPrompt } from "../ui/Editorial";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type MessageKey } from "../i18n";
import { acceptRequestErrorKey } from "../lib/accountState";
import { readCheckoutReturn } from "../lib/creditsView";
import { RequestCreditHeader } from "../credits/Credits";
import { awaitingMe, localZone, peerIdFor, proposalAuthor } from "../lib/exchange";
import { ExchangeSummary } from "../exchange/SessionTime";
import { ProposalReply } from "../exchange/ProposalReply";
import { MessageFrame } from "./MessageFrame";
import { PartnerActions, PartnerInfo } from "./Partner";
import {
  blockUser,
  listBlocks,
  fetchProfiles,
  listContactRequests,
  respondContactRequest,
  respondExchange,
  withdrawContactRequest,
  type ContactRequest,
  type PeerProfile,
} from "../lib/contacts";

export function RequestsPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="page-loading" role="status">{t("mg.loading")}</p>;
  if (!session) return <SignInPrompt title={t("nav.messages")} description={t("mg.signInPrompt")} />;
  return <Requests key={session.user.id} uid={session.user.id} />;
}

function Requests({ uid }: { uid: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [incoming, setIncoming] = useState<ContactRequest[]>([]);
  const [outgoing, setOutgoing] = useState<ContactRequest[]>([]);
  const [declined, setDeclined] = useState<ContactRequest[]>([]);
  const [names, setNames] = useState<Map<string, PeerProfile>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ id: string; key: MessageKey } | null>(null);


  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setLoaded(false);
    setLoadFailed(false);
    void (async () => {
      const [all, blocked] = await Promise.all([listContactRequests(), listBlocks()]);
      const requests = all.filter(r => !blocked.has(peerIdFor(r, uid)));
      const inc = requests.filter(r => awaitingMe(r, uid));
      const out = requests.filter(r => r.status === "pending" && !awaitingMe(r, uid));
      const dec = requests.filter(r => r.status === "declined" && proposalAuthor(r) === uid);
      const people = await fetchProfiles([uid, ...[...inc, ...out, ...dec].map(r => peerIdFor(r, uid))]);
      if (!cancelled) {
        setIncoming(inc);
        setOutgoing(out);
        setDeclined(dec);
        setNames(people);
        setLoaded(true);
      }
    })().catch(() => { if (!cancelled) setLoadFailed(true); });
    return () => {
      cancelled = true;
    };
  }, [uid, reload]);

  const zone = localZone(names.get(uid)?.timezone);

  async function reply(
    r: ContactRequest,
    action: "accept" | "decline" | "counter" | "withdraw",
    startsAt?: number,
  ) {
    // Close the gap before React paints the disabled controls.
    if (inFlight.current || !uid) return;
    inFlight.current = true;
    setBusy(true);
    setActionError(null);
    try {
      if (action === "withdraw") {
        await withdrawContactRequest(r);
        setOutgoing(list => list.filter(x => x.id !== r.id));
        return;
      }
      if (r.proposal) {
        await respondExchange(r, action, startsAt);
      } else {
        if (action === "counter") return;
        await respondContactRequest(r.id, action === "accept" ? "accepted" : "declined");
      }
      if (!mounted.current) return;
      if (action === "accept") navigate(`/messages/${peerIdFor(r, uid)}`);
      else if (action === "counter") setReload(n => n + 1);
      else setIncoming(list => list.filter(x => x.id !== r.id));
    } catch (e) {
      const key = action === "withdraw" && !(e instanceof Error && e.message === "request_unavailable")
        ? "ex.failed" : acceptRequestErrorKey(e, !!r.proposal);
      setActionError({ id: r.id, key });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const other = (r: ContactRequest) => peerIdFor(r, uid);
  const refresh = () => { setActionError(null); setReload(n => n + 1); };

  function safety(r: ContactRequest) {
    const id = other(r);
    return <PartnerActions id={id} name={names.get(id)?.display_name ?? t("mg.partner")} disabled={busy}
      changeBlock={async () => { await blockUser(id); refresh(); }} />;
  }

  return (
    <MessageFrame refreshKey={reload} pending={loaded ? incoming.length : undefined}>
      <div className="req-view">
        <RequestCreditHeader
          key={`${uid}:${location.search}`}
          ret={readCheckoutReturn(location.search)}
          onClose={() => navigate("/messages/requests", { replace: true })}
        />
        {loadFailed ? <p role="alert">{t("ex.failed")}{" "}
          <button className="link-inline" onClick={refresh}>{t("match.again")}</button>
        </p> : !loaded ? (
          <p className="muted">{t("mg.loading")}</p>
        ) : (
          <div className="req-col">
            {incoming.length > 0 && (
              <div>
                <span className="req-sec-h">{t("req.incoming", { n: incoming.length })}</span>
                {incoming.map((r) => {
                  const p = names.get(other(r));
                  return (
                    <div className="req-card" key={r.id}>
                      <PartnerInfo peer={p} />
                      {r.proposal ? <>
                        {r.proposal_revision > 1 && <p className="ex-label">{t("ex.newTime")}</p>}
                        <ProposalReply key={r.proposal_revision} proposal={r.proposal} zone={zone} busy={busy}
                          respond={(action, start) => void reply(r, action, start)} />
                      </> : <div className="ract">
                        <button className="btn-primary sm" disabled={busy} onClick={() => void reply(r, "accept")}>
                          {t("req.accept")}
                        </button>
                        <button className="btn-quiet sm34" disabled={busy} onClick={() => void reply(r, "decline")}>
                          {t("req.decline")}
                        </button>
                        <span className="rnote">{t("req.declineNote")}</span>
                      </div>}
                      {safety(r)}
                      {actionError?.id === r.id && (
                        <p className="row-err" role="alert">
                          {t(actionError.key)}{" "}
                          {actionError.key === "ct.err.acceptNotApproved" || actionError.key === "ct.err.acceptHidden"
                            ? <Link to="/me">{t("nav.profile")}</Link>
                            : <button className="link-inline" onClick={refresh}>{t("match.again")}</button>}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {outgoing.length > 0 && (
              <div>
                <span className="req-sec-h">{t("req.sent")}</span>
                <p className="pref-hint">{t("match.expiry")}</p>
                {actionError && outgoing.some(r => r.id === actionError.id) && (
                  <p className="row-err" role="alert">
                    {t(actionError.key)}{" "}
                    <button className="link-inline" onClick={refresh}>{t("match.again")}</button>
                  </p>
                )}
                {outgoing.map((r) => {
                  const p = names.get(other(r));
                  if (r.proposal) return (
                    <div className="req-card" key={r.id}>
                      <div className="rrow">
                        <span className="rname">{p?.display_name ?? t("mg.partner")}</span>
                        <span className="rnote">{t("ex.awaiting")}</span>
                      </div>
                      <ExchangeSummary proposal={r.proposal} zone={zone} />
                      {r.from_user === uid && <button className="link-inline" disabled={busy} onClick={() => void reply(r, "withdraw")}>
                        {t("ex.withdraw")}
                      </button>}
                      {safety(r)}
                    </div>
                  );
                  return (
                    <div className="req-slim" key={r.id}>
                      <span className="rname">{p?.display_name ?? t("mg.partner")}</span>
                      {p && <span className="rhandle">@{p.handle}</span>}
                      <span className="pending">{t("req.pending")}</span>
                      <button className="cancel" disabled={busy} onClick={() => void reply(r, "withdraw")}>
                        {t("req.cancel")}
                      </button>
                      {safety(r)}
                    </div>
                  );
                })}
              </div>
            )}

            {declined.length > 0 && (
              <div>
                <span className="req-sec-h">{t("req.declinedH")}</span>
                {declined.map((r) => {
                  const p = names.get(other(r));
                  return (
                    <div className="req-declined" key={r.id}>
                      <span className="rname">{p?.display_name ?? t("mg.partner")}</span>
                      <span className="tag">{t("req.declinedTag")}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {incoming.length === 0 && outgoing.length === 0 && declined.length === 0 && (
              <p className="muted">
                {t("mg.noRequests")}
              </p>
            )}
          </div>
        )}
      </div>
    </MessageFrame>
  );
}
