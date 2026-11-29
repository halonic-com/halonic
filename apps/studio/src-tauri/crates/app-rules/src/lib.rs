//! The app's rules, without Tauri, a window or any I/O (HAL-21568, row 5b of
//! the plan on HAL-21548): what the shell asks before it trusts a folder or
//! an agent's instructions, how it shows a path in that question, which
//! names a new workspace folder may have, where a folder may be opened
//! from, and what it asks before it sends a risky inbox answer.
//!
//! The crate reads no file and talks to nothing, so it also builds for
//! `wasm32-unknown-unknown`, where a second renderer can call the same
//! rules. The desktop calls them natively: `halonic-trust-grant`,
//! `halonic-trust-store` and `halonic-agent-host` do the I/O and re-export
//! what they used to define here.

mod instruction_pin;
mod instruction_question;
mod place;
mod question;
mod refusal;
mod risky_answer;
mod workspace_name;

pub use instruction_pin::InstructionPin;
pub use instruction_question::{
    INSTRUCTIONS_QUESTION_TITLE, InstructionChanges, TrustedBefore, instruction_changes,
    instruction_question_text,
};
pub use place::FolderPlace;
pub use question::{CANCEL_BUTTON, QUESTION_TITLE, TRUST_BUTTON, question_text, shown_path};
pub use refusal::TrustRefusal;
pub use risky_answer::{ANSWER_PATH, RiskyAnswer};
pub use workspace_name::check_workspace_name;
