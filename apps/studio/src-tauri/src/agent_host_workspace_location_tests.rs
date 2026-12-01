//! Requirement `workspace-location`: where the host sees an open workspace,
//! with stand-in hosts that are never started.

use std::process::Command;

use tauri::Manager;
use tauri::test::mock_app;

use super::super::AgentHostState;
use super::agent_host_workspace_location;

/// A Windows folder of an invented workspace.
const FOLDER: &str = r"Z:\acme\Acme demo"; // leak-guard: allow absolute-path an invented Windows drive
/// A second folder, never mounted.
const OTHER_FOLDER: &str = r"Z:\acme\acme-other"; // leak-guard: allow absolute-path an invented Windows drive

fn never_started() -> Command {
    panic!("asking for a location starts no host")
}

/// Requirement `workspace-location`: a host beside the shell sees the
/// page's own folder.
#[test]
fn workspace_location_is_none_where_the_host_runs_beside_the_shell() {
    let app = mock_app();
    app.manage(AgentHostState::with_command(never_started));
    let state = app.state::<AgentHostState>();
    state
        .workspace_mounts
        .mounted(FOLDER, "acme-demo")
        .expect("recorded");

    let location = agent_host_workspace_location(app.handle().clone(), FOLDER.to_owned())
        .expect("nothing to refuse");

    assert_eq!(location, None);
}

/// Requirement `workspace-location`: with the host in the distro, a folder
/// the shell hasn't mounted has no path there.
#[test]
fn workspace_location_is_none_for_a_folder_not_mounted_in_the_distro() {
    let app = mock_app();
    app.manage(AgentHostState::with_distro_command(|_| never_started()));

    let location = agent_host_workspace_location(app.handle().clone(), FOLDER.to_owned())
        .expect("nothing to refuse");

    assert_eq!(location, None);
}

/// Requirement `workspace-location`: with the host in the distro, a mounted
/// folder is at `/mnt/halonic/<name>` until the shell unmounts it.
#[test]
fn workspace_location_is_the_mount_while_the_folder_is_mounted_in_the_distro() {
    let app = mock_app();
    app.manage(AgentHostState::with_distro_command(|_| never_started()));
    let state = app.state::<AgentHostState>();
    state
        .workspace_mounts
        .mounted(FOLDER, "acme-demo")
        .expect("recorded");

    let mounted = agent_host_workspace_location(app.handle().clone(), FOLDER.to_owned())
        .expect("nothing to refuse");
    let other = agent_host_workspace_location(app.handle().clone(), OTHER_FOLDER.to_owned())
        .expect("nothing to refuse");
    state
        .workspace_mounts
        .unmounting(FOLDER)
        .expect("forgotten");
    let unmounted = agent_host_workspace_location(app.handle().clone(), FOLDER.to_owned())
        .expect("nothing to refuse");

    assert_eq!(mounted.as_deref(), Some("/mnt/halonic/acme-demo"));
    assert_eq!(other, None);
    assert_eq!(unmounted, None);
}
