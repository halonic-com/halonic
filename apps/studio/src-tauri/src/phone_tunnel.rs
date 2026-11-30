//! The phone tunnel's commands (tunnel D6, HAL-15157; D7a, HAL-15177): the
//! phone's own page pairs with a computer, lists, forgets, connects to and
//! disconnects from paired computers, and sends its gateway messages into a
//! computer's session, through these, and the `halonic-phone-tunnel` crate
//! does the work. Android only (`capabilities/phone-tunnel.json`, a
//! local capability), so the Studio a computer serves gets none of them.
//!
//! The keys stay in Rust: every answer is one of the crate's typed answers,
//! with the check code, computer names, ids, endpoints, times and states,
//! never a private key, a session key, the pairing code or its psk. The
//! page hands over gateway message text and gets it back; the shell seals
//! and opens it. The statuses, sessions and host messages go to the page on
//! the channel `phone_tunnel_watch` takes, only while the window is on the
//! app's own page (`phone_tunnel_events`).
//!
//! `tunnel_send` asks the owner check (`owner_check`, HAL-15194) before it
//! seals an answer to an approval, and sends nothing without a pass, so a
//! page that skipped its own check still can't answer (board decision 4b).
//! It awaits the prompt on Tauri's async runtime, whose tokio timer the
//! check's time limit needs.
//!
//! The commands that wait run on async threads, never Android's main
//! thread, since the key store waits for the Android Keystore. Other
//! platforms have no tunnel: their commands answer `keys-unavailable`, and
//! no capability grants them there.

use halonic_phone_tunnel::{
    ComputersAnswer, ConnectOutcome, ForgetOutcome, PageStatus, PairingOutcome, PairingStart,
    PairingStep, Problem, SendAnswer, SendRefusal,
};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, Runtime, Webview};

use crate::phone_tunnel_events::{self, TunnelEvent};

/// The answer when this build has no tunnel.
const NO_TUNNEL: Problem = Problem::KeysUnavailable;

/// Starts a pairing, ending any other, and answers at the check code. A
/// start for a computer the picker found names it by its id, and gets its
/// endpoint here from the nearby list (HAL-16824).
#[tauri::command]
pub async fn phone_pair_start<R: Runtime>(app: AppHandle<R>, start: PairingStart) -> PairingStep {
    let start = start.find_nearby(|id| crate::phone_nearby::endpoint(&app, id));
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            return tunnel.pair_start(start).await;
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, start);
    PairingStep::Stopped(NO_TUNNEL)
}

/// Waits for the computer's Allow on the pairing at its check code.
#[tauri::command]
pub async fn phone_pair_wait<R: Runtime>(app: AppHandle<R>) -> PairingOutcome {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            return tunnel.pair_wait().await;
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = app;
    PairingOutcome::Stopped(NO_TUNNEL)
}

/// The person's answer at the check code: whether the computer shows the
/// same code. Until it says the same, the phone pins and lists nothing.
#[tauri::command]
pub fn phone_pair_check_codes<R: Runtime>(app: AppHandle<R>, same: bool) {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            tunnel.pair_check_codes(same);
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, same);
}

/// Ends the pairing in progress: the person left the check code screen.
#[tauri::command]
pub fn phone_pair_cancel<R: Runtime>(app: AppHandle<R>) {
    end_pairing(&app);
}

/// The paired computers, Removed ones included.
#[tauri::command]
pub async fn phone_computers<R: Runtime>(app: AppHandle<R>) -> ComputersAnswer {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            return tunnel.computers().await;
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = app;
    ComputersAnswer::Stopped(NO_TUNNEL)
}

/// Forgets a computer: its connection, its key, its details, what the
/// phone saved of its Inbox and Messenger, and its last chat. Without a tunnel the page's own
/// `SavedMessaging.forget()` still deletes the saved file, through
/// `phone_saved_clear`.
#[tauri::command]
pub async fn phone_forget<R: Runtime>(app: AppHandle<R>, computer: String) -> ForgetOutcome {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            let outcome = tunnel.forget(&computer).await;
            after_forget(&android::ShellKept(&app), &computer, &outcome);
            return outcome;
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, computer);
    ForgetOutcome::Stopped(NO_TUNNEL)
}

/// Connects to a paired computer, or makes one that waits to reconnect
/// try at once. The status follows on the page's channel.
#[tauri::command]
pub async fn phone_connect<R: Runtime>(app: AppHandle<R>, computer: String) -> ConnectOutcome {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            return tunnel.connect(&computer).await;
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, computer);
    ConnectOutcome::Stopped(NO_TUNNEL)
}

/// Ends the connection to a computer, which stays paired.
#[tauri::command]
pub fn phone_disconnect<R: Runtime>(app: AppHandle<R>, computer: String) {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(&app) {
            tunnel.disconnect(&computer);
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, computer);
}

