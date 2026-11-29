//! The everyday Paperclip key stays in the shell, never in the page (6.8,
//! condition 1, HAL-20278; requirement `paperclip-key-keep`).
//!
//! The agent host's approved sign-in poll is the one answer that holds a
//! connection's key. The shell takes the key out of that answer and writes it
//! to the connection's keychain entry ([`SecretName::paperclip_key`]), with
//! the address and company it was made for and the workspaces it was signed
//! in from. It then confirms the sign-in to the host itself, and passes the
//! page the answer without the key. Disconnect deletes the entry here too,
//! whatever the host answered. Nothing here knows Tauri: the shell gives it
//! the keychain and its way to the host, so it builds and tests anywhere.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use halonic_secrets::{SecretBackend, SecretError, SecretName, check_value_fits};
use serde_json::{Value, json};

/// Where failures nobody else hears about go in the shell's log.
const LOG_SOURCE: &str = "paperclip-key";

/// What the keychain errors in the log say failed.
const KEEP: &str = "keeping the Paperclip key";

/// A connection's everyday Paperclip key. Its `Debug` never shows it, and it
/// has no `Serialize`, so it can't reach a log, an error or an answer.
pub struct PaperclipKey(pub(crate) String);

impl fmt::Debug for PaperclipKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("PaperclipKey(redacted)")
    }
}

/// A call to the host that failed. It holds nothing the host answered.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostCallFailed;

/// The sign-in calls the shell makes itself while it keeps a key.
pub trait SignInHost {
    /// Sends `POST /v1/paperclip/sign-in/confirm` for `sign_in_id`, a route
    /// no page can name, and answers whether the host still had the sign-in.
    fn confirm(&self, sign_in_id: &str) -> Result<bool, HostCallFailed>;

    /// Sends `POST /v1/paperclip/sign-in/cancel` for `sign_in_id`, so the
    /// host revokes the new key and undoes the sign-in.
    fn cancel(&self, sign_in_id: &str) -> Result<(), HostCallFailed>;
}

/// One turn per keychain entry, so two keeps for one connection (Sign in
/// again from two workspaces at once) take turns: otherwise one's put-back
/// could overwrite the entry the other just confirmed. The shell holds one
/// for as long as it runs; it names each entry once, and a person has few.
#[derive(Default)]
pub struct KeepTurns(Mutex<HashMap<String, Arc<Mutex<()>>>>);

impl KeepTurns {
    /// The turn of the connection `connection`'s keychain entry. Names that
    /// differ only in case, or in `-` and `_`, share one entry, so they
    /// share one turn too.
    fn of(&self, connection: &str) -> Arc<Mutex<()>> {
        let entry = SecretName::paperclip_key(connection)
            .map_or_else(|_| connection.to_owned(), |name| name.as_str().to_owned());
        let mut turns = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        Arc::clone(turns.entry(entry).or_default())
    }
}

/// The approved poll's answer, as the host sends it to the shell.
#[derive(Debug)]
struct Connected {
    connection: String,
    address: String,
    company: String,
    /// The workspace's real path, as the host resolved it for the sign-in.
    workspace: String,
    key: PaperclipKey,
}

/// What the page gets for the host's answer `body` to a poll of the sign-in
/// `sign_in_id`. Any answer but `connected` passes on without a `key` field.
/// A `connected` one is kept: the page gets the connection, address and
/// company only. When the shell can't read that answer, write the entry or
/// confirm it, it puts back the entry held before, cancels the sign-in so
/// the host revokes the new key, and the page gets `key-not-saved`. A keep
/// waits for any other keep of the same connection in `turns` to finish.
pub fn keep_poll_answer(
    keychain: &dyn SecretBackend,
    host: &dyn SignInHost,
    turns: &KeepTurns,
    sign_in_id: &str,
    body: Value,
) -> Value {
    if !is_connected(&body) {
        return without_key(body);
    }
    let Some(connected) = connected_of(&body) else {
        record("the host's approved sign-in answer can't be read, so it is cancelled");
        cancel(host, sign_in_id);
        return key_not_saved();
    };
    let turn = turns.of(&connected.connection);
    let kept = {
        let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
        keep(keychain, host, sign_in_id, &connected)
    };
    if !kept {
        return key_not_saved();
    }
    json!({
        "status": "connected",
        "connection": connected.connection,
        "address": connected.address,
        "company": connected.company,
    })
}

