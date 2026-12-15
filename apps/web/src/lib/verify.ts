import * as ed from "@noble/ed25519";
import {
  SNAPSHOT_FORMAT_VERSION,
  base64ToBytes,
  hexToBytes,
  utf8Decode,
  type SnapshotEnvelope,
  type SnapshotManifest,
} from "@exchange/shared";

export class SnapshotVerifyError extends Error {}

/**
 * Verify the Ed25519 signature over the exact payload bytes, then parse.
 * Pure: no network, no storage, no env — this is the reference implementation
 * the tests pin down. Any change here needs a matching change in
 * supabase/functions/snapshot-builder/index.ts.
 */
export async function verifyEnvelope(
  envelope: SnapshotEnvelope,
  pubkeyHex: string,
): Promise<SnapshotManifest> {
  if (envelope.v !== 1) throw new SnapshotVerifyError(`unknown envelope version ${envelope.v}`);
  if (!pubkeyHex.startsWith(envelope.key_id)) {
    throw new SnapshotVerifyError("snapshot signed with an unrecognized key");
  }
  const pubkey = hexToBytes(pubkeyHex);
  const payload = base64ToBytes(envelope.payload);
  const sig = base64ToBytes(envelope.sig);

  const ok = await ed.verifyAsync(sig, payload, pubkey);
  if (!ok) throw new SnapshotVerifyError("snapshot signature verification failed");

  const manifest = JSON.parse(utf8Decode(payload)) as SnapshotManifest;
  if (manifest.format_version !== SNAPSHOT_FORMAT_VERSION && manifest.format_version !== 2 && manifest.format_version !== 1) {
    throw new SnapshotVerifyError(
      `snapshot format ${manifest.format_version} not supported by this client`,
    );
  }
  return manifest;
}
