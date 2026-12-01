//! Requirement `studio.src-tauri.focused-apps`.

use super::*;

#[test]
fn requested_reads_the_app_after_its_argument() {
    assert_eq!(
        requested(&["Halonic.exe", "--app", "inbox"]),
        Some(FocusedApp::Inbox)
    );
    assert_eq!(
        requested(&["Halonic.exe", "--app=messenger"]),
        Some(FocusedApp::Messenger)
    );
}

/// `studio.src-tauri.quick-ask-window`: `--app ask` opens the box,
/// which the installer gives no shortcut of its own.
#[test]
fn requested_reads_quick_ask_which_has_no_start_menu_shortcut() {
    assert_eq!(
        requested(&["halonic-studio", "--app", "ask"]),
        Some(FocusedApp::Ask)
    );
    assert_eq!(
        requested(&["halonic-studio", "--app=ask"]),
        Some(FocusedApp::Ask)
    );
    assert_eq!(requested(&["halonic-studio", "--app=Ask"]), None);
    assert!(!FocusedApp::ALL.contains(&FocusedApp::Ask));
    assert!(FocusedApp::Ask.icon().is_none());
    assert!(FocusedApp::Ask.ico().is_none());
}

#[test]
fn requested_is_studio_without_a_known_app() {
    assert_eq!(requested(&["Halonic.exe"]), None);
    assert_eq!(requested(&["Halonic.exe", "--app"]), None);
    assert_eq!(requested(&["Halonic.exe", "--app", "settings"]), None);
    assert_eq!(requested(&["Halonic.exe", "--app=Inbox"]), None);
    assert_eq!(requested(&["Halonic.exe", "inbox"]), None);
}

/// `studio.src-tauri.focused-apps`: `--app` names every rail entry, as
/// Studio's "Open in new window" opens them and the open windows reopen.
#[test]
fn requested_reads_every_rail_entry() {
    for (name, app) in [
        ("home", FocusedApp::Home),
        ("code", FocusedApp::Code),
        ("library", FocusedApp::Library),
        ("messenger", FocusedApp::Messenger),
        ("inbox", FocusedApp::Inbox),
        ("runs", FocusedApp::Runs),
        ("changes", FocusedApp::Changes),
    ] {
        assert_eq!(requested(&["Halonic.exe", "--app", name]), Some(app));
        assert_eq!(FocusedApp::window_named(name), Some(app));
    }
    assert_eq!(FocusedApp::window_named("ask"), None);
    assert_eq!(
        window_labels(),
        [
            "main",
            "inbox",
            "messenger",
            "home",
            "code",
            "library",
            "runs",
            "changes"
        ]
    );
}

/// `studio.src-tauri.focused-apps`: a rail entry's window has no
/// shortcut, so no icon or taskbar ID of its own: it keeps Studio's.
#[test]
fn only_the_inbox_and_the_messenger_have_their_own_entry() {
    for app in FocusedApp::WINDOWS {
        let own = FocusedApp::ALL.contains(&app);
        assert_eq!(app.has_own_entry(), own, "{}", app.name());
        assert_eq!(app.icon().is_some(), own, "{}", app.name());
        assert_eq!(app.ico().is_some(), own, "{}", app.name());
    }
    assert_eq!(FocusedApp::Runs.title(), "Halonic Runs");
}

#[test]
fn each_app_is_titled_as_its_shortcut() {
    assert_eq!(FocusedApp::Inbox.title(), "Halonic Inbox");
    assert_eq!(FocusedApp::Messenger.title(), "Halonic Messenger");
}

#[test]
fn each_app_has_its_own_64_by_64_icon() {
    for app in FocusedApp::ALL {
        let bytes = app
            .icon_bytes()
            .expect("an app with a shortcut has an icon");
        assert_eq!(bytes.len(), 64 * 64 * 4, "{}", app.name());
        let icon = app.icon().expect("its icon");
        assert_eq!((icon.width(), icon.height()), (64, 64));
    }
    assert_ne!(
        FocusedApp::Inbox.icon_bytes(),
        FocusedApp::Messenger.icon_bytes()
    );
}

