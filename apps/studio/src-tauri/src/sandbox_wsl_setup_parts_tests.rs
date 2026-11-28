//! What the page hears from the setup's downloads.
//! Requirement `studio.src-tauri.sandbox-wsl-setup-command`.

use halonic_agent_host::parts::{FetchError, PartError, PartKind, PartProgress, SetupPartsError};
use serde_json::json;

use super::{PartDownload, Throttle, answer_for};

#[test]
fn sandbox_wsl_setup_command_answers_download_failed_when_offline() {
    let offline = SetupPartsError::Part(
        PartKind::Image,
        PartError::Fetch(FetchError::Network("no route to host".to_owned())),
    );
    assert_eq!(
        serde_json::to_value(answer_for(offline)).unwrap(),
        json!({
            "outcome": "download_failed",
            "part": "image",
            "details": "the download failed: no route to host",
        })
    );
}

#[test]
fn sandbox_wsl_setup_command_names_the_part_that_failed() {
    let answer = answer_for(SetupPartsError::Part(
        PartKind::Runtime,
        PartError::Mismatch,
    ));
    let value = serde_json::to_value(answer).unwrap();
    assert_eq!(value["outcome"], "download_failed");
    assert_eq!(value["part"], "runtime");
}

#[test]
fn sandbox_wsl_setup_command_still_answers_image_missing_with_no_image_and_no_pin() {
    assert_eq!(
        serde_json::to_value(answer_for(SetupPartsError::ImageMissing)).unwrap(),
        json!({"outcome": "image_missing"})
    );
}

#[test]
fn sandbox_wsl_setup_command_sends_progress_once_per_mib_and_at_the_end() {
    const MIB: u64 = 1024 * 1024;
    let throttle = Throttle::default();
    let step = |kind, received| PartProgress {
        kind,
        received,
        size: 3 * MIB,
    };
    let sent: Vec<PartDownload> = [
        step(PartKind::Image, 0),
        step(PartKind::Image, 1000),
        step(PartKind::Image, MIB + 5),
        step(PartKind::Image, MIB + 9),
        step(PartKind::Image, 3 * MIB),
        step(PartKind::Runtime, 0),
    ]
    .into_iter()
    .filter_map(|progress| throttle.pass(progress))
    .collect();
    let received: Vec<(&str, u64)> = sent
        .iter()
        .map(|download| (download.part, download.received))
        .collect();
    assert_eq!(
        received,
        [
            ("image", 0),
            ("image", MIB + 5),
            ("image", 3 * MIB),
            ("runtime", 0)
        ]
    );
    assert_eq!(
        serde_json::to_value(sent[0]).unwrap(),
        json!({"part": "image", "received": 0, "size": 3 * MIB})
    );
}
