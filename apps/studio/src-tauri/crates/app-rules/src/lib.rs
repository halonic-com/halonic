//! The app's rules, without Tauri, a window or any I/O (HAL-21568, row 5b of
//! the plan on HAL-21548): what the shell asks before it trusts a folder or
//! an agent's instructions, how it shows a path in that question, which
//! names a new workspace folder may have, where a folder may be opened
//! from, and what it asks before it sends a risky inbox answer. Since
//! HAL-21602 also whether a grant saves, asks or is refused, the trust
//! records' checks and file names, and the engine routes a page may call.
//!
//! The crate reads no file and talks to nothing, so it also builds for
//! `wasm32-unknown-unknown`, where a second renderer can call the same
//! rules. The desktop calls them natively: `halonic-trust-grant`,
//! `halonic-trust-store` and `halonic-agent-host` do the I/O and re-export
//! what they used to define here.
//!
//! Since HAL-21575 the WebAssembly build answers the rules as JSON
//! ([`json_call`]) through a few plain exports in `exports.rs`, the only
//! module that may use unsafe code; `@halonicjs/adapter-app-rules` loads it.

mod engine_routes;
#[cfg(target_arch = "wasm32")]
mod exports;
mod grant_decision;
mod instruction_pin;
mod instruction_question;
mod instruction_record;
pub mod json_call;
mod place;
mod question;
pub mod record_file;
mod refusal;
mod risky_answer;
mod route_kinds;
mod workspace_name;

pub use engine_routes::{
    BadParam, ENGINE_ROUTES, EngineRoute, Param, engine_path, find_engine_route, is_item_id,
};
pub use grant_decision::{Grant, GrantDecision, record_location};

pub use instruction_pin::InstructionPin;
pub use instruction_question::{
    INSTRUCTIONS_QUESTION_TITLE, InstructionChanges, TrustedBefore, instruction_changes,
    instruction_question_text,
};
pub use instruction_record::{InstructionKey, InstructionRecord, InvalidRecord};
pub use place::FolderPlace;
pub use question::{CANCEL_BUTTON, QUESTION_TITLE, TRUST_BUTTON, question_text, shown_path};
pub use refusal::TrustRefusal;
pub use risky_answer::{ANSWER_PATH, RiskyAnswer};
pub use route_kinds::{Answer, Method};
pub use workspace_name::check_workspace_name;
