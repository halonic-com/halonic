use serde::Serialize;

/// Why a trust command was refused: a stable `kind`, one of the
/// `trustRefusalKinds` the page's shell file adapter reads, and a message
/// for the log. An `unreadable` refusal also names the record's location, when
/// the store can tell it, and its file. A `name_invalid` refusal also gives
/// the stable `reason` the name was refused for.
#[derive(Debug, Serialize)]
pub struct TrustRefusal {
    kind: &'static str,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    file: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<&'static str>,
}

impl TrustRefusal {
    /// A refusal of the given kind, with a message for the log.
    pub fn new(kind: &'static str, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
            location: None,
            file: None,
            reason: None,
        }
    }

    /// A refusal that also says why, in a stable word the page can turn
    /// into a sentence.
    pub fn because(kind: &'static str, reason: &'static str, message: impl Into<String>) -> Self {
        Self {
            reason: Some(reason),
            ..Self::new(kind, message)
        }
    }

    /// An `io` refusal: reading or writing the profile, or the shell
    /// itself, failed.
    pub fn io(error: impl std::fmt::Display) -> Self {
        TrustRefusal::new("io", error.to_string())
    }

    /// The refusal's kind, as the page reads it.
    pub fn kind(&self) -> &'static str {
        self.kind
    }

    /// The stable reason of a refusal that gives one.
    pub fn reason(&self) -> Option<&'static str> {
        self.reason
    }

    /// The refusal, also naming the record it is about: its location, when
    /// the store can tell it, and its file. The trust store gives them for
    /// an `unreadable` record.
    pub fn naming_record(self, location: Option<String>, file: String) -> Self {
        Self {
            location,
            file: Some(file),
            ..self
        }
    }
}
