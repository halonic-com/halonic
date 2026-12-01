//! Requirement `project-mounts`: the shell's side of mounting the open
//! Windows-drive workspaces, with a stand-in distro and host that note what
//! happens, in order.

use std::cell::RefCell;
use std::path::PathBuf;

use halonic_agent_host::WslError;

use super::super::workspace_location::WorkspaceMounts;
use super::{MountNotices, MountSteps, sync_mounts, windows_folders};

/// A Windows folder of an invented workspace.
const FOLDER: &str = r"Z:\acme\Acme demo"; // leak-guard: allow absolute-path an invented Windows drive
/// Another folder whose name makes the same mount name.
const SAME_NAME: &str = r"Z:\other\acme-demo"; // leak-guard: allow absolute-path an invented Windows drive

/// What the stand-ins saw, in order, with where the page saw the folder at
/// each notice.
#[derive(Default)]
struct Seen {
    steps: RefCell<Vec<String>>,
}

impl Seen {
    fn note(&self, step: String) {
        self.steps.borrow_mut().push(step);
    }

    fn steps(&self) -> Vec<String> {
        self.steps.borrow().clone()
    }
}

/// A distro whose mounts work unless `refuse_mount` says otherwise.
struct Distro<'a> {
    seen: &'a Seen,
    refuse_mount: bool,
}

impl MountSteps for Distro<'_> {
    fn mount(&self, _folder: &str, name: &str) -> Result<(), WslError> {
        self.seen.note(format!("mount {name}"));
        if self.refuse_mount {
            return Err(WslError::Failed(Some(1)));
        }
        Ok(())
    }

    fn unmount(&self, name: &str) -> Result<(), WslError> {
        self.seen.note(format!("unmount {name}"));
        Ok(())
    }
}

/// A host that answers in time when `answers` says so, and notes whether
/// the page had a path for the folder when it was told.
struct Host<'a> {
    seen: &'a Seen,
    mounts: &'a WorkspaceMounts,
    answers: bool,
}

impl Host<'_> {
    fn page_path(&self) -> String {
        let location = self.mounts.location(FOLDER).expect("not poisoned");
        location.unwrap_or_else(|| "none".to_owned())
    }
}

impl MountNotices for Host<'_> {
    fn opened(&self, path: &str) -> bool {
        self.seen
            .note(format!("open {path}, page {}", self.page_path()));
        self.answers
    }

    fn closed(&self, path: &str) -> bool {
        self.seen
            .note(format!("close {path}, page {}", self.page_path()));
        self.answers
    }
}

fn open(folders: &[&str]) -> Vec<String> {
    folders.iter().map(|folder| (*folder).to_owned()).collect()
}

/// Requirement `project-mounts`: mount, then the notice, then the path for
/// the page.
#[test]
fn project_mounts_mount_then_name_then_give_the_page_the_path() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };

    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced");
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced again");

    assert_eq!(
        seen.steps(),
        ["mount acme-demo", "open /mnt/halonic/acme-demo, page none"],
        "mounted and named once"
    );
    assert_eq!(
        mounts.location(FOLDER).expect("not poisoned").as_deref(),
        Some("/mnt/halonic/acme-demo")
    );
}

/// Requirement `project-mounts`: on close, the page loses the path, the
/// host is told and answers, and only then the folder is unmounted.
#[test]
fn project_mounts_close_the_folder_in_the_host_before_unmounting_it() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced");

    sync_mounts(&mounts, &[], &distro, &host).expect("synced");

    assert_eq!(
        seen.steps()[2..],
        [
            "close /mnt/halonic/acme-demo, page none",
            "unmount acme-demo"
        ]
    );
    assert_eq!(mounts.location(FOLDER).expect("not poisoned"), None);
}

/// Requirement `project-mounts`: a host that doesn't answer the close in
/// time doesn't keep the folder mounted, since the person closed it.
#[test]
fn project_mounts_unmount_a_closed_folder_when_the_host_doesnt_answer() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let answering = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &answering).expect("synced");
    let silent = Host {
        answers: false,
        ..answering
    };

    sync_mounts(&mounts, &[], &distro, &silent).expect("synced");

    assert_eq!(
        seen.steps()[2..],
        [
            "close /mnt/halonic/acme-demo, page none",
            "unmount acme-demo"
        ]
    );
    assert_eq!(mounts.location(FOLDER).expect("not poisoned"), None);
}

