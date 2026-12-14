import { hexToBytes } from "./encoding.js";

/**
 * Franking primitives (see ARCHITECTURE.md §5 M1 and
 * supabase/migrations/0005_messages.sql). Pure WebCrypto so the same code runs
 * in the browser (sender), Deno (edge), and Node (tests).
 *
 * ONE-WAY DOOR: frankingMacInput()'s byte layout must match the trigger's
 *   franking_tag || uuid_send(sender) || uuid_send(recipient) || int8send(ts_ms)
 * forever — server_macs already stamped in production cannot be recomputed under
 * a new layout. Any change here without a coordinated re-stamp breaks reporting.
 */

const HMAC_SHA256 = { name: "HMAC", hash: "SHA-256" } as const;

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  // Casts: TS 5.7+ types Uint8Array as generic over its buffer, but SubtleCrypto
  // wants a BufferSource; a Uint8Array is always a valid one at runtime.
  const k = await crypto.subtle.importKey("raw", key as BufferSource, HMAC_SHA256, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as BufferSource));
}

/** A fresh per-message franking key. Sealed inside the ciphertext, never sent in the clear. */
export function generateFrankingKey(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

/** franking_tag = HMAC(k_f, plaintext). The sender sends this alongside the ciphertext. */
export function computeFrankingTag(plaintext: Uint8Array, kf: Uint8Array): Promise<Uint8Array> {
  return hmacSha256(kf, plaintext);
}

/** Verify a revealed (plaintext, k_f) really produced franking_tag. */
export async function verifyFrankingTag(
  plaintext: Uint8Array,
  kf: Uint8Array,
  tag: Uint8Array,
): Promise<boolean> {
  return equalBytes(await computeFrankingTag(plaintext, kf), tag);
}

/** 16 raw bytes of a canonical UUID, matching Postgres uuid_send(). */
export function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, "");
  if (hex.length !== 32) throw new Error("invalid uuid");
  return hexToBytes(hex);
}

/** 8-byte big-endian signed integer, matching Postgres int8send(). */
export function int64BE(value: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, value, false);
  return out;
}

/**
 * The exact bytes the server HMACs to produce server_mac. MUST mirror the
 * trigger in 0005_messages.sql. `createdAtMs` is the message's created_at in
 * integer milliseconds since the epoch (the trigger stores ms-precision).
 */
export function frankingMacInput(
  frankingTag: Uint8Array,
  senderUuid: string,
  recipientUuid: string,
  createdAtMs: bigint,
): Uint8Array {
  return concatBytes(
    frankingTag,
    uuidToBytes(senderUuid),
    uuidToBytes(recipientUuid),
    int64BE(createdAtMs),
  );
}

/**
 * server_mac = HMAC(k_server, frankingMacInput(...)). Operator-side, used at
 * report time (M4) to prove a revealed message transited the service.
 */
export function computeServerMac(
  frankingTag: Uint8Array,
  senderUuid: string,
  recipientUuid: string,
  createdAtMs: bigint,
  kServer: Uint8Array,
): Promise<Uint8Array> {
  return hmacSha256(kServer, frankingMacInput(frankingTag, senderUuid, recipientUuid, createdAtMs));
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Length-and-content equality without early exit, for comparing MACs. */
export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
