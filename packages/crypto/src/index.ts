/**
 * Typed facade over the libsignal WASM build (see rust/ + pkg/).
 *
 * The crypto is the OFFICIAL signalapp/libsignal Rust implementation compiled
 * to WASM; this wrapper only renames and regroups. Nothing in TypeScript may
 * implement protocol logic (CLAUDE.md: wrap audited crypto, never hand-roll).
 *
 * Init: call `initCrypto()` once before any other export. In the browser pass
 * nothing (the wasm URL is resolved relative to the module); in Node tests
 * pass the wasm bytes.
 */

import initWasm, {
  SignalClient,
  type InitInput,
  type EncryptedMessage as WasmEncryptedMessage,
} from "../pkg/katarou_crypto.js";

let initialized: Promise<void> | null = null;

/** Idempotent; concurrent callers share one instantiation. */
export function initCrypto(input?: InitInput): Promise<void> {
  if (!initialized) {
    initialized = (input !== undefined
      ? initWasm({ module_or_path: input })
      : initWasm()
    ).then(() => undefined);
  }
  return initialized;
}

/** Ciphertext kind on the wire: 2 = ratchet message, 3 = first-contact prekey message. */
export type MessageKind = 2 | 3;

export interface EncryptedEnvelope {
  kind: MessageKind;
  body: Uint8Array;
}

export interface SignedPreKeyPublic {
  id: number;
  publicKey: Uint8Array;
  signature: Uint8Array;
}

export interface OneTimePreKeyPublic {
  id: number;
  publicKey: Uint8Array;
}

/** What a fresh device publishes (public) and persists (private records). */
export interface DeviceRegistration {
  /** -> device_keys row (public material only) */
  publicBundle: {
    registrationId: number;
    identityKey: Uint8Array;
    signedPreKey: SignedPreKeyPublic;
    kyberPreKey: SignedPreKeyPublic;
    oneTimePreKeys: OneTimePreKeyPublic[];
  };
  /** -> IndexedDB only; feed back via loadClient + importRecords */
  privateState: {
    identityPrivate: Uint8Array;
    registrationId: number;
    signedPreKeyRecord: Uint8Array;
    kyberPreKeyRecord: Uint8Array;
    oneTimePreKeyRecords: Uint8Array[];
  };
}

/** A remote user's published bundle, as fetched from device_keys. */
export interface RemoteBundle {
  userId: string;
  registrationId: number;
  identityKey: Uint8Array;
  signedPreKey: SignedPreKeyPublic;
  kyberPreKey: SignedPreKeyPublic;
  /** One consumed one-time prekey, if the server had any left. */
  oneTimePreKey?: OneTimePreKeyPublic;
}

const SIGNED_PREKEY_ID = 1;
const KYBER_PREKEY_ID = 1;
const ONE_TIME_PREKEY_COUNT = 24;

export class E2eeClient {
  private inner: SignalClient;

  private constructor(inner: SignalClient) {
    this.inner = inner;
  }

  /** Brand-new device: fresh identity. Persist + publish via registerDevice(). */
  static create(userId: string): E2eeClient {
    return new E2eeClient(new SignalClient(userId));
  }

  /** Rehydrate from IndexedDB state (identity + records + sessions). */
  static load(
    userId: string,
    identityPrivate: Uint8Array,
    registrationId: number,
  ): E2eeClient {
    return new E2eeClient(SignalClient.from_saved(userId, identityPrivate, registrationId));
  }

