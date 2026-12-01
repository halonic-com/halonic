//! The Studio shell. It opens one window: the Studio page on desktop
//! (tauri.conf.json) and the connect page on Android
//! (tauri.android.conf.json). `window::open` opens it, so its native title
//! follows the page's title. On desktop, `--app inbox` or `--app messenger`
//! opens that focused app's window on the same page instead, and a second
//! start hands its arguments to the running shell (`focused_apps`); the
//! desktop capabilities below grant those windows what they grant `main`, except where named. The page may call the `connect` command
//! (capabilities/connect-page.json) and, on desktop, `git`
//! (capabilities/desktop-git.json), the `secret_*` and `token_*` commands
//! (capabilities/desktop-secrets.json) and `pick_folder`, `documents_folder`,
//! `pick_parent_folder`, `create_workspace_folder`,
//! `probe_workspace_folder`, `open_workspace_folder` and the `trust_*`
//! and `instruction_trust_*` commands (capabilities/desktop-trust.json) and the `host_settings_*`
//! commands (capabilities/desktop-host-settings.json) and the `run_*` commands
//! (capabilities/desktop-runs.json) and the `engine_lock_*` commands
//! (capabilities/desktop-engine-lock.json) and the `agent_host_*` commands
//! with `engine_ready` and `start_status` (capabilities/desktop-agent-host.json) and the `engine_*` commands
//! (capabilities/desktop-engine.json) and the `fs_*` commands
//! (capabilities/desktop-files.json, with the read-only `folder_*` commands) and the plugin install commands `plugin_source_*` (capabilities/desktop-plugin-source.json) and `plugin_folder_place` (capabilities/desktop-plugin-folder-place.json) and the git export `plugin_git_export*` (capabilities/desktop-plugin-git-export.json) and the `blob_*` commands
//! (capabilities/desktop-blobs.json) and the `record_*` commands
//! (capabilities/desktop-records.json) and the read-only `google_setup_read`
//! command (capabilities/desktop-google-setups.json) and the read-only `workspace_key`
//! command (capabilities/desktop-workspace-key.json) and the read-only `resource_report`
//! command (capabilities/desktop-resources.json) and the `lite_check` command, which
//! makes and removes a probe file in the profile (capabilities/desktop-lite-check.json) and the `update_*` commands
//! (capabilities/desktop-updates.json), in the main window only the
//! `login_item_*` commands (capabilities/desktop-login-item.json) and `keep_awake_set`
//! (capabilities/desktop-keep-awake.json), in the focused apps' windows only
//! `show_main_window` (capabilities/desktop-show-main-window.json), in every app window
//! `window_content_get` and `window_content_set` (capabilities/desktop-window-content.json), in the main window only
//! `take_pending_notification_click` (capabilities/desktop-pending-notification-click.json), the app windows' commands (`focused_apps::app_windows`), and the page's close request (capabilities/desktop-window.json), the title bar's `set_frame_colour` (capabilities/desktop-frame-colour.json), the note of a long wait `command_wait_note` (capabilities/desktop-command-wait-note.json), in the main window only `open_sign_in` (capabilities/desktop-sign-in-window.json), its notifications
//! (capabilities/desktop-notifications.json) and the `wsl_*` commands of the sandbox
//! backup (capabilities/desktop-sandbox-backup.json) and the `action_*` commands of
//! user-only action steppers (capabilities/desktop-actions.json) and, on macOS and
//! Linux, `server_session_open` (capabilities/desktop-server-session.json) and, on Windows,
//! `sandbox_elevate` (capabilities/desktop-sandbox-elevate.json), the WSL setup's `sandbox_wsl_*` commands (capabilities/desktop-sandbox-wsl-setup.json)
//! and the runtime update's `agent_host_runtime_update*` (capabilities/desktop-runtime-update.json), and on Android the
//! pairing scanner's `pair_scan` and `pair_scan_cancel` (capabilities/phone-pair-scan.json) and the phone tunnel's `phone_*`
//! commands with `phone_tunnel_watch`, `tunnel_send` and `tunnel_end_session` (capabilities/phone-tunnel.json) and the computer picker's
//! `phone_nearby_browse` and `phone_nearby_stop` (capabilities/phone-nearby.json)
//! and `phone_open_*` (capabilities/phone-screens.json) and the shortcuts' `phone_*` (app-shortcuts.json); the Studio it then opens is
//! served by the computer and gets no command at all. The navigation guard keeps
//! everything but the confirmed address out of the window. On macOS and Linux,
//! `server_session_open` shows the brief in a second window whose page no
//! capability names, so it gets no command either (`server_session_brief.rs`).
//! The feedback shortcut's windows get only the `feedback` plugin's
//! commands (capabilities/desktop-feedback-*.json, `feedback_capture.rs`).

