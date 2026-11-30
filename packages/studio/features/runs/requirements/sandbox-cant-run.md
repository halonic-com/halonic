# runs.sandbox-cant-run

- Status: active
- Since: unreleased
- Source: HAL-21951 (a press while the agent host starts waits, then starts by itself; replaces HAL-19614's line); HAL-4291 (checklist 3.1 to 3.3, 3.9, 3.10); HAL-14960 (Copy details for `other`); microcopy 23.3; HAL-11626 R9 (the guide link named for the reason); `app.sandbox-start-words`; `app.sandbox-start-check`.

The runs feature shall give the pages that start runs one Callout, and one check behind it, for a sandbox that can't start. A page shall check once when it opens, where it has a control that would start a program in the sandbox and the workspace provides `sandboxStartCheckKey`. Only a check that refuses shall disable anything: while the first check hasn't answered, where nothing can check, and when the check itself can't run, the controls stay on. Until the agent host has started, the shell holds the first check.

A press on such a control while the first check hasn't answered shall wait, and the control shall show its busy state. From 2 seconds the page shall show the waiting line "Getting runs ready…" with the time waited and **Cancel**; screen readers hear the line once, when it shows. Only one press waits per control: more presses do nothing. **Cancel**, or leaving the page, drops the press and nothing starts. When the check passes, or can't run, the press shall start by itself, with the inputs as they were at the press, and "Runs are ready. Starting now." is read politely. When the check refuses, nothing starts: the Callout shows and takes focus. A waiting press never runs without the sandbox.

While the check refuses, the Callout shall show, in the warning tone and in this order:

- "*Support reply* can't run: the sandbox can't start on this computer.", which every control it disables names as its description;
- for `other` (and a code Halonic doesn't know) only, the reason sentence;
- the fix for the can't-run Callout from `sandboxStartWords`, with the command it names as code; on a phone, the can't-run Callout's fix for a phone;
- **Check again** and a link to the docs section for the reason, named for where it goes (`sandboxStartWords`' `docsName`, such as "How to install bubblewrap"; "What the sandbox needs" for a reason with no section of its own), and for `other` only, **Copy details**;
- then the page's own last line, in muted text.

**Check again** shall ask the check now and do nothing else: it never starts a run and never changes a setting. While it waits it is busy, "Checking…", keeps focus and ignores presses. When the sandbox is ready, the Callout goes and "The sandbox works now. You can run *Support reply*." is read politely, and the page moves focus to its control. When it still refuses, the lines change to the new reason and "Sandbox checked: not ready." and the reason is read. When it can't check, the Callout adds "Halonic couldn't check the sandbox. Try again." **Copy details** shall put the first line, the reason sentence and the check's own sentences on the clipboard; the check's own sentences shall never show on screen (HAL-2089). The Callout has no button, link or menu item that runs without the sandbox.

## Examples

- Given a check that says `bubblewrap-missing`,
  then the Callout reads "Support reply can't run: the sandbox can't start on this computer.", then "Install bubblewrap, for example on Ubuntu or Debian with sudo apt install bubblewrap." with `sudo apt install bubblewrap` as code, then Check again and How to install bubblewrap; the fix comes before Check again.
- Given a check that says `from-the-future`,
  then the Callout says "Halonic can't tell what the sandbox is missing." between the first line and the fix, and offers Copy details after the guide.
- Given a check that says `other` with the sentence "No seccomp filter here",
  when the person presses Copy details,
  then the clipboard holds the first line, the reason and "No seccomp filter here", and the sentence shows nowhere on screen.
- Given the same Callout and a check that now passes,
  when the person presses Check again,
  then the Callout goes and "The sandbox works now. You can run Support reply." is read.
- Given a check that hasn't answered yet,
  then Run is on and no Callout shows;
  when the person presses Run, Run is busy, and from 2 seconds "Getting runs ready…" shows with the time waited and Cancel;
  when the check answers that the sandbox can start, the line goes, the run starts with the inputs from the press, and "Runs are ready. Starting now." is read.
- Given a press waiting for the first check,
  when the check refuses,
  then nothing starts, and the Callout shows with focus on its first line.
- Given a press waiting for the first check,
  when the person presses Cancel,
  then the line goes and nothing starts when the check passes.
- Given a check that throws when the page opens,
  then nothing is disabled and no Callout shows, and a waiting press starts.
