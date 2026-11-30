//! Where the confirmer's private key is kept: the desktop keychain's own
//! confirmer entry, or a test's memory.

use halonic_keychain::DesktopKeychain;
use halonic_secrets::SecretError;

/// The one place the confirmer's private key is kept, as base64url text.
pub trait KeyStore: Send + Sync {
    /// The kept key, or `None` when none is kept.
    ///
    /// # Errors
    ///
    /// When the store can't be reached or refused access.
    fn read(&self) -> Result<Option<String>, SecretError>;

    /// Keeps `key`, replacing anything kept.
    ///
    /// # Errors
    ///
    /// When the store can't be reached or refused access.
    fn write(&self, key: &str) -> Result<(), SecretError>;
}

impl KeyStore for DesktopKeychain {
    fn read(&self) -> Result<Option<String>, SecretError> {
        self.confirmer_key()
    }

    fn write(&self, key: &str) -> Result<(), SecretError> {
        self.set_confirmer_key(key)
    }
}
