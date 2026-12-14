/* tslint:disable */
/* eslint-disable */

export class EncryptedMessage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    body: Uint8Array;
    /**
     * 2 = ratchet message, 3 = prekey message (first contact).
     */
    kind: number;
}

export class GeneratedPreKey {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    id: number;
    public_key: Uint8Array;
    /**
     * Full serialized record (contains the PRIVATE key) — IndexedDB only.
     */
    record: Uint8Array;
}

export class GeneratedSignedPreKey {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    id: number;
    public_key: Uint8Array;
    /**
     * Full serialized record (contains the PRIVATE key) — IndexedDB only.
     */
    record: Uint8Array;
    signature: Uint8Array;
}

/**
 * Ciphertext type tags, mirroring libsignal's wire values.
 */
export enum MessageKind {
    Whisper = 2,
    PreKey = 3,
}

export class SignalClient {
    free(): void;
    [Symbol.dispose](): void;
    decrypt(remote_user_id: string, kind: number, body: Uint8Array): Uint8Array;
    encrypt(remote_user_id: string, plaintext: Uint8Array, now_ms: number): EncryptedMessage;
    export_session(remote_user_id: string): Uint8Array | undefined;
    /**
     * Rehydrate a client from a stored private identity key + registration id.
     */
    static from_saved(user_id: string, identity_private: Uint8Array, registration_id: number): SignalClient;
    generate_kyber_prekey(id: number, now_ms: number): GeneratedSignedPreKey;
    generate_prekeys(start_id: number, count: number): GeneratedPreKey[];
    generate_signed_prekey(id: number, now_ms: number): GeneratedSignedPreKey;
    /**
     * PRIVATE key bytes — IndexedDB only, never the server.
     */
    identity_private(): Uint8Array;
    identity_public(): Uint8Array;
    import_known_identity(remote_user_id: string, identity_public: Uint8Array): void;
    import_kyber_prekey(record: Uint8Array): void;
    import_prekey(record: Uint8Array): void;
    import_session(remote_user_id: string, record: Uint8Array): void;
    import_signed_prekey(record: Uint8Array): void;
    /**
     * The identity key we have on file for a contact (TOFU), if any.
     */
    known_identity(remote_user_id: string): Uint8Array | undefined;
    /**
     * Fresh client: generates a new identity keypair + registration id.
     */
    constructor(user_id: string);
    /**
     * Establish a session from a fetched prekey bundle (X3DH/PQXDH, Alice side).
     */
    process_prekey_bundle(remote_user_id: string, registration_id: number, prekey_id: number | null | undefined, prekey_public: Uint8Array | null | undefined, signed_prekey_id: number, signed_prekey_public: Uint8Array, signed_prekey_signature: Uint8Array, kyber_prekey_id: number, kyber_prekey_public: Uint8Array, kyber_prekey_signature: Uint8Array, identity_public: Uint8Array, now_ms: number): void;
    registration_id(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_encryptedmessage_free: (a: number, b: number) => void;
    readonly __wbg_generatedprekey_free: (a: number, b: number) => void;
    readonly __wbg_generatedsignedprekey_free: (a: number, b: number) => void;
    readonly __wbg_get_encryptedmessage_body: (a: number) => [number, number];
    readonly __wbg_get_encryptedmessage_kind: (a: number) => number;
    readonly __wbg_get_generatedprekey_id: (a: number) => number;
    readonly __wbg_get_generatedprekey_record: (a: number) => [number, number];
    readonly __wbg_get_generatedsignedprekey_id: (a: number) => number;
    readonly __wbg_get_generatedsignedprekey_record: (a: number) => [number, number];
    readonly __wbg_set_encryptedmessage_body: (a: number, b: number, c: number) => void;
    readonly __wbg_set_encryptedmessage_kind: (a: number, b: number) => void;
    readonly __wbg_set_generatedprekey_id: (a: number, b: number) => void;
    readonly __wbg_set_generatedprekey_record: (a: number, b: number, c: number) => void;
    readonly __wbg_set_generatedsignedprekey_id: (a: number, b: number) => void;
    readonly __wbg_set_generatedsignedprekey_record: (a: number, b: number, c: number) => void;
    readonly __wbg_signalclient_free: (a: number, b: number) => void;
    readonly signalclient_decrypt: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly signalclient_encrypt: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly signalclient_export_session: (a: number, b: number, c: number) => [number, number, number, number];
    readonly signalclient_from_saved: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly signalclient_generate_kyber_prekey: (a: number, b: number, c: number) => [number, number, number];
    readonly signalclient_generate_prekeys: (a: number, b: number, c: number) => [number, number, number, number];
    readonly signalclient_generate_signed_prekey: (a: number, b: number, c: number) => [number, number, number];
    readonly signalclient_identity_private: (a: number) => [number, number];
    readonly signalclient_identity_public: (a: number) => [number, number];
    readonly signalclient_import_known_identity: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly signalclient_import_kyber_prekey: (a: number, b: number, c: number) => [number, number];
    readonly signalclient_import_prekey: (a: number, b: number, c: number) => [number, number];
    readonly signalclient_import_session: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly signalclient_import_signed_prekey: (a: number, b: number, c: number) => [number, number];
    readonly signalclient_known_identity: (a: number, b: number, c: number) => [number, number, number, number];
    readonly signalclient_new: (a: number, b: number) => [number, number, number];
    readonly signalclient_process_prekey_bundle: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number) => [number, number];
    readonly signalclient_registration_id: (a: number) => number;
    readonly __wbg_get_generatedprekey_public_key: (a: number) => [number, number];
    readonly __wbg_get_generatedsignedprekey_public_key: (a: number) => [number, number];
    readonly __wbg_get_generatedsignedprekey_signature: (a: number) => [number, number];
    readonly __wbg_set_generatedprekey_public_key: (a: number, b: number, c: number) => void;
    readonly __wbg_set_generatedsignedprekey_public_key: (a: number, b: number, c: number) => void;
    readonly __wbg_set_generatedsignedprekey_signature: (a: number, b: number, c: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
