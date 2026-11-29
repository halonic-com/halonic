//! The trust rules as JSON: the folder and instruction questions, grants,
//! where a folder is, and workspace names.

use std::path::Path;

use serde::Deserialize;
use serde_json::{Value, json};

use super::{RuleAnswer, args, bad_request, refused, value};
use crate::{
    CANCEL_BUTTON, FolderPlace, Grant, GrantDecision, INSTRUCTIONS_QUESTION_TITLE, InstructionPin,
    InstructionRecord, QUESTION_TITLE, TRUST_BUTTON, TrustedBefore, check_workspace_name,
    instruction_changes, instruction_question_text, question_text, shown_path,
};

/// The variables that may move the profile into a folder, as
/// `FolderPlace::HoldsProfile` names them.
const PROFILE_VARIABLES: [&str; 3] = ["HALONIC_HOME", "XDG_DATA_HOME", "LOCALAPPDATA"];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Name {
    name: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PathArg {
    path: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Location {
    location: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Pins {
    trusted: InstructionPin,
    now: InstructionPin,
}

/// What the person trusted before: `"never"`, `"unreadable"` or `{"pin": …}`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Before {
    Never,
    Unreadable,
    Pin(InstructionPin),
}

impl From<Before> for TrustedBefore {
    fn from(before: Before) -> Self {
        match before {
            Before::Never => TrustedBefore::Never,
            Before::Unreadable => TrustedBefore::Unreadable,
            Before::Pin(pin) => TrustedBefore::Pin(pin),
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct InstructionQuestion {
    agent: String,
    location: String,
    before: Before,
    now: InstructionPin,
}

/// Where a folder is: `"apart"`, `"inProfile"` or `{"holdsProfile": "<variable>"}`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Place {
    Apart,
    InProfile,
    HoldsProfile(String),
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum GrantArg {
    Folder {
        location: String,
        folder: String,
        place: Place,
        picked: bool,
    },
    Instructions {
        record: Value,
        before: Before,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GrantArgs {
    grant: GrantArg,
}

/// What a folder is checked for: opening it, or New workspace.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum CheckFor {
    Open,
    New,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FolderCheck {
    folder: String,
    place: Place,
    #[serde(rename = "for")]
    check_for: CheckFor,
}

/// The answer to a trust rule, or `None` when `rule` isn't one.
pub(super) fn run(rule: &str, raw: &Value) -> Option<RuleAnswer> {
    let answer = match rule {
        "texts" => Ok(texts()),
        "check_workspace_name" => args::<Name>(rule, raw).and_then(|Name { name }| {
            check_workspace_name(&name).map(Value::String).map_err(|refusal| refused(&refusal))
        }),
        "shown_path" => args::<PathArg>(rule, raw).map(|PathArg { path }| shown_path(&path).into()),
        "question_text" => {
            args::<Location>(rule, raw).map(|Location { location }| question_text(&location).into())
        }
        "instruction_changes" => args::<Pins>(rule, raw).and_then(|pins| {
            let changes = instruction_changes(&pins.trusted, &pins.now);
            value(json!({ "added": changes.added, "removed": changes.removed, "changed": changes.changed }))
        }),
        "instruction_question_text" => args::<InstructionQuestion>(rule, raw).map(|question| {
            let before = question.before.into();
            instruction_question_text(&question.agent, &question.location, &before, &question.now)
                .into()
        }),
        "grant_decision" => args::<GrantArgs>(rule, raw).and_then(|args| grant(args.grant, false)),
        "grant_declined" => args::<GrantArgs>(rule, raw).and_then(|args| grant(args.grant, true)),
        "check_folder_place" => args::<FolderCheck>(rule, raw).and_then(check_folder_place),
        _ => return None,
    };
    Some(answer)
}

/// The fixed words of the shell's questions.
fn texts() -> Value {
    json!({
        "questionTitle": QUESTION_TITLE,
        "trustButton": TRUST_BUTTON,
        "cancelButton": CANCEL_BUTTON,
        "instructionsQuestionTitle": INSTRUCTIONS_QUESTION_TITLE,
        "answerPath": crate::ANSWER_PATH,
    })
}

fn folder_place(place: Place) -> Result<FolderPlace, Value> {
    match place {
        Place::Apart => Ok(FolderPlace::Apart),
        Place::InProfile => Ok(FolderPlace::InProfile),
        Place::HoldsProfile(variable) => PROFILE_VARIABLES
            .into_iter()
            .find(|known| *known == variable)
            .map(FolderPlace::HoldsProfile)
            .ok_or_else(|| bad_request(format!("{variable:?} doesn't move the profile"))),
    }
}

/// `"save"` or `{"ask": "<question>"}` for a grant, or its refusal; with
/// `declined`, the refusal when the person says no.
fn grant(grant: GrantArg, declined: bool) -> RuleAnswer {
    let decision = match grant {
        GrantArg::Folder {
            location,
            folder,
            place,
            picked,
        } => {
            let grant = Grant::Folder {
                location: &location,
                folder: Path::new(&folder),
                place: folder_place(place)?,
                picked,
            };
            decide(&grant, declined)
        }
        GrantArg::Instructions { record, before } => {
            let record = InstructionRecord::from_value(&record).map_err(|_| invalid_record())?;
            let before = before.into();
            decide(
                &Grant::Instructions {
                    record: &record,
                    before: &before,
                },
                declined,
            )
        }
    };
    decision.map_err(|refusal| refused(&refusal))
}

fn decide(grant: &Grant<'_>, declined: bool) -> Result<Value, crate::TrustRefusal> {
    if declined {
        return Err(grant.declined());
    }
    Ok(match grant.decide()? {
        GrantDecision::Save => json!("save"),
        GrantDecision::Ask(question) => json!({ "ask": question }),
    })
}

/// `invalid_record`, as the trust store answers a record that isn't
/// exactly trusted instructions.
pub(super) fn invalid_record() -> Value {
    refused(&crate::TrustRefusal::new(
        "invalid_record",
        "an instruction trust record must have exactly its fields and sha256 digests",
    ))
}

fn check_folder_place(check: FolderCheck) -> RuleAnswer {
    let place = folder_place(check.place)?;
    let folder = Path::new(&check.folder);
    let checked = match check.check_for {
        CheckFor::Open => place.check_open(folder),
        CheckFor::New => place.check_new(folder),
    };
    checked
        .map(|()| Value::Null)
        .map_err(|refusal| refused(&refusal))
}
