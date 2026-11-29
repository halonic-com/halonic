//! The question the shell asks before it saves the instructions a person
//! trusted for an agent. Requirement `instruction-trust-grants`.

use halonic_app_rules::{
    InstructionChanges, InstructionPin, TrustedBefore, instruction_changes,
    instruction_question_text,
};

fn digest(digit: char) -> String {
    format!("sha256:{}", digit.to_string().repeat(64))
}

fn pin(files: &[(&str, char)]) -> InstructionPin {
    InstructionPin {
        digest: digest('f'),
        files: files
            .iter()
            .map(|(name, digit)| ((*name).to_owned(), digest(*digit)))
            .collect(),
    }
}

#[test]
fn instruction_trust_grants_list_the_files_added_removed_and_changed_since_the_pin() {
    let trusted = pin(&[
        ("AGENTS.md", 'a'),
        ("skills/old.md", 'b'),
        ("skills/same.md", 'c'),
    ]);
    let now = pin(&[
        ("AGENTS.md", 'd'),
        ("skills/new.md", 'e'),
        ("skills/same.md", 'c'),
    ]);
    assert_eq!(
        instruction_changes(&trusted, &now),
        InstructionChanges {
            added: vec!["skills/new.md".to_owned()],
            removed: vec!["skills/old.md".to_owned()],
            changed: vec!["AGENTS.md".to_owned()],
        }
    );
    assert_eq!(
        instruction_changes(&trusted, &trusted),
        InstructionChanges::default()
    );
}

#[test]
fn instruction_trust_grants_name_the_agent_its_workspace_and_what_changed() {
    let trusted = TrustedBefore::Pin(pin(&[("AGENTS.md", 'a'), ("skills/old.md", 'b')]));
    let now = pin(&[("AGENTS.md", 'd'), ("skills/new.md", 'e')]);
    let text = instruction_question_text("coder", "/workspaces/acme", &trusted, &now);
    assert!(
        text.contains("Agent: coder\nWorkspace: /workspaces/acme\n"),
        "{text}"
    );
    assert!(
        text.ends_with("Added: skills/new.md\nRemoved: skills/old.md\nChanged: AGENTS.md"),
        "{text}"
    );

    let unchanged = instruction_question_text(
        "coder",
        "/workspaces/acme",
        &TrustedBefore::Pin(now.clone()),
        &now,
    );
    assert!(
        unchanged.ends_with("No file changed since you trusted these instructions before."),
        "{unchanged}"
    );

    let first = instruction_question_text("coder", "/workspaces/acme", &TrustedBefore::Never, &now);
    assert!(first.contains("First time"), "{first}");
    assert!(
        first.ends_with("Files: AGENTS.md, skills/new.md"),
        "{first}"
    );

    let damaged = instruction_question_text(
        "coder",
        "/workspaces/acme",
        &TrustedBefore::Unreadable,
        &now,
    );
    assert!(damaged.contains("can't be read"), "{damaged}");
}

#[test]
fn instruction_trust_grants_show_hidden_characters_and_count_files_past_ten() {
    let files: Vec<(String, char)> = (0..12)
        .map(|number| (format!("skills/{number:02}.md"), 'a'))
        .collect();
    let many = InstructionPin {
        digest: digest('f'),
        files: files
            .iter()
            .map(|(name, digit)| (name.clone(), digest(*digit)))
            .collect(),
    };
    let text = instruction_question_text("coder", "/workspaces/acme", &TrustedBefore::Never, &many);
    assert!(text.contains("skills/09.md, and 2 more"), "{text}");
    assert!(!text.contains("skills/10.md"), "{text}");

    let tricky = pin(&[("AGENTS\u{202e}.md", 'a')]);
    let text = instruction_question_text(
        "co\u{200b}der",
        "/work\nspaces",
        &TrustedBefore::Never,
        &tricky,
    );
    assert!(
        text.contains("Agent: co\\u{200b}der\nWorkspace: /work\\u{000a}spaces\n"),
        "{text}"
    );
    assert!(text.contains("AGENTS\\u{202e}.md"), "{text}");
}

#[test]
fn instruction_trust_grants_shorten_a_500_character_name_in_the_question() {
    let long_name = "a".repeat(500);
    let long_pin = pin(&[(long_name.as_str(), 'a')]);
    let text = instruction_question_text(&long_name, &long_name, &TrustedBefore::Never, &long_pin);
    assert!(!text.contains(&long_name), "{text}");
    assert_eq!(text.matches('…').count(), 3, "{text}");
}
