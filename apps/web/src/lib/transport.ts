import type { SupabaseClient } from "@supabase/supabase-js";
import type { RemoteBundle } from "@exchange/crypto";
import { base64ToBytes, bytesToBase64, bytesToHex, hexToBytes } from "@exchange/shared";
import type { InboundMessage, PublishedBundle, Transport } from "./messaging";

/**
 * The real Transport: Supabase tables + RPCs + Realtime. Deliberately thin —
 * every rule lives server-side (RLS + the 0008 functions); this file only
 * moves bytes. The SupabaseClient is injected so the same class serves the
 * browser app and Node-based verification bots.
 */

// ---- byte codecs (pure; unit-tested) ---------------------------------------

/** Postgres bytea over PostgREST: "\x" + hex. */
export function pgHexEncode(bytes: Uint8Array): string {
  return "\\x" + bytesToHex(bytes);
}

export function pgHexDecode(value: string): Uint8Array {
  if (!value.startsWith("\\x")) throw new Error("not a postgres hex bytea");
  return hexToBytes(value.slice(2));
}

/** jsonb one_time_prekeys entries: {id, key: base64}. */
export interface PrekeyEntry {
  id: number;
  key: string;
}

/** Shape returned by the claim_prekey_bundle RPC (bytea fields hex-encoded). */
interface ClaimedBundleRow {
  user_id: string;
  registration_id: number;
  identity_pk: string;
  signed_prekey_id: number;
  signed_prekey: string;
  prekey_sig: string;
  kyber_prekey_id: number;
  kyber_prekey: string;
  kyber_prekey_sig: string;
  one_time_prekey: PrekeyEntry | null;
}

export function parseClaimedBundle(row: ClaimedBundleRow): RemoteBundle {
  return {
    userId: row.user_id,
    registrationId: row.registration_id,
    identityKey: hexToBytes(row.identity_pk),
    signedPreKey: {
      id: row.signed_prekey_id,
      publicKey: hexToBytes(row.signed_prekey),
      signature: hexToBytes(row.prekey_sig),
    },
    kyberPreKey: {
      id: row.kyber_prekey_id,
      publicKey: hexToBytes(row.kyber_prekey),
      signature: hexToBytes(row.kyber_prekey_sig),
    },
    oneTimePreKey: row.one_time_prekey
      ? { id: row.one_time_prekey.id, publicKey: base64ToBytes(row.one_time_prekey.key) }
      : undefined,
  };
}

interface MessageRowWire {
  id: number;
  sender: string;
  ciphertext: string;
  franking_tag: string;
  server_mac: string;
  created_at: string;
}

export function parseInboundRow(row: MessageRowWire): InboundMessage {
  return {
    id: row.id,
    sender: row.sender,
    ciphertext: pgHexDecode(row.ciphertext),
    frankingTag: pgHexDecode(row.franking_tag),
    serverMac: pgHexDecode(row.server_mac),
    createdAt: row.created_at,
  };
}

// ---- the transport ----------------------------------------------------------

export class SupabaseTransport implements Transport {
  constructor(
    private readonly client: SupabaseClient,
    readonly myUserId: string,
  ) {}

  async publishDeviceBundle(bundle: PublishedBundle, deviceId: string): Promise<void> {
    // If the first response was lost, leave the existing bundle untouched.
    // Replacing it would put already claimed one-time prekeys back in circulation.
    const { error } = await this.client.from("device_keys").upsert({
      user_id: this.myUserId,
      device_id: deviceId,
      registration_id: bundle.registrationId,
      identity_pk: pgHexEncode(bundle.identityKey),
      signed_prekey_id: bundle.signedPreKey.id,
      signed_prekey: pgHexEncode(bundle.signedPreKey.publicKey),
      prekey_sig: pgHexEncode(bundle.signedPreKey.signature),
      kyber_prekey_id: bundle.kyberPreKey.id,
      kyber_prekey: pgHexEncode(bundle.kyberPreKey.publicKey),
      kyber_prekey_sig: pgHexEncode(bundle.kyberPreKey.signature),
      one_time_prekeys: bundle.oneTimePreKeys.map(
        (p): PrekeyEntry => ({ id: p.id, key: bytesToBase64(p.publicKey) }),
      ),
    }, { onConflict: "user_id,device_id", ignoreDuplicates: true });
    if (error) throw new Error(`publishing device keys failed: ${error.message}`);
  }

  async claimBundle(peerId: string): Promise<RemoteBundle | null> {
    const { data, error } = await this.client.rpc("claim_prekey_bundle", { target: peerId });
    if (error) throw new Error(`claiming a key bundle failed: ${error.message}`);
    if (data == null) return null;
    return parseClaimedBundle(data as ClaimedBundleRow);
  }

  async sendMessage(m: {
    recipient: string;
    ciphertext: Uint8Array;
    frankingTag: Uint8Array;
  }): Promise<void> {
    // server_mac / delivered / created_at are stamped by the franking trigger.
    const { error } = await this.client.from("messages").insert({
      sender: this.myUserId,
      recipient: m.recipient,
      ciphertext: pgHexEncode(m.ciphertext),
      franking_tag: pgHexEncode(m.frankingTag),
    });
    if (error) throw new Error(`sending failed: ${error.message}`);
  }

  async fetchInbox(): Promise<InboundMessage[]> {
    const { data, error } = await this.client
      .from("messages")
      .select("id, sender, ciphertext, franking_tag, server_mac, created_at")
      .eq("recipient", this.myUserId)
      .order("id", { ascending: true });
    if (error) throw new Error(`fetching messages failed: ${error.message}`);
    return (data as MessageRowWire[]).map(parseInboundRow);
  }

  async deleteMessage(id: number): Promise<void> {
    const { error } = await this.client.from("messages").delete().eq("id", id);
    if (error) throw new Error(`draining message ${id} failed: ${error.message}`);
  }

  async countMyPrekeys(): Promise<number | null> {
    const { data, error } = await this.client
      .from("device_keys")
      .select("one_time_prekeys")
      .eq("user_id", this.myUserId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`reading own prekey supply failed: ${error.message}`);
    if (!data) return null;
    return (data.one_time_prekeys as PrekeyEntry[]).length;
  }

  async appendPrekeys(entries: PrekeyEntry[]): Promise<void> {
    const { error } = await this.client.rpc("append_one_time_prekeys", { new_keys: entries });
    if (error) throw new Error(`topping up prekeys failed: ${error.message}`);
  }

  subscribe(onArrival: () => void): () => void {
    const channel = this.client
      .channel(`inbox:${this.myUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `recipient=eq.${this.myUserId}`,
        },
        () => onArrival(),
      )
      .subscribe();
    return () => {
      void this.client.removeChannel(channel);
    };
  }
}
