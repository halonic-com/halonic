# inbox.answer-refused

- Status: active
- Since: unreleased
- Source: HAL-19350 (board report on HAL-10, 26 Nov: Submit on a card in the Inbox gave no feedback); HAL-19374 (no Try again on `bad-answer`); HAL-22589 (an approve the shell couldn't confirm); HAL-22639 (the password store by OS, and **Show folder**); HAL-22838 (Halonic, not Studio, and the OS's reason only in Copy details)

When the source refuses the answer to an agent's item for any reason other than being offline, signed out or `bad-answer`, such as `not-found`, the Inbox shall show the card's failure line, "Couldn't record your decision.", with **Try again**, as it does when sending fails. When the source refuses it with `bad-answer`, the card shall show "Couldn't record your decision. Your answer doesn't fit this card, so answer it in Paperclip." with no **Try again**, since the same answer would be refused again. When the shell refuses an approve as `unconfirmed` (`studio.src-tauri.risky-answer-confirm`), the card shall say why Halonic can't confirm approvals on this computer and what to do, with "quit Halonic" and "open Halonic again" as its restart step. For `other-key` it shall say Halonic is set up with another computer's approval key and give the shell's lost-key fix, and where the desktop app can show the key file, a **Show folder** that shows it in the file manager, or its approvals folder when the file is gone; when there is neither, the card shall say so, and when the file manager can't show it, the card shall say "Couldn't show the folder: your file manager didn't open it." with **Copy details**, which holds the file manager's own reason; that reason shall not show on the card. Otherwise it shall name the password store the key is kept in, the Keychain on macOS, Windows Credential Manager on Windows and the keyring on Linux, or "your computer's password store" where Studio doesn't know the OS, with the step that lets Halonic read it there, and say to quit Halonic and open it again. It shall show no **Try again** and keep the item's other answers. Offline or signed out, the card shall show the source's own line once the source is read again.

## Examples

- Given Chief's open question and a source that refuses its answer with `bad-answer`,
  when the board presses Yes,
  then the card says "Couldn't record your decision. Your answer doesn't fit this card, so answer it in Paperclip." and shows no Try again.
- Given Chief's open question and a source that refuses its answer with `not-found`,
  when the board presses Yes,
  then the card says "Couldn't record your decision." with Try again, and Try again sends the same answer.
- Given Chief's open question and a shell with no confirmer key,
  when the board presses Yes,
  then the card says Halonic can't read its approval key from the password store of the computer's OS, so it can't confirm approvals on this computer, and what unlocks it, shows no Try again, and No still sends.
- Given Chief's open question in the served Studio, and a shell with no confirmer key,
  when the board presses Yes,
  then the card names "your computer's password store" and no OS.
- Given a host set up with another computer's confirmer key, in the desktop app,
  when the board presses Yes,
  then the card says Halonic is set up with another computer's approval key, with the step and Show folder, and shows no Try again.
- Given the same host and Show folder pressed after the key file was deleted,
  when the approvals folder is gone too,
  then the card says the key file is already gone and to quit Halonic and open it again.
- Given the same host and Show folder pressed while the file manager refuses with "Access is denied. (os error 5)",
  when the card shows why,
  then it says "Couldn't show the folder: your file manager didn't open it." with Copy details, and only Copy details holds "Access is denied. (os error 5)".
