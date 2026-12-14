//! WASM glue for the official libsignal protocol crate.
//!
//! Design rules:
//!  - This file adapts types and lifetimes for wasm-bindgen. It NEVER
//!    implements protocol logic — every cryptographic decision is libsignal's.
//!  - All persistence is the caller's job: records (identity, prekeys,
//!    sessions) cross the boundary as opaque serialized bytes that JS stores
//!    in IndexedDB and feeds back at startup.
//!  - `SystemTime::now()` panics on wasm32-unknown-unknown, so every
//!    time-dependent entry point takes `now_ms` (JS `Date.now()`), converted
//!    to `SystemTime` via UNIX_EPOCH + offset (which is supported).
//!  - The protocol device id is always 1: Katarou is single-device by design
//!    (ARCHITECTURE.md one-way door #1); the DB `device_keys.device_id` uuid
//!    identifies the row, not the protocol address.

use libsignal_protocol::*;
use pollster::block_on;
use rand::rngs::OsRng;
use rand::TryRngCore;
use std::time::{Duration, SystemTime};
use wasm_bindgen::prelude::*;

const DEVICE_ID: u32 = 1;

fn address_for(user_id: &str) -> Result<ProtocolAddress, JsError> {
    let device_id: DeviceId = DEVICE_ID
        .try_into()
        .map_err(|_| JsError::new("bad device id"))?;
    Ok(ProtocolAddress::new(user_id.to_owned(), device_id))
}

fn to_system_time(now_ms: f64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::from_millis(now_ms as u64)
}

fn err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

/// Ciphertext type tags, mirroring libsignal's wire values.
#[wasm_bindgen]
pub enum MessageKind {
    Whisper = 2,
    PreKey = 3,
}

#[wasm_bindgen(getter_with_clone)]
pub struct GeneratedSignedPreKey {
    pub id: u32,
    pub public_key: Vec<u8>,
    pub signature: Vec<u8>,
    /// Full serialized record (contains the PRIVATE key) — IndexedDB only.
    pub record: Vec<u8>,
}

#[wasm_bindgen(getter_with_clone)]
pub struct GeneratedPreKey {
    pub id: u32,
    pub public_key: Vec<u8>,
    /// Full serialized record (contains the PRIVATE key) — IndexedDB only.
    pub record: Vec<u8>,
}

#[wasm_bindgen(getter_with_clone)]
pub struct EncryptedMessage {
    /// 2 = ratchet message, 3 = prekey message (first contact).
    pub kind: u8,
    pub body: Vec<u8>,
}

#[wasm_bindgen]
pub struct SignalClient {
    store: InMemSignalProtocolStore,
    local: ProtocolAddress,
    identity: IdentityKeyPair,
    registration_id: u32,
}

#[wasm_bindgen]
impl SignalClient {
    /// Fresh client: generates a new identity keypair + registration id.
    #[wasm_bindgen(constructor)]
    pub fn new(user_id: String) -> Result<SignalClient, JsError> {
        console_error_panic_hook::set_once();
        let mut rng = OsRng.unwrap_err();
        let identity = IdentityKeyPair::generate(&mut rng);
        let registration_id = (rng.try_next_u32().map_err(err)? % 16380) + 1;
        Self::build(user_id, identity, registration_id)
    }

    /// Rehydrate a client from a stored private identity key + registration id.
    pub fn from_saved(
        user_id: String,
        identity_private: &[u8],
        registration_id: u32,
    ) -> Result<SignalClient, JsError> {
        console_error_panic_hook::set_once();
        let private = PrivateKey::deserialize(identity_private).map_err(err)?;
        let public = private.public_key().map_err(err)?;
        let identity = IdentityKeyPair::new(IdentityKey::new(public), private);
        Self::build(user_id, identity, registration_id)
    }

    fn build(
        user_id: String,
        identity: IdentityKeyPair,
        registration_id: u32,
    ) -> Result<SignalClient, JsError> {
        let store = InMemSignalProtocolStore::new(identity, registration_id).map_err(err)?;
        Ok(SignalClient {
            store,
            local: address_for(&user_id)?,
            identity,
            registration_id,
        })
    }

    // ----- identity ---------------------------------------------------------

    pub fn identity_public(&self) -> Vec<u8> {
        self.identity.identity_key().serialize().into_vec()
    }

    /// PRIVATE key bytes — IndexedDB only, never the server.
    pub fn identity_private(&self) -> Vec<u8> {
        self.identity.private_key().serialize().to_vec()
    }

