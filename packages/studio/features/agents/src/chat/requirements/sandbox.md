# agents.chat.sandbox

- Status: draft
- Since: unreleased
- Source: HAL-13177; HAL-21951 (a message sent while the agent host starts waits); HAL-21976 (reply controls and Try again wait too); HAL-21996 (Try again and Send anyway while the check refuses under a higher line); HAL-22002 (presses under a held line); HAL-22024 (a press that waited for the trust gate); HAL-19614; HAL-4291 (checklist 3.1 to 3.3); microcopy 23.3, "Can't run, agent"; harness-states rule 1; `runs.sandbox-cant-run`

The agents feature shall check whether the sandbox can start once when an agent's Try it chat opens, for an agent whose harness is a program (Claude Code or Codex) and where the workspace provides `sandboxStartCheckKey`. While the check refuses, the chat shall show under the box the same Callout as Run (`runs.sandbox-cant-run`), with no last line, and screen readers shall hear only its first line, once, as it shows, not its buttons; Send shall wait, still focusable, with the Callout's first line as its reason; Enter shall send nothing. While the check hasn't answered, Send shall stay on, and a message sent then shall wait for the check as `runs.sandbox-cant-run` says, with Send busy and the waiting line under the box; the message that goes is the one sent, and the box empties only if it still holds it. A reply's button or form and **Try again**, pressed while the check hasn't answered, shall wait the same way. A press that waits shall take a held message's line away, so that a refusal shows the Callout. A press that first waits for the trust gate or the model's key shall, once that answers, go as if made then: it shall start once the check has passed, and while the check refuses it shall start nothing and move focus to the Callout's first line. While a press waits, a reply's controls shall be off and **Try again** shall start nothing, and a waiting message that can't go shall stay in the box. While the check refuses and its Callout shows, **Try again** shall wait in its place, still focusable, with the Callout's first line as its reason; while a line that comes before the sandbox shows instead, **Try again** shall not be offered. While the check refuses, **Send anyway** on a held message shall take the held line away, so the Callout shows, and move focus to the Callout's first line; nothing is sent. A reply's button or form pressed then shall do the same. When the check refuses, the message stays in the box and focus moves to the Callout's first line. When **Check again** finds the sandbox ready, the Callout shall go, Send shall work again and the box shall take the focus. An agent on Halonic's own loop shall not be checked. Of the lines under the box, the held message and a harness that isn't installed or is too old come before the sandbox (harness-states rule 1).

## Examples

- Given an agent "Sorter" on Claude Code and a check that says `bubblewrap-missing`,
  when its chat shows,
  then the Callout reads "Sorter can't run: the sandbox can't start on this computer." under the box, and Send waits with that line as its reason.
- Given the same agent and a check that hasn't answered yet,
  then Send works; a message sent now makes Send busy, and when the check passes, it goes and "Runs are ready. Starting now." is read.
- Given that Callout and a check that now passes,
  when the person presses Check again,
  then the Callout goes, Send works and the box has the focus.
- Given an agent on Halonic's own loop,
  when its chat shows,
  then the sandbox isn't checked.
- Given an agent on Claude Code that isn't installed and a sandbox that can't start,
  when its chat shows,
  then only the line about Claude Code shows.
- Given a reply that ended badly, a message held because it looks like it holds a key, and a check that refuses,
  then Try again isn't offered;
  when the person presses Send anyway,
  then the held line goes, the Callout shows with focus on its first line, and the message stays in the box.
- Given a message held because it looks like it holds a key and a check that hasn't answered,
  when the person presses Send anyway or Try again and the check then refuses,
  then the held line goes, the Callout shows with focus on its first line, and the message stays in the box.
