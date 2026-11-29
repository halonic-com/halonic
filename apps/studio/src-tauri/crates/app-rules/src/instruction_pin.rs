use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// What a run's instructions were: a digest per file, and one for the set.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct InstructionPin {
    pub digest: String,
    /// Each file's digest, by file name, sorted by name.
    pub files: BTreeMap<String, String>,
}
