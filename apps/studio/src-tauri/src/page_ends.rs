//! What the shell ends for a page. A page that reloads or closes can't end
//! its agent host streams and file watches itself, so the shell ends them.
//! A page that loads starts the timer of Studio's start, and the first
//! page's load is timed from the shell's start (HAL-21487); a window that
//! closes also lets go of its engine lock, and Studio's hides to the tray
//! instead of closing.

use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{Manager, Runtime, Webview, Window, WindowEvent};

use crate::{
    agent_host, engine, engine_lock, files, http_fetch, open_timings, pair_scan, phone_nearby,
    phone_tunnel,
};

/// A page in `webview` started loading: what its last page started ends.
pub fn page_load<R: Runtime>(webview: &Webview<R>, payload: &PageLoadPayload<'_>) {
    open_timings::page_load(webview, payload.event());
    if payload.event() != PageLoadEvent::Started {
        return;
    }
    agent_host::page_loaded(webview.app_handle(), webview.label());
    agent_host::end_page_streams(webview.app_handle(), webview.label());
    engine::end_page(webview.app_handle(), webview.label());
    #[cfg(desktop)]
    crate::deployment_calls::end_page(webview.app_handle(), webview.label());
    http_fetch::end_page_calls(webview.app_handle(), webview.label());
    #[cfg(desktop)]
    crate::actions::end_page(webview.app_handle(), webview.label());
    files::end_page_watches(webview.app_handle(), webview.label());
    pair_scan::end_page_scan(webview.app_handle());
    phone_tunnel::end_page(webview.app_handle(), webview.label());
    phone_nearby::end_page(webview.app_handle());
    #[cfg(desktop)]
    crate::updates::end_page_watches(webview.app_handle(), webview.label());
}

/// `window` asked to close, or closed: what its page started ends.
pub fn window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    // DIAGNOSTIC (HAL-22776, not for merge): every close and destroy, and how long each hook takes.
    if matches!(event, WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed) {
        halonic_shell_log::record("diag", format!("window \"{}\": {event:?}", window.label()));
    }
    #[cfg(desktop)]
    if let WindowEvent::CloseRequested { api, .. } = event {
        timed(window, "tray::close_requested", || crate::tray::close_requested(window, api));
    }
    // After the tray's close, so a window it hid counts as closed.
    #[cfg(desktop)]
    timed(window, "open_windows_track", || crate::open_windows_track::window_event(window, event));
    if !matches!(event, WindowEvent::Destroyed) {
        return;
    }
    let app = window.app_handle();
    let label = window.label();
    timed(window, "engine_lock", || app.state::<engine_lock::EngineLockState>().release_window(label));
    timed(window, "agent_host", || agent_host::end_page_streams(app, label));
    timed(window, "engine", || engine::end_page(app, label));
    #[cfg(desktop)]
    timed(window, "deployment_calls", || crate::deployment_calls::end_page(app, label));
    #[cfg(desktop)]
    timed(window, "engines", || crate::engines::window_closed(app, label));
    timed(window, "http_fetch", || http_fetch::end_page_calls(app, label));
    #[cfg(desktop)]
    timed(window, "actions", || crate::actions::end_page(app, label));
    timed(window, "files", || files::end_page_watches(app, label));
    timed(window, "pair_scan", || pair_scan::end_page_scan(app));
    timed(window, "phone_tunnel", || phone_tunnel::end_page(app, label));
    timed(window, "phone_nearby", || phone_nearby::end_page(app));
    #[cfg(desktop)]
    timed(window, "updates", || crate::updates::end_page_watches(app, label));
    halonic_shell_log::record("diag", format!("window \"{label}\": every page end ran"));
}

/// DIAGNOSTIC (HAL-22776): logs `name` before it runs, and how long it took.
fn timed<R: Runtime>(window: &Window<R>, name: &str, hook: impl FnOnce()) {
    halonic_shell_log::record("diag", format!("window \"{}\": {name} starts", window.label()));
    let started = std::time::Instant::now();
    hook();
    let took = started.elapsed().as_millis();
    halonic_shell_log::record("diag", format!("window \"{}\": {name} took {took} ms", window.label()));
}

/// DIAGNOSTIC (HAL-22776): asks the main thread for an answer every 2 s and
/// logs when it hasn't answered for 5 s, and again when it does.
pub fn watch_main_thread<R: Runtime>(app: &tauri::AppHandle<R>) {
    let app = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let (sent, answered) = std::sync::mpsc::channel();
            let asked = std::time::Instant::now();
            if app.run_on_main_thread(move || { let _ = sent.send(()); }).is_err() {
                return;
            }
            let mut told = false;
            while answered.recv_timeout(std::time::Duration::from_secs(5)).is_err() {
                told = true;
                let waited = asked.elapsed().as_secs();
                halonic_shell_log::record("diag", format!("main thread: no answer for {waited} s"));
            }
            if told {
                let waited = asked.elapsed().as_millis();
                halonic_shell_log::record("diag", format!("main thread: answered after {waited} ms"));
            }
        }
    });
}
