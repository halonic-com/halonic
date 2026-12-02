# @halonicjs/testing-studio-click-test

Clicks through the installed Studio on Windows, the way a person does, and writes a pass/fail table
with a screenshot per step (HAL-18317). The board's first live check failed at step 1 on an install
that had passed every package test (HAL-18311); this is the test that runs the real install.

- **Layer:** testing
- **Owner:** mateo
- **Public API:** `@halonicjs/testing-studio-click-test`

## How it runs

The `click-test` job in `.github/workflows/studio-preview.yml` runs it on a hosted `windows-2025`
runner, after the `installer` job:

1. installs the release-version setup, then updates it silently with the preview setup;
2. turns on WSL (`wsl --install --no-distribution`), so the app imports its own distro as on a PC;
3. checks that the Start menu's `Halonic.lnk` starts the installed `Halonic.exe`;
4. starts a throwaway Paperclip (`paperclipai`, pinned, on the runner's PostgreSQL), never ours,
   which the suite seeds with a company, an agent, a task, a board card on it and a chat, and a
   chat with each of three more agents for the pins steps, and a channel of two more quiet agents
   for the Messenger's channel picture (`src/test-paperclip.ts`; Agent Chat is an experimental
   setting the seed turns on);
5. sets WebView2's registry policy that opens Halonic's DevTools port, starts the `msedgedriver`
   of the installed WebView2, and runs `pnpm --filter @halonicjs/testing-studio-click-test click-test`,
   which starts Halonic through `Halonic.lnk` and attaches to it.

No installer artifact unless the click test passed on this build: only a passing run keeps the
preview setup as the `halonic-studio-preview-windows` artifact (HAL-18356). There is no override;
a flaky run is fixed, not bypassed. Every night `scheduled.yml` also runs it on `main`, when
anything the installed app is built from, or the click test, changed since the last nightly run, and a
failure there opens "Failing on main: Desktop app" (`docs/guides/area-owners.md`).

A merge's build runs only the short check plus the steps its change touched (HAL-18863). The job
lists the paths changed since main's last green build (in `CLICK_TEST_CHANGED`), and the suite
runs (`src/affected.ts`):

- the short check, the step marked `shortCheck` (the app installs, starts and its engine answers);
- each step that one of these paths touches: one of its requirement files, anything in the folder
  that holds that requirement's `requirements/` folder (for `messenger.not-connected`,
  `packages/studio/features/messenger/`), or the step's own file in `src/steps/`;
- the steps those need.

A change to the suite's other code or to `studio-preview.yml` runs every step, and so do the
nightly run and a run by hand, which list nothing. The results table names the steps a build left
out.

The shell gives WebView2 its own browser arguments, which beat the variable `msedgedriver` (and
so `tauri-driver`) would use to open that port, so the driver attaches instead of starting the app.

The steps, in `src/steps/`:

