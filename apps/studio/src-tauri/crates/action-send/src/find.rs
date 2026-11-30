//! A check's `find`: the constant values that pick the item of a list answer
//! the route's kept fields are read from, such as ruleset `main` among a
//! repository's rulesets (Liam's conditions on HAL-22378). The TypeScript
//! `assertCheckFind` and `findListItem` in `@halonicjs/action-steppers` take
//! the same cases (`src/golden/check-find-cases.json`).

use serde_json::{Map, Value};

use crate::call::has_hidden_characters;
use crate::template::is_name;

/// The most fields a `find` compares.
const MAX_FIELDS: usize = 4;

/// The most characters in a `find` text.
const MAX_TEXT_CHARS: usize = 100;

/// The largest whole number a `find` takes, as JavaScript's `Number.isSafeInteger`.
const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// A checked `find`: each top-level field name and its constant value.
pub type Find = Vec<(String, Value)>;

fn is_find_value(value: &Value) -> bool {
    match value {
        Value::Bool(_) => true,
        Value::Number(number) => number
            .as_f64()
            .is_some_and(|whole| whole.fract() == 0.0 && whole.abs() <= MAX_SAFE_INTEGER),
        Value::String(text) => {
            let length = text.encode_utf16().count();
            (1..=MAX_TEXT_CHARS).contains(&length)
                && !text.contains('{')
                && !text.contains('}')
                && !has_hidden_characters(text)
        }
        Value::Null | Value::Array(_) | Value::Object(_) => false,
    }
}

/// Reads a route's `find`: an object of 1 to [`MAX_FIELDS`] top-level field
/// names, each with a constant text (1 to [`MAX_TEXT_CHARS`] characters, no
/// `{`, `}` or hidden character, so never a placeholder), a whole number or a
/// boolean.
pub fn parse_find(find: &Value) -> Result<Find, String> {
    let Value::Object(fields) = find else {
        return Err("find isn't an object".to_owned());
    };
    if fields.is_empty() || fields.len() > MAX_FIELDS {
        return Err(format!("find needs 1 to {MAX_FIELDS} fields"));
    }
    fields
        .iter()
        .map(|(name, value)| {
            if name.len() > 64 || !is_name(name) {
                return Err(format!("find `{name}` isn't a top-level field name"));
            }
            if !is_find_value(value) {
                return Err(format!(
                    "find `{name}` needs a constant text, whole number or boolean"
                ));
            }
            Ok((name.clone(), value.clone()))
        })
        .collect()
}

/// Whether an answer's value equals a `find` value, as JavaScript's `===`
/// compares them: `7.0` is `7`, but `"7"` isn't.
fn same(found: &Value, wanted: &Value) -> bool {
    match (found, wanted) {
        (Value::Number(found), Value::Number(wanted)) => found.as_f64() == wanted.as_f64(),
        _ => found == wanted,
    }
}

/// The first object of a list answer whose top-level fields equal every
/// `find` value. `None` when the answer isn't a list or no item matches.
pub fn find_item<'a>(
    answer: &'a Value,
    find: &[(String, Value)],
) -> Option<&'a Map<String, Value>> {
    answer.as_array()?.iter().find_map(|item| {
        let fields = item.as_object()?;
        find.iter()
            .all(|(name, wanted)| fields.get(name).is_some_and(|found| same(found, wanted)))
            .then_some(fields)
    })
}