/// What the page gets for the host's answer `body` to its cancel: the answer
/// without a `key` field. A cancel never keeps a key, so a `connected`
/// answer passes on as `cancelled`, and the host revokes the key nobody
/// confirmed.
pub fn page_cancel_answer(body: Value) -> Value {
    if is_connected(&body) {
        return json!({ "status": "cancelled" });
    }
    without_key(body)
}

/// What the page gets for the host's answer `body` to any other Paperclip
/// route: the answer without a `key` field. None of them answers a key
/// today; this keeps a later one from carrying it to the page.
pub fn page_answer(body: Value) -> Value {
    without_key(body)
}

/// Deletes the keychain entry of the Paperclip connection `connection`, as
/// Disconnect does once it has asked the host, also when the host refused or
/// couldn't be asked, so Disconnect never leaves the key behind on this
/// computer. Deleting an entry that isn't there succeeds.
pub fn forget_paperclip_key(
    keychain: &dyn SecretBackend,
    connection: &str,
) -> Result<(), SecretError> {
    keychain.delete(&SecretName::paperclip_key(connection)?)
}

/// Sends a test sign-in's revoke (`POST /v1/paperclip/sign-in/revoke`) with
/// `send`, in the connection's turn, then deletes the connection's keychain
/// entry, as Disconnect does, also when the host refused or couldn't be
/// asked (requirement `paperclip-sign-in-revoke`, HAL-20471). Only when
/// `outcome_of` reads `key-changed` from the answer does the entry stay: it
/// holds the key of a sign-in that came after. Holding the turn keeps that
/// later sign-in's keep from writing its entry between the host's answer and
/// the delete.
///
/// # Errors
///
/// The keychain's error when it refuses the delete; the answer is then lost,
/// and the page gets a `keychain` refusal, as for Disconnect.
pub fn revoke_sign_in<T>(
    keychain: &dyn SecretBackend,
    turns: &KeepTurns,
    connection: &str,
    send: impl FnOnce() -> T,
    outcome_of: impl FnOnce(&T) -> Option<String>,
) -> Result<T, SecretError> {
    let turn = turns.of(connection);
    let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
    let answer = send();
    if outcome_of(&answer).as_deref() != Some("key-changed") {
        forget_paperclip_key(keychain, connection)?;
    }
    Ok(answer)
}

/// Deletes the keychain entry of the Paperclip connection `connection` for a
/// Disconnect in the workspace `workspace` (its real path), once the shell
/// has asked the host, also when the host refused or couldn't be asked. An
/// entry whose `workspaces` names only other workspaces stays: it is their
/// key, which this workspace's host doesn't hold, so this Disconnect revoked
/// nothing and must not take it from them (Julian, HAL-20497). An entry that
/// can't be read, or a keychain that can't read it, is deleted, so Disconnect
/// never leaves a key it couldn't judge.
pub fn forget_paperclip_key_in(
    keychain: &dyn SecretBackend,
    connection: &str,
    workspace: &str,
) -> Result<(), SecretError> {
    let name = SecretName::paperclip_key(connection)?;
    if let Ok(Some(text)) = keychain.get(&name)
        && entry_workspaces(&text).is_some_and(|names| !names_workspace(&names, workspace))
    {
        return Ok(());
    }
    keychain.delete(&name)
}

