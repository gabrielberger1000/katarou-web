import type { Interest, Practice } from "./practice.js";
import type { Avatar, LearningLang } from "./profile.js";

/**
 * The snapshot is the entire searchable directory, shipped to the client as
 * one signed artifact. Two tiers exist as two separate artifacts:
 *
 *   - "public":  profiles with visibility = 'public'. Served from a public
 *                storage bucket; anyone (including logged-out users and
 *                scrapers) can fetch it. That is by design — see
 *                docs/ARCHITECTURE.md § "Honest privacy boundaries".
 *   - "members": profiles with visibility IN ('public','members'). Served
 *                from a private bucket; storage RLS requires an authenticated
 *                session to download. This is the enforcement point — the
 *                client never filters for privacy.
 *
 * FORMAT CHANGES: bump SNAPSHOT_FORMAT_VERSION and keep the client able to
 * read version N-1 for at least one release, because cached snapshots in
 * IndexedDB outlive deploys.
 */
export const SNAPSHOT_FORMAT_VERSION = 3 as const;

export type SnapshotTier = "public" | "members";

export interface SnapshotProfile {
  id: string;
  handle: string;
  display_name: string;
  bio: string | null;
  country: string | null;
  city?: string | null;
  avatar?: Avatar | null;
  /** Only in member directories from v3 onwards. */
  interests?: Interest[] | null;
  welcomes_beginners?: boolean | null;
  timezone: string | null;
  native_langs: string[];
  learning_langs: LearningLang[];
  updated_at: string;
  activity?: "day" | "week" | "fortnight" | "month";
  /** Members only. Absent on v1 or when no preferences are set. */
  practice?: Practice | null;
}

export interface SnapshotManifest {
  format_version: 1 | 2 | typeof SNAPSHOT_FORMAT_VERSION;
  tier: SnapshotTier;
  generated_at: string; // ISO 8601
  count: number;
  profiles: SnapshotProfile[];
}

/**
 * Signing envelope. The manifest is serialized once by the builder; the
 * client verifies the signature over those exact bytes BEFORE parsing.
 * Signing exact bytes (rather than a canonicalized re-serialization) removes
 * the entire canonical-JSON problem class.
 *
 * Envelope fields:
 *   payload  base64 of the UTF-8 manifest bytes
 *   sig      base64 of Ed25519 signature over those bytes
 *   key_id   first 16 hex chars of the signing public key — lets you rotate
 *            keys later by shipping a client that accepts {old, new}.
 */
export interface SnapshotEnvelope {
  v: 1;
  key_id: string;
  payload: string;
  sig: string;
}

export const SNAPSHOT_OBJECTS: Record<SnapshotTier, { bucket: string; object: string }> = {
  public: { bucket: "snapshots-public", object: "public.json" },
  members: { bucket: "snapshots-members", object: "members.json" },
};
