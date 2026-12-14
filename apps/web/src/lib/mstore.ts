import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { DeviceRegistration } from "@exchange/crypto";

/**
 * Local, per-account message store (IndexedDB via idb). Everything private
 * lives here and only here: our device identity + prekey records, per-peer
 * ratchet sessions, TOFU identity pins, and full message history. The server
 * never sees any of it (invariant #4).
 *
 * The snapshot cache still uses the older kv helper in db.ts; this is a
 * separate database dedicated to messaging so the two evolve independently.
 */

/** Our own device state — the material needed to rebuild the E2EE client. */
export interface SelfState {
  identityPrivate: Uint8Array;
  registrationId: number;
  registered: boolean;
  /** Until publication is acknowledged, retry exactly this bundle and row id. */
  pending?: { deviceId: string; bundle: DeviceRegistration["publicBundle"] };
  /** Next unused one-time prekey id (ids must never be reused). */
  nextPreKeyId?: number;
}

/** Our prekey records (contain private halves) — re-imported on every boot. */
export interface RecordState {
  signedPreKeyRecord: Uint8Array;
  kyberPreKeyRecord: Uint8Array;
  oneTimePreKeyRecords: Uint8Array[];
}

export interface StoredMessage {
  localId?: number;
  peerId: string;
  direction: "in" | "out";
  text: string;
  createdAt: string; // ISO 8601
  serverId?: number; // messages.id, for dedup + delete (inbound only)
  /** Franking material kept so the recipient can report an inbound message. */
  frankingTag?: string; // hex
  serverMac?: string; // hex
  kf?: string; // base64 (the per-message franking key, revealed inside the ciphertext)
  frankingValid?: boolean; // did HMAC(kf, text) match the received tag?
  /** Inbound row this device could not decrypt, or whose payload was not the wire format. text is "". */
  unreadable?: boolean;
  identityChanged?: boolean; // TOFU: sender's identity key differed from the pinned one
}

interface MessagingSchema extends DBSchema {
  meta: { key: string; value: SelfState };
  records: { key: string; value: RecordState };
  sessions: { key: string; value: Uint8Array }; // key = peer user id
  identities: { key: string; value: Uint8Array }; // key = peer user id (TOFU pin)
  reads: { key: string; value: number }; // key = peer id; value = last-read ms
  messages: {
    key: number;
    value: StoredMessage;
    indexes: { byPeer: string; byServerId: number };
  };
}

export type MessagingDb = IDBPDatabase<MessagingSchema>;

const SELF_KEY = "self";

export function openMessagingDb(name = "katarou-messaging"): Promise<MessagingDb> {
  return openDB<MessagingSchema>(name, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore("meta");
        db.createObjectStore("records");
        db.createObjectStore("sessions");
        db.createObjectStore("identities");
        const messages = db.createObjectStore("messages", {
          keyPath: "localId",
          autoIncrement: true,
        });
        messages.createIndex("byPeer", "peerId");
        messages.createIndex("byServerId", "serverId");
      }
      if (oldVersion < 2) {
        db.createObjectStore("reads");
      }
    },
    // Another tab is deleting this database (account deletion) or upgrading
    // it: let go, so it is not held open forever.
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
    },
  });
}

/**
 * Delete a messaging database (account deletion, TASK-15). Close every
 * connection this tab holds first. Tabs that opened it with
 * openMessagingDb() close theirs when asked; until a stray one does, the
 * deletion waits in the browser and finishes when it closes, so this resolves
 * at once with "pending" rather than hanging.
 */
export function deleteMessagingDb(name: string): Promise<"deleted" | "pending"> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve("deleted");
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve("pending");
  });
}

// ----- self / records --------------------------------------------------------

export const getSelf = (db: MessagingDb) => db.get("meta", SELF_KEY);
export const getRecords = (db: MessagingDb) => db.get("records", SELF_KEY);

