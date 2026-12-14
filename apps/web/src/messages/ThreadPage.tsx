import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import type { Exchange } from "@exchange/shared";
import { ExchangeSummary } from "../exchange/SessionTime";
import { localZone } from "../lib/exchange";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n";
import { moderationErrorCode } from "../lib/accountState";
import { getMessaging } from "../lib/mclient";
import { fitsInOneMessage, type MessagingClient } from "../lib/messaging";
import type { StoredMessage } from "../lib/mstore";
import { isReportableMessage } from "../lib/report";
import { findNudge } from "../lib/safetyNudge";
import { ReportDialog, type ReportTarget } from "../report/ReportDialog";
import { ConversationsPane } from "./ConversationsPane";
import {
  agreedExchange,
  blockUser,
  fetchProfiles,
  listBlocks,
  unblockUser,
  type PeerProfile,
} from "../lib/contacts";

function Agreement({ uid, peerId }: { uid: string; peerId: string }) {
  const { t } = useI18n();
  const [plan, setPlan] = useState<{ proposal: Exchange; zone: string } | null>(null);
  useEffect(() => {
    let live = true;
    void agreedExchange(uid, peerId).then(async proposal => {
      if (!live || !proposal) return;
      const profiles = await fetchProfiles([uid]);
      if (live) setPlan({ proposal, zone: localZone(profiles.get(uid)?.timezone) });
    }).catch(() => { /* A failed schedule lookup must not interrupt encrypted chat. */ });
    return () => { live = false; };
  }, [uid, peerId]);
  if (!plan) return null;
  return <details className="agreed" open={plan.proposal.startsAt > Date.now()}>
    <summary>{t("ex.agreed")}</summary>
    <ExchangeSummary proposal={plan.proposal} zone={plan.zone} />
  </details>;
}

/** The safety notice, once dismissed, stays dismissed for that conversation on this device. */
const nudgeKey = (uid: string, peerId: string) => `katarou.nudgeDismissed.${uid}.${peerId}`;
function nudgeDismissedFor(uid: string, peerId: string): boolean {
  try {
    return localStorage.getItem(nudgeKey(uid, peerId)) === "1";
  } catch {
    return false;
  }
}
function dismissNudgeFor(uid: string, peerId: string): void {
  try {
    localStorage.setItem(nudgeKey(uid, peerId), "1");
  } catch {
    // storage unavailable: the notice is dismissed for this visit only
  }
}

/**
 * /messages/:peerId — the thread (right pane, per the prototype): header with
 * name, mono handle, "End-to-end encrypted · <peer's local time>" and a ⋯ menu
 * (report a message, report profile, block/unblock); day separators; incoming
 * white / outgoing coral bubbles with the time outside; the key-change notice
 * inline; just-accepted and blocked states; composer.
 *
 * TASK-6 (no prototype screens, Sunset tokens): "Report a message…" switches to
 * a pick mode where received messages become buttons; a received message whose
 * franking tag failed is shown as a notice, never as text; the first money or
 * crypto cue in the first 8 received messages gets a dismissible safety notice
 * (lib/safetyNudge.ts, local only); the composer stops at the ciphertext cap.
 */
