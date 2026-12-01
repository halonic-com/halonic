//! The state every shell has, on any runtime. State only some platforms
//! have stays in `shell` (`lib.rs`) beside its `cfg`.

use tauri::{Builder, Runtime};

use crate::{
    agent_host, agent_host_confirmer, engine, engine_lock, files, git, host_settings, http_fetch,
    navigation, phone_nearby, phone_tunnel_events, plugin_git, plugin_source, records, runs,
    sandbox_backup, secrets, server_session,
};

/// Gives `builder` the state of the commands every shell registers.
pub fn manage<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder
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
        .manage(phone_nearby::NearbyState::default())
}
