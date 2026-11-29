//! The record file's name for each location in `fixtures/file-names.tsv`,
//! which `fs-node`'s `trust-store.test.ts` checks too, so both sides name a
//! record's file the same way. Requirement `trust-files`.

use halonic_app_rules::record_file::{file_name, is_record_file};

#[test]
fn trust_files_are_named_as_the_fixture_names_them() {
    let table = include_str!("fixtures/file-names.tsv");
    let mut checked = 0;
    for line in table.lines() {
        if line.starts_with('#') || line.is_empty() {
            continue;
        }
        let (location, name) = line.split_once('\t').expect("a tab between the columns");
        let location: String = serde_json::from_str(location).expect("a JSON string");
        assert_eq!(file_name(&location), name, "{location:?}");
        assert!(is_record_file(name), "{name}");
        checked += 1;
    }
    assert!(checked > 20, "the fixture lists its locations");
}
