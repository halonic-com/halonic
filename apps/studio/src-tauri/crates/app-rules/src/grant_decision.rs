//! Whether a trust grant saves at once, asks first or is refused
//! (HAL-21602). The shell works out the inputs, the canonical folder, where
//! it is, whether the person picked it and what they trusted before, and
//! does what the answer says: shows the question, saves the record.

use std::path::Path;

use serde_json::Value;

use crate::instruction_question::{TrustedBefore, instruction_question_text};
use crate::instruction_record::InstructionRecord;
use crate::place::FolderPlace;
use crate::question::question_text;
use crate::refusal::TrustRefusal;

/// The largest record a grant saves, as JSON text. A real record is a few
/// hundred bytes; the limit keeps a broken page from filling the profile.
const MAX_RECORD_BYTES: usize = 1024 * 1024;

/// A grant the page asked for, with what the shell found out about it.
#[derive(Debug, Clone, Copy)]
pub enum Grant<'a> {
    /// Trusting a folder: the record's location (see [`record_location`]),
    /// its canonical folder, where that is, and whether it is inside a
    /// folder the person picked in the shell's own folder dialog. Only the
    /// shell's dialog may set `picked`; any other request passes `false`.
    Folder {
        location: &'a str,
        folder: &'a Path,
        place: FolderPlace,
        picked: bool,
    },
    /// Trusting an agent's instructions, and what the person trusted for
    /// that agent before.
    Instructions {
        record: &'a InstructionRecord,
        before: &'a TrustedBefore,
    },
}

/// What the shell does with a grant that isn't refused.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum GrantDecision {
    /// Save the record now: the person chose the folder themselves.
    Save,
    /// Show this question first, and save only when they say yes.
    Ask(String),
}

impl Grant<'_> {
    /// Saves the record or asks with the question, or refuses a folder that
    /// holds a moved profile or is inside the profile (see [`FolderPlace`]).
    /// A folder the person picked is saved without asking; instructions
    /// always ask, as the page can't answer for the person.
    pub fn decide(&self) -> Result<GrantDecision, TrustRefusal> {
        match *self {
            Grant::Folder {
                location,
                folder,
                place,
                picked,
            } => {
                place.check_open(folder)?;
                if picked {
                    Ok(GrantDecision::Save)
                } else {
                    Ok(GrantDecision::Ask(question_text(location)))
                }
            }
            Grant::Instructions { record, before } => Ok(GrantDecision::Ask(
                instruction_question_text(&record.agent, &record.location, before, &record.pin),
            )),
        }
    }

    /// The refusal when the person says no to the question: `declined`.
    pub fn declined(&self) -> TrustRefusal {
        let message = match self {
            Grant::Folder { location, .. } => format!("the person didn't trust {location:?}"),
            Grant::Instructions { record, .. } => format!(
                "the person didn't trust the instructions of the agent {:?} in {:?}",
                record.agent, record.location
            ),
        };
        TrustRefusal::new("declined", message)
    }
}

/// A folder trust record's location, or `invalid_record` when the record has
/// none or is too large to save.
pub fn record_location(record: &Value) -> Result<&str, TrustRefusal> {
    let size = serde_json::to_vec(record).map_or(usize::MAX, |text| text.len());
    if size > MAX_RECORD_BYTES {
        return Err(TrustRefusal::new(
            "invalid_record",
            format!("a trust record may hold at most {MAX_RECORD_BYTES} bytes"),
        ));
    }
    record
        .get("location")
        .and_then(Value::as_str)
        .ok_or_else(|| {
            TrustRefusal::new(
                "invalid_record",
                "a trust record must be an object with a location",
            )
        })
}
