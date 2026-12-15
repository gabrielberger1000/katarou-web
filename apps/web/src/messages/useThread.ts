import { useEffect, useMemo, useRef, useState } from "react";
import type { Exchange, SessionEvent } from "@exchange/shared";
import { useI18n, type MessageKey } from "../i18n";
import { moderationErrorCode } from "../lib/accountState";
import { acceptedContact, blockUser, fetchProfiles, listBlocks, unblockUser, type PeerProfile } from "../lib/contacts";
import { localZone } from "../lib/exchange";
import { getMessaging } from "../lib/mclient";
import { fitsInOneMessage, type MessagingClient } from "../lib/messaging";
import type { StoredMessage } from "../lib/mstore";
import { canSendSession, currentSession, encodeSession } from "../lib/privateSession";

interface Access {
  accepted: boolean;
  blocked: boolean;
  peer?: PeerProfile;
  legacy: Exchange | null;
  zone: string;
}

function sendError(error: unknown): MessageKey {
  const message = String((error as Error)?.message ?? error);
  if (message.includes("message_too_long")) return "mg.tooLong";
  if (moderationErrorCode(error) === "account_hidden") return "mg.hidden";
  if (message.includes("row-level security") || message.includes("not contacts")) return "mg.notContacts";
  if (message.includes("secure messaging")) return "mg.peerNotReady";
  return "mg.failed";
}

// The parent keys this hook's component by account AND peer. A late read
// cannot expose an old thread, carry a draft over or target a different peer.
export function useThread(uid: string, peerId: string) {
  const { t } = useI18n();
  const [client, setClient] = useState<MessagingClient | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [changed, setChanged] = useState(0);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const active = useRef(false);
  const last = useMemo(() => currentSession(messages), [messages]);

  useEffect(() => {
    let live = true;
    active.current = true;
    let unsubscribe: (() => void) | undefined;
    const fail = () => { if (live) setFailed(true); };
    void (async () => {
      const [c, contact, blocks, names] = await Promise.all([
        getMessaging(uid), acceptedContact(uid, peerId), listBlocks(), fetchProfiles([uid, peerId]),
      ]);
      if (!live) return;
      const refresh = async () => {
        const history = await c.conversation(peerId);
        if (!live) return;
        setMessages(history);
        // Other conversations can change without adding a row to this one.
        setChanged(n => n + 1);
        if (!blocks.has(peerId)) await c.markRead(peerId, Date.now());
      };
      unsubscribe = c.listen(() => { void refresh().catch(fail); }, fail);
      await c.sync();
      if (!live) return;
      await refresh();
      if (!live) return;
      setClient(c);
      setAccess({
        accepted: !!contact, blocked: blocks.has(peerId), peer: names.get(peerId),
        legacy: contact?.proposal ?? null, zone: localZone(names.get(uid)?.timezone),
      });
    })().catch(fail);
    return () => {
      live = false;
      active.current = false;
      unsubscribe?.();
    };
  }, [uid, peerId, generation]);

  function retry() {
    setAccess(null);
    setFailed(false);
    setError(null);
    setGeneration(n => n + 1);
  }

  const allowed = !!access?.accepted && !access.blocked && !failed;
  async function send(body: string | SessionEvent): Promise<boolean> {
    if (!allowed || !client || sending.current || !active.current) return false;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      if (typeof body !== "string") {
        // Re-read local history after draining the inbox. Never submit an
        // answer to an older proposal or silently replace a new agreement.
        await client.sync();
        if (!active.current) return false;
        const history = await client.conversation(peerId);
        if (!active.current) return false;
        const latest = currentSession(history);
        setChanged(n => n + 1);
        if (latest?.offer.id !== last?.offer.id || latest?.state !== last?.state ||
            !canSendSession(body, latest, Date.now())) {
          setMessages(history);
          setError("plan.stale");
          return false;
        }
      }
      const text = typeof body === "string" ? body : encodeSession(body);
      if (!text.trim() || !fitsInOneMessage(text)) return false;
      await client.send(peerId, text);
      if (active.current) {
        // A local read error after delivery must not invite a duplicate send.
        try {
          setMessages(await client.conversation(peerId));
          setChanged(n => n + 1);
        } catch { setFailed(true); }
      }
      return true;
    } catch (e) {
      setError(sendError(e));
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function changeBlock() {
    if (!access || sending.current) return;
    if (access.blocked) await unblockUser(peerId);
    else await blockUser(peerId);
    retry();
  }

  return { access, failed, retry, messages, changed, allowed, last, busy, send, changeBlock, error: error && t(error), generation };
}
