import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type Locale } from "../i18n";
import { getMessaging } from "../lib/mclient";
import type { ConversationSummary } from "../lib/mstore";
import { awaitingMe, peerIdFor } from "../lib/exchange";
import { decodeSession, displayChat } from "../lib/privateSession";
import { fetchProfiles, listBlocks, listContactRequests, type PeerProfile } from "../lib/contacts";
import { PartnerName } from "./Partner";

function timeLabel(iso: string, locale: Locale): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const week = 6 * 24 * 60 * 60 * 1000;
  if (now.getTime() - d.getTime() < week)
    return d.toLocaleDateString(locale === "ja" ? "ja-JP" : "en-GB", { weekday: "short" });
  return d.toLocaleDateString(locale === "ja" ? "ja-JP" : "en-GB", {
    month: "numeric",
    day: "numeric",
  });
}


export type InboxStatus = "empty" | "introductions" | "chats";

interface InboxData {
  peers: string[];
  names: Map<string, PeerProfile>;
  blocks: Set<string>;
  summaries: Map<string, ConversationSummary>;
  reads: Map<string, number>;
}

export function ConversationsPane({ activePeer, pending, changed, onStatus }: {
  activePeer?: string;
  pending?: number;
  changed?: number;
  onStatus?: (status: InboxStatus) => void;
}) {
  const { session } = useAuth();
  const { t, locale } = useI18n();
  const uid = session?.user.id;
  const [data, setData] = useState<InboxData | null>(null);
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!uid) return;
    let live = true;
    let stop: (() => void) | undefined;
    setFailed(false);
    const fail = () => { if (live) setFailed(true); };
    void (async () => {
      const [requests, blocks] = await Promise.all([listContactRequests(), listBlocks()]);
      if (!live) return;
      const visible = requests.filter(r => !blocks.has(peerIdFor(r, uid)));
      setCount(visible.filter(r => awaitingMe(r, uid)).length);
      const accepted = requests.filter(r => r.status === "accepted").map(r => peerIdFor(r, uid));
      const client = await getMessaging(uid);
      if (!live) return;
      const load = async () => {
        const [list, reads] = await Promise.all([client.summaries(), client.readMarkers()]);
        const summaries = new Map(list.map(s => [s.peerId, s]));
        const peers = [...new Set([...summaries.keys(), ...accepted])];
        const names = await fetchProfiles(peers);
        if (!live) return;
        setData({ peers, names, blocks, summaries, reads });
        onStatus?.(peers.length ? "chats" : visible.length ? "introductions" : "empty");
      };
      // Only one live subscriber per page. In a thread, the thread owns it.
      if (!activePeer) {
        stop = client.listen(() => { void load().catch(fail); }, fail);
        await client.sync();
      }
      if (live) await load();
    })().catch(fail);
    return () => { live = false; stop?.(); };
  }, [uid, activePeer, retry, onStatus]);

  // A thread just received or sent a message. Refresh local previews without
  // requesting the directory or draining the network inbox again.
  useEffect(() => {
    if (!uid || !activePeer || !changed) return;
    let live = true;
    void getMessaging(uid).then(async client => {
      const [list, reads] = await Promise.all([client.summaries(), client.readMarkers()]);
      const summaries = new Map(list.map(s => [s.peerId, s]));
      if (live) setData(prev => prev && ({
        ...prev, reads, summaries, peers: [...new Set([...summaries.keys(), ...prev.peers])],
      }));
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [uid, activePeer, changed]);

  const incoming = pending ?? count;
  return <aside className="conv-pane" aria-label={t("mg.title")}>
    <NavLink to="/messages/requests" className={({ isActive }) => "req-btn" + (isActive ? " active" : "")}>
      {t("mg.introductions")}{incoming > 0 && <span className="count">{incoming}</span>}
      <span className="arrow" aria-hidden="true">→</span>
    </NavLink>
    <div className="conv-scroll">
      {failed ? <p role="alert">{t("mg.loadError")}{" "}
        <button className="link-inline" onClick={() => setRetry(n => n + 1)}>{t("dir.retry")}</button>
      </p> : !data ? <p>{t("mg.loading")}</p> : data.peers.length === 0 ?
        <div className="mobile-empty">
          <h2>{t("mg.emptyTitle")}</h2>
          <p>{t(incoming ? "mg.awaiting" : "mg.emptyBody")}</p>
          <Link to={incoming ? "/messages/requests" : "/"}>{t(incoming ? "mg.review" : "mg.viewDir")}</Link>
        </div> :
        data.peers.map(id => {
          const last = data.summaries.get(id);
          const blocked = data.blocks.has(id);
          const unread = !blocked && id !== activePeer && !!last?.lastInboundAt &&
            Date.parse(last.lastInboundAt) > (data.reads.get(id) ?? 0);
          const event = last && !last.lastHidden && decodeSession(last.lastText);
          const preview = blocked ? t("mg.blockedComposer") : !last ? t("mg.newTitle")
            : last.lastHidden ? t("mg.hiddenPreview") : event ? t(`plan.event.${event.action}`) : displayChat(last.lastText);
          return <Link key={id} to={`/messages/${id}`} aria-current={id === activePeer ? "page" : undefined}
            className={"conv-item" + (unread ? " unread" : "")}>
            <PartnerName peer={data.names.get(id)} />
            <span className="cright">
              {unread && <span className="dot" role="img" aria-label={t("mg.unread")} />}
              {last && <time>{timeLabel(last.lastAt, locale)}</time>}
            </span>
            <span className="clast" dir="auto">{preview}</span>
          </Link>;
        })}
    </div>
  </aside>;
}
