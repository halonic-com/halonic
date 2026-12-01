use std::ffi::OsStr;
use std::path::Path;

use super::{
    mount_project, project_mount_command, project_mount_name, project_name_allowed,
    project_unmount_command, windows_folder_allowed,
};
use crate::wsl::WslError;

const WSL: &str = r"Z:\Windows\System32\wsl.exe"; // leak-guard: allow absolute-path an invented drive in a test

/// The root of an invented Windows drive.
const DRIVE: &str = r"Z:\"; // leak-guard: allow absolute-path an invented drive in a test

/// `rest` on the invented drive.
fn on_drive(rest: &str) -> String {
    format!("{DRIVE}{rest}")
}

fn arguments(name: &str, unmount: bool) -> Vec<String> {
    let wsl = Path::new(WSL);
    let command = if unmount {
        project_unmount_command(wsl, name)
    } else {
        project_mount_command(wsl, name)
    }
    .expect("an allowed name");
    command
        .get_args()
        .map(OsStr::to_string_lossy)
        .map(String::from)
        .collect()
}

#[test]
fn wsl_launch_runs_the_project_steps_as_root_with_only_the_name() {
    let prefix = [
        "-d",
        "halonic",
        "-u",
        "root",
        "--cd",
        "/",
        "--exec",
        "/usr/local/sbin/halonic-runtime",
    ];
    let mount: Vec<String> = prefix
        .iter()
        .chain(&["project-mount", "acme-demo"])
        .map(|part| (*part).to_owned())
        .collect();
    assert_eq!(arguments("acme-demo", false), mount);
    let unmount: Vec<String> = prefix
        .iter()
        .chain(&["project-unmount", "acme-demo"])
        .map(|part| (*part).to_owned())
        .collect();
    assert_eq!(arguments("acme-demo", true), unmount);
}

#[test]
fn wsl_launch_refuses_a_mount_name_the_updater_wouldnt_take() {
    let wsl = Path::new(WSL);
    let too_long = "a".repeat(101);
    for name in [
        "",
        "-acme",
        "Acme",
        "acme demo",
        "acme/other",
        "..",
        "acme.demo",
        "import-0123456789abcdef0123456789abcdef",
        too_long.as_str(),
    ] {
        assert!(
            matches!(
                project_mount_command(wsl, name),
                Err(WslError::BadArgument(_))
            ),
            "{name:?} is refused"
        );
        assert!(
            matches!(
                project_unmount_command(wsl, name),
                Err(WslError::BadArgument(_))
            ),
            "{name:?} is refused"
        );
    }
}

#[test]
fn wsl_launch_refuses_a_folder_that_isnt_an_absolute_drive_folder_before_wsl_starts() {
    // A wsl.exe that doesn't exist: a refused folder never gets that far.
    let wsl = Path::new(WSL);
    for folder in [
        String::new(),
        "acme".to_owned(),
        r"\\server\share\acme".to_owned(),
        "Z:acme".to_owned(),
        on_drive(r"acme\..\other"),
        on_drive(r"acme\.\demo"),
        on_drive(r"acme\\demo"),
        on_drive("acme\ndemo"),
        on_drive(""),
    ] {
        assert!(!windows_folder_allowed(&folder), "{folder:?} is refused");
        assert!(matches!(
            mount_project(wsl, &folder, "acme"),
            Err(WslError::BadArgument(_))
        ));
    }
    assert!(windows_folder_allowed(&on_drive(r"work\Acme demo")));
}

#[test]
fn opened_workspaces_mount_name_is_the_folder_lowercased_with_dashes() {
    let free = |_: &str| false;
    for (folder, name) in [
        (r"work\Acme demo", "acme-demo"),
        (r"work\Acme demo\", "acme-demo"),
        (r"work\  Acme__Demo 2026!  ", "acme-demo-2026"),
        (r"work\Café", "caf"),
        (r"work\***", "workspace"),
        ("", "workspace"),
        (r"work\-acme-", "acme"),
    ] {
        let folder = on_drive(folder);
        assert_eq!(project_mount_name(&folder, free), name, "for {folder:?}");
    }
}

#[test]
fn opened_workspaces_mount_name_gets_a_number_when_taken_or_kept_for_imports() {
    let taken = |name: &str| matches!(name, "acme-demo" | "acme-demo-2" | "workspace");
    assert_eq!(
        project_mount_name(&on_drive(r"a\Acme demo"), taken),
        "acme-demo-3"
    );
    assert_eq!(
        project_mount_name(&on_drive(r"a\***"), taken),
        "workspace-2"
    );
    let import = on_drive(r"a\import-0123456789abcdef0123456789abcdef");
    assert_eq!(
        project_mount_name(&import, |_| false),
        "import-0123456789abcdef0123456789abcdef-2"
    );
}

#[test]
fn opened_workspaces_mount_name_always_passes_the_updaters_check() {
    let long = on_drive(&format!(r"a\{}", "x".repeat(300)));
    let name = project_mount_name(&long, |name| name.len() < 95);
    assert!(project_name_allowed(&name), "{name:?}");
    assert!(name.len() <= 100);
}