/// HAL-19716: a window's icons come from its app's .ico, at each size
/// Windows asks for at 100 to 200% display scaling (small 16 to 32 px,
/// large 32 to 64 px), so the taskbar never takes Halonic's exe icon.
#[test]
fn each_app_has_an_ico_image_for_every_window_icon_size() {
    for app in FocusedApp::ALL {
        let ico = app.ico().expect("an app with a shortcut has an .ico");
        for pixels in [16, 20, 24, 30, 32, 36, 40, 48, 64] {
            let image = halonic_window_app_id::image_for(ico, pixels)
                .unwrap_or_else(|| panic!("{}'s .ico at {pixels} px", app.name()));
            assert_eq!(&image[..4], b"\x89PNG", "{} at {pixels} px", app.name());
        }
    }
    assert_ne!(FocusedApp::Inbox.ico(), FocusedApp::Messenger.ico());
}

/// `studio.src-tauri.app-frames`: each frame carries the shell's
/// identifier, the name and title of its app, and so its taskbar ID.
#[test]
fn each_frame_matches_its_focused_app() {
    use halonic_app_frame::FrameApp;
    let config: serde_json::Value =
        serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri.conf.json");
    assert_eq!(config["identifier"], halonic_app_frame::IDENTIFIER);
    for (app, frame) in [
        (FocusedApp::Inbox, FrameApp::Inbox),
        (FocusedApp::Messenger, FrameApp::Messenger),
    ] {
        assert_eq!(frame.name(), app.name());
        assert_eq!(frame.title(), app.title());
        assert_eq!(
            frame.app_user_model_id(),
            app.app_user_model_id(halonic_app_frame::IDENTIFIER)
        );
        assert_eq!(Some(frame.ico()), app.ico());
    }
}

#[test]
fn app_user_model_id_adds_the_name_to_the_identifier() {
    assert_eq!(
        FocusedApp::Messenger.app_user_model_id("com.halonic.studio"),
        "com.halonic.studio.messenger"
    );
}

#[test]
fn show_opens_each_window_once() {
    let app = crate::shell(tauri::test::mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    show(app.handle(), Some(FocusedApp::Inbox)).expect("the Inbox opens");
    show(app.handle(), Some(FocusedApp::Inbox)).expect("the Inbox comes forward");
    show(app.handle(), None).expect("Studio opens");
    let mut labels: Vec<String> = app.webview_windows().into_keys().collect();
    labels.sort();
    assert_eq!(labels, ["inbox", "main"]);
}

#[test]
fn show_main_window_opens_studio_beside_a_focused_app() {
    let app = crate::shell(tauri::test::mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    show(app.handle(), Some(FocusedApp::Messenger)).expect("the Messenger opens");
    tauri::async_runtime::block_on(show_main_window(app.handle().clone())).expect("Studio opens");
    tauri::async_runtime::block_on(show_main_window(app.handle().clone()))
        .expect("Studio comes forward");
    let mut labels: Vec<String> = app.webview_windows().into_keys().collect();
    labels.sort();
    assert_eq!(labels, ["main", "messenger"]);
}

#[test]
fn show_main_window_is_granted_to_the_focused_apps_only_and_never_served() {
    let capability: serde_json::Value = serde_json::from_str(include_str!(
        "../capabilities/desktop-show-main-window.json"
    ))
    .expect("the capability");
    assert_eq!(capability["local"], true);
    assert_eq!(
        capability["windows"],
        serde_json::json!([
            "inbox",
            "messenger",
            "home",
            "code",
            "library",
            "runs",
            "changes"
        ])
    );
    assert!(capability.get("remote").is_none());
    assert_eq!(
        capability["permissions"],
        serde_json::json!(["allow-show-main-window"])
    );
}