  /** Generate everything a new device publishes and persists. */
  registerDevice(nowMs: number): DeviceRegistration {
    const signed = this.inner.generate_signed_prekey(SIGNED_PREKEY_ID, nowMs);
    const kyber = this.inner.generate_kyber_prekey(KYBER_PREKEY_ID, nowMs);
    const oneTime = this.inner.generate_prekeys(1, ONE_TIME_PREKEY_COUNT);
    return {
      publicBundle: {
        registrationId: this.inner.registration_id(),
        identityKey: this.inner.identity_public(),
        signedPreKey: { id: signed.id, publicKey: signed.public_key, signature: signed.signature },
        kyberPreKey: { id: kyber.id, publicKey: kyber.public_key, signature: kyber.signature },
        oneTimePreKeys: oneTime.map((p) => ({ id: p.id, publicKey: p.public_key })),
      },
      privateState: {
        identityPrivate: this.inner.identity_private(),
        registrationId: this.inner.registration_id(),
        signedPreKeyRecord: signed.record,
        kyberPreKeyRecord: kyber.record,
        oneTimePreKeyRecords: oneTime.map((p) => p.record),
      },
    };
  }

  /** Generate additional one-time prekeys (top-up when the supply runs low). */
  generateOneTimePreKeys(
    startId: number,
    count: number,
  ): { publics: OneTimePreKeyPublic[]; records: Uint8Array[] } {
    const generated = this.inner.generate_prekeys(startId, count);
    return {
      publics: generated.map((p) => ({ id: p.id, publicKey: p.public_key })),
      records: generated.map((p) => p.record),
    };
  }

  /** Re-import private records on boot (after load()). */
  importRecords(state: {
    signedPreKeyRecord: Uint8Array;
    kyberPreKeyRecord: Uint8Array;
    oneTimePreKeyRecords: Uint8Array[];
  }): void {
    this.inner.import_signed_prekey(state.signedPreKeyRecord);
    this.inner.import_kyber_prekey(state.kyberPreKeyRecord);
    for (const r of state.oneTimePreKeyRecords) this.inner.import_prekey(r);
  }

  /** X3DH/PQXDH against a fetched bundle; then encrypt() produces prekey messages. */
  startSession(bundle: RemoteBundle, nowMs: number): void {
    this.inner.process_prekey_bundle(
      bundle.userId,
      bundle.registrationId,
      bundle.oneTimePreKey?.id ?? undefined,
      bundle.oneTimePreKey?.publicKey ?? undefined,
      bundle.signedPreKey.id,
      bundle.signedPreKey.publicKey,
      bundle.signedPreKey.signature,
      bundle.kyberPreKey.id,
      bundle.kyberPreKey.publicKey,
      bundle.kyberPreKey.signature,
      bundle.identityKey,
      nowMs,
    );
  }

  hasSession(remoteUserId: string): boolean {
    return this.inner.export_session(remoteUserId) !== undefined;
  }

  encrypt(remoteUserId: string, plaintext: Uint8Array, nowMs: number): EncryptedEnvelope {
    const message: WasmEncryptedMessage = this.inner.encrypt(remoteUserId, plaintext, nowMs);
    const out = { kind: message.kind as MessageKind, body: message.body };
    message.free();
    return out;
  }

  decrypt(remoteUserId: string, kind: MessageKind, body: Uint8Array): Uint8Array {
    return this.inner.decrypt(remoteUserId, kind, body);
  }

  /** Serialized double-ratchet state — persist after every encrypt/decrypt. */
  exportSession(remoteUserId: string): Uint8Array | undefined {
    return this.inner.export_session(remoteUserId);
  }

  importSession(remoteUserId: string, record: Uint8Array): void {
    this.inner.import_session(remoteUserId, record);
  }

  /** TOFU identity on file for a contact (for "new device key" change alerts). */
  knownIdentity(remoteUserId: string): Uint8Array | undefined {
    return this.inner.known_identity(remoteUserId);
  }

  importKnownIdentity(remoteUserId: string, identityPublic: Uint8Array): void {
    this.inner.import_known_identity(remoteUserId, identityPublic);
  }

  identityPublic(): Uint8Array {
    return this.inner.identity_public();
  }

  /** Release WASM memory (page teardown). */
  dispose(): void {
    this.inner.free();
  }
}
