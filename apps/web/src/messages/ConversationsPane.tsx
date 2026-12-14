import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type Locale } from "../i18n";
import { getMessaging } from "../lib/mclient";
import type { ConversationSummary } from "../lib/mstore";
import { awaitingMe } from "../lib/exchange";
import { fetchProfiles, listContactRequests, type PeerProfile } from "../lib/contacts";

/**
 * Left pane (per the design prototype): "Conversations" header with a quiet
 * E2EE note, the coral contact-requests button with a count, then conversation
 * rows — name, mono handle, unread dot, time, last-message preview. Does NOT
 * subscribe to Realtime (the thread owns the live subscription).
 */

export interface PaneConversation {
  peerId: string;
  name?: PeerProfile;
  last?: ConversationSummary;
  unread: boolean;
}

function timeLabel(iso: string, locale: Locale): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const week = 6 * 24 * 60 * 60 * 1000;
  if (now.getTime() - d.getTime() < week)
    return d.toLocaleDateString(locale === "ja" ? "ja-JP" : "en-GB", { weekday: "short" });
  return d.toLocaleDateString(locale === "ja" ? "ja-JP" : "en-GB", {
    month: "numeric",
    day: "numeric",
  });
}

export function ConversationsPane({ activePeer, pending }: { activePeer?: string; pending?: number }) {
  const { session } = useAuth();
  const { t, locale } = useI18n();
  const [convs, setConvs] = useState<PaneConversation[] | null>(null);
  const [incomingCount, setIncomingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;

    async function load() {
      try {
        const requests = await listContactRequests();
        const incoming = requests.filter((r) => awaitingMe(r, uid!));
        if (!cancelled) setIncomingCount(incoming.length);
        const accepted = requests
          .filter((r) => r.status === "accepted")
          .map((r) => (r.from_user === uid ? r.to_user : r.from_user));

        const client = await getMessaging(uid!);
        await client.sync();
        const [summaries, reads] = await Promise.all([client.summaries(), client.readMarkers()]);
        const byPeer = new Map(summaries.map((s) => [s.peerId, s]));
        const peers = [
          ...summaries.map((s) => s.peerId),
          ...accepted.filter((p) => !byPeer.has(p)),
        ];
        const names = await fetchProfiles(peers);

        const list: PaneConversation[] = peers.map((peerId) => {
          const last = byPeer.get(peerId);
          const readAt = reads.get(peerId) ?? 0;
          const unread = !!last?.lastInboundAt && Date.parse(last.lastInboundAt) > readAt;
          return { peerId, name: names.get(peerId), last, unread };
        });
        if (!cancelled) setConvs(list);
      } catch (e) {
        if (!cancelled) setError(String((e as Error).message ?? e));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [uid, activePeer]);

  return (
    <aside className="conv-pane">
      <div className="chead">
        <h3>{t("mg.title")}</h3>
        <span className="enc">{t("mg.encShort")}</span>
      </div>

      <NavLink
        to="/messages/requests"
        className={({ isActive }) => `req-btn${isActive ? " active" : ""}`}
      >
        {t("mg.requests")}
        {(pending ?? incomingCount) > 0 && <span className="count">{pending ?? incomingCount}</span>}
        <span className="arrow">→</span>
      </NavLink>

      <div className="conv-scroll">
        {error && <p className="field-err" style={{ padding: "0 18px" }}>{error}</p>}
        {convs === null ? (
          <p className="muted" style={{ padding: "4px 18px", fontSize: "12.5px" }}>
            {t("mg.loading")}
          </p>
        ) : (
          convs.map((c) => (
            <Link
              key={c.peerId}
              to={`/messages/${c.peerId}`}
              className={`conv-item${c.peerId === activePeer ? " active" : ""}${c.unread ? " unread" : ""}`}
            >
              <span className="row1">
                <span className="cname">{c.name?.display_name ?? c.peerId.slice(0, 8)}</span>
                {c.name && <span className="chandle">@{c.name.handle}</span>}
                <span className="cright">
                  {c.unread && <span className="dot" title={t("mg.unread")} />}
                  {c.last && <span className="ctime">{timeLabel(c.last.lastAt, locale)}</span>}
                </span>
              </span>
              {c.last && (
                <span className="clast">
                  {c.last.lastHidden ? t("mg.hiddenPreview") : c.last.lastText}
                </span>
              )}
            </Link>
          ))
        )}
      </div>
    </aside>
  );
}
