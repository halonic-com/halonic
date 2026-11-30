# studio.src-tauri.crates.approval-confirmer.approval-confirmer

- Status: draft
- Since: unreleased
- Source: HAL-21572 (step 5f of the plan on HAL-21548); the plan Liam approved on HAL-22361 (`ring`, the key in the keychain, the documented lost-key fix); `agent-host.approval-desk-gate`

When the shell starts a real agent host, it shall send the host the public half of its Ed25519 confirmer key on the host's start-up channel. The shell shall read the private key from its own keychain entry, which no secret name reaches, and shall make a key and keep it there only when the entry holds none. When the keychain can't be reached, or its entry holds something that isn't a key, the shell shall make no key, replace nothing and note in its log that approvals needing a yes will be declined, saying "no keychain, so no confirmer key" when there is no keychain. When the host answers that it already keeps a key, the shell's log shall name the lost-key fix. The shell shall sign an answer only as the desk's `halonic-approval/v1` text, and only when the host, the approval's id and its digest are each in the desk's strict format.

## Examples

- Given a keychain with no confirmer key,
  when the shell starts the agent host,
  then it makes a key, keeps it in the keychain and sends the host its public key; on the next start it sends the same key.
- Given a Linux computer with no Secret Service,
  when the shell starts the agent host,
  then no key is made, and shell.log says approvals needing a yes will be declined because there is no keychain.
- Given a host that keeps another computer's key,
  when the shell sends its own,
  then the host answers `taken` and shell.log says to close Studio and delete `approvals/confirmer-key.json` in the profile folder.
- Given an approval id with a newline in it,
  when the shell is asked to sign an answer to it,
  then it signs nothing.