/// Seals one gateway message into the computer's session of `generation`
/// and sends it, or says why not: `not-open` (no such session is open, or
/// the window isn't on the app's own page), `too-large`, `not-allowed` or,
/// for an answer to an approval whose owner check didn't pass,
/// `not-confirmed`. Nothing is queued or tried again, and a refusal keeps
/// the session open.
#[tauri::command]
pub async fn tunnel_send<R: Runtime>(
    webview: Webview<R>,
    computer: String,
    generation: u64,
    text: String,
) -> SendAnswer {
    // Only the app's own page may call this (the capability), and it can't
    // send while the window is anywhere else either (H1 on HAL-15181).
    if !phone_tunnel_events::on_app_page(&webview) {
        return SendAnswer::from(Err(SendRefusal::NotOpen));
    }
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(webview.app_handle()) {
            return tunnel.send(&computer, generation, &text).await.into();
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (computer, generation, text);
    SendAnswer::from(Err(SendRefusal::NotOpen))
}

/// Ends the computer's session of `generation`, which the page refused a
/// host message on. The computer stays connected, and the phone reconnects
/// after its backoff. Does nothing for any other generation, or while the
/// window isn't on the app's own page.
#[tauri::command]
pub fn tunnel_end_session<R: Runtime>(webview: Webview<R>, computer: String, generation: u64) {
    // The same page check as `tunnel_send` (H1 on HAL-15181).
    if !phone_tunnel_events::on_app_page(&webview) {
        return;
    }
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(webview.app_handle()) {
            tunnel.end_session(&computer, generation);
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (computer, generation);
}

/// Sends each computer's current status and open session, then every
/// change and every host message, on `on_event`, until the page leaves the
/// app's own page, reloads or closes. Answers false, and sends nothing, unless the window is on the
/// app's own page.
#[tauri::command]
pub fn phone_tunnel_watch<R: Runtime>(webview: Webview<R>, on_event: Channel<TunnelEvent>) -> bool {
    let current = current_statuses(webview.app_handle());
    phone_tunnel_events::watch(&webview, on_event, current)
}

/// Ends what a page had going when it starts loading another page or
/// closes: its pairing, which it can no longer show, and its channels.
/// Connections keep running; a page that watches again gets their status.
pub fn end_page<R: Runtime>(app: &AppHandle<R>, label: &str) {
    end_pairing(app);
    phone_tunnel_events::end_page_watch(app, label);
}

fn end_pairing<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(app) {
            tunnel.pair_cancel();
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = app;
}

/// What the phone keeps of a computer outside the tunnel: what it saved of
/// its Inbox and Messenger, and the last-chat shortcut when its chat is on
/// that computer. Neither may outlive the computer (Julian, #6357).
#[cfg_attr(not(any(target_os = "android", test)), expect(dead_code))]
pub(crate) trait KeptOfComputer {
    /// Deletes what the phone saved of `computer`'s Inbox and Messenger.
    fn clear_saved(&self, computer: &str);
    /// Removes the last-chat shortcut if its chat is on `computer`.
    fn forget_last_chat(&self, computer: &str);
}

/// After Forget: a forgotten computer's saved text and last chat go, in
/// the shell, so they go even when the page isn't there to ask.
#[cfg_attr(not(any(target_os = "android", test)), expect(dead_code))]
pub(crate) fn after_forget(kept: &impl KeptOfComputer, computer: &str, outcome: &ForgetOutcome) {
    if matches!(outcome, ForgetOutcome::Forgotten) {
        kept.clear_saved(computer);
        kept.forget_last_chat(computer);
    }
}

/// After a status: Removed deletes what the phone kept of the computer, as
/// Forget does.
#[cfg_attr(not(any(target_os = "android", test)), expect(dead_code))]
pub(crate) fn after_status(kept: &impl KeptOfComputer, computer: &str, status: &PageStatus) {
    if matches!(status, PageStatus::Removed) {
        kept.clear_saved(computer);
        kept.forget_last_chat(computer);
    }
}

/// Each computer's latest status, then each open session, as events.
fn current_statuses<R: Runtime>(app: &AppHandle<R>) -> Vec<TunnelEvent> {
    #[cfg(target_os = "android")]
    {
        if let Some(tunnel) = android::tunnel(app) {
            let statuses =
                tunnel
                    .statuses()
                    .into_iter()
                    .map(|(computer, status)| TunnelEvent::Status {
                        computer: computer.as_str().to_owned(),
                        status,
                    });
            let sessions = tunnel.sessions().into_iter().map(|(computer, generation)| {
                TunnelEvent::SessionOpened {
                    computer: computer.as_str().to_owned(),
                    generation,
                }
            });
            return statuses.chain(sessions).collect();
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = app;
    Vec::new()
}

#[cfg(target_os = "android")]
mod android {
    use std::sync::Arc;

    use halonic_device_keys::{ComputerId, PairedComputers};
    use halonic_owner_check::Decision;
    use halonic_phone_tunnel::{
        AwayAnswer, LocalNetwork, LocalNetworkAnswer, Options, OwnerAnswer, PageStatus,
        PhoneAnswer, PhoneTunnel, TunnelHost, confirm_with, phone_name, times_away_with,
    };
    use halonic_tunnel::{Dialer, PhoneDetails, Platform};
    use serde::Deserialize;
    use tauri::plugin::{PluginHandle, TauriPlugin};
    use tauri::{AppHandle, Manager, Runtime, State};

    use crate::device_keys::{DeviceKeys, key_store};
    use crate::local_network::Answer;
    use crate::owner_check::AndroidOwnerCheck;
    use crate::phone_tunnel_events::{TunnelEvent, tell};

    /// The folder in the app's data that holds the paired computers'
    /// details, next to their sealed keys.
    const COMPUTERS_FOLDER: &str = "paired-computers";

    pub type Tunnel<R> = PhoneTunnel<DeviceKeys<R>>;

    pub fn tunnel<R: Runtime>(app: &AppHandle<R>) -> Option<State<'_, Tunnel<R>>> {
        app.try_state::<Tunnel<R>>()
    }

    /// Loads the Kotlin side of the phone's name and keeps the tunnel as
    /// the shell's state. Registered after the device key store, whose
    /// Keystore it uses.
    pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
        tauri::plugin::Builder::new("phone-tunnel")
            .setup(|app, api| {
                let names = api.register_android_plugin("com.halonic.studio", "PhoneNamePlugin")?;
                let keys = key_store(app).ok_or("the device key store isn't set up")?;
                let data = app.path().app_data_dir()?;
                let computers = PairedComputers::new(data.join(COMPUTERS_FOLDER), keys);
                let host = ShellHost {
                    app: app.clone(),
                    names,
                };
                // TLS endpoints (`wss:`, Tailscale) need a rustls config with
                // the platform verifier, which comes with its own task; until
                // then they can't be reached, and `tcp:` ones on the Wi-Fi can.
                let dialer = Dialer::without_tls();
                app.manage::<Tunnel<R>>(PhoneTunnel::new(
                    computers,
                    dialer,
                    Arc::new(host),
                    Options::DEFAULT,
                ));
                Ok(())
            })
            .build()
    }

    /// The Kotlin side's answer to `phoneName`.
    #[derive(Deserialize)]
    struct Named {
        name: String,
    }

    /// The shell, as the tunnel service sees it.
    struct ShellHost<R: Runtime> {
        app: AppHandle<R>,
        names: PluginHandle<R>,
    }

    impl<R: Runtime> TunnelHost for ShellHost<R> {
        fn allow_local_network(&self) -> LocalNetworkAnswer<'_> {
            Box::pin(async move {
                match crate::local_network::allowed(&self.app).await {
                    Answer::Allowed => LocalNetwork::Allowed,
                    Answer::TurnedDown { ask_again } => LocalNetwork::TurnedDown { ask_again },
                }
            })
        }

        fn phone(&self) -> PhoneAnswer<'_> {
            Box::pin(async move {
                let asked = self
                    .names
                    .run_mobile_plugin_async::<Named>("phoneName", ())
                    .await;
                let name = asked.map(|named| named.name).unwrap_or_default();
                PhoneDetails {
                    name: phone_name(&name, "Android phone"),
                    platform: Platform::Android,
                }
            })
        }

        fn confirm_owner(&self, decision: Decision) -> OwnerAnswer<'_> {
            Box::pin(async move {
                // No check kept (its setup failed) reads as unavailable:
                // the answer isn't sent (Julian's condition 2, HAL-15212).
                let check = self.app.try_state::<AndroidOwnerCheck<R>>();
                confirm_with(check.as_deref(), decision).await
            })
        }

        fn times_away(&self) -> AwayAnswer<'_> {
            Box::pin(async move {
                let check = self.app.try_state::<AndroidOwnerCheck<R>>();
                times_away_with(check.as_deref()).await
            })
        }

        fn status_changed(&self, computer: &ComputerId, status: &PageStatus) {
            super::after_status(&ShellKept(&self.app), computer.as_str(), status);
            let event = TunnelEvent::Status {
                computer: computer.as_str().to_owned(),
                status: *status,
            };
            tell(&self.app, &event);
        }

        fn session_opened(&self, computer: &ComputerId, generation: u64) {
            let event = TunnelEvent::SessionOpened {
                computer: computer.as_str().to_owned(),
                generation,
            };
            tell(&self.app, &event);
        }

        fn message(&self, computer: &ComputerId, generation: u64, text: &str) {
            let event = TunnelEvent::Message {
                computer: computer.as_str().to_owned(),
                generation,
                text: text.to_owned(),
            };
            tell(&self.app, &event);
        }

        fn log(&self, line: &str) {
            halonic_shell_log::record("phone-tunnel", line);
        }
    }
    /// The shell's own stores of what the phone keeps of a computer.
    pub struct ShellKept<'a, R: Runtime>(pub &'a AppHandle<R>);

    impl<R: Runtime> super::KeptOfComputer for ShellKept<'_, R> {
        fn clear_saved(&self, computer: &str) {
            if let Ok(id) = ComputerId::parse(computer) {
                crate::saved_messaging::clear(self.0, &id);
            }
        }

        fn forget_last_chat(&self, computer: &str) {
            crate::app_shortcuts::forget_computer(self.0, computer);
        }
    }
}

#[cfg(target_os = "android")]
pub use android::plugin;

#[cfg(test)]
#[path = "phone_tunnel_tests.rs"]
mod tests;