#[cfg(desktop)]
mod action_parts;
#[cfg(desktop)]
mod actions;
mod agent_host;
mod agent_host_confirmer;
#[cfg(target_os = "android")]
mod android_plugins;
#[cfg(windows)]
mod app_frames;
mod app_shortcuts;
#[cfg(desktop)]
mod background_start;
mod blobs;
mod command_paths;
mod command_wait_note;
mod connect;
#[cfg(desktop)]
mod deployment_calls;
#[cfg(desktop)]
mod deployment_reads;
// Debug builds only: the Keystore contract check (HAL-13784).
#[cfg(all(target_os = "android", debug_assertions))]
mod device_key_check;
#[cfg(target_os = "android")]
mod device_keys;
mod engine;
mod engine_lock;
mod engine_routes;
mod engine_sse;
#[cfg(desktop)]
mod engine_table;
#[cfg(desktop)]
mod engine_trust;
#[cfg(desktop)]
mod engines;
#[cfg(desktop)]
mod feedback_capture;
mod file_answers;
mod file_arguments;
mod files;
#[cfg(desktop)]
mod focused_apps;
mod frame_colour;
mod git;
#[cfg(desktop)]
mod global_keys;
mod google_setups;
mod host_settings;
mod http_fetch;
mod instruction_trust;
#[cfg(desktop)]
mod keep_awake;
#[cfg(desktop)]
mod last_quit;
mod lite_check;
mod local_network;
#[cfg(desktop)]
mod login_item;
mod native_dialogs;
mod navigation;
#[cfg(desktop)]
mod notification_clicks;
mod open_timings;
#[cfg(desktop)]
mod open_windows;
#[cfg(desktop)]
mod open_windows_track;
#[cfg(target_os = "android")]
mod owner_check;
mod owner_check_page;
#[cfg(desktop)]
mod owner_sign_in;
mod page_calls;
mod page_ends;
mod page_streams;
mod pair_scan;
#[cfg(desktop)]
#[allow(
    dead_code,
    reason = "only Windows' WSL setup calls it until the updater (PR 4) does"
)]
mod parts_download;
mod phone_nearby;
mod phone_screens;
mod phone_tunnel;
mod phone_tunnel_events;
mod plugin_folder;
mod plugin_folder_place;
mod plugin_folder_remove;
mod plugin_git;
mod plugin_source;
mod profile;
mod profile_place;
#[cfg(desktop)]
mod quick_ask;
#[cfg(windows)]
mod raised_start;
mod records;
mod resource_report;
mod run_files;
mod runs;
mod sandbox_backup;
mod sandbox_elevate;
mod sandbox_wsl_setup;
mod saved_messaging;
mod secrets;
mod server_session;
#[cfg(any(target_os = "macos", target_os = "linux"))]
mod server_session_brief;
mod shell_setup;
mod sign_in_window;
#[cfg(desktop)]
mod starts_after_setup;
mod system_region;
#[cfg(desktop)]
mod tray;
#[cfg(desktop)]
mod tray_status;
mod trust;
#[cfg(desktop)]
mod updates;
mod window;
#[cfg(windows)]
mod window_icons;
#[cfg(desktop)]
mod window_place;
mod workspace_data;
mod workspace_key;

