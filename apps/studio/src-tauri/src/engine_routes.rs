//! The engine's routes a page may call through the shell (design note D3 of
//! HAL-14206), by name, never by URL or path. The table and the checks on
//! each param are app rules, in `halonic-app-rules` (HAL-21602), so a second
//! renderer can use the same ones; the shell calls them from here.

pub use halonic_app_rules::{EngineRoute, engine_path, find_engine_route};

#[cfg(test)]
pub(crate) use halonic_app_rules::ENGINE_ROUTES as ROUTES;