    pub fn registration_id(&self) -> u32 {
        self.registration_id
    }

    // ----- prekey generation (registration) --------------------------------

    pub fn generate_signed_prekey(
        &mut self,
        id: u32,
        now_ms: f64,
    ) -> Result<GeneratedSignedPreKey, JsError> {
        let mut rng = OsRng.unwrap_err();
        let pair = KeyPair::generate(&mut rng);
        let public = pair.public_key.serialize();
        let signature = self
            .identity
            .private_key()
            .calculate_signature(&public, &mut rng)
            .map_err(err)?;
        let record = SignedPreKeyRecord::new(
            id.into(),
            Timestamp::from_epoch_millis(now_ms as u64),
            &pair,
            &signature,
        );
        block_on(self.store.save_signed_pre_key(id.into(), &record)).map_err(err)?;
        Ok(GeneratedSignedPreKey {
            id,
            public_key: public.into_vec(),
            signature: signature.into_vec(),
            record: record.serialize().map_err(err)?,
        })
    }

    pub fn generate_kyber_prekey(
        &mut self,
        id: u32,
        now_ms: f64,
    ) -> Result<GeneratedSignedPreKey, JsError> {
        let mut rng = OsRng.unwrap_err();
        let pair = kem::KeyPair::generate(kem::KeyType::Kyber1024, &mut rng);
        let public = pair.public_key.serialize();
        let signature = self
            .identity
            .private_key()
            .calculate_signature(&public, &mut rng)
            .map_err(err)?;
        let record = KyberPreKeyRecord::new(
            id.into(),
            Timestamp::from_epoch_millis(now_ms as u64),
            &pair,
            &signature,
        );
        block_on(self.store.save_kyber_pre_key(id.into(), &record)).map_err(err)?;
        Ok(GeneratedSignedPreKey {
            id,
            public_key: public.into_vec(),
            signature: signature.into_vec(),
            record: record.serialize().map_err(err)?,
        })
    }

    pub fn generate_prekeys(
        &mut self,
        start_id: u32,
        count: u32,
    ) -> Result<Vec<GeneratedPreKey>, JsError> {
        let mut rng = OsRng.unwrap_err();
        let mut out = Vec::with_capacity(count as usize);
        for id in start_id..start_id + count {
            let pair = KeyPair::generate(&mut rng);
            let record = PreKeyRecord::new(id.into(), &pair);
            block_on(self.store.save_pre_key(id.into(), &record)).map_err(err)?;
            out.push(GeneratedPreKey {
                id,
                public_key: pair.public_key.serialize().into_vec(),
                record: record.serialize().map_err(err)?,
            });
        }
        Ok(out)
    }

    // ----- record import (rehydration from IndexedDB) -----------------------

    pub fn import_signed_prekey(&mut self, record: &[u8]) -> Result<(), JsError> {
        let record = SignedPreKeyRecord::deserialize(record).map_err(err)?;
        block_on(self.store.save_signed_pre_key(record.id().map_err(err)?, &record))
            .map_err(err)
    }

    pub fn import_kyber_prekey(&mut self, record: &[u8]) -> Result<(), JsError> {
        let record = KyberPreKeyRecord::deserialize(record).map_err(err)?;
        block_on(self.store.save_kyber_pre_key(record.id().map_err(err)?, &record))
            .map_err(err)
    }

    pub fn import_prekey(&mut self, record: &[u8]) -> Result<(), JsError> {
        let record = PreKeyRecord::deserialize(record).map_err(err)?;
        block_on(self.store.save_pre_key(record.id().map_err(err)?, &record)).map_err(err)
    }

    // ----- sessions ----------------------------------------------------------

