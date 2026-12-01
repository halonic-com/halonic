# Decision: the approval-key lines name each OS's password store and offer Show folder

- Task: HAL-22639
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22644 (the plan, OK'd by the maintainer), from the post-merge words and accessibility check HAL-22638. A team decision with no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:PGNbkJ/mMiw96WmMO8yqYtj/AXjamKA28s2in3jXumTBdeUbjVxDF5N84o0qOfRLdnPccP2wD5OC+NfiZwpMDA==

## What changes

- `inbox.answer-refused`: on an approve the shell couldn't confirm, the `no-key` line used macOS
  words ("system keychain", "Unlock the keychain") on every OS. It now names the password store
  of the computer's OS (the Keychain, Windows Credential Manager, the keyring) with that OS's
  step, or "your computer's password store" where Studio doesn't know the OS (the served and
  phone Studios). The `other-key` line is shorter (what happened, then the one step) and, in the
  desktop app, offers **Show folder**, which shows the agent host's key file, or its approvals
  folder when the file is gone; when there is neither, or the file manager can't show it, the
  card says so. Its examples change to match.
- `source-control.private-entries`: when every entry given to Create version is private, the
  sentence was "these changes are already in a version", which isn't true: private entries are
  never recorded. It now says "these files are private and never go in a version".
- `studio.src-tauri.served-page`: the connect page may also call `approval_key_reveal` on
  desktop. The command takes no arguments and works the path out from the profile itself; its
  own local-only capability (`desktop-approval-key.json`) keeps it from the served Studio, and
  `served_page_tests.rs` checks the served page is refused it like every other command.

The tests that quoted the old sentences now quote the new ones. No test is skipped or removed.

## Covers

- inbox.answer-refused
- source-control.private-entries
- studio.src-tauri.served-page