/// Writes the key's entry and confirms the sign-in, and answers whether both
/// happened. When either fails, the entry held before comes back and the
/// sign-in is cancelled, so the host revokes the new key and the connection
/// keeps its old one (HAL-18048).
fn keep(
    keychain: &dyn SecretBackend,
    host: &dyn SignInHost,
    sign_in_id: &str,
    connected: &Connected,
) -> bool {
    let name = match SecretName::paperclip_key(&connected.connection) {
        Ok(name) => name,
        Err(error) => return refused(host, sign_in_id, &error),
    };
    // Read first, so a Sign in again that fails leaves the old key.
    let before = match keychain.get(&name) {
        Ok(before) => before,
        Err(error) => return refused(host, sign_in_id, &error),
    };
    // An entry that doesn't name this workspace may hold a key that still
    // works in another one: writing over it would lose that key without a
    // revoke, so the new key goes instead (Liam's option A on HAL-21447).
    if before
        .as_deref()
        .is_some_and(|text| !entry_names(text, &connected.workspace))
    {
        record("the connection's keychain entry is another workspace's, so the new key isn't kept");
        cancel(host, sign_in_id);
        return false;
    }
    let entry = entry_text(connected, before.as_deref());
    if let Err(error) =
        check_value_fits(keychain, &entry).and_then(|()| keychain.set(&name, &entry))
    {
        return refused(host, sign_in_id, &error);
    }
    if confirmed(host, sign_in_id) {
        return true;
    }
    put_back(keychain, &name, before.as_deref());
    cancel(host, sign_in_id);
    false
}

/// Records why the key wasn't kept, cancels the sign-in and answers `false`.
fn refused(host: &dyn SignInHost, sign_in_id: &str, error: &SecretError) -> bool {
    record(error.log_message(KEEP));
    cancel(host, sign_in_id);
    false
}

/// Confirms the keychain write to the host. A confirm that failed is sent
/// once more, as its answer may have been lost after the host took it; the
/// host answers a repeated confirm the same way.
fn confirmed(host: &dyn SignInHost, sign_in_id: &str) -> bool {
    if let Ok(confirmed) = host.confirm(sign_in_id) {
        return confirmed;
    }
    record("the sign-in's confirm failed, so it is sent once more");
    match host.confirm(sign_in_id) {
        Ok(confirmed) => confirmed,
        Err(HostCallFailed) => {
            record("the sign-in's confirm failed again, so the key isn't kept");
            false
        }
    }
}

/// Puts back the entry held before, or removes the new one when there was
/// none, so the keychain keeps no key the host revokes.
fn put_back(keychain: &dyn SecretBackend, name: &SecretName, before: Option<&str>) {
    let put = match before {
        Some(before) => keychain.set(name, before),
        None => keychain.delete(name),
    };
    if let Err(error) = put {
        record(error.log_message(KEEP));
    }
}

/// Cancels the sign-in. When that fails too, the host still revokes the key
/// a minute after it handed it over, because nobody confirmed it.
fn cancel(host: &dyn SignInHost, sign_in_id: &str) {
    if host.cancel(sign_in_id).is_err() {
        record("the sign-in's cancel failed; the host revokes the unconfirmed key within a minute");
    }
}

/// The text the keychain keeps: the key with the address and company it was
/// made for, and the workspaces it was signed in from. It is the form the
/// page wrote before (`paperclipKeyEntryText`), so an entry stored then
/// still reads the same.
fn entry_text(connected: &Connected, before: Option<&str>) -> String {
    json!({
        "key": connected.key.0,
        "address": connected.address,
        "company": connected.company,
        "workspaces": workspaces_with(before, connected),
    })
    .to_string()
}

/// The workspaces a new key's entry names: those the entry held `before`
/// named, when it was made for the same address and company, then this one.
/// A key for another address or company starts the list again. Addresses
/// are compared as written, since the host writes each as its origin; a
/// mismatch only costs a sign-in, never a key to another workspace.
fn workspaces_with(before: Option<&str>, connected: &Connected) -> Vec<String> {
    let kept = before
        .and_then(|text| kept_workspaces(text, &connected.address, &connected.company))
        .unwrap_or_default();
    let mut workspaces: Vec<String> = kept
        .into_iter()
        .filter(|each| !same_workspace(each, &connected.workspace))
        .collect();
    workspaces.push(connected.workspace.clone());
    workspaces
}