| # | Step | Requirements | Passes when |
| --- | --- | --- | --- |
| 1 | The engine answers | `shell.welcome-start`, `shell.welcome-sample`, `agents.chat.try-it`, `agents.chat.engine-quiet`, `studio.workspace-agents-chat`, `studio.open-folder-before-engine`, `shell.engine-starting`, `settings.sandbox-onboarding` | Open demo turns on; on a fresh profile the first-start sandbox modal ("Keep agents inside your project") shows once and Escape closes it, choosing nothing; and the demo's Writer agent answers a message in its Try it chat ("Writer replied.", or its reply in the transcript, no longer busy and with no failed, stopped or model-call-limit line; the demo's mock model needs no key) with no "The engine isn't answering" line; once it replied, no "Starting the engine…" line is left |
| 2 | Messenger shows its empty state | `studio.installer-focused-apps`, `studio.focused-app-window`, `messenger.not-connected` | the Halonic Messenger shortcut opens a window with No connections |
| 3 | Connect Paperclip | `studio.desktop-connections`, `connections.connect-dialog`, `connections.connection-row`, `studio.src-tauri.paperclip-key-keep` | Settings › Connections › Connect Paperclip, approved on the test Paperclip, shows Connected |
| 4 | The account switcher opens Settings › Connections | `connections.account-switcher` | the sidebar's account switcher shows "Show Inbox and Messenger for", and its Settings › Connections row opens the section with the connection |
| 5 | The row and who it's signed in as | `connections.connection-row`, `connections.connection-user`, `agent-host.paperclip-signed-in-user` | the row reads Read-only and Connected, has no Sign in again, and its label names the signed-in user |
| 6 | A restart keeps the Paperclip sign-in | `services.paperclip-restore`, `connections.connection-row` | after Halonic quits fully and starts again from its shortcut, the reopened demo's row reads Connected with no Sign in again, and Halonic Messenger lists the seeded chat, not No connections |
| 7 | Connect Paperclip refuses plain http | `connections.connect-dialog` | `http://paperclip.acme.test` gets the https-only line on the field, and the dialog closes |
| 8 | Add another account | `connections.add-account`, `agent-host.paperclip-add-account` | a second sign-in, approved, lists two connections; the step then disconnects the second, which stays listed as Not connected (or Signed out), leaving step 3's the only connected one |
| 9 | Inbox | `inbox.every-waiting-item`, `inbox.decisions`, `paperclip-client.approval-fields`, `studio.desktop-agent-messaging`, `kit.plain-row-size`, `kit.plain-row-fit`, `kit.avatar-badge`, `inbox.row-meta-wraps`, `kit.filter-chip`, `inbox.project-line`, `inbox.header-avatar`, `inbox.proposal-page`, `studio.src-tauri.risky-answer-confirm` | the seeded card shows, its row is 72px high with a 48px avatar, its title clamped to two 20px lines, its meta line cut on one and its avatar's badge 20px, the first chip of the "Project" line a 32px full pill (`studio-click-test.inbox-project-chips`), Approve answers it once the step says yes in the shell's own "Approve this?" dialog (WebDriver can't reach it: Windows UI Automation finds the button, which is pressed through its Invoke pattern when it has one, else by sending `BM_CLICK` to the button's window, as on the runner today; `confirmApproveInShell` in `src/steps/shell-confirm.ts` does it for any step), and the test Paperclip has it approved |
| 10 | Messenger | `studio.focused-app-window`, `messenger.chat-rows`, `messenger.send-text`, `messenger.agent-pictures`, `messenger.channel-picture`, `kit.avatar-picture`, `kit.avatar-on-row-fill`, `kit.plain-row-size`, `kit.content-header`, `kit.prompt-look` | a message in the seeded chat, in the Halonic Messenger window, is a comment on the test Paperclip; the chat's row is 72px high with a 48px picture; the seeded channel's row draws its lead's and its other member's pictures, a front and a behind tile (`studio-click-test.messenger-channel-picture`); the chat header is 64px high with no bottom border, and the message box has 26px corners and is at least 52px high (`studio-click-test.conversation-look`) |
| 11 | The Messenger's list column | `messenger.framed-list`, `kit.list-column` | in a 1280 × 800 Messenger window, the list column is 34% of the page, at least 208px and at most 380px, and ends in a 1px line in the page's line colour (`studio-click-test.messenger-list`) |
| 12 | Pin chat and Unpin chat | `messenger.pinned-chats` | in a 1280 × 800 Messenger window, Pin chat in the seeded chat's ··· menu puts its row under "Pinned", above the Chats list, and Unpin chat takes "Pinned" away (`studio-click-test.messenger-list`) |
| 13 | Another account's pins | `messenger.pinned-chats`, `connections.account-switcher` | a second account, added again as in step 8, pins the seeded chat; the first account (picked in the account switcher) then pins 3 chats with no "You can pin up to 3 chats.", and the second's chat is still under "Pinned" when it is picked again; once the second is disconnected, the first unpins one chat and pins a 4th with no "You can pin up to 3 chats." (the removed account's pin doesn't count), and pinning the unpinned one again shows it; the step unpins the first account's chats and opens the seeded chat again last (`studio-click-test.messenger-account-pins`) |
| 14 | The Team in Messenger's list | `messenger.team-list` | in a 1280 × 800 window, Messenger on the rail shows "Team" below the chats in the window's list column, with the seeded agent's row saying what it is doing ("Idle", "Working", "Waiting" or "Paused"), and no sidebar in the window shows the "Team" group; then Library on the rail (`studio-click-test.messenger-team-step`) |
| 15 | Search | `studio.desktop-search-overview`, `search.palette` | Ctrl+K and the seeded task's title find the task |
| 16 | Overview and recap | `studio.desktop-search-overview`, `overview.place` | Overview shows the recap and the blocked list |
| 17 | Start menu shortcuts | `studio.installer-focused-apps`, `studio.focused-app-window` | with Halonic running, Halonic Inbox opens a new window in it, and Halonic Messenger shows the seeded chat |
| 18 | Quick ask's box | `quick-ask.box-look`, `studio.src-tauri.focused-apps`, `studio.src-tauri.quick-ask-window` | a second start with `--app ask` shows the box in the `ask` window; once the agent chip shows (up to 30 s), the box has 8px corners and the dialogs' shadow, and its message box has 26px corners and holds the chip and Ask; Esc hides it again (`studio-click-test.quick-ask-look`) |
| 19 | Quick ask while Paperclip can't be reached | `quick-ask.offline` | opened again with `--app ask` and sent the focus event it gets in front (WebDriver can't put it there), the box asks and the question waits with "You can close this"; with the test Paperclip unreachable, the lost-connection line shows alone and names the Paperclip source, the hint row says "{source} is offline" and the seeded agent's picker row says Offline, each with an amber dot, the word in the group label's muted colour; with Paperclip back, "You can close this" replaces the lost line (`studio-click-test.quick-ask-offline`) |
| 20 | A yes/no card, in the Inbox and the Messenger | `inbox.agent-inbox-items`, `messenger.inline-cards` | its seeded copies (the Inbox's from the board, the Messenger's from the agent's run) answer Accept in the Inbox and Reject in the chat, and the test Paperclip has each so |
| 21 | A plan approval's Reject needs a reason | `inbox.option-note`, `messenger.option-note` | in the Inbox, Reject opens "Why are you rejecting this?" and sends the reason, which the test Paperclip keeps; the chat leaves Reject out, says so, and Accept answers it |
| 22 | A question card answered in writing | `kit.question-form-written`, `inbox.question-cards`, `messenger.question-cards`, `paperclip-client.question-cards` | a card seeded the way Paperclip asks for a custom answer (`allowOther` and its own free-text option "Other") shows two choices on each surface, one of them "Other"; picking it opens "Your answer" and, while that field is blank, shows "Write your answer to submit."; after Submit the test Paperclip has the written text as the answer's `otherText` (`studio-click-test.written-answer-card-step`, HAL-21401, HAL-21467) |
| 23 | A one-question card | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.question-cards` | an option's button answers each copy, and the test Paperclip has that option |
| 24 | A checkbox confirmation | `inbox.agent-inbox-items`, `messenger.question-cards`, `paperclip-client.card-kinds`, `kit.checkbox-words` | on each surface the box of the option whose words wrap sits beside their first line; then ticking Email and Blog in the Inbox and Social in the chat, then Submit, leaves the test Paperclip with each copy accepted with those picks |
| 25 | Item verdicts | `inbox.agent-inbox-items`, `messenger.question-cards`, `paperclip-client.card-kinds`, `inbox.card-bar-reach`, `kit.question-form-note`, `paperclip-client.verdict-reason` | a verdict per item, one of them Reject with a reason written in the "Why are you rejecting this?" field it shows (the teaser in the Inbox, the recap in the chat), then Submit, leaves each copy answered with those verdicts and the reason |
| 26 | Suggested tasks | `inbox.agent-inbox-items`, `messenger.question-cards`, `paperclip-client.card-kinds` | ticking one draft on each surface, then Submit, leaves each copy accepted, with that draft made and the other skipped |
| 27 | A hire approval | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.approval-fields`, `messenger.option-note`, `studio.src-tauri.risky-answer-confirm` | each copy shows the hire's name and role; Approve in the Inbox (yes in the shell's "Approve this?" after it) and Reject in the chat (which leaves Request changes and its note to the Inbox, and says so) leave the test Paperclip with each copy approved or rejected |
| 28 | A strategy approval sent back with a note | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.approval-fields`, `inbox.option-note`, `inbox.sent-back-row`, `messenger.option-note`, `studio.src-tauri.risky-answer-confirm` | in the Inbox, Request changes opens "What should change?" and sends the note, which the test Paperclip keeps with the copy `revision_requested`, and if the copy's card is still open, it offers no Approve, Reject or Request changes and back on the list its row still says "Waiting on", or the step fails as `LEFT_INBOX`; each copy shows the plan; the chat leaves Request changes out, says so, and Approve answers it once the shell's "Approve this?" gets its yes |
| 29 | A standalone decision | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.decisions` | an option's button answers each copy (both posted in the agent's run), and the test Paperclip has each decided with that option |
| 30 | An "ask first" tool call | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.approval-fields`, `studio.src-tauri.risky-answer-confirm` | a board policy makes Paperclip's built-in echo tool require approval and the agent calls it once per copy; each copy shows Halonic's "Tool: Remote fixture echo" line (Paperclip's own prompt and details name the tool too) and is found by the prompt in the call's arguments; Approve action in the Inbox, once the shell's "Approve this?" gets its yes, runs the tool, and Reject action in the chat leaves the copy rejected |
| 31 | A secret proposal | `inbox.agent-inbox-items`, `messenger.inline-cards`, `paperclip-client.board-requests`, `studio.src-tauri.risky-answer-confirm` | the agent proposes a secret per copy, with a placeholder value; Approve in the Inbox, confirmed in the shell, and Reject in the chat leave the test Paperclip's copies approved and rejected |
| 32 | A join request | `inbox.agent-inbox-items`, `paperclip-client.board-requests`, `studio.src-tauri.risky-answer-confirm` | an agent asks to join through an invite (the seed adds a CEO first, which Paperclip needs to approve a join); Approve in the Inbox, confirmed in the shell, leaves it approved. The Messenger shows only a chat agent's own items, so it has no copy there |
| 33 | A request to connect an app | `inbox.answer-elsewhere`, `messenger.answer-elsewhere`, `paperclip-client.connection-cards` | the agent asks to connect GitHub and Linear in one run, through its run's connection tools; the Inbox's copy says "Acme Clicky asks to connect GitHub" and the chat's "Acme Clicky asks to connect Linear", each with "Answer in Paperclip" and nothing to answer with (no reply field, no button), and the test Paperclip still has both pending |
| 34 | A card Halonic can't run | `inbox.agent-action-items`, `inbox.cannot-run-reach`, `action-steppers.stepper-items`, `paperclip-client.stepper-requests` | a card the board pins to a request of two shipped steppers, whose text makes its body scroll in the 800 × 600 window, opens in the Inbox as the card with "Halonic can't run this card's stepper:" and its reason in the body, and no control but **Decline**, in the foot, wholly inside the card and the window; the step leaves it open (`studio-click-test.cannot-run-card-step`) |
| 35 | Send feedback says Studio is offline | `feedback.in-app`, `feedback.overlay`, `feedback.send-states`, `studio.feedback-window` | with the demo open (from Welcome after a restart) and then the test Paperclip out of reach (the recording proxy drops Studio's calls and ends the open ones), Settings › Connections says Offline once the host's next read fails (within two minutes), and the demo is closed and reopened, so the window reads its connections again; after `show_main_window` from Inbox or Messenger gives the main window the focus, Ctrl+Shift+F shows the selection overlay, Enter opens Send feedback for the whole window with its "Studio is offline" note, and Esc closes it; Paperclip then comes back, the row says Connected again, and the demo is reopened once more |
| 36 | The feedback overlay's box shows the still | `feedback.overlay`, `studio.src-tauri.feedback-capture` | in a 1280 × 800 window on the demo, after `show_main_window` from Inbox or Messenger gives the main window the focus, the sidebar's Help opens its menu and Ctrl+Shift+F shows the selection overlay, which closes the menu; a drag held from the menu's top left corner to its bottom right one shows `[data-feedback-frozen]` with the width and height of the still the step reads from its own `plugin:feedback\|still` call; Esc, with the button still held, takes the overlay away, and only then is the button let go |
| 37 | Disconnect | `studio.src-tauri.paperclip-key-keep` | Disconnect says the key is revoked, and the test Paperclip refuses that key |
| 38 | The demo is the shown workspace | `workspace.try-sample`, `studio.try-sample`, `workspace.workspace-window`, `workspace.workspace-menu`, `workspace.menu-sample-tag`, `workspace.recent-workspaces`, `shell.window-title` | the window title reads "*page* · *workspace* · Halonic", and the workspace switcher's menu lists `Acme demo` under Recent with the Demo tag, then Open a folder… |
| 39 | Getting runs ready… goes | `shell.runs-ready-item` | on the demo with no Settings over it, the page no longer shows "Getting runs ready…" within 90 s (else `RUNS_NEVER_READY`); a blank or failed page read doesn't count (`NO_PAGE_TEXT` when every read is blank). The step can't hold the agent host back, so it doesn't fail when it never sees the words; its note says when they showed, then went (`studio-click-test.runs-ready-step`) |
| 40 | The window tabs | `shell.window-tab-strip`, `shell.tab-set`, `shell.window-keys`, `shell.frame` | The active tab has the framed panel's fill, not the frame's under the strip (`TABS_NOT_ON_FRAME`); New tab adds a tab to the Open tabs strip, Ctrl W closes it and Ctrl Shift T brings it back |
| 41 | Close workspace | `workspace.workspace-window`, `shell.welcome-open`, `shell.welcome-recent`, `shell.welcome-sample` | the workspace menu's Close workspace shows Welcome, with the demo under Recent with the Demo tag, and Open demo |
| 42 | Theme | `settings.feature`, `settings.appearance-section`, `settings.appearance-theme` | Settings › Appearance › Theme Dark sets the window's `data-theme="dark"`, and System takes it off again |
| 43 | Formats | `settings.formats-section`, `settings.formats-format` | Settings › Formats' example turns Dutch (`12.345,60`) after Dutch (Netherlands), and back after Follow this computer |
| 44 | Settings' two columns | `shell.settings-two-columns`, `kit.list-column` | Settings › Appearance's list column ("Settings sections") is 34% of the dialog's row, between 208px and 380px, and only the current row has a fill, in Light and in Dark; System again after (`studio-click-test.settings-two-columns-look`) |
| 45 | Agent sandbox and About Halonic | `settings.agent-sandbox-section`, `settings.agent-sandbox-state`, `settings.about-section` | Agent sandbox shows a state chip without a button pressed, and About Halonic shows Check now and Update Halonic automatically |
| 46 | Writer's Try it chat comes back | `agents.chat.saved`, `agents.chat.first-load`, `kit.chat-message`, `kit.chat-message-corner`, `kit.filter-chips` | in the demo the Settings steps opened again, on the Agents list (reached through Library on the rail when Places leaves Agents out, as after an Inbox tab) the first Hub chip (the demo has two hubs) has a least height of 32px and full corners (`studio-click-test.chips-bell-look`), and Writer opened from that list shows step 1's message, in a filled bubble with 7.5px corners (`studio-click-test.conversation-look`) |
| 47 | A key in a Try it message is held | `agents.chat.box-lines` | a message with a made-up key stays out of the chat while the key line shows, and Send anyway sends it |
| 48 | The Model page checks the harness | `agents.configuration.harness-model` | on Writer's page, Configuration (after the panel's button in the 800 px window) › Harness › Codex, then Model › `default` (the demo's test model) shows "This model can't be used with Codex. Choose another.", and Writer goes back to Halonic |
| 49 | Renaming Writer names what else it updates | `shell.item-page-name-note`, `agents.page.rename-places` | on Writer's page, End and " draft" in its name field make the element the field's `aria-describedby` names hold "Also updates 2 places: Support reply (Read the email), Support reply (Draft a reply)"; Esc then puts the name back, and the field has no `aria-describedby` within 4 seconds, whatever the live region still holds (`studio-click-test.rename-line-step`) |
| 50 | The places open | `shell.sidebar-places`, `inbox.page`, `inbox.request`, `runs.app-list`, `library.library-place`, `library.library-page`, `source-control.changes-page`, `runs.list-column`, `runs.runs-table`, `source-control.list-column` | with Settings closed, Inbox, Runs, Library and Changes each open from Places and show their own text (New request, the Runs app's "No runs yet today.", the Skills sentence, a Changes state); in a 1280 × 800 window, Runs shows "All runs" and Changes with history shows its content pane's `h2` "Changes" (`NO_RUNS_WIDE_PAGE`, `NO_CHANGES_WIDE_PAGE`), then the window gets its size back; every place is tried, and the note names each that failed |
| 51 | The focus ring after a click | `shell.focus-ring-after-pointer` | from Welcome (the demo closed first), Open demo leaves the page's title focused with no ring and `<html data-input="pointer">`; Shift alone keeps that mark and Tab turns it to `keyboard`; then Enter on Runs in Places opens that page, whose title takes focus with the ring |
| 52 | In a phone-wide window, Close on the first run's win shows Run again under the Inbox list | `inbox.answered-view-close-one-pane`, `first-run.you-did-it-run-again` | step 53's walk in a 390 × 800 window, from Welcome (in a wide window) with the first run's state cleared by a page script: the first run on Sample answers, Approve, and Close on "Your first run is done." puts focus on the Needs you heading (`FOCUS_LOST`) with Run again under the list, beside "Approvals and questions from your runs show up here." (`NO_RUN_AGAIN`, `OTHERS_WAITING`), which opens a run's page (`NO_RUN_PAGE`) that waits (`NO_RUN_WAIT`); then that page's Review in Inbox or Open Inbox opens its card and Approve answers it, so nothing waits for step 53 (`RUN_AGAIN_WAITS`); it needs Disconnect, and the window is 800 × 600 again afterwards (`studio-click-test.first-run-won-narrow-step`) |
| 53 | After the first run's win, Close puts focus on Needs you, and Run again starts it again | `inbox.answered-view-close`, `first-run.you-did-it-run-again` | in a wide window, from Welcome with the first run's state cleared by a page script, Open demo, the guide card's Run your first workflow, Sample answers and Continue start the first run; its Open Inbox opens its card, and Approve shows "Your first run is done."; its Close puts focus on the Needs you heading, whatever its case (`FOCUS_LOST`), and the pane's Run again, beside "Approvals and questions from your runs show up here.", opens a run's page (`NO_RUN_PAGE`) that waits, with Review in Inbox (`NO_RUN_WAIT`); anything else waiting keeps the request form in the pane and fails it (`OTHERS_WAITING`), so it runs after Disconnect, which it needs, and before step 54 leaves a run waiting (`studio-click-test.first-run-won-step`) |
| 54 | A wait step's answers | `inbox.wait-card` | in a 1280 × 800 window, the demo's Support reply, started from New request with an invented email, waits at its review step as one more card than waited before Send (step 53's Run again leaves one), and that card's Reject and Approve sit in one right-aligned row at their natural width, Approve at the right end |
| 55 | The Inbox's list column | `inbox.list-column` | in Studio's window at 1280 × 800, the Inbox opened from Places has its list in the window's list column, at most 380px wide to within a pixel, and none in the page (`studio-click-test.inbox-list-column`) |
| 56 | The Runs list's column | `runs.list-column`, `runs.run-canvas`, `runs.run-canvas-looks`, `workflows.canvas.run-look` | in Studio's window at 1280 × 800, Runs opened from Places has its list in the window's list column and none in the page, and the first run listed there, if the workspace has one, shows in the page's content pane once clicked, on its workflow's canvas with the docked Every step card (`RUN_NOT_ON_CANVAS`); once the canvas draws its arrows and dots and Every step its marks, within 30 seconds, the card's two headings are alike in capitals and a 1px line joins its step marks (`CARD_HEADINGS_DIFFER`, `NO_STEP_LINE`, `STEP_LINE_OFF`), the path taken is 2 wide and every other arrow 1.5 (`NO_ARROWS`, `ARROW_WIDTHS_OFF`), and each status dot is 18 : 200 of its card, centred on its top-right corner (`NO_STATUS_DOT`, `DOT_SIZE_OFF`, `DOT_OFF_CORNER`), and Every step draws a step mark (`NO_STEP_MARKS`); its ✕ closes it so the runs table comes back (`NO_CLOSE_BUTTON`, `TABLE_NOT_BACK`); with no agent host it is the workspace's own runs, and it needs step 54, whose run it opens (`studio-click-test.runs-list-column`). How the colours look needs a person |
| 57 | The rail's Inbox shows the waiting count | `shell.rail-count`, `studio.folder-facts` | in a 1280 × 800 window, with step 54's Support reply still waiting (and step 53's, so 2 in a full run), the icon rail's Inbox button is named with the count, such as "Inbox, 1 waiting" ("Inbox, ", the count, " waiting") within 30 seconds (`studio-click-test.rail-count-step`) |
| 58 | The Runs list's filters | `runs.app-filters` | in a 1280 × 800 window, Runs opened from Places shows "Search runs" over its list in the window's list column; text no run holds leaves no row and "No runs match these filters." there, and Clear filters there brings every row back; it needs step 54, whose run it filters (`studio-click-test.runs-filters`) |
| 59 | Home's Needs you shows three rows and See all N in Inbox | `inbox.home` | the step starts four Support reply runs from the Inbox's New request, in a 1280 × 800 window, one at a time, which wait at their review step (Home lists the open workspace's waiting runs, not Paperclip's cards, so it needs no Paperclip); with four or more waiting, Home on the rail shows Needs you with three rows and "See all N in Inbox", N the waiting count, and pressing it opens the Inbox; it runs after the Runs list's filters and leaves its runs waiting (`studio-click-test.home-needs-you-step`) |
| 60 | Messenger opens from the rail | `messenger.rail-entry`, `messenger.framed-list`, `shell.rail-entry-page` | in a 1280 × 800 window, Messenger on the rail opens its page in Studio's window; the window's list column holds Messenger's list and the page draws no list of chats of its own, so there is one list column (`studio-click-test.messenger-in-studio-step`); then Library on the rail, which gives the list column back to the places |
| 61 | The file tree's search and rows | `files.ui.tree-search`, `files.ui.tree-rows` | in a 1280 × 800 window the sidebar's Files tab shows the tree, read only in the sidebar's own panel; "writer" in Search files shows only file rows with it in their path and the count for them ("1 file" in a fresh demo), a row is at least 32px high with 8px corners, 10px inside the column, 13px in at the top and 16px further in one level down, Escape shows the tree as before, and the same holds for "agents/" ("3 files"); the sidebar goes back to Studio |
| 62 | A file's menu opens and closes, and Copy path shows a toast | `kit.menu`, `kit.toast` | in a wide window, the sidebar's Files view opens its first file; the ⋮ in the file's header opens its menu (`aria-expanded="true"`, the menu shown) and Escape closes it; Copy path shows "Copied …" or "Couldn't copy the path." in the Notifications region, and the toast's close button removes it |
| 63 | New file opens a dialog, and Escape closes it | `kit.dialog` | in a wide window, the sidebar's Files view's New file opens a `<dialog>` headed "New file", and Escape closes it |
| 64 | A tab's tooltip shows on keyboard focus, and Escape hides it | `kit.tooltip` | in a wide window with a second tab from New tab, ArrowLeft from the clicked last tab shows the tooltip of the tab before it, Escape hides it, and Ctrl W closes a tab again |
| 65 | The rail is named Apps, apart from the sidebar's Places | `shell.rail-current` | in a 1280 × 800 window, one `nav` named "Apps" (the rail) and one named "Places" (the sidebar) (`studio-click-test.rail-current-step`) |
| 66 | In a phone-wide window, Open demo opens Support reply, and the first-run bar has its ways out | `shell.phone-opens-on-page`, `first-run.bar` | from Welcome (the demo closed first, in a wide window), with the first run's state cleared by a page script, in a 390 × 800 window Open demo shows Support reply's page (its window title), not Home; the guide card's Run your first workflow shows the first-run bar with Something wrong? and Set up later, and Something wrong? opens Check this computer, which Escape closes, and Set up later takes the bar away; the window is 800 × 600 again afterwards (`studio-click-test.first-run-narrow-step`) |
| 67 | In dark the selected rail drawing is on the glass, with its dot and marks readable | `shell.rail-dot-seat`, `shell.rail-inner-mark` | with Theme set to Dark, in a 1280 × 800 window on the workspace with Runs selected on the rail, the drawing's solid fill is `--color-rail-glass`, its edge is the text colour, and the white dot and the inner marks' stroke read on it at 3:1 or more (`NO_RAIL_DRAWING`, `RAIL_NOT_GLASS`, `RAIL_EDGE`, `RAIL_DOT_UNSEEN`, `RAIL_MARKS_UNSEEN`); in Light the marks' stroke is clear (`RAIL_MARKS_SHOWN`); Theme goes back to System, pass or fail (`studio-click-test.rail-dark-drawing-step`) |
| 68 | A routine's failed run shows in Notices with the bell | `inbox.notice-bell`, `inbox.failed-run-notices` | with a reply the test model can't give put first in the Reporter's replies in the demo's `providers/mock.yaml` and the demo opened again, Weekly report's Run now (Routines reached through Library on the rail) says "Run started" (else `RUN_NOT_STARTED`) and its run fails, and the Inbox's "Weekly report failed at …" row starts with a 48px round, filled tile holding the bell, with no badge (`studio-click-test.chips-bell-look`); a missing row (`NO_NOTICE`) notes what Runs says of Weekly report's run; the file goes back as it was, pass or fail. It runs before step 69 turns history on, so Run now starts from the saved files and asks for no version first |
| 69 | Changes lists plain rows | `source-control.plain-lists`, `kit.plain-row-size`, `kit.list-plain-edges` | in a 1280 × 800 window, Changes opened from Places, after Turn on history (which makes no version, so every demo file is a change), has a first row at least 56px high with its content 12px in, and the "Since your last version" heading's words start on screen where the row's content does (`studio-click-test.changes-plain-lists`) |
| 70 | A Ctrl-click and Ctrl Enter on a Changes row each open the item in a new tab | `source-control.change-list-new-tab`, `source-control.change-list-new-tab-key` | in a 1280 × 800 window, Changes opened from Places lists the agent Writer's row in the window's list column (`NO_ITEM_ROW`), with no tab on Writer yet (`ITEM_TAB_OPEN`); a page script scrolls the row into view (`ROW_NOT_IN_VIEW`), as the driver's Ctrl-click doesn't scroll, and a Ctrl-click on the row (`CTRL_CLICK_REFUSED`) adds one tab (`TAB_NOT_OPENED`, or `OPENED_IN_PLACE` when the row became the current one, with Writer's What changed in the content pane as after a plain click); the active tab keeps its id (`ACTIVE_TAB_CHANGED`), the tab right after it is named "Writer" (`ITEM_TAB_NOT_NEXT`) and the content pane shows what it showed (`WHAT_CHANGED_OPENED`); the step closes the new tab with a click on it and Ctrl W (`TAB_NOT_CLOSED`) and, when the close left another tab active, clicks the tab that was active back (`ACTIVE_TAB_NOT_BACK`), then a page script moves the focus to the row (`ROW_NOT_FOCUSED`) and Ctrl Enter (`KEYS_REFUSED`) must do the same, and that tab is closed too (`studio-click-test.changes-new-tab-step`). Cmd, a middle click, a row under "Other files" and a version's row in History are checked by the feature's own tests |
| 71 | Pull requests is a section of Changes' list | `shell.list-column-sections`, `source-control.rail-entry` | in a 1280 × 800 window, Changes opened from the rail shows a "Pull requests" row below its list in the list column; clicking it keeps Changes' list there with the row marked as where you are, and no sidebar beside it lists Pull requests (`studio-click-test.changes-pull-requests`) |
| 72 | Help shows below Changes' list | `shell.help-menu`, `shell.rail-frame` | in a 1280 × 800 window, Changes opened from the rail shows its list in the list column with a "Help" row below it, after the "Pull requests" row; the row opens the Help menu, and Escape closes it (`studio-click-test.changes-help-row`) |
| 73 | The runs table's rows, a failed run on its canvas, and the run page in a narrow pane | `runs.runs-table-rows`, `runs.run-canvas-looks`, `runs.run-canvas` | in a 1280 × 800 window, Runs' table, while Support reply's and Weekly report's runs are both today, has no sides round a day's rows and a 1px line between two runs of one day, or a note when no day has two (`NO_RUNS_TABLE`, `ROWS_BOXED`, `NO_ROW_LINE`); Runs filtered to Weekly report opens the run the notice bell's step made fail on its canvas (`NO_FAILED_RUN`, `RUN_NOT_ON_CANVAS`), whose "Run failed" strip is as wide as the content pane's header, from its left edge, and at least 48px high (`NO_FAILED_STRIP`, `STRIP_NOT_ACROSS`, `STRIP_TOO_LOW`); at 1024 × 800, where the pane is narrower than 720px, the run shows on the run page with its own `h1` (`RUN_NOT_ON_PAGE`), then the window gets its size back (`studio-click-test.run-canvas-failed`). How the strip looks needs a person |
| 74 | Agents, Workflows and Routines are sections of the Library's list | `shell.list-column-sections`, `library.rail-entry` | in a 1280 × 800 window, the Inbox and then Library opened from the rail, Library shows Agents, Workflows and Routines rows below its list in the list column; clicking Agents keeps the Library's list there with the row marked as where you are, and no sidebar beside it lists any of the three (`studio-click-test.library-sections`) |
| 75 | The Library's list column | `library.list-column` | in a 1280 × 800 window, the Inbox and then Library on the rail open the Library's page, whatever page the steps before left in the tab: its list is in the window's list column, at most 380px wide to within a pixel, and the page beside it draws its content pane and no list (`studio-click-test.library-list-column`) |
| 76 | Ctrl Enter on the rail's Inbox opens it in a new tab next to the active one | `shell.rail-new-tab-key`, `kit.rail-button-new-tab-key` | in a 1280 × 800 window with the active tab on Runs and no tab on the Inbox (`INBOX_TAB_OPEN`), a page script moves the focus to the rail's Inbox (`INBOX_NOT_FOCUSED`) and Ctrl Enter (`KEYS_REFUSED`) adds one tab (`TAB_NOT_OPENED`, or `OPENED_IN_ACTIVE_TAB` when the active tab shows the Inbox as after a plain Enter); the active tab keeps its id (`ACTIVE_TAB_CHANGED`), the tab right after it is named "Inbox" (`INBOX_TAB_NOT_NEXT`) and the focus is still on the rail's Inbox (`FOCUS_LEFT_INBOX`); the step then closes the new tab (`studio-click-test.rail-new-tab-key-step`). What the announcer says, Cmd Enter, a held key and an entry with no page are checked by the shell's and the kit's own tests |
| 77 | WSL sets up from the parts the pre-release holds | `settings.agent-sandbox-setup-download`, `settings.agent-sandbox-state` | with no sandbox part beside the app, Settings › Agent sandbox shows Needs setting up; Set up the sandbox downloads the parts its pins name and ends Ready, and the note names the bytes downloaded and the release; a part beside the app fails as `PARTS_BESIDE_APP`; Not available or Restart needed is "skipped", saying the runner can't run WSL 2 (`studio-click-test.sandbox-setup-step`) |
| 78 | Open in new window on a rail entry opens its own window, once | `shell.rail-entry-window`, `studio.src-tauri.focused-apps` | on the workspace, Inbox on the icon rail (`NO_INBOX_IN_RAIL`), Shift F10 and the menu's "Open in new window" (`NO_MENU`) open a window the shell labels `inbox` (`NO_WINDOW`), titled "Inbox · <workspace> · Halonic Inbox" (`WRONG_TITLE`) and with no icon rail (`RAIL_SHOWN`); the same menu item picked again on Studio's window opens no second one (`SECOND_WINDOW`); the step then closes every `inbox` window and goes back to Studio's (`studio-click-test.rail-entry-window-step`) |
| 79 | At a tablet's width the rail shows each entry's name under its icon | `shell.rail-tablet` | in a 768 × 800 window, the rail shows names (`NO_RAIL_NAMES`), one under each entry (`ENTRY_WITHOUT_NAME`) and Settings (`NO_SETTINGS_NAME`); the window gets its size back, 800 × 600, also a tablet's width, so the step's screenshot is the rail's tablet capture (`studio-click-test.rail-tablet-step`). How the names look needs a person |
| 80 | On a phone-width window, More lists the rail's other entries in its order, then Settings | `shell.more-page` | in a 1280 × 800 window the step reads which of Code, Library and Changes the rail shows; at 480 × 800, More in the bottom navigation opens the More list, whose rows are those entries in the rail's order, then Settings, and no other (`NO_PHONE_WINDOW`, `NO_MORE_TAB`, `NO_MORE_PAGE`, `MORE_NOT_AS_RAIL`); the window gets its size back (`studio-click-test.more-page-step`) |
| 81 | A Ctrl-click on the rail's Inbox opens it in a new tab next to the active one | `shell.rail-new-tab`, `kit.rail-button-new-tab` | in a 1280 × 800 window with the active tab on Runs and no tab on the Inbox (`INBOX_TAB_OPEN`), a Ctrl-click on the rail's Inbox (`CTRL_CLICK_REFUSED`) adds one tab (`TAB_NOT_OPENED`, or `OPENED_IN_ACTIVE_TAB` when the active tab shows the Inbox as after a plain click); the active tab keeps its id (`ACTIVE_TAB_CHANGED`) and the tab right after it is named "Inbox" (`INBOX_TAB_NOT_NEXT`); the step then closes the new tab (`studio-click-test.rail-new-tab-step`). The window has one tab then, so this tells "after the active one" from "before it" or "on another page"; "right after it, not at the end of the strip" is checked by the shell's `tab-set.test.ts`. A middle click and what the announcer says are checked by the shell's own tests |
| 82 | The rail follows a change made outside Studio once the window comes to the front | `studio.folder-facts`, `shell.rail-entry-appears`, `shell.rail-entry-announce` | in a 1280 × 800 window with the tab on Library, a page script removes the demo's one code file, `examples/refund-question.json`, through the shell's file commands and sends the window its focus event, and Code leaves the rail (`CODE_STAYED`); the script writes the file back, pass or fail, and sends the event again, and Code is on the rail again (`CODE_NOT_BACK`) in an entry marked as one that appeared (`NO_FADE_MARK`), and the polite live region says "Code is now in the sidebar." (`NOT_ANNOUNCED`) (`studio-click-test.rail-front-step`). How the fade looks needs a person |
| 83 | Code opens from the rail | `files.rail-entry`, `files.code-page`, `files.code-list-chips`, `files.code-pane-header`, `studio.folder-facts` | in a 1280 × 800 window, Library on the rail, then Code there, opens Code's page, whatever page the steps before left in the tab: the "Code" title over the tree in the list column, the Show chips with All and Problems, and "No file open" in the content pane; "writer" in its Search files and a click on `writer.agent.yaml`'s row show the file's head in the pane, its name as the heading over `hubs/support/agents` (`studio-click-test.code-page-step`) |
| 84 | Code's Changed chip lists the file with the assistant's changes to review | `files.code-list-changed-chip`, `studio.workspace-file-review` | in a wide window, Library on the rail closes the Code page step 83 left open; a page script seeds a review record for `writer.agent.yaml`, then Code on the rail opens its page again and shows the Changed chip with "1 file to review"; with Changed picked, "writer" in Search files shows the file's row, which opens the file in the pane with its review bar, and Accept file takes it away (`studio-click-test.code-changed-chip-step`) |
| 85 | A file with the assistant's changes to review shows its review bar | `files.ui.file-review`, `studio.workspace-file-review` | a page script seeds a review record for `writer.agent.yaml` through the shell's file commands; in a wide window, the sidebar's Files view opens the file, whose tab shows the review bar, and Accept file takes it away (`studio-click-test.file-review-steps`) |
| 86 | A folder without workspace.yaml opens as a code folder, with Code on the rail | `studio.folder-facts`, `studio.desktop-rail-entries` | in a 1280 × 800 window, the workspace menu's **Open a folder…** (`NO_OPEN_FOLDER_ROW`) opens the shell's folder picker, which the step reaches through Windows UI Automation to pick the folder `Acme billing code` it made in Documents, with a README and `src/main.ts` and no `workspace.yaml` (`FOLDER_NOT_PICKED`); it presses **Trust** if the trust check shows, and the rail then shows Code (`NO_CODE_IN_RAIL`) and no Library (`LIBRARY_IN_RAIL`). It runs after every other step but step 87, as the window stays on that folder (`studio-click-test.code-folder-open-step`) |
| 87 | Home's Get set up offers Add an agent to this folder in a code folder without items | `first-run.code-folder-offer`, `kit.setup-steps-mark`, `shell.home-open-chat` | in a 1280 × 800 window on the code folder step 86 leaves open, Home on the icon rail (`NO_HOME_IN_RAIL`) shows Get set up's row **Add an agent to this folder** (`NO_OFFER`) with a plus, not a number, in its circle (`OFFER_NOT_PLUS`); opening it opens a new chat in Home's content pane (`NO_CHAT`) whose box holds "Add an agent to this folder" (`BOX_NOT_FILLED`). It runs last and needs step 86 (`studio-click-test.code-folder-offer-step`) |

Steps 4 to 8 cover the Connections requirements (`requirements/connections-steps.md`, HAL-18868).
They and steps 9 to 37 come straight after Connect Paperclip: the restart after a failing step used
to sign step 3's connection out (HAL-19027), so a failure in between would fail them too. Step 6
restarts the app on purpose, whatever the step before did, and checks the sign-in survives it: the
board's acceptance for HAL-18910 on every preview build. Not covered, because the click test can't bring them about on a real install: the list
failing (`connections.list-retry`), a signed-out or expiring key, and a keychain that refuses the key.

Steps 9 to 37 are the rest of the phase 1 list on the connected Paperclip (HAL-18354), which the
suite seeds itself, with the Messenger's list column and pins (steps 11 and 12, HAL-20955) and
another account's pins (step 13, HAL-21348) after Messenger, then the Team below the chats in the
window's list column (step 14, HAL-21416), which lists the connected Paperclip's agents, so it runs
before Disconnect (HAL-22081) and needs step 10's message, and quick ask's box (step 18,
HAL-20826), quick ask while Paperclip can't be reached (step 19, HAL-21526) and the card kinds
(steps 20 to 32, HAL-19002),
a request to connect an app (step 33, HAL-21370)
and a card Halonic can't run (step 34, HAL-21313) after the Start menu shortcuts, then Send feedback
while Studio is offline (step 35, HAL-21363), the feedback overlay's box over the Help menu (step 36,
HAL-21543), and Disconnect last. Steps 38 to 41 are the Studio basics
(HAL-18866), steps 42 to 45 Settings
(HAL-18867). Close workspace
ends the basics because it leaves the window on Welcome; a later step that needs a workspace, such
as each Settings step, opens the demo again from there. Steps 46 and 47 are Try it (HAL-18869);
they come straight after Settings so they find step 1's chat in that reopened demo. The Build chat
has no step: the desktop app doesn't load the Assistant feature. Step 48 puts Writer in Codex
for the Model page's check (HAL-18930) on the page Try it leaves open, and back on Halonic. Step 49
renames Writer in its name field and reads the "Also updates" line under it (HAL-20298) on that same
page, then puts the name back with Esc, so no later step meets a renamed Writer. Step 50
opens the other places (HAL-18870), so its page visits come after Try it has read the chat.
Steps 51 to 54 come after it: step 51 closes and reopens the demo (HAL-20621), step 52 wins the
first run in a phone-wide window and runs it again (HAL-22577), then answers its Run again card, so
step 53, which wins the first run and runs it again in a wide window (HAL-22406), still finds
nothing waiting: both run while nothing waits yet, as their Run again shows only then
(a step 52 that fails leaves its run waiting, so step 53 then fails as `OTHERS_WAITING` too), and
step 54 (HAL-20621) leaves
its run waiting in the Inbox. Step 55 reads the Inbox's list column (HAL-20772) in the Inbox step 54
leaves open, step 56 reads the Runs list's column (HAL-21158), and step 57 reads the waiting count
on the rail's Inbox (HAL-21413) while that run still waits. Step 58 filters the Runs list in the
window's list column (HAL-21418), which holds step 54's run. Step 59 starts four runs of its own and reads Home's Needs you (HAL-22439). Step 60 clicks Messenger on the rail (HAL-21060) and reads that the window has one
list column, then opens Library again, because Messenger's list takes the places' room there.
Step 61 reads the file tree (HAL-20764): it switches the sidebar from the places to
Files, and back to Studio when it is done.
Steps 62 to 64 check the kit's Menu, Toast, Dialog and Tooltip on the installed app (HAL-20752,
`requirements/kit-steps.md`). Steps 62 and 63 use the sidebar's Files view too: Code's own entry in
the rail shows only for a workspace with a code folder inside (`studio.folder-facts`), which the
demo has through its `examples/` folder.
Step 65 checks the rail's landmarks in the wide window (HAL-20944). It clicks nothing, so it leaves
the window as it found it, at the window's earlier size.
Step 66 walks the first run in a phone-wide window (HAL-22374, gaps G1 and G2 of HAL-22363). It
clears the first run's state so the demo starts it again, and ends with Set up later, so no
first-run bar stays over the steps after it. It closes the demo to reach Welcome; a close and
Open demo keep the demo's history, so its place doesn't depend on step 69.
Step 69 measures Changes' plain rows (HAL-21397). It turns on the demo's history, so it comes after
the other places' steps; the steps after it don't change the demo's history, and the file tree
leaves out `.git`.
Step 70 Ctrl-clicks Writer's row in that list and then presses Ctrl Enter on it (HAL-22658): each must open Writer in a new tab right after the active one and leave the content pane as it is, and the step closes each tab again. It needs a changed agent, workflow or routine, which the list has while history is on with no version, so it runs right after step 69.
Step 71 opens Pull requests from the row under Changes' list (HAL-21417). It reads only where the row
and the list show, so it works whether history is on or not.
Step 72 finds Help below that list, after the Pull requests row, and opens and closes its menu
(HAL-21703): from 900px the list takes the places' room, and Help stays with it.
Step 75 reads the Library's list column (HAL-21710). It clicks the Inbox on the rail first, for the same reason step 83 clicks Library first: Library's entry holds Agents, Workflows and Routines as well as its page.
Step 76 moves the focus to the Inbox on the rail and presses Ctrl Enter (HAL-22641): it is step 81's check with the press made on the keyboard, so it clicks Runs first and closes the new tab again the same way. A page script moves the focus, as a person's Tab does, and reads afterwards that it stayed on the Inbox. The installed app's own browser engine decides what Ctrl Enter does to a button, which no unit test can show.
Step 77 sets up the WSL sandbox from the parts the pre-release holds (HAL-22125), which is
HAL-20595's check that a release without the parts beside the app downloads them. The workflow
turns WSL on first. The step comes late, as agents may run in the sandbox once it's ready, and before
Code's steps. When the runner can't run WSL 2 it is "skipped" with why, and
the run exits 1 as for any step that didn't pass.
Step 78 opens the Inbox's own window from its menu on the rail (HAL-22569, on Inbox since HAL-22694) and closes it again, so the desktop app doesn't reopen it at its next start.
Step 79 makes the window 768 × 800 and reads the rail's names (HAL-22564); its screenshot, at the window's own 800 × 600, is the rail at a tablet's width. Step 80 reads the More page (HAL-21422) in a window as narrow as a phone, which the desktop app shows the phone layout in. Step 81 Ctrl-clicks the Inbox on the rail (HAL-22416): it clicks Runs first, as a tab already on the Inbox is only named again and no second one opens, and it closes the new tab again with a click on it and Ctrl W. Step 82 changes the demo's folder past Studio's own saving, as another program does, and sends the window the focus event it gets when it comes to the front, since WebDriver can't put another program's window in front of Studio's and Studio's back again. It runs right before Code's steps, which read the rail after the file is back.
Step 83 clicks Code on the rail (HAL-21076): it shows there for the demo the same way. It clicks Library first: Code's entry holds file tabs as well as its page, and a click on the selected entry leaves the tab as it is (HAL-21448).
Steps 84 and 85 each seed a change to review in the demo's Writer file and accept it again: step 84
through Code's Changed chip (HAL-21371), step 85 through the file's tab in the Files view (HAL-21350).
Step 86 opens a code folder through the shell's folder picker (HAL-22571), and the window stays on that folder, so only step 87 comes after it: it opens Home there and reads Get set up's offer for a code folder without items (HAL-22574).
Not covered: a toast with two actions on one row (`action` and `secondAction`, HAL-21125). Studio
shows one only after a failure the click test can't bring about on a real install (a save that
failed, a routine that couldn't start, an update that didn't install), so the kit's own tests check
that row.
Not covered either: the phone's reactions (`remote.phone-reactions`, its Add a reaction button in
the chips' row, HAL-21363). They are on the phone's screen of a paired computer, which runs on a
phone, not in the Windows app; the desktop app can't open it, and its Settings › Remote stays hidden
until the host's pairing service lands, so the runner has no phone to pair. `remote`'s own tests
check them.
Step 68, a routine's failed run in Notices (HAL-20794), comes before step 69 turns the demo's
history on: with history on and no version, Run now asks to make Weekly report live first, and
that version would hold only the routine's file, so the run couldn't start (HAL-21233).
The app opens at 800 × 600, a narrow window
where the sidebar sits behind ☰ Places and the tabs fold into "1 open tab ▾", so each basics step
sizes the window to 1280 × 800 first and gives it its size back afterwards (HAL-19048).

Each step names, in its file, the requirement ids it checks (`requirements`), and the results table
shows them in its Requirements column. The package's tests fail when a step names none, or an id
that isn't a requirement file in the repo (HAL-18862). A new step names its requirements the same way.

After a failing step the suite restarts the app (it stops every Halonic process, starts Halonic from
its shortcut again and attaches) and goes on, so one run lists every failure. A step that needs an
earlier one that didn't pass is "skipped", and so is a step that finds the computer can't do what it
checks, with why in its note; if the app won't restart, the rest are "not run". A
step marked `restartsFirst` (step 6) gets the same restart before it runs. A
failure's code is the words file's name for
the error line on screen, such as `LIST_FAILED`. The expected text comes from the features' words
files (their `./words` entry points), so a copy change moves the test with it. Text no entry point
exports (place names, the Try it chat's words, the demo's agent) is in `screenText`, and Settings'
words in `settingsText`; `words.test.ts` checks each is still in its file.

Step 3 approves the sign-in as the test Paperclip's board. Studio opens the approval page in a
browser, and only that page's address holds the challenge's secret, so Studio reaches the
Paperclip through a recording proxy (`src/paperclip-board.ts`) that keeps the challenge from
Paperclip's answer.

## Example

On the Windows runner, with `msedgedriver` on `127.0.0.1:9515` and the policy set to
`--remote-debugging-port=9222` (PowerShell):

```powershell
$env:HALONIC_DEVTOOLS = '127.0.0.1:9222'
$env:HALONIC_SHORTCUTS = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"
$env:PAPERCLIP_URL = 'http://127.0.0.1:3100'
$env:CLICK_TEST_OUT = 'click-test'
$env:CLICK_TEST_BUILD = '9115b95'
pnpm --filter @halonicjs/testing-studio-click-test click-test
```

Steps 4 to 37 need step 3. Steps 9, 10, 20 to 33 and 37 also check their click through the test
Paperclip's API, not only on screen. Step 37 checks that the test Paperclip refuses the key Studio signed in
with, which the suite reads from the recording proxy.

Results: `click-test/results.json`, `click-test/results.md` and `click-test/screenshots/NN-step.png`.
To test an older build with today's suite: `gh workflow run studio-preview.yml -f build-ref=<commit>`.
Such a run reuses the installers an earlier run built from that commit (the
`halonic-installers-<commit>` artifact, kept 7 days), so a change to the suite alone skips the build.

To post a run's table and screenshots on a Paperclip task, an agent runs, from the repo root, with
its own `gh` and its run's Paperclip key in the environment (CI never holds one):

```sh
pnpm exec node tooling/paperclip/src/cli/post-click-test.ts <run id> <task, such as HAL-18317>
```
