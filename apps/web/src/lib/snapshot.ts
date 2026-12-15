import {
  DEFAULT_PRACTICE,
  SNAPSHOT_OBJECTS,
  type SnapshotEnvelope,
  type SnapshotManifest,
  type SnapshotTier,
} from "@exchange/shared";
import { SnapshotVerifyError, verifyEnvelope } from "./verify";
import { supabase, SUPABASE_URL } from "./supabase";
import { kvDelete, kvGet, kvSet } from "./db";

/**
 * Trust anchor: the snapshot signing public key, pinned at build time.
 * If this env var is unset the directory refuses to load — an unsigned
 * directory is a bug, not a degraded mode.
 */
const PUBKEY_HEX = import.meta.env.VITE_SNAPSHOT_PUBKEY_HEX as string | undefined;

const CACHE_FRESH_MS = 30 * 60 * 1000; // trust cache for 30 min before refetching

async function fetchEnvelope(tier: SnapshotTier): Promise<SnapshotEnvelope> {
  const { bucket, object } = SNAPSHOT_OBJECTS[tier];
  if (tier === "public") {
    // Public bucket objects are plain HTTP GETs — cacheable, mirrorable.
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/${bucket}/${object}`);
    if (!res.ok) throw new Error(`snapshot fetch failed: ${res.status}`);
    return (await res.json()) as SnapshotEnvelope;
  }
  // Members tier: the download itself is the enforcement point (storage RLS).
  const { data, error } = await supabase.storage.from(bucket).download(object);
  if (error || !data) throw new Error(`members snapshot fetch failed: ${error?.message}`);
  return JSON.parse(await data.text()) as SnapshotEnvelope;
}

interface CachedSnapshot {
  manifest: SnapshotManifest;
  fetched_at: number;
}

export interface SnapshotResult {
  manifest: SnapshotManifest;
  /** true when served from cache because the network fetch failed */
  stale: boolean;
}

// A v2 file can survive an upgrade or come from a browser's offline cache.
// Apply the same projection as 0035 after verification, before rendering.
function directoryView(manifest: SnapshotManifest): SnapshotManifest {
  if (manifest.format_version !== 2 || manifest.tier !== "members") return manifest;
  return {
    ...manifest,
    profiles: manifest.profiles.map(p => p.practice
      ? { ...p, practice: { ...DEFAULT_PRACTICE, formats: p.practice.formats } }
      : p),
  };
}

/** Drop a cached tier (account deletion: a guest keeps no members-tier copy). */
export function forgetSnapshot(tier: SnapshotTier): Promise<void> {
  return kvDelete(`snapshot:${tier}`);
}

/**
 * Load a snapshot tier: fresh cache wins; otherwise fetch + verify + cache;
 * on network failure fall back to any cache we have (marked stale).
 * Verification failures never fall back — a bad signature poisons nothing.
 */
export async function loadSnapshot(tier: SnapshotTier): Promise<SnapshotResult> {
  if (!PUBKEY_HEX) {
    throw new Error("VITE_SNAPSHOT_PUBKEY_HEX is not set — set the public directory verification key in apps/web/.env.local");
  }
  const cacheKey = `snapshot:${tier}`;
  const entry = await kvGet<CachedSnapshot>(cacheKey);
  const cached = entry?.manifest.tier === tier ? entry : undefined;

  if (cached && Date.now() - cached.fetched_at < CACHE_FRESH_MS) {
    return { manifest: directoryView(cached.manifest), stale: false };
  }

  try {
    const envelope = await fetchEnvelope(tier);
    const manifest = directoryView(await verifyEnvelope(envelope, PUBKEY_HEX));
    if (manifest.tier !== tier) throw new SnapshotVerifyError("unexpected snapshot tier");
    await kvSet(cacheKey, { manifest, fetched_at: Date.now() } satisfies CachedSnapshot);
    return { manifest, stale: false };
  } catch (err) {
    if (err instanceof SnapshotVerifyError) throw err;
    if (cached) return { manifest: directoryView(cached.manifest), stale: true };
    throw err;
  }
}