export function ThreadPage() {
  const { peerId } = useParams<{ peerId: string }>();
  const { session, loading: authLoading } = useAuth();
  const { t, locale } = useI18n();

  const [client, setClient] = useState<MessagingClient | null>(null);
  const [messages, setMessages] = useState<StoredMessage[] | null>(null);
  const [peer, setPeer] = useState<PeerProfile | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const uid = session?.user.id;

  useEffect(() => {
    setPicking(false);
    setReportTarget(null);
    setNudgeDismissed(!!uid && !!peerId && nudgeDismissedFor(uid, peerId));
  }, [uid, peerId]);

  useEffect(() => {
    if (!uid || !peerId) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    async function boot() {
      try {
        const c = await getMessaging(uid!);
        if (cancelled) return;
        setClient(c);

        const refresh = async () => {
          const history = await c.conversation(peerId!);
          if (!cancelled) setMessages(history);
          await c.markRead(peerId!, Date.now());
        };

        await c.sync();
        await refresh();
        unsubscribe = c.listen(() => void refresh());

        const [names, blocks] = await Promise.all([fetchProfiles([peerId!]), listBlocks()]);
        if (!cancelled) {
          setPeer(names.get(peerId!) ?? null);
          setBlocked(blocks.has(peerId!));
        }
      } catch (e) {
        if (!cancelled) setError(String((e as Error).message ?? e));
      }
    }
    void boot();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [uid, peerId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  if (authLoading) return null;
  if (!session)
    return (
      <div className="dir-pad">
        <p className="muted">{t("mg.signInPrompt")}</p>
      </div>
    );
  if (!peerId) return null;

  const dayLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "ja" ? "ja-JP" : "en-GB", {
      month: locale === "ja" ? "long" : "short",
      day: "numeric",
      weekday: "short",
    });

  const peerLocalTime = () => {
    if (!peer?.timezone) return null;
    try {
      return new Intl.DateTimeFormat(locale === "ja" ? "ja-JP" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: peer.timezone,
        timeZoneName: "short",
      }).format(new Date());
    } catch {
      return null;
    }
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending || !client || !fitsInOneMessage(body)) return;
    setSending(true);
    setError(null);
    try {
      await client.send(peerId!, body);
      setText("");
      setMessages(await client.conversation(peerId!));
    } catch (err) {
      const message = String((err as Error).message ?? err);
      if (message.includes("message_too_long")) {
        setError(t("mg.tooLong"));
      } else if (moderationErrorCode(err) === "account_hidden") {
        setError(t("mg.hidden"));
      } else if (message.includes("row-level security") || message.includes("not contacts")) {
        setError(t("mg.notContacts"));
      } else if (message.includes("secure messaging")) {
        setError(t("mg.peerNotReady"));
      } else {
        setError(t("mg.sendFailed", { error: message }));
      }
    } finally {
      setSending(false);
    }
  }

  async function toggleBlock() {
    setMenuOpen(false);
    if (blocked) {
      await unblockUser(peerId!);
      setBlocked(false);
    } else {
      await blockUser(peerId!);
      setBlocked(true);
    }
  }

  const identityChangedAt = messages?.findIndex((m) => m.identityChanged) ?? -1;
  const localTime = peerLocalTime();
  const peerName = peer?.display_name ?? peerId.slice(0, 8);
  const canReportMessage = !!messages?.some(isReportableMessage);
  const nudge = messages && !nudgeDismissed ? findNudge(messages) : null;
  const tooLong = !fitsInOneMessage(text.trim());

  function reportMessage(m: StoredMessage) {
    setPicking(false);
    setReportTarget({ kind: "message", message: m, name: peerName });
  }

  function dismissNudge() {
    setNudgeDismissed(true);
    if (uid) dismissNudgeFor(uid, peerId!);
  }

  return (
    <div className="msg-shell show-thread">
      <ConversationsPane activePeer={peerId} />

      <div className="thread-pane">
        <Link to="/messages" className="back-link">
          ← {t("mg.title")}
        </Link>
        <div className="thread-head">
          <div className="tcol">
            <span className="trow">
              <span className={`tname${blocked ? " blocked" : ""}`}>
                {peer?.display_name ?? peerId.slice(0, 8)}
              </span>
              {peer && <span className={`thandle${blocked ? " blocked" : ""}`}>@{peer.handle}</span>}
            </span>
            {!blocked && (
              <span className="tenc">
                {t("mg.encrypted")}
                {localTime ? ` · ${localTime}` : ""}
              </span>
            )}
          </div>
          <div className="menu-wrap">
            <button
              className="menu-btn"
              aria-label="menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              ⋯
            </button>
            {menuOpen && (
              <div className="menu-pop">
                {canReportMessage && (
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setPicking(true);
                    }}
                  >
                    {t("rp.menuMessage")}
                  </button>
                )}
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setReportTarget({ kind: "profile", userId: peerId, name: peerName });
                  }}
                >
                  {t("rp.menuProfile")}
                </button>
                <button onClick={() => void toggleBlock()}>
                  {blocked ? t("mg.unblock") : t("mg.block")}
                </button>
              </div>
            )}
          </div>
        </div>

        {!blocked && <Agreement key={session.user.id + peerId} uid={session.user.id} peerId={peerId} />}
        {picking && (
          <div className="pick-strip">
            <span>{t("rp.pickPrompt")}</span>
            <button type="button" className="link-inline" onClick={() => setPicking(false)}>
              {t("rp.pickCancel")}
            </button>
          </div>
        )}

        {blocked && !picking ? (
          <div style={{ flex: 1, padding: "20px 22px", display: "flex", flexDirection: "column", gap: 11 }}>
            <div className="blocked-note">{t("mg.blockedBody")}</div>
            <button
              className="btn-quiet sm34"
              style={{ alignSelf: "flex-start" }}
              onClick={() => void toggleBlock()}
            >
              {t("mg.unblock")}
            </button>
          </div>
        ) : messages === null ? (
          <div className="pane-center">
            <span className="pb">{t("mg.loading")}</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="pane-center">
            <span className="pt">{t("mg.newTitle")}</span>
            <span className="pb">{t("mg.newBody")}</span>
          </div>
        ) : (
          <div className="thread-scroll">
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
              return (
                <Fragment key={m.localId ?? `${m.createdAt}-${m.direction}-${i}`}>
                  {newDay && (
                    <div className="day-sep">
                      <span className="line" />
                      <span className="dlabel">{dayLabel(m.createdAt)}</span>
                      <span className="line" />
                    </div>
                  )}
                  {identityChangedAt === i && (
                    <div className="knotice">
                      {t("mg.keyChanged", { name: peer?.display_name ?? "" })}
                    </div>
                  )}
                  <div className={`msg ${m.direction}`}>
                    {picking && isReportableMessage(m) ? (
                      <button
                        type="button"
                        className={`bubble pickable${m.frankingValid === false ? " hidden-msg" : ""}`}
                        onClick={() => reportMessage(m)}
                      >
                        {m.frankingValid === false ? t("mg.hiddenBody") : m.text}
                      </button>
                    ) : (
                      <span className={`bubble${m.frankingValid === false ? " hidden-msg" : ""}`}>
                        {m.unreadable
                          ? t("mg.unreadableBody")
                          : m.frankingValid === false
                            ? t("mg.hiddenBody")
                            : m.text}
                      </span>
                    )}
                    <span className="mtime">
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  {nudge?.index === i && !picking && (
                    <div className="nudge" role="note">
                      <span className="nbody">
                        {t("nudge.body")}{" "}
                        <button type="button" className="link-inline" onClick={() => reportMessage(m)}>
                          {t("nudge.report")}
                        </button>
                      </span>
                      <button
                        type="button"
                        className="nx"
                        aria-label={t("nudge.dismiss")}
                        title={t("nudge.dismiss")}
                        onClick={dismissNudge}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </Fragment>
              );
            })}
            <div ref={endRef} />
          </div>
        )}

        {(error || tooLong) && (
          <p className="field-err" style={{ padding: "8px 22px 0" }} role="status">
            {tooLong ? t("mg.tooLong") : error}
          </p>
        )}

        <form className="composer" onSubmit={submit}>
          <input
            type="text"
            value={text}
            placeholder={blocked ? t("mg.blockedComposer") : t("mg.composer")}
            onChange={(e) => setText(e.target.value)}
            disabled={blocked || sending}
            aria-invalid={tooLong}
          />
          <button className="send" disabled={blocked || sending || !text.trim() || tooLong}>
            {t("mg.send")}
          </button>
        </form>
      </div>

      {reportTarget && <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />}
    </div>
  );
}
