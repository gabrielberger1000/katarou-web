import { z } from "zod";

/**
 * M1 messaging write-path types. Per repo invariant 7, the Zod schemas here are
 * the source of truth for what clients may write, and each notes the DB CHECK /
 * RLS it must stay in sync with (supabase/migrations/0004_messaging.sql).
 *
 * The `messages` envelope (ciphertext + franking tag) is intentionally absent:
 * it arrives with the franking migration, once the server-MAC key location is
 * decided. What ships here is the relationship layer only.
 */

/** contact_requests.status — sync: CHECK in 0004_messaging.sql. */
export const CONTACT_REQUEST_STATUS = ["pending", "accepted", "declined"] as const;
export type ContactRequestStatus = (typeof CONTACT_REQUEST_STATUS)[number];

/**
 * Max contact requests an established account (7+ days old) may create per
 * UTC day. Accounts under 7 days old get NEW_ACCOUNT_REQUESTS_PER_DAY instead
 * (moderation.ts). Sync: the contact_requests_gate() trigger (0011), which is
 * what enforces; this constant is for client-side pre-checks and copy only.
 */
export const CONTACT_REQUESTS_PER_DAY = 5;

/**
 * What a client supplies to send a contact request: the recipient. The client
 * also sends `from_user`, which the "send contact request" policy (0004)
 * requires to equal auth.uid(). `id`, `created_at` and `status` belong to the
 * server: a BEFORE INSERT trigger (0009) replaces any client value with a fresh
 * uuid, now() and 'pending', so a forged value is ignored, not rejected.
 */
export const ContactRequestInsertSchema = z.object({
  to_user: z.string().uuid(),
});
export type ContactRequestInsert = z.infer<typeof ContactRequestInsertSchema>;

/**
 * The recipient's response to a request. `status` is the only column a client
 * may update (column grant, 0009); writing id, from_user, to_user or
 * created_at fails with 42501. A declined request cannot be deleted by its
 * sender, so it keeps refusing a repeat request.
 */
export const ContactRequestResponseSchema = z.object({
  status: z.enum(["accepted", "declined"]),
});
export type ContactRequestResponse = z.infer<typeof ContactRequestResponseSchema>;

/**
 * A device's public PQXDH key bundle as registered in `device_keys`
 * (migrations 0004 + 0006). Byte fields cross the wire as PostgREST bytea
 * text; one-time prekeys are JSON entries. The serialized key formats are
 * libsignal's own (see packages/crypto); the protocol device id is always 1 —
 * `device_id` (uuid) only identifies the row.
 *
 * Sync: columns of public.device_keys.
 */
export interface OneTimePreKeyEntry {
  id: number;
  key: string; // base64
}

export interface DeviceKeyBundle {
  user_id: string;
  device_id: string;
  registration_id: number;
  identity_pk: string; // bytea: libsignal identity public key (33 bytes)
  signed_prekey_id: number;
  signed_prekey: string; // bytea: EC public key
  prekey_sig: string; // bytea: signature by the identity key
  kyber_prekey_id: number;
  kyber_prekey: string; // bytea: Kyber-1024 public key
  kyber_prekey_sig: string; // bytea: signature by the identity key
  one_time_prekeys: OneTimePreKeyEntry[];
  created_at: string;
}

/**
 * Client write path for sending a message. `sender` is auth.uid(), and
 * `server_mac`, `delivered`, `created_at` are all stamped server-side by the
 * franking trigger — a client cannot set them. Byte columns cross the wire as
 * PostgREST bytea text (`\x`-prefixed hex); the client encodes/decodes at the
 * edge (finalized with the crypto slice). See 0005_messages.sql.
 *
 * Sync: NOT NULL columns + the "send message to a contact" policy in 0005,
 * and the messages_ciphertext_max_size CHECK in 0010.
 */

/**
 * Largest ciphertext the server accepts (64 KiB). Every franked plaintext is
 * smaller than its ciphertext, and a report may reveal this many bytes, so any
 * deliverable message can be reported. Sync: messages_ciphertext_max_size and
 * the reports.revealed_plaintext CHECK in 0010.
 */
export const MESSAGE_CIPHERTEXT_MAX_BYTES = 65536;

export const MessageInsertSchema = z.object({
  recipient: z.string().uuid(),
  /** libsignal-sealed bytes (opaque to the server), hex-encoded bytea. */
  ciphertext: z
    .string()
    .min(1)
    .max(2 + 2 * MESSAGE_CIPHERTEXT_MAX_BYTES),
  /** HMAC(k_f, plaintext) = 32 bytes, hex-encoded bytea. */
  franking_tag: z.string().min(1),
});
export type MessageInsert = z.infer<typeof MessageInsertSchema>;

/** A message row as stored/returned. Byte columns are PostgREST bytea text. */
export interface MessageRow {
  id: number;
  sender: string;
  recipient: string;
  ciphertext: string;
  franking_tag: string;
  server_mac: string;
  delivered: boolean;
  created_at: string;
}
