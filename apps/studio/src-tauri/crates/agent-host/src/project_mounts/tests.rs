use std::ffi::OsStr;
use std::path::Path;

#[cfg(unix)]
use std::process::Command;
#[cfg(unix)]
use std::time::{Duration, Instant};

#[cfg(unix)]
use super::run_mount_step;
use super::{
    mount_project, project_mount_command, project_mount_name, project_name_allowed,
    project_unmount_command, windows_folder_allowed,
};
use crate::wsl::WslError;
#[cfg(unix)]
use crate::wsl::run::{Input, run_within_bytes};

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

/// The shell's log file for this test binary, removed when the test ends.
#[cfg(unix)]
struct ShellLogFile(std::path::PathBuf);

#[cfg(unix)]
impl Drop for ShellLogFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// A `sh -c` stand-in for `wsl.exe` running `script`.
#[cfg(unix)]
#[allow(
    clippy::disallowed_methods,
    reason = "a test's programs share its console"
)]
fn stand_in(script: &str) -> Command {
    let mut command = Command::new("/bin/sh");
    command.args(["-c", script]);
    command
}

/// Requirement `studio.src-tauri.project-mounts`: "never the folder". A
/// failed `mount` can name its source on stderr, as util-linux's "bad
/// superblock on <source>" does; that line must not reach the shell's log.
#[cfg(unix)]
#[test]
fn project_mounts_keep_a_failed_mounts_stderr_out_of_the_shells_log() {
    let file = std::env::temp_dir().join(format!("halonic-shell-log-{}", std::process::id()));
    let _file = ShellLogFile(file.clone());
    // The only test in this binary that starts the log.
    halonic_shell_log::start(file.clone());
    let folder = on_drive(r"Users\acme-person\Acme demo");
    let failed_mount =
        stand_in("read -r folder; echo \"mount: bad superblock on $folder\" >&2; exit 1");
    assert_eq!(
        run_mount_step(failed_mount, &folder),
        Err(WslError::Failed(Some(1)))
    );
    // A logged step after it: once its line is in the log, the mount's
    // stderr, had it been logged, would be there too.
    let marker = "acme stderr marker";
    let logged = stand_in(&format!("echo '{marker}' >&2"));
    run_within_bytes(
        logged,
        Input::Given(std::process::Stdio::null()),
        Duration::from_secs(30),
    )
    .expect("the logged step ran");
    let deadline = Instant::now()
        .checked_add(Duration::from_secs(10))
        .expect("a deadline");
    let log = loop {
        let log = std::fs::read_to_string(&file).unwrap_or_default();
        if log.contains(marker) || Instant::now() >= deadline {
            break log;
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    assert!(
        log.contains(marker),
        "the logged step's stderr reached the log"
    );
    assert!(
        !log.contains("acme-person"),
        "the folder stayed out of the log: {log}"
    );
}
