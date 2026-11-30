//! The desktop's approval confirmer (HAL-21572, plan approved by Liam on
//! HAL-22361): the Ed25519 key the shell signs its answers to the agent
//! host's approval desk with (requirement `agent-host.approval-desk-gate`).
//!
//! The private key is made on the first start that finds none and kept in
//! the OS keychain, in an entry of its own ([`KeyStore`]) that no secret
//! name reaches, so no page, agent host or CLI call can read it. Only its
//! public key leaves the shell, in the `confirmer_key` notice on the host's
//! start-up channel ([`Confirmer::notice`]). The host keeps the first key it
//! is sent; recovering from a lost key is in [`LOST_KEY_FIX`].
//!
//! Where there is no keychain, no key is made: the shell signs nothing, and
//! every approval the host asks for stays declined ([`ConfirmerError`]).

use halonic_blob_store::base64url;
use halonic_secrets::SecretError;
use ring::rand::SystemRandom;
use ring::signature::{Ed25519KeyPair, KeyPair};
use serde_json::json;

mod store;

pub use store::KeyStore;

/// The first line of the text a confirmer signs, as `approvalSignedText`
/// in `@halonicjs/app` writes it; the version changes only with a new format.
const SIGNED_FORMAT: &str = "halonic-approval/v1";

/// What a person does when the host keeps another key than this shell's
/// (`taken`): the host trusts the first key forever, so a wiped keychain or
/// a copied profile leaves every approval declined until the kept key is
/// removed. Liam chose this over a dialog on HAL-22361.
pub const LOST_KEY_FIX: &str = "Close Studio, delete approvals/confirmer-key.json in the Halonic profile folder, and open Studio again.";

/// Why the shell has no confirmer key, said without any key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConfirmerError {
    /// The keychain can't be reached or refused access, so no key is made.
    NoKeychain(SecretError),
    /// The keychain holds something under the confirmer's entry that isn't
    /// a key this crate made. It is left alone: replacing it would lose a
    /// key the host may already trust.
    Unreadable,
}

impl std::fmt::Display for ConfirmerError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NoKeychain(error) => write!(
                formatter,
                "no keychain, so no confirmer key ({}: {error})",
                error.kind()
            ),
            Self::Unreadable => formatter
                .write_str("the keychain's confirmer key can't be read, so no confirmer key"),
        }
    }
}

impl std::error::Error for ConfirmerError {}

/// A person's answer to an approval.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    /// The person approved.
    Yes,
    /// The person declined.
    No,
}

impl Answer {
    /// The answer as the signed text and the host's command name it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Yes => "yes",
            Self::No => "no",
        }
    }
}

/// The shell's confirmer key.
pub struct Confirmer {
    key_pair: Ed25519KeyPair,
}

impl std::fmt::Debug for Confirmer {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        // The public key only: the private one is never printed.
        formatter
            .debug_struct("Confirmer")
            .field("public_key", &self.public_key())
            .finish()
    }
}

impl Confirmer {
    /// The key kept in `store`, or a new one kept there first when it holds
    /// none.
    ///
    /// # Errors
    ///
    /// [`ConfirmerError::NoKeychain`] when the store can't be read or
    /// written, and [`ConfirmerError::Unreadable`] when it holds something
    /// that isn't a key.
    pub fn load_or_create(store: &dyn KeyStore) -> Result<Self, ConfirmerError> {
        let read = store.read().map_err(|error| match error {
            SecretError::Unreadable => ConfirmerError::Unreadable,
            other => ConfirmerError::NoKeychain(other),
        });
        if let Some(kept) = read? {
            return Self::from_kept(&kept);
        }
        let document = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new())
            .map_err(|_| ConfirmerError::NoKeychain(SecretError::Unavailable))?;
        let kept = base64url::encode(document.as_ref());
        store.write(&kept).map_err(ConfirmerError::NoKeychain)?;
        Self::from_kept(&kept)
    }

    fn from_kept(kept: &str) -> Result<Self, ConfirmerError> {
        let document = base64url::decode(kept).ok_or(ConfirmerError::Unreadable)?;
        let key_pair =
            Ed25519KeyPair::from_pkcs8(&document).map_err(|_| ConfirmerError::Unreadable)?;
        Ok(Self { key_pair })
    }

    /// The raw public key as base64url without padding, the form the host's
    /// `FileConfirmerKeys` keeps.
    pub fn public_key(&self) -> String {
        base64url::encode(self.key_pair.public_key().as_ref())
    }

    /// The `{"op":"confirmer_key","publicKey":…}` notice for the host's
    /// start-up channel.
    pub fn notice(&self) -> Vec<u8> {
        json!({ "op": "confirmer_key", "publicKey": self.public_key() })
            .to_string()
            .into_bytes()
    }

    /// The signature, as base64url without padding, of `answer` to the
    /// approval `id` with `digest` on the host `host`: the text
    /// `approvalSignedText` in `@halonicjs/app` checks, one field per line.
    /// `None` when a field isn't in the desk's strict format, so none can
    /// carry a newline into the signed text.
    pub fn sign(&self, host: &str, id: &str, digest: &str, answer: Answer) -> Option<String> {
        if !is_id(host) || !is_id(id) || !is_digest(digest) {
            return None;
        }
        let text = format!(
            "{SIGNED_FORMAT}\n{host}\n{id}\n{digest}\n{}",
            answer.as_str()
        );
        Some(base64url::encode(
            self.key_pair.sign(text.as_bytes()).as_ref(),
        ))
    }
}

/// The desk's id format, `^[A-Za-z0-9_-]{1,64}$`, for an approval's id and
/// the host's.
fn is_id(text: &str) -> bool {
    (1..=64).contains(&text.len())
        && text
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
}

/// A SHA-256 as 64 lowercase hex digits.
fn is_digest(text: &str) -> bool {
    text.len() == 64
        && text
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

#[cfg(test)]
mod tests;