/** The registration flag and next prekey id must always match the private records. */
export async function saveDevice(db: MessagingDb, self: SelfState, records: RecordState): Promise<void> {
  const tx = db.transaction(["meta", "records"], "readwrite");
  await Promise.all([
    tx.objectStore("records").put(records, SELF_KEY),
    tx.objectStore("meta").put(self, SELF_KEY),
    tx.done,
  ]);
}

// ----- sessions / identities -------------------------------------------------

export const getSession = (db: MessagingDb, peerId: string) => db.get("sessions", peerId);
export const putSession = (db: MessagingDb, peerId: string, bytes: Uint8Array) =>
  db.put("sessions", bytes, peerId);
export const allSessions = (db: MessagingDb) =>
  db.getAllKeys("sessions").then(async (keys) =>
    Promise.all(keys.map(async (k) => ({ peerId: k, bytes: (await db.get("sessions", k))! }))),
  );

export const getPeerIdentity = (db: MessagingDb, peerId: string) => db.get("identities", peerId);
export const putPeerIdentity = (db: MessagingDb, peerId: string, bytes: Uint8Array) =>
  db.put("identities", bytes, peerId);
export const allPeerIdentities = (db: MessagingDb) =>
  db.getAllKeys("identities").then(async (keys) =>
    Promise.all(keys.map(async (k) => ({ peerId: k, bytes: (await db.get("identities", k))! }))),
  );

// ----- messages --------------------------------------------------------------

export const appendMessage = (db: MessagingDb, msg: StoredMessage) => db.add("messages", msg);

export const listMessages = (db: MessagingDb, peerId: string) =>
  db.getAllFromIndex("messages", "byPeer", peerId);

export async function hasServerMessage(db: MessagingDb, serverId: number): Promise<boolean> {
  const key = await db.getKeyFromIndex("messages", "byServerId", serverId);
  return key !== undefined;
}

/** Distinct peers with any stored history, newest conversation first. */
export async function allPeers(db: MessagingDb): Promise<string[]> {
  const all = await db.getAll("messages");
  const latest = new Map<string, string>();
  for (const m of all) {
    const prev = latest.get(m.peerId);
    if (!prev || m.createdAt > prev) latest.set(m.peerId, m.createdAt);
  }
  return [...latest.entries()].sort((a, b) => (a[1] < b[1] ? 1 : -1)).map(([peer]) => peer);
}

export interface ConversationSummary {
  peerId: string;
  lastText: string;
  lastAt: string; // ISO
  lastDirection: "in" | "out";
  /** The last message failed its integrity check, so its text is not shown (TASK-6). */
  lastHidden: boolean;
  /** newest inbound timestamp, for the unread marker */
  lastInboundAt?: string;
}

/** Per-peer last message + newest-inbound, newest conversation first. */
export async function conversationSummaries(db: MessagingDb): Promise<ConversationSummary[]> {
  const all = await db.getAll("messages");
  const byPeer = new Map<string, ConversationSummary>();
  for (const m of all) {
    const cur = byPeer.get(m.peerId);
    if (!cur || m.createdAt > cur.lastAt) {
      byPeer.set(m.peerId, {
        peerId: m.peerId,
        lastText: m.text,
        lastAt: m.createdAt,
        lastDirection: m.direction,
        lastHidden: m.direction === "in" && m.frankingValid === false,
        lastInboundAt: cur?.lastInboundAt,
      });
    }
    if (m.direction === "in") {
      const now = byPeer.get(m.peerId)!;
      if (!now.lastInboundAt || m.createdAt > now.lastInboundAt) now.lastInboundAt = m.createdAt;
    }
  }
  return [...byPeer.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
}

// ----- read markers (drive the quiet unread dot) -----------------------------

export const getReadAt = (db: MessagingDb, peerId: string) => db.get("reads", peerId);
export const setReadAt = (db: MessagingDb, peerId: string, atMs: number) =>
  db.put("reads", atMs, peerId);
export async function allReads(db: MessagingDb): Promise<Map<string, number>> {
  const keys = await db.getAllKeys("reads");
  const out = new Map<string, number>();
  for (const k of keys) out.set(k, (await db.get("reads", k))!);
  return out;
}
