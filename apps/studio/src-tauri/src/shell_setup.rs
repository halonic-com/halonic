//! What the shell starts once its app is built, before a page calls it: the
//! shell's log, the first windows, the sweep of an earlier run's server
//! sessions, the agent host, updates, notification clicks and the tray; and
//! what it ends when it quits.

use tauri::{App, AppHandle, Manager, RunEvent, Runtime};

/// The shell's `setup` hook (`shell` in `lib.rs`).
///
/// # Errors
///
/// When the first window can't be opened.
pub fn setup<R: Runtime>(app: &mut App<R>) -> Result<(), Box<dyn std::error::Error>> {
    crate::profile::start_shell_log(app.handle());
    crate::page_ends::watch_main_thread(app.handle());
    // Before any window opens, so the list is kept from the first.
    #[cfg(desktop)]
    crate::open_windows_track::start(app.handle());
    // Studio's window, the focused app's that `--app` names, or none.
    #[cfg(desktop)]
    let background =
        crate::background_start::open_window(app.handle(), &std::env::args().collect::<Vec<_>>())?;
    #[cfg(mobile)]
    crate::window::open(app.handle())?;
    crate::server_session::sweep_at_start(app.handle());
    // An ordinary start begins the agent host now, not when the page asks
    // (HAL-21485). A start at login starts it with its engines, and one that
    // exits for want of a tray must leave no host behind.
    #[cfg(desktop)]
    if !background {
        crate::agent_host::start_host_at_launch(app.handle());
    }
    #[cfg(desktop)]
    crate::updates::start(app.handle());
    #[cfg(desktop)]
    crate::notification_clicks::listen(app.handle());
    #[cfg(desktop)]
    crate::background_start::after_tray(app.handle(), background, crate::tray::start(app.handle()));
    // Last: second starts that came while setting up, such as a frame
    // reopened above handing over its window, run once setup has returned.
    #[cfg(desktop)]
    crate::starts_after_setup::setup_finished(app.handle());
    Ok(())
}

/// The shell's app events (`run` in `lib.rs`): the tray's, and at quit the
/// engines, their locks and an update that is ready.
pub fn run_event<R: Runtime>(app: &AppHandle<R>, event: RunEvent) {
    #[cfg(desktop)]
    crate::tray::run_event(app, &event);
    if matches!(event, RunEvent::Exit) {
        // Each engine releases its own `engine.lock` as it stops.
        #[cfg(desktop)]
        crate::engines::stop_all(app);
        app.state::<crate::engine_lock::EngineLockState>()
            .release_all();
        #[cfg(desktop)]
        crate::updates::install_at_quit(app);
    }
}