    /// Establish a session from a fetched prekey bundle (X3DH/PQXDH, Alice side).
    #[allow(clippy::too_many_arguments)]
    pub fn process_prekey_bundle(
        &mut self,
        remote_user_id: String,
        registration_id: u32,
        prekey_id: Option<u32>,
        prekey_public: Option<Vec<u8>>,
        signed_prekey_id: u32,
        signed_prekey_public: &[u8],
        signed_prekey_signature: &[u8],
        kyber_prekey_id: u32,
        kyber_prekey_public: &[u8],
        kyber_prekey_signature: &[u8],
        identity_public: &[u8],
        now_ms: f64,
    ) -> Result<(), JsError> {
        let remote = address_for(&remote_user_id)?;
        let one_time = match (prekey_id, prekey_public) {
            (Some(id), Some(bytes)) => Some((
                PreKeyId::from(id),
                PublicKey::deserialize(&bytes).map_err(err)?,
            )),
            (None, None) => None,
            _ => return Err(JsError::new("prekey id and public must come together")),
        };
        let bundle = PreKeyBundle::new(
            registration_id,
            DEVICE_ID.try_into().map_err(|_| JsError::new("bad device id"))?,
            one_time,
            signed_prekey_id.into(),
            PublicKey::deserialize(signed_prekey_public).map_err(err)?,
            signed_prekey_signature.to_vec(),
            kyber_prekey_id.into(),
            kem::PublicKey::deserialize(kyber_prekey_public).map_err(err)?,
            kyber_prekey_signature.to_vec(),
            IdentityKey::decode(identity_public).map_err(err)?,
        )
        .map_err(err)?;

        let mut rng = OsRng.unwrap_err();
        block_on(process_prekey_bundle(
            &remote,
            &self.local,
            &mut self.store.session_store,
            &mut self.store.identity_store,
            &bundle,
            to_system_time(now_ms),
            &mut rng,
        ))
        .map_err(err)
    }

    pub fn encrypt(
        &mut self,
        remote_user_id: String,
        plaintext: &[u8],
        now_ms: f64,
    ) -> Result<EncryptedMessage, JsError> {
        let remote = address_for(&remote_user_id)?;
        let mut rng = OsRng.unwrap_err();
        let message = block_on(message_encrypt(
            plaintext,
            &remote,
            &self.local,
            &mut self.store.session_store,
            &mut self.store.identity_store,
            to_system_time(now_ms),
            &mut rng,
        ))
        .map_err(err)?;
        Ok(EncryptedMessage {
            kind: match message.message_type() {
                CiphertextMessageType::Whisper => 2,
                CiphertextMessageType::PreKey => 3,
                other => return Err(JsError::new(&format!("unexpected type {other:?}"))),
            },
            body: message.serialize().to_vec(),
        })
    }

    pub fn decrypt(
        &mut self,
        remote_user_id: String,
        kind: u8,
        body: &[u8],
    ) -> Result<Vec<u8>, JsError> {
        let remote = address_for(&remote_user_id)?;
        let message = match kind {
            2 => CiphertextMessage::SignalMessage(SignalMessage::try_from(body).map_err(err)?),
            3 => CiphertextMessage::PreKeySignalMessage(
                PreKeySignalMessage::try_from(body).map_err(err)?,
            ),
            other => return Err(JsError::new(&format!("unknown message kind {other}"))),
        };
        let mut rng = OsRng.unwrap_err();
        block_on(message_decrypt(
            &message,
            &remote,
            &self.local,
            &mut self.store.session_store,
            &mut self.store.identity_store,
            &mut self.store.pre_key_store,
            &self.store.signed_pre_key_store,
            &mut self.store.kyber_pre_key_store,
            &mut rng,
        ))
        .map_err(err)
    }

    // ----- persistence of session + TOFU identity state ---------------------

    pub fn export_session(&self, remote_user_id: String) -> Result<Option<Vec<u8>>, JsError> {
        let remote = address_for(&remote_user_id)?;
        match block_on(self.store.load_session(&remote)).map_err(err)? {
            Some(record) => Ok(Some(record.serialize().map_err(err)?)),
            None => Ok(None),
        }
    }

    pub fn import_session(
        &mut self,
        remote_user_id: String,
        record: &[u8],
    ) -> Result<(), JsError> {
        let remote = address_for(&remote_user_id)?;
        let record = SessionRecord::deserialize(record).map_err(err)?;
        block_on(self.store.store_session(&remote, &record)).map_err(err)
    }

    /// The identity key we have on file for a contact (TOFU), if any.
    pub fn known_identity(&self, remote_user_id: String) -> Result<Option<Vec<u8>>, JsError> {
        let remote = address_for(&remote_user_id)?;
        match block_on(self.store.get_identity(&remote)).map_err(err)? {
            Some(identity) => Ok(Some(identity.serialize().into_vec())),
            None => Ok(None),
        }
    }

    pub fn import_known_identity(
        &mut self,
        remote_user_id: String,
        identity_public: &[u8],
    ) -> Result<(), JsError> {
        let remote = address_for(&remote_user_id)?;
        let identity = IdentityKey::decode(identity_public).map_err(err)?;
        block_on(self.store.save_identity(&remote, &identity)).map_err(err)?;
        Ok(())
    }
}