/// Requirement `project-mounts`: a host that doesn't answer gets no path
/// for the page, the mount goes again, and the folder isn't tried again
/// for that host.
#[test]
fn project_mounts_unmount_and_give_up_when_the_host_doesnt_answer() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: false,
    };

    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced");
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced again");

    assert_eq!(
        seen.steps(),
        [
            "mount acme-demo",
            "open /mnt/halonic/acme-demo, page none",
            "unmount acme-demo",
        ]
    );
    assert_eq!(mounts.location(FOLDER).expect("not poisoned"), None);
}

/// Requirement `project-mounts`: a folder the distro can't mount is never
/// named to the host.
#[test]
fn project_mounts_name_nothing_the_distro_couldnt_mount() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: true,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };

    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced");
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced again");

    assert_eq!(seen.steps(), ["mount acme-demo"]);
    assert_eq!(mounts.location(FOLDER).expect("not poisoned"), None);
}

/// Requirement `project-mounts`: two folders whose names match get two
/// mounts.
#[test]
fn project_mounts_give_two_folders_with_one_name_two_mounts() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };

    sync_mounts(&mounts, &open(&[FOLDER, SAME_NAME]), &distro, &host).expect("synced");

    assert_eq!(
        mounts.location(FOLDER).expect("not poisoned").as_deref(),
        Some("/mnt/halonic/acme-demo")
    );
    assert_eq!(
        mounts.location(SAME_NAME).expect("not poisoned").as_deref(),
        Some("/mnt/halonic/acme-demo-2")
    );
}

/// Requirement `project-mounts`: a name whose close the host didn't answer
/// stays held, so another folder gets `acme-demo-2`.
#[test]
fn project_mounts_hold_a_name_whose_close_the_host_didnt_answer() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let answering = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &answering).expect("synced");
    let silent = Host {
        answers: false,
        ..answering
    };
    sync_mounts(&mounts, &[], &distro, &silent).expect("closed");

    sync_mounts(&mounts, &open(&[SAME_NAME]), &distro, &answering).expect("synced");

    assert_eq!(
        mounts.location(SAME_NAME).expect("not poisoned").as_deref(),
        Some("/mnt/halonic/acme-demo-2")
    );
}

/// Requirement `project-mounts`: a name whose open the host didn't answer
/// stays held, so another folder gets `acme-demo-2`.
#[test]
fn project_mounts_hold_a_name_whose_open_the_host_didnt_answer() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let silent = Host {
        seen: &seen,
        mounts: &mounts,
        answers: false,
    };
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &silent).expect("synced");
    let answering = Host {
        answers: true,
        ..silent
    };

    sync_mounts(&mounts, &open(&[SAME_NAME]), &distro, &answering).expect("synced");

    assert_eq!(
        mounts.location(SAME_NAME).expect("not poisoned").as_deref(),
        Some("/mnt/halonic/acme-demo-2")
    );
}

/// Requirement `project-mounts`: a stopped host's mounts are all forgotten,
/// with the folders given up on, so the next host gets every folder again.
#[test]
fn project_mounts_forget_everything_when_the_host_stops() {
    let seen = Seen::default();
    let mounts = WorkspaceMounts::default();
    let distro = Distro {
        seen: &seen,
        refuse_mount: false,
    };
    let host = Host {
        seen: &seen,
        mounts: &mounts,
        answers: true,
    };
    mounts
        .host_started(Some(PathBuf::from("wsl.exe")))
        .expect("noted");
    sync_mounts(&mounts, &open(&[FOLDER]), &distro, &host).expect("synced");
    mounts.give_up(SAME_NAME).expect("noted");
    mounts.hold("acme-other").expect("noted");

    let (distro_left, names) = mounts.forget_all().expect("forgotten");

    assert_eq!(distro_left, Some(PathBuf::from("wsl.exe")));
    assert_eq!(names, ["acme-demo"]);
    assert!(mounts.taken_names().expect("not poisoned").is_empty());
    assert_eq!(mounts.location(FOLDER).expect("not poisoned"), None);
    assert!(!mounts.given_up(SAME_NAME).expect("not poisoned"));
    assert_eq!(mounts.distro().expect("not poisoned"), None);
}

/// Requirement `project-mounts`: only folders on a Windows drive are
/// mounted.
#[test]
fn project_mounts_take_only_windows_drive_folders() {
    let opened = [
        PathBuf::from(FOLDER),
        PathBuf::from(r"\\wsl.localhost\halonic\home\halonic\projects\acme"), // leak-guard: allow absolute-path the distro's fixed share
        PathBuf::from("/work/acme"),
    ];

    assert_eq!(windows_folders(&opened), [FOLDER]);
}
