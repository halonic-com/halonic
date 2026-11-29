//! Whether a grant saves, asks or is refused. Requirements `trust-grants`
//! and `instruction-trust-grants`.

use std::collections::BTreeMap;
use std::path::Path;

use halonic_app_rules::{
    FolderPlace, Grant, GrantDecision, InstructionPin, InstructionRecord, TrustedBefore,
    question_text, record_location,
};
use serde_json::json;

fn folder(place: FolderPlace, picked: bool) -> Grant<'static> {
    Grant::Folder {
        location: "/work/acme",
        folder: Path::new("/work/acme"),
        place,
        picked,
    }
}

fn kind(grant: &Grant<'_>) -> &'static str {
    grant.decide().expect_err("refused").kind()
}

#[test]
fn trust_grants_save_a_picked_folder_and_ask_for_any_other() {
    assert_eq!(
        folder(FolderPlace::Apart, true).decide().unwrap(),
        GrantDecision::Save
    );
    assert_eq!(
        folder(FolderPlace::Apart, false).decide().unwrap(),
        GrantDecision::Ask(question_text("/work/acme"))
    );
    assert_eq!(
        folder(FolderPlace::Apart, false).declined().kind(),
        "declined"
    );
}

#[test]
fn trust_grants_refuse_a_folder_by_the_profile_even_when_picked() {
    for picked in [true, false] {
        assert_eq!(
            kind(&folder(FolderPlace::HoldsProfile("HALONIC_HOME"), picked)),
            "profile_inside"
        );
        assert_eq!(
            kind(&folder(FolderPlace::InProfile, picked)),
            "workspace_inside_profile"
        );
    }
}

#[test]
fn trust_grants_refuse_a_record_without_a_location_or_too_large() {
    assert_eq!(record_location(&json!({"location": "/w"})).unwrap(), "/w");
    for record in [
        json!({}),
        json!({"location": 1}),
        json!("not an object"),
        json!({"location": "/w", "padding": "a".repeat(1024 * 1024)}),
    ] {
        assert_eq!(
            record_location(&record).expect_err("refused").kind(),
            "invalid_record"
        );
    }
}

#[test]
fn instruction_trust_grants_always_ask_even_with_the_same_pin() {
    let pin = InstructionPin {
        digest: format!("sha256:{}", "a".repeat(64)),
        files: BTreeMap::new(),
    };
    let record = InstructionRecord {
        location: "/work/acme".to_owned(),
        agent: "coder".to_owned(),
        pin: pin.clone(),
        granted_at: "2026-11-29T10:00:00.000Z".to_owned(),
    };
    for before in [
        TrustedBefore::Never,
        TrustedBefore::Unreadable,
        TrustedBefore::Pin(pin),
    ] {
        let grant = Grant::Instructions {
            record: &record,
            before: &before,
        };
        assert!(
            matches!(grant.decide().unwrap(), GrantDecision::Ask(question) if question.contains("coder")),
            "{before:?}"
        );
        assert_eq!(grant.declined().kind(), "declined");
    }
}
