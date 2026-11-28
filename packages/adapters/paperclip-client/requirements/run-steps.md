# paperclip-client.run-steps

- Status: active
- Since: unreleased
- Source: commands and thinking in the activity panel (HAL-18568 rev 1, approved by the board on 25 Nov); Julian's conditions on HAL-18569; task HAL-18567

The Paperclip client shall read a run's steps from its ACPX log. It shall drop a tool call's completed record and every update text except a terminal's command before anything is kept, and drop the agent's chat replies. It shall pass each command and each turn of thinking through its own check after Paperclip's: it shall hide Paperclip's marker and every value the shared secret rules find, the value after a flag whose name holds a secret word, the value of a secret-named assignment, curl's header and user values, a URL's password and a credential after Bearer, Basic or Token. It shall shorten a home folder to `~` and any other absolute path to its last two parts, and cap a command at 500 characters and thinking at 2,000. When a known secret format is still visible after hiding, or the check fails, the step shall carry no text ("Ran a command"). Other tools shall get a fixed label from its own table, never their arguments, with repeats in a row merged. A log with output but no ACPX record shall be marked as not readable.

## Examples

- Given a terminal call with output in its completed record,
  when the steps are read,
  then the step is the command marked done, and the output appears nowhere.
- Given `curl -H "X-Acme-Key: value" acme.test`,
  when it is checked,
  then it shows as `curl -H "X-Acme-Key: •••" acme.test`.
- Given two Read calls in a row,
  when the steps are read,
  then they show as one "Read 2 files" step, without the files' paths.
