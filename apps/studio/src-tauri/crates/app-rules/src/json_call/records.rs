//! The trust records' rules as JSON: what a record must hold, and how its
//! file is named and written.

use serde::Deserialize;
use serde_json::{Map, Value};

use super::trust::invalid_record;
use super::{RuleAnswer, args, refused, value};
use crate::record_file::{file_name, is_record_file, location_in, record_text};
use crate::{InstructionRecord, record_location};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Record {
    record: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Location {
    location: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Name {
    name: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RecordText {
    location: String,
    record: Map<String, Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RecordFile {
    name: String,
    text: String,
}

/// The answer to a record rule, or `None` when `rule` isn't one.
pub(super) fn run(rule: &str, raw: &Value) -> Option<RuleAnswer> {
    let answer = match rule {
        "record_location" => args::<Record>(rule, raw).and_then(|Record { record }| {
            record_location(&record)
                .map(Value::from)
                .map_err(|refusal| refused(&refusal))
        }),
        "instruction_record" => args::<Record>(rule, raw).and_then(|Record { record }| {
            let record = InstructionRecord::from_value(&record).map_err(|_| invalid_record())?;
            value(record)
        }),
        "record_file_name" => {
            args::<Location>(rule, raw).map(|Location { location }| file_name(&location).into())
        }
        "is_record_file" => {
            args::<Name>(rule, raw).map(|Name { name }| is_record_file(&name).into())
        }
        "record_text" => args::<RecordText>(rule, raw)
            .map(|args| record_text(&args.location, &args.record).into()),
        // UTF-16 code units, which may hold a lone surrogate that JSON text
        // can't, or null when the file doesn't name its own location.
        "record_location_in" => args::<RecordFile>(rule, raw)
            .and_then(|args| value(location_in(&args.name, &args.text))),
        _ => return None,
    };
    Some(answer)
}