use tauri::{Builder, Runtime};

/// Starts the shell. Android calls this through the generated entry point;
/// on desktop, `main` calls it. When Halonic quits with an update ready,
/// the update installs (flow 4.5). On Windows it doesn't start with
/// administrator rights (HAL-16541).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // As early as the shell can, for the first page's timing line (HAL-21487).
    let started = open_timings::ShellStart::at(std::time::Instant::now());
    #[cfg(windows)]
    if raised_start::refused() {
        return;
    }
    // Outside `shell`, so the tests' apps claim neither: one instance, and the global keys.
    #[cfg(desktop)]
    let builder = global_keys::keys(focused_apps::single_instance(Builder::default()));
    #[cfg(mobile)]
    let builder = Builder::default();
    shell(builder)
        .manage(started)
        .build(tauri::generate_context!())
        .expect("the Studio shell could not start")
        .run(shell_setup::run_event);
}

/// The shell's state, plugins and commands, on any runtime, so the tests
/// check the same app that ships.
fn shell<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    let builder = builder
        .manage(navigation::ConfirmedAddress::default())
        .manage(git::GitState::default())
        .manage(secrets::SecretsState::default())
        .manage(halonic_trust_grant::TrustState::default())
        .manage(host_settings::HostSettingsState::default())
        .manage(runs::RunState::default())
        .manage(engine_lock::EngineLockState::default())
        .manage(records::RecordState::default())
        .manage(agent_host::AgentHostState::default())
        .manage(agent_host_confirmer::ConfirmerState::default())
        .manage(engine::EngineState::default())
        .manage(http_fetch::HttpFetchState::from_env())
        .manage(sandbox_backup::BackupState::default())
        .manage(files::FileState::default())
        .manage(plugin_source::PluginSources::default())
        .manage(plugin_git::PluginGitExports::default())
        .manage(phone_tunnel_events::TunnelWatchers::default())
        .manage(server_session::ServerSessionState::default())
        .manage(phone_nearby::NearbyState::default());
    // The window that shows the whole brief before Claude Code starts on
    // the user's server, and its page, served to that window only.
    #[cfg(any(target_os = "macos", target_os = "linux"))]
    let builder = builder
        .manage(server_session_brief::BriefState::default())
        .register_uri_scheme_protocol(server_session_brief::SCHEME, |context, request| {
            server_session_brief::serve(
                context.app_handle(),
                context.webview_label(),
                request.uri().path(),
            )
        });
    #[cfg(windows)]
    let builder = builder
        .manage(sandbox_elevate::ElevateState::default())
        .manage(sandbox_wsl_setup::WslSetupState::default());
    #[cfg(desktop)]
    let builder = action_parts::dialog::register(builder)
        .manage(actions::ActionState::default())
        .manage(deployment_calls::DeploymentState::default())
        .manage(updates::Updates::default())
        .manage(engines::EnginesState::default())
        .manage(tray::TrayShellState::default())
        .manage(open_windows_track::OpenWindowsState::default())
        .manage(notification_clicks::pending_click::PendingClick::default())
        .manage(keep_awake::KeepAwakeState::default())
        // Registered only so the shell can use it from Rust: no capability
        // grants its commands, so no page can call them.
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Notifications for the Inbox and the Messenger (HAL-17448): only
        // the app's own page is granted its commands.
        .plugin(tauri_plugin_notification::init())
        // Each app window's own place (HAL-19204); no capability grants its commands.
        .plugin(window_place::plugin())
        .plugin(feedback_capture::commands())
        .plugin(quick_ask::commands());
    // The phone's own plugins, each used from Rust only (`android_plugins.rs`).
    #[cfg(target_os = "android")]
    let builder = android_plugins::register(builder);
    builder
        // The navigation guard hands outside links to the browser with the
        // opener. Its click script stays off. That script would run in
        // every page, the served Studio too, and make the page call
        // `plugin:opener|open_url`, which only the connect page is granted,
        // and only for the release page (`capabilities/connect-page.json`).
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .plugin(navigation::guard())
        .setup(shell_setup::setup)
        // What the shell ends for a page that reloads or a window that closes (`page_ends.rs`).
        .on_page_load(page_ends::page_load)
        .on_window_event(page_ends::window_event)
        .invoke_handler(tauri::generate_handler![
            connect::connect,
            git::git,
            secrets::secret_get,
            secrets::secret_has,
            secrets::secret_set,
            secrets::secret_delete,
            secrets::secret_allowed_origins,
            secrets::secret_allow_origin,
            secrets::token_get,
            secrets::token_set,
            secrets::token_delete,
            trust::pick_folder,
            trust::documents_folder,
            system_region::system_region,
            trust::pick_parent_folder,
            trust::create_workspace_folder,
            trust::probe_workspace_folder,
            trust::open_workspace_folder,
            trust::trust_get,
            trust::trust_list,
            trust::trust_folders_found,
            trust::trust_grant,
            trust::trust_revoke,
            instruction_trust::instruction_trust_get,
            instruction_trust::instruction_trust_save,
            instruction_trust::instruction_trust_remove,
            trust::reopen_folder,
            trust::forget_folder,
            command_paths::command_paths,
            host_settings::host_settings_read,
            host_settings::host_settings_set,
            host_settings::host_settings_remove,
            runs::run_append,
            runs::run_events,
            runs::run_snapshot,
            runs::run_logs,
            run_files::run_file_save,
            engine_lock::engine_lock_hold,
            engine_lock::engine_lock_release,
            agent_host::agent_host_request,
            agent_host::agent_host_stream,
            agent_host::agent_host_stream_end,
            agent_host::choice_save::agent_host_sandbox_choice_save,
            agent_host::choice_native::agent_host_sandbox_choice_native,
            agent_host::workspace_location::agent_host_workspace_location,
            agent_host::paperclip_key::agent_host_paperclip_restore,
            agent_host::paperclip_key::agent_host_paperclip_key_kept,
            agent_host::updates::agent_host_security_updates,
            agent_host::runtime::agent_host_runtime_update,
            agent_host::runtime::agent_host_runtime_update_retry,
            agent_host::progress::engine_ready,
            agent_host::progress::start_status,
            engine::engine_request,
            engine::engine_request_end,
            engine::engine_stream,
            engine::chat_stream::engine_chat_stream,
            engine::engine_stream_end,
            #[cfg(desktop)]
            engines::engine_open,
            http_fetch::http_fetch,
            http_fetch::http_fetch_abort,
            files::fs_list,
            files::fs_read,
            files::fs_write,
            files::fs_remove,
            files::fs_watch,
            files::fs_unwatch,
            files::folder_entries,
            files::folder_read,
            files::folder_location,
            plugin_folder::plugin_folder_entries,
            plugin_folder::plugin_folder_read,
            plugin_folder::plugin_folder_location,
            plugin_folder::plugin_folder_reveal,
            plugin_folder_place::plugin_folder_place,
            plugin_folder_remove::plugin_folder_remove,
            plugin_source::plugin_source_pick,
            plugin_source::plugin_source_entries,
            plugin_source::plugin_source_read,
            plugin_git::plugin_git_export,
            plugin_git::plugin_git_export_end,
            sandbox_backup::wsl_removal_offered,
            sandbox_backup::wsl_backup_choose,
            sandbox_backup::wsl_backup_reveal,
            sandbox_elevate::sandbox_elevate,
            sandbox_wsl_setup::sandbox_wsl_setup_offered,
            sandbox_wsl_setup::sandbox_wsl_setup,
            blobs::blob_put,
            blobs::blob_get,
            records::record_append,
            records::record_read,
            records::record_replace,
            google_setups::google_setup_read,
            workspace_key::workspace_key,
            resource_report::resource_report,
            lite_check::lite_check,
            pair_scan::pair_scan,
            pair_scan::pair_scan_cancel,
            phone_tunnel::phone_pair_start,
            phone_tunnel::phone_pair_wait,
            phone_tunnel::phone_pair_cancel,
            phone_tunnel::phone_pair_check_codes,
            phone_tunnel::phone_computers,
            phone_tunnel::phone_forget,
            phone_tunnel::phone_connect,
            phone_tunnel::phone_disconnect,
            phone_tunnel::phone_tunnel_watch,
            phone_tunnel::tunnel_send,
            phone_tunnel::tunnel_end_session,
            saved_messaging::phone_saved_read,
            saved_messaging::phone_saved_write,
            saved_messaging::phone_saved_clear,
            phone_nearby::phone_nearby_browse,
            phone_nearby::phone_nearby_stop,
            phone_screens::phone_open_settings,
            phone_screens::phone_open_tailscale,
            app_shortcuts::phone_open_target,
            app_shortcuts::phone_last_chat,
            app_shortcuts::phone_can_pin,
            app_shortcuts::phone_pin,
            owner_check_page::owner_check_available,
            #[cfg(desktop)]
            actions::action_send,
            #[cfg(desktop)]
            actions::action_sign_in,
            #[cfg(desktop)]
            actions::action_sign_in_cancel,
            #[cfg(desktop)]
            actions::paperclip::action_paperclip_sign_in,
            #[cfg(desktop)]
            actions::action_sign_out,
            #[cfg(desktop)]
            actions::action_account,
            #[cfg(desktop)]
            actions::action_open_guided,
            #[cfg(desktop)]
            actions::action_open_page,
            #[cfg(desktop)]
            actions::records::action_record_append,
            #[cfg(desktop)]
            actions::records::action_record_read,
            #[cfg(desktop)]
            updates::update_status,
            #[cfg(desktop)]
            updates::update_watch,
            #[cfg(desktop)]
            updates::update_check,
            #[cfg(desktop)]
            updates::update_download,
            #[cfg(desktop)]
            updates::update_cancel,
            #[cfg(desktop)]
            updates::update_restart,
            #[cfg(desktop)]
            updates::update_set_automatic,
            #[cfg(desktop)]
            updates::track::update_set_track,
            server_session::server_session_open,
            #[cfg(desktop)]
            login_item::login_item_get,
            #[cfg(desktop)]
            login_item::login_item_set,
            #[cfg(desktop)]
            keep_awake::keep_awake_set,
            #[cfg(desktop)]
            owner_sign_in::owner_login,
            #[cfg(desktop)]
            owner_sign_in::owner_logout,
            #[cfg(desktop)]
            owner_sign_in::owner_status,
            #[cfg(desktop)]
            deployment_calls::deployment_request,
            #[cfg(desktop)]
            deployment_calls::deployment_stream,
            #[cfg(desktop)]
            deployment_calls::deployment_stream_end,
            #[cfg(desktop)]
            focused_apps::show_main_window,
            #[cfg(desktop)]
            open_windows_track::window_content_get,
            #[cfg(desktop)]
            open_windows_track::window_content_set,
            #[cfg(desktop)]
            notification_clicks::pending_click::take_pending_notification_click,
            #[cfg(desktop)]
            focused_apps::app_windows::open_app_window,
            #[cfg(desktop)]
            focused_apps::app_windows::open_in_main_window,
            #[cfg(desktop)]
            focused_apps::app_windows::take_window_request,
            frame_colour::set_frame_colour,
            command_wait_note::command_wait_note,
            sign_in_window::open_sign_in,
        ])
}

#[cfg(test)]
mod served_page_tests;
