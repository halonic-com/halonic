//! Windows-drive workspaces for a host in Halonic's WSL distro (HAL-22662,
//! requirement `sandbox-srt.wsl-projects`). The distro mounts no drive, so
//! the shell mounts each open Windows folder alone at `/mnt/halonic/<name>`
//! with the runtime updater's `project-mount` step, names that path to the
//! host, and unmounts it with `project-unmount` once the host stopped
//! serving it.
//!
//! The shell makes the name from the folder's last part; the updater checks
//! it again as root. The folder goes on the step's standard input, never on
//! `wsl.exe`'s command line (review W7).

use std::path::Path;
use std::process::Command;
use std::time::Duration;

use crate::wsl::run::{Input, Stderr, run_within_bytes_to};
use crate::wsl::{RUNTIME_UPDATER, WslError, distro_command};

/// Where the distro mounts the open Windows-drive workspaces.
pub const PROJECT_MOUNT_ROOT: &str = "/mnt/halonic";

/// The name of a folder whose last part leaves no letter or digit, such as
/// `C:\…\***`.
const FALLBACK_NAME: &str = "workspace";

/// The longest name, as `assertProjectName` allows.
const NAME_LIMIT: usize = 100;

/// The longest Windows folder the updater takes.
const FOLDER_LIMIT: usize = 4096;

/// How long one mount or unmount may take before it is stopped, so a hung
/// WSL service never holds the shell's call for ever.
const STEP_LIMIT: Duration = Duration::from_secs(30);

/// The mount name for `folder`, a Windows folder: its last part, lowercased,
/// with every run of other characters made one dash and no dash at either
/// end, cut to 92 characters; [`FALLBACK_NAME`] when nothing is left. When
/// `taken` says the name is in use, `-2`, `-3`, … is added until it isn't.
/// Every name it gives passes [`project_name_allowed`].
pub fn project_mount_name(folder: &str, taken: impl Fn(&str) -> bool) -> String {
    let last = folder
        .trim_end_matches('\\')
        .rsplit('\\')
        .next()
        .unwrap_or_default();
    // A drive alone, such as `C:`, names no folder.
    let last = if last.ends_with(':') { "" } else { last };
    let mut base = String::new();
    for character in last.chars().flat_map(char::to_lowercase) {
        if character.is_ascii_lowercase() || character.is_ascii_digit() {
            base.push(character);
        } else if !base.is_empty() && !base.ends_with('-') {
            base.push('-');
        }
    }
    // Room for a number of up to seven digits after a dash.
    base.truncate(NAME_LIMIT - 8);
    let base = base.trim_end_matches('-');
    let base = if base.is_empty() { FALLBACK_NAME } else { base };
    if project_name_allowed(base) && !taken(base) {
        return base.to_owned();
    }
    (2..)
        .map(|number| format!("{base}-{number}"))
        .find(|name| project_name_allowed(name) && !taken(name))
        .unwrap_or_else(|| FALLBACK_NAME.to_owned())
}

/// Whether the updater takes `name` for a project mount: lowercase letters,
/// digits and dashes, not starting with a dash, at most 100 characters, and
/// never an import mount's name (`import-` and 32 hex digits). Each such name
/// passes `assertProjectName` too.
pub fn project_name_allowed(name: &str) -> bool {
    let mut characters = name.chars();
    let first_allowed = characters
        .next()
        .is_some_and(|first| first.is_ascii_lowercase() || first.is_ascii_digit());
    first_allowed
        && name.len() <= NAME_LIMIT
        && characters.all(|rest| rest.is_ascii_lowercase() || rest.is_ascii_digit() || rest == '-')
        && !is_import_name(name)
}

fn is_import_name(name: &str) -> bool {
    name.strip_prefix("import-").is_some_and(|digits| {
        digits.len() == 32
            && digits
                .chars()
                .all(|digit| matches!(digit, '0'..='9' | 'a'..='f'))
    })
}

/// Whether the updater takes `folder` as a Windows folder: an absolute drive
/// path such as `C:\…\Acme demo`, not the drive alone, without control
/// characters, and no empty, `.` or `..` part, as the updater's
/// `windows_folder` checks it.
pub fn windows_folder_allowed(folder: &str) -> bool {
    let bytes = folder.as_bytes();
    let drive =
        bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'\\';
    drive
        && folder.len() <= FOLDER_LIMIT
        && !folder.chars().any(char::is_control)
        && folder[3..]
            .split(['\\', '/'])
            .all(|part| !part.is_empty() && part != "." && part != "..")
}

/// The path the host sees for the mount `name`.
pub fn project_mount_path(name: &str) -> String {
    format!("{PROJECT_MOUNT_ROOT}/{name}")
}

/// The command that mounts a Windows folder at `/mnt/halonic/<name>`, as
/// root; the folder goes on its standard input.
///
/// # Errors
///
/// [`WslError::BadArgument`] for a name the updater would refuse, so a
/// refused step never starts `wsl.exe`.
pub fn project_mount_command(wsl: &Path, name: &str) -> Result<Command, WslError> {
    project_step_command(wsl, "project-mount", name)
}

/// The command that unmounts `/mnt/halonic/<name>` and removes its mount
/// point, as root, with `umount` and `rmdir` only.
///
/// # Errors
///
/// As [`project_mount_command`].
pub fn project_unmount_command(wsl: &Path, name: &str) -> Result<Command, WslError> {
    project_step_command(wsl, "project-unmount", name)
}

fn project_step_command(wsl: &Path, step: &str, name: &str) -> Result<Command, WslError> {
    if !project_name_allowed(name) {
        return Err(WslError::BadArgument(format!(
            "The mount name {name:?} isn't allowed."
        )));
    }
    let mut command = distro_command(wsl, "root", RUNTIME_UPDATER);
    command.args([step, name]);
    Ok(command)
}

/// Mounts the Windows `folder` at `/mnt/halonic/<name>` and answers that path.
///
/// # Errors
///
/// [`WslError::BadArgument`] for a folder or name the updater would refuse,
/// before `wsl.exe` starts; otherwise as the step: the name already mounted,
/// a folder that can't be mounted, or [`WslError::TimedOut`].
pub fn mount_project(wsl: &Path, folder: &str, name: &str) -> Result<String, WslError> {
    if !windows_folder_allowed(folder) {
        return Err(WslError::BadArgument(
            "The folder isn't an absolute Windows drive folder.".to_owned(),
        ));
    }
    let command = project_mount_command(wsl, name)?;
    run_mount_step(command, folder)?;
    Ok(project_mount_path(name))
}

/// Runs `command`, a `project-mount` step, with `folder` on its input. Its
/// stderr never reaches the shell's log: `mount`'s error can name the
/// folder, and the shell logs the mount name of each step instead.
fn run_mount_step(command: Command, folder: &str) -> Result<(), WslError> {
    let input = Input::Bytes(format!("{folder}\n").into_bytes());
    run_within_bytes_to(command, input, STEP_LIMIT, Stderr::Dropped).map(drop)
}

/// Unmounts `/mnt/halonic/<name>`. A mount `umount` can't remove stays, with
/// its mount point: the files behind it are never removed.
///
/// # Errors
///
/// As [`project_unmount_command`], and as the step.
pub fn unmount_project(wsl: &Path, name: &str) -> Result<(), WslError> {
    let command = project_unmount_command(wsl, name)?;
    // As the mount, `umount`'s error can name the folder behind the mount.
    run_within_bytes_to(
        command,
        Input::Given(std::process::Stdio::null()),
        STEP_LIMIT,
        Stderr::Dropped,
    )
    .map(drop)
}

#[cfg(test)]
mod tests;
