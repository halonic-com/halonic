//! Which folder a trust grant may open, and what the shell asks the person
//! first (HAL-2612, plan approved on HAL-2652; requirement `trust-grants`).
//! The shell's `pick_folder` and `trust_*` commands only wire these rules to
//! Tauri, the profile and the native dialogs, so the rules are tested here
//! without a window. This crate holds no Tauri types.
//! The rules that need no I/O, the questions, the refusal, the folder's
//! place and the workspace name, are in `halonic-app-rules`, re-exported
//! here; this crate keeps the files, the folders and the dialogs.
//!
//! A folder joins the opened folders, the one list git and the file
//! commands share, only from a choice the person makes in the shell: a
//! folder they picked in the folder dialog, a folder inside one, or a folder
//! they said yes to when the shell asked. The page never names a folder
//! that is then opened without them.

mod grants;
mod instruction_grant;
mod picked;
mod trusted;

pub use grants::{FolderProbe, TrustState};
pub use halonic_app_rules::{
    CANCEL_BUTTON, FolderPlace, INSTRUCTIONS_QUESTION_TITLE, InstructionChanges, QUESTION_TITLE,
    TRUST_BUTTON, TrustRefusal, TrustedBefore, check_workspace_name, instruction_changes,
    instruction_question_text, question_text, shown_path,
};
pub use picked::{MAX_PICKED_FOLDERS, PickedFolders};
pub use trusted::is_trusted_folder;