/// The workspaces an entry's `text` names, when it is an entry made for
/// `address` and `company`. A `workspaces` that isn't a list of texts counts
/// as none, as on the page.
fn kept_workspaces(text: &str, address: &str, company: &str) -> Option<Vec<String>> {
    let entry: Value = serde_json::from_str(text).ok()?;
    let is_entry = entry.get("key").is_some_and(Value::is_string);
    let same_place = entry.get("address").and_then(Value::as_str) == Some(address)
        && entry.get("company").and_then(Value::as_str) == Some(company);
    if !is_entry || !same_place {
        return None;
    }
    let listed = entry.get("workspaces").and_then(Value::as_array)?;
    listed
        .iter()
        .map(|each| each.as_str().map(str::to_owned))
        .collect()
}

/// The workspaces an entry's `text` names, whatever it was made for; `None`
/// when it can't be read or its `workspaces` isn't a list of texts.
fn entry_workspaces(text: &str) -> Option<Vec<String>> {
    let entry: Value = serde_json::from_str(text).ok()?;
    let listed = entry.get("workspaces").and_then(Value::as_array)?;
    listed
        .iter()
        .map(|each| each.as_str().map(str::to_owned))
        .collect()
}

/// Whether `names` holds `workspace`, as [`same_workspace`] compares them.
fn names_workspace(names: &[String], workspace: &str) -> bool {
    names.iter().any(|each| same_workspace(each, workspace))
}

/// Whether the entry's `text` can be read and names `workspace`.
fn entry_names(text: &str, workspace: &str) -> bool {
    entry_workspaces(text).is_some_and(|names| names_workspace(&names, workspace))
}

/// Whether two real paths, as the agent host resolves them, name one
/// folder: the same text, or two Windows paths (`C:\…` or `\\server\…`) that
/// differ only in case, as Windows treats them. The page's `sameWorkspace`.
pub fn same_workspace(first: &str, second: &str) -> bool {
    first == second
        || (is_windows_path(first)
            && is_windows_path(second)
            && first.to_lowercase() == second.to_lowercase())
}

/// Whether `path` is a Windows one: a drive letter, or a share's `\\server\…`.
fn is_windows_path(path: &str) -> bool {
    let has_drive = matches!(
        path.as_bytes(),
        [drive, b':', b'\\' | b'/', ..] if drive.is_ascii_alphabetic()
    );
    has_drive || path.starts_with(r"\\")
}

fn is_connected(body: &Value) -> bool {
    body.get("status").and_then(Value::as_str) == Some("connected")
}

/// The approved answer's fields, or `None` when one is missing or empty.
fn connected_of(body: &Value) -> Option<Connected> {
    let text = |field: &str| {
        body.get(field)
            .and_then(Value::as_str)
            .filter(|text| !text.is_empty())
            .map(str::to_owned)
    };
    Some(Connected {
        connection: text("connection")?,
        address: text("address")?,
        company: text("company")?,
        workspace: text("workspace")?,
        key: PaperclipKey(text("key")?),
    })
}

/// `body` without a top-level `key` field. The host answers a key only in an
/// approved poll; this keeps any other answer from carrying one to the page.
fn without_key(mut body: Value) -> Value {
    if let Value::Object(fields) = &mut body {
        fields.remove("key");
    }
    body
}

fn key_not_saved() -> Value {
    json!({ "status": "key-not-saved" })
}

fn record(message: impl fmt::Display) {
    halonic_shell_log::record(LOG_SOURCE, message);
}

#[cfg(test)]
#[path = "paperclip_keep/tests.rs"]
mod tests;

#[cfg(test)]
#[path = "paperclip_keep/keychain_tests.rs"]
mod keychain_tests;

#[cfg(test)]
#[path = "paperclip_keep/revoke_tests.rs"]
mod revoke_tests;

#[cfg(test)]
#[path = "paperclip_keep/workspace_tests.rs"]
mod workspace_tests;
