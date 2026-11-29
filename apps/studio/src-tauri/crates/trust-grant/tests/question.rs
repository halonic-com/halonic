//! The refusals the page reads. Requirement `trust-grants`.

use std::path::PathBuf;

use halonic_trust_grant::TrustRefusal;
use halonic_trust_store::TrustError;

#[test]
fn trust_grants_name_the_location_and_file_of_an_unreadable_record() {
    let unreadable = TrustRefusal::from(TrustError::Unreadable {
        location: Some("/work/acme".to_owned()),
        file: PathBuf::from("trust").join("a47c.json"),
    });
    let answer = serde_json::to_value(&unreadable).expect("a refusal serialises");
    assert_eq!(answer["kind"], "unreadable");
    assert_eq!(answer["location"], "/work/acme");
    let file = PathBuf::from("trust").join("a47c.json");
    assert_eq!(answer["file"], file.display().to_string());
    let invalid = serde_json::to_value(TrustRefusal::from(TrustError::InvalidRecord))
        .expect("a refusal serialises");
    assert_eq!(
        invalid.as_object().map(|fields| fields.len()),
        Some(2),
        "{invalid}"
    );
}
