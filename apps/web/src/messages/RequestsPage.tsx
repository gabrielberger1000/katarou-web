import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { languageAutonym } from "@exchange/shared";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type MessageKey } from "../i18n";
import { acceptRequestErrorKey } from "../lib/accountState";
import { readCheckoutReturn } from "../lib/creditsView";
import { RequestCreditHeader } from "../credits/Credits";
import { awaitingMe, localZone, peerIdFor, proposalAuthor } from "../lib/exchange";
import { ExchangeSummary } from "../exchange/SessionTime";
import { ProposalReply } from "../exchange/ProposalReply";
import { ConversationsPane } from "./ConversationsPane";
import {
  fetchProfiles,
  listContactRequests,
  respondContactRequest,
  respondExchange,
  withdrawContactRequest,
  type ContactRequest,
  type PeerProfile,
} from "../lib/contacts";

/**
 * /messages/requests — the right-pane requests view (per the prototype):
 * incoming as full cards (bio + language chips + Accept / Decline + the
 * "declining doesn't notify" note), outgoing as slim Pending rows with
 * Cancel, and declined-by-them as dashed rows.
 *
 * While request credits are required (TASK-10) the header also shows how many
 * are left, with the one-time pack at 0. Stripe Checkout returns here
 * (?checkout=success&session_id=… or ?checkout=cancel), and the banner waits
 * for the outcome and fresh balance before showing the count.
 */
export function RequestsPage() {
  const { session } = useAuth();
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
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ id: string; key: MessageKey } | null>(null);

  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setLoaded(false);
    setLoadFailed(false);
    void (async () => {
      const requests = await listContactRequests();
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

  if (!session)
    return (
      <div className="dir-pad">
        <p className="muted">{t("mg.signInPrompt")}</p>
      </div>
    );

  const zone = localZone(names.get(session.user.id)?.timezone);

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

  const other = (r: ContactRequest) => peerIdFor(r, session.user.id);
  const refresh = () => { setActionError(null); setReload(n => n + 1); };

  return (
    <div className="msg-shell show-thread">
      <ConversationsPane pending={loaded ? incoming.length : undefined} />
      <div className="thread-pane">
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
                        <div className="rrow">
                          <span className="rname">{p?.display_name ?? other(r).slice(0, 8)}</span>
                          {p && <span className="rhandle">@{p.handle}</span>}
                          {p && (p.country || p.timezone) && (
                            <span className="rloc">
                              {[p.country, p.timezone].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </div>
                        {p?.bio && <p className="rbio">{p.bio}</p>}
                        {p && (
                          <div className="rchips">
                            {p.native_langs.map((c) => (
                              <span className="chip-speaks" key={c} style={{ fontSize: "11.5px" }}>
                                {t("card.speaks", { lang: languageAutonym(c) })}
                              </span>
                            ))}
                            {p.learning_langs.map((l) => (
                              <span className="chip-learn" key={l.code} style={{ fontSize: "11.5px" }}>
                                {t("card.learning", { lang: languageAutonym(l.code) })}
                                <span className="cefr">{l.level}</span>
                              </span>
                            ))}
                          </div>
                        )}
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
                          <span className="rname">{p?.display_name ?? other(r).slice(0, 8)}</span>
                          <span className="rnote">{t("ex.awaiting")}</span>
                        </div>
                        <ExchangeSummary proposal={r.proposal} zone={zone} />
                        {r.from_user === uid && <button className="link-inline" disabled={busy} onClick={() => void reply(r, "withdraw")}>
                          {t("ex.withdraw")}
                        </button>}
                      </div>
                    );
                    return (
                      <div className="req-slim" key={r.id}>
                        <span className="rname">{p?.display_name ?? other(r).slice(0, 8)}</span>
                        {p && <span className="rhandle">@{p.handle}</span>}
                        <span className="pending">{t("req.pending")}</span>
                        <button className="cancel" disabled={busy} onClick={() => void reply(r, "withdraw")}>
                          {t("req.cancel")}
                        </button>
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
                        <span className="rname">{p?.display_name ?? other(r).slice(0, 8)}</span>
                        <span className="tag">{t("req.declinedTag")}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {incoming.length === 0 && outgoing.length === 0 && declined.length === 0 && (
                <p className="muted" style={{ fontSize: "12.5px" }}>
                  {t("mg.emptyBody")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
