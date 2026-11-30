//! Tests for `studio.src-tauri.crates.secret-broker.engine-secret-broker`:
//! a window's location that is a link counts by the folder it leads to.
//! Each name starts with `engine_secret_broker_` until the trace check reads
//! `cargo test`.

use std::fs;
use std::path::{Path, PathBuf};

use halonic_git_guard::plain_path;
use halonic_secret_broker::WorkspaceTrust;
use halonic_trust_store::FileTrustStore;
use serde_json::json;

use super::broker_trust;

/// A folder of its own under the system's temporary folder, removed when
/// the test ends, pass or fail.
struct Scratch(PathBuf);

impl Scratch {
    fn new(name: &str) -> Self {
        let folder = std::env::temp_dir().join(format!(
            "halonic-engine-trust-{name}-{}",
            std::process::id()
        ));
        // A crashed earlier run may have left it; it is ours to clear.
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).expect("the scratch folder");
        Self(folder)
    }

    fn trust_folder(&self) -> PathBuf {
        self.0.join("trust")
    }

    /// A new folder in the scratch folder, by its real path.
    fn folder(&self, name: &str) -> PathBuf {
        let folder = self.0.join(name);
        fs::create_dir_all(&folder).expect("the folder can be created");
        fs::canonicalize(&folder).expect("the folder has a real path")
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn trust(store: &FileTrustStore, location: &str) {
    store
        .grant(&json!({
            "location": location,
            "fingerprint": "acme-fingerprint",
            "content": { "programs": [] },
            "grantedAt": "2026-11-20T10:00:00.000Z",
            "appVersion": "0.1.0",
            "pins": {},
            "origin": "prompt",
        }))
        .expect("the record is saved");
}

fn key(path: &Path) -> String {
    plain_path(path).into_string().expect("a UTF-8 path")
}

// Making a link to a folder on Windows needs Developer Mode or an
// administrator, which CI's runners don't promise; the code is the same on
// every system.
#[cfg(unix)]
#[test]
fn engine_secret_broker_checks_the_trust_of_the_folder_a_link_leads_to() {
    use std::os::unix::fs::symlink;

    use halonic_git_guard::OpenedFolders;

    let scratch = Scratch::new("link-real-path");
    let store = FileTrustStore::new(scratch.trust_folder());
    let beta = scratch.folder("beta");
    let link = scratch.0.join("current");
    symlink(&beta, &link).expect("the link is made");
    let folders = OpenedFolders::new();
    folders.open_canonical(beta.clone());

    let workspace = folders
        .check(&link)
        .expect("the link leads to an opened folder");
    assert_eq!(
        workspace, beta,
        "the engine runs in the folder the link leads to"
    );
    trust(&store, &key(&link));
    let record = broker_trust(scratch.trust_folder(), &workspace).expect("the record");
    assert_eq!(
        record.is_trusted(),
        Ok(false),
        "the link's own record lends no trust"
    );

    trust(&store, &key(&beta));
    assert_eq!(
        record.is_trusted(),
        Ok(true),
        "beta's record, under its real path, is the one checked"
    );
}

#[cfg(unix)]
#[test]
fn engine_secret_broker_refuses_a_link_to_a_folder_never_opened() {
    use std::os::unix::fs::symlink;

    use halonic_git_guard::OpenedFolders;

    let scratch = Scratch::new("link-not-opened");
    let beta = scratch.folder("beta");
    let gamma = scratch.folder("gamma");
    let link = scratch.0.join("current");
    symlink(&gamma, &link).expect("the link is made");
    let folders = OpenedFolders::new();
    folders.open_canonical(beta);

    assert!(
        folders.check(&link).is_err(),
        "a link to a folder no window opened is refused"
    );
}

#[test]
fn engine_secret_broker_keeps_checking_the_real_path_while_it_exists() {
    let scratch = Scratch::new("real-path-gone");
    let store = FileTrustStore::new(scratch.trust_folder());
    let acme = scratch.folder("acme");
    trust(&store, &key(&acme));
    let record = broker_trust(scratch.trust_folder(), &acme).expect("the record");
    assert_eq!(record.is_trusted(), Ok(true));

    fs::remove_dir(&acme).expect("the folder is removed");
    assert_eq!(
        record.is_trusted(),
        Ok(false),
        "a folder that is gone is trusted no more"
    );
}
