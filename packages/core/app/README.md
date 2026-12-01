# @halonicjs/app

The headless app kernel: command bus, event bus, service registry, workspace-wide undo and the routine scheduler service. No React.

- **Layer:** core
- **Owner:** liam
- **Public API:** `@halonicjs/app`. It re-exports `@halonicjs/kernel-base`, the yaml-free part
  the engine loads (model text fencing, listed tools, spend, connector factories)

Everything belongs to **one open workspace** (`WorkspaceScope`) and is
disposed with it, because one window can hold several workspaces.
Device-wide settings such as the theme live outside any scope.

| Part | What it does | Requirement |
| --- | --- | --- |
| `CommandBus` | typed commands, exactly one handler each | `app.command-bus` |
| `EventBus` | typed events, listeners in order, one failing listener stops nothing | `app.event-bus` |
| `ServiceRegistry` | services by typed key, disposed newest first | `app.service-registry` |
| `WorkspaceScope` | the three above for one workspace, closed together | `app.workspace-scope` |
| `WorkspaceFiles` | unsaved changes by path, `save()` through the `DefinitionStore` | `app.workspace-save` |
| `HostSettings` | the settings kept where Halonic runs (assistant, sandbox default): each with a check and a fallback, saved one at a time, put back to the fallback with `reset` (which removes the saved value), changes made elsewhere reported by key, also those made during `load` | `app.host-settings` |
| `UndoHistory` | one workspace-wide undo, 200 steps, typing in one file is one step | `app.workspace-undo` |
| `openWorkspace` | a scope with the files service and `workspace.save`, `undo`, `redo` | `app.workspace-save` |
| `SecretService` | sets, removes and lists secrets for `halonic secret`: refuses `token-key` and `halonic_token_*`, keeps `serve-password` only as a hash and only when typed twice (at most 1024 characters), reasons never repeat a value | `app.secret-service` |
| `RoutineScheduler` | starts due routine runs on each `Scheduler` tick, idempotently, with catch-up | `app.routine-scheduler` |
| `TokensRoutine` | once a UTC day, on the routine ticks, reports the tokens in `tokens.yaml` due for a notice (30 days) or a review (7 days); the day is kept in `Coordination` | `app.tokens-routine` |
| `RoutineOverlap` | what a routine does with a due time while its run is going: skip, queue or allow | `app.routine-overlap` |
| `QueuedTimes` | a routine's queued due times (count, first, last), read with `RoutineScheduler.queuedTimes()` without a tick | `app.scheduler-reads-queue` |
| `SkipRecord` | a routine's skipped due times with the reason, read with `RoutineScheduler.skippedTimes(key)`; late runs get `trigger.catchUp`; a target that can't start is `target-unavailable` with `why`, checked before the overlap rule (`app.scheduler-skip-target-unavailable`); a refused start is `start-refused` with the refusal's `sentence` (`app.scheduler-keeps-refused-starts`); `SkipRecords` reads them from a host's `Coordination` | `app.scheduler-keeps-skips` |
| `workspaceRoutineScheduler` | a `RoutineScheduler` on the real routines tick, filling `{{trigger.at}}` and `{{trigger.lastRun}}` | `app.workspace-routines` |
| `placedRoutines` | every routine file of a loaded workspace with its hub, for the routine scheduler's `routines` | `app.placed-routines` |
| `liveVersionOf` | a workspace's live version: `history-off` without version control, `none-yet` without a commit, else the latest commit on the current branch | `app.live-version` |
| `liveState` | whether an item's saved file is the live one: `never-versioned`, `live`, or `not-live` with the date of the live version; `live` for every item with history off. It ignores the fields in `actsAtOnce` (a routine's `enabled`) | `app.live-state` |
| `LiveRoutines` | the routine scheduler's `routines` and `targetUnavailable`: each live routine, with `enabled` and being there from its saved file, and whether its target can start | `app.scheduler-live-routines`, `app.scheduler-skip-target-unavailable` |
| `RoutineList` | a workspace's routines with the trigger in words, the next run and the newest run each started | `app.routine-list` |
| `routineVersions` | one routine for its page, live and saved, with the saved file's problems and its live state | `app.routine-versions` |
| `ChatService` | chat outside a run: model turns through `RunExecutor.chatTurn`, the chat's tools run here, results fed back | `app.chat-turn-loop` |
| `defaultTurnLimit` | an answer makes at most 16 model turns unless given 1 to 64, and runs the last turn's tools before it stops | `app.chat-turn-limit` |
| `ChatAnswerRequest.signal` | Stop: passed on to the model turn and tools, a late model answer dropped, the calls left get a "Not run" result | `app.chat-stop` |
| `ChatAnswerEnd` | a failed or stopped answer says whether a tool already ran, which decides "Try again" | `app.chat-failure` |
| `ChatAnswerListener` | each model turn, tool call and added message as it happens, for the chat's status line | `app.chat-progress` |
| `AgentPlacement` | where an agent's harness runs: a sandbox unless a person chose this computer for the file as it is now (`chosenAt`: when) | `app.agent-placement` |
| `RunHistory.listRuns` | the newest real runs that match a filter, 20 unless a limit says otherwise, and how many match in all | `app.run-list` |
| `RunHistory.showRun` | one run, real or test, by its full or short id: the summary worked out from its log, and the log, oldest first | `app.run-show` |
| `RunHistory.findRun` | the run a typed id points to: the full id or the short id (`shortRunId`: the last 6 characters, and a child run's part after them, such as `7k2m9p.3.1`), in any case; the list is checked first, so a full id in capitals finds the run as stored on Windows; none, or several with the same end | `app.run-short-id` |
| `halonicCommand`, `startRunCommand`, `isWindowsFolder` | a `halonic` command Studio shows to copy, with `--dir` and the folder right after the command's words, each one shell word (`shellWord`); a drive folder as WSL names it (`/mnt/<drive>/…`), no command for a network share; `startRunCommand` gives none for any Windows folder | `app.halonic-command` |
| `RunHistory.hasTestRuns` | whether a workspace has test runs, so an empty run list can say it has only those | `app.run-list-facts` |
| `RunHistory.sends` | what a run sent and may have sent, and whether it made a tool call, so the list says it as the receipt does | `app.run-list-facts` |
| `runStanding`, `runWait` | where a run stands (running, needs you, waiting, done, failed, stopped at its budget, cancelled) and what it waits for, first that applies: approvals, a child run, a wait step, a timer | `app.run-standing` |
| `moneyAmount` | an amount in the workspace's currency: two decimals, three below one cent, "under €0.001" for less | `app.money-amount` |
| `runSteps` | the steps a run reached, from its log: each step's state, its agent, and how it ended (done, failed, answered) or where it is now (waiting for an OK, a child run, an answer or a time, or running) | `app.run-steps` |
| `RunEvents.sendEvent` | sends an event to a run only while it waits for it, answering the oldest waiting item; refuses with `RunEventRefused` otherwise | `app.run-send` |
| `lookUpWorkflow` | the workflow a typed id or `hub/id` points to; none, or several hubs with that id | `app.workflow-lookup` |
| `WorkflowRuns.startRun` | starts the workflow a typed id or `hub/id` points to and follows the run; none or several start nothing | `app.run-start` |
| `WorkflowRuns.follow` | a run's whole log until it ends or waits after a `seq`, missing no event; a signal stops following | `app.run-follow` |
|  | subscribes again after the last event when the stream breaks, at most 3 times in a row without a new event | `app.run-follow-resubscribe` |
|  | an aborted signal also cancels the run, when the executor can; `RunFollowStopped` says whether it did | `app.run-cancel-on-abort` |
| `FollowOptions.onEvent` | each event as the follow reads it, oldest first, so a surface can draw while the run goes | `app.run-follow-events` |
| `TrustService.check` | is a workspace trusted: its fingerprint against its record, which covers its connectors, harness agents, local integrations and model providers (where a provider's key is sent); a grant only on a match | `app.trust-service` |
| `TrustService.checkPlugin` | the same for a plugin folder, whose record never shrinks; `grantPlugin` saves a person's trust | `app.plugin-trust` |
| `PluginService.load` | finds every plugin folder at the top of the profile's plugin folder, sorted by name, and reads, checks and trust-checks each (`TrustService.checkPlugin`): a plugin with its trust status, or a `broken` one with every problem, or one whose trust record can't be read. A link or special file where a folder should be is broken; a file there is left out; one plugin never stops the others. It throws only when the plugin folder itself can't be listed | `app.plugin-service` |
| `PluginService.settings` | a plugin's setting values, kept per computer in the profile's `RecordStore`: each saved one that still fits its setting, else the `default`, and none for a `secret` setting (its value goes to `Secrets`); `saveSettings` replaces them only when every value fits a declared setting and every required one is set, otherwise it saves nothing and gives every problem by setting, an empty required one as "fill this in" | `app.plugin-settings` |
| `PluginService.secretNames`, `pluginSecretNames` | the name each secret a plugin declares is kept under in `Secrets`: `plugin__<id>__<secret>`, so a plugin reads only secrets stored for it; no workspace can pick the prefix; the loader and a local tool's `env` read through it, and the agent host keeps a handed-over secret under it | `app.plugin-secret-names` |
| `localToolConnectorConfig` | the connector config of one local tool, from the manifest as checked for the session: a script's program and its path in the session's copy, or `npx -y <name>` / `uvx <name>` with the trust record's pin; then `args`; settings as `env` text, a required one without a value refused as `settings-not-set`; secrets as `secretEnv` under their `Secrets` names; `network` as the sites | `app.plugin-local-tool-config` |
| `PluginService.forget` | deletes a plugin's setting values and compacts the collection; its trust, secrets, install record and folder stay. `remove` does all of it | `app.plugin-settings` |
| `PluginService.remove` | removes a plugin by its id, in this order: its trust (only when the entry is a real folder, never for a link), every secret it declares now or declared when it was added (deleted with the host's `deleteSecret`), its settings and install record, then its entry in the plugin folder (a link itself, never what it points to). A secret that can't be deleted stops it, naming the secret and the reason and never a value, and the rest stays, so removing again finishes the job; an id that isn't one folder name is refused before anything is touched | `app.plugin-remove` |
| `PluginService.tools`, `ui` | the declared tools of every trusted plugin (the backend's set first, then each local tool's, each with its `risk` and `untrusted`) and the `ui` of every trusted plugin that has one; a plugin that is new, changed, unreadable or broken gives none | `app.plugin-contributions` |
| `PluginConnector` | one connector for all of a trusted plugin's parts, its backend and each local tool: lists each part's declared tools only, sends each call to the part that declares the tool, and when a part can't start leaves out only its tools and tells the host once, with a code (the local tool's state, `settings-not-set` from `LocalToolSettingsNotSetError`, `not-trusted` or `failed`); `pluginPartUnavailableReason` gives that code for an error, also from the `cause` of an error a connector wrapped it in; the listing fails only when every part does | `app.plugin-connector` |
| `openPluginConnector` | the connector of a plugin a workspace names as `plugin: { id }`, for the CLI and the agent host: opens nothing until its first use, then reads the plugin and checks the person's trust once (`PluginConnectorNotTrustedError` when it doesn't cover the folder now) and joins its backend and each local tool in a `PluginConnector`, with new local tools for every connector; tells the host which part can't start and why | `app.plugin-connector-opening` |
| `PluginBackendStart` | before a trusted plugin's backend starts, also after an idle stop, reads the folder again and checks the plugin is `trusted` for exactly these files, then starts the runner through the start gate with those files; `PluginBackendNotTrustedError` otherwise; `pluginBackendChoices` gives the settings and stored secret names it starts with | `app.plugin-backend` |
| `pluginTrustContent`, `pluginTrustChanges`, `pluginTrustSections` | what a plugin's trust record keeps (manifest, hosts, secrets, sign-ins, tools, local tools, file hashes), what changed since, by section, and the sections of its trust check under one set of headings: "Tools for agents", "Programs", "Secrets", "Sign-ins", "Addresses", "In Studio"; a section only when it has something | `app.plugin-trust-content`, `app.plugin-trust-changes`, `app.plugin-trust-sections` |
| `pluginFileChanges`, `pluginSourceFileChanges` | the files added, changed and removed between two copies of a plugin, and between an added plugin's copy and the folder it was copied from, read as adding reads it | `app.plugin-source-changes` |
| `signInTrustLine`, `signInTokenHostWarning`, `signInTokenHostDiffers`, `declaredSignInTrustFacts`, `pluginClientSecretHosts`, `pluginClientSecretNames` | the board's words for a plugin's sign-in in every trust check and on the plugin page, its facts from the sheet before the settings are set, and where its client secret may go | `app.plugin-sign-in-trust` |
| `PluginService.add` | adds a plugin from a source folder through a `FolderReader`: checks it as `readPluginFolder` does (folder name aside), places the checked bytes through the `PluginFolderWriter` as the folder named by its id, and saves a record (source, time, file hashes, secret names; when `replace` replaces a plugin, also every secret name the replaced one's record kept or its folder declared, so a later Remove deletes them). A source that can't be read or checked, or has an unsafe name, is `broken` and nothing is written; an id already there is `taken`, unless `replace` is set and the id matches. It never trusts the plugin | `app.plugin-add` |
| `registerPluginCommands` | the plugin operations on a workspace's bus, for Studio: `plugins.list`, `plugins.add`, `plugins.trust` (only for the plugin's own fingerprint), `plugins.revoke` and `plugins.remove`; it gives back a function that removes them, and throws, leaving the bus as it was, when one already has a handler | `app.plugin-commands` |
| `PluginLocalTools` | a trusted plugin's local tools on this computer: `state()` is `ready`, `needs-desktop-app` on a host with no sandbox, or `sandbox-unavailable` with the sandbox's reason; `connector(set)` reads the plugin folder again before every session and refuses with `PluginLocalToolNotTrustedError` unless the plugin is `trusted` as it is now and with the grant it was loaded with, then opens a session with the profile the host prepared and the plugin's grant on the first call (the host's `release` for that session runs once it has closed or failed to open), and a new one on the call after the session ended; a session without a proven fence is closed and its call fails as `sandbox-not-fenced`; with MXC in use and counted as a fence (`mxcFencesLocalTools`, off), a tool that allows no site opens in MXC and one with any site fails as `network-needs-srt`; without a sandbox its calls throw `LocalToolUnavailableError` and the plugin still loads | `app.plugin-local-tools`, `app.plugin-local-tool-release` |
| `readPluginFolder` | reads and checks one plugin folder: refuses over 2,000 files and folders, over 50 MB, a link or special file, or a folder without exactly one of `plugin.yaml` and `integration.yaml`, before any byte is read; then reads the manifest and runs its checks before any other file, so a plugin they refuse is never hashed, and counts the bytes it reads, so a file that grew past 50 MB since the listing stops the reads; hashes every file and parses the manifest from the bytes it hashed | `app.plugin-folder` |
| `readIntegrationFolder` | reads one local integration's folder in a workspace: refuses a link or special file anywhere, over 2,000 files and folders or over 50 MB, before any byte is read; hashes every file with `integrationCodeDigest` and parses `integration.yaml` from the bytes it hashed | `app.integration-folder` |
| `TrustedRunnerStart.start` | starts a local integration's runner through the start gate only when the workspace's trust check is `trusted`, names the folder, and the folder hashes now to the trusted `code`; and the connector isn't paused for that code; throws `IntegrationNotTrustedError` or `ConnectorPausedError` and starts nothing otherwise, at every start | `app.trusted-runner-start` |
| `ConnectorPauses` | the connectors paused for the code they had when their runner was blocked for an undeclared host or a leak, in a record store of their own in the profile; a pause counts at once, only a new code trusted again or a removal lifts it, and pauses that can't be read start nothing | `app.connector-pause` |
| `knowledgeHitForModel` | a search hit as the model gets it, with title and snippet inside the untrusted fence; a hit whose `ref` is over 512 characters (`maxKnowledgeRefLength`) is dropped, so the model never gets it | `ports.untrusted-knowledge` |
| `knowledgeDocForModel` | the same for a whole document: title and content fenced, and a document whose `ref` is over 512 characters dropped | `ports.untrusted-knowledge` |
| `ReviewService.accept` | one change on an item page: accept moves the baseline, `reject` writes it back; stale changes change nothing | `app.review-accept-reject-change` |
| `ReviewService` Try it | a step whose program would read the workspace from disk can't be tried while Try it holds back a file that isn't an item: a stdio connector the trust record doesn't pin, or an agent in a harness other than Halonic's own loop; it is listed as can't-try (`needs-left-out-change`) naming that file. For an agent, the whole item can't be tried | `app.try-it-programs-see-try-it-source` |
| `runSourceFor` | the files a run reads: Run, routines, triggers and calls read the workspace at the live version's commit (`VersionSource`), Try it and Test read the saved files, as does every run with history off; a program a live run starts from the workspace folder, such as an unpinned stdio connector's script or a harness agent's working folder, reads the saved files on disk, changes that aren't live yet included (a known v0.1 limit); none to start while history has no version yet; the run's workspace carries that commit as its version | `app.runs-read-latest-version`, `app.run-keeps-its-version` |
| `runVersionOf` | what a run records on `run.started` as the version it read: the live version's commit and `versionDate`, the date that version was made, or the saved files; `WorkflowRuns.startRun` takes it as `version`, and the routine scheduler asks `runVersion` (`LiveRoutines.runVersion`) as each run starts | `app.run-records-its-version` |
| `RunProposals.open` | one worktree for a top-level run that can write workspace files, at the run's version commit, in the version control adapter's worktree folder (never inside the workspace); with history off, a copy of the saved files in Halonic's data folder instead (the `copies` option, `RunCopies`): a base left as it was and the run's side, the only folder it writes in, leaving out `.git/`, `.halonic/` and what the store won't serve, failing with `WorkspaceTooBigToCopyError` when the workspace is too big to copy, and with loading's `invalid_input` error for a folder or file the account may not read; refuses a second one for the run; the same folder again after a restart | `app.run-proposal-worktree`, `app.run-proposal-unreadable` |
| `RunProposals.removeLeftovers` | at start, keeps the worktrees of runs the engine hasn't ended and removes the worktree, record and proposal ref of every other run that never finished its end, and every worktree no record holds; ended runs' proposals stay | `app.run-proposal-worktree` |
| `RunProposals.end` | when a run ends (done, failed or cancelled) having changed files, commits the worktree to `refs/halonic/proposals/<runId>` on the run's version commit, records the proposal with every file undecided and removes the worktree; with history off, the proposal is the files the run added, deleted or modified, with no commit and no ref, and both sides of the copy keep only those files; no change, or only ignored files, leaves no ref and no record; it reports a failure and never throws | `app.run-proposal-end`, `app.run-proposal-history-off` |
| `RunProposals.accept` | accepts undecided files of a proposal, one by one or all: each is written with `expected` set to its digest at the run's base (a deleted file goes to the trash); a file changed since stays undecided under `changedOnDisk`, and `compare` gives the base, saved and run texts; the files and the decisions record come back as one undo step (none when nothing was written) | `app.run-proposal-accept` |
| `RunProposals.reject` | marks undecided files rejected and leaves the saved files alone; the decisions record, before and after, is one undo step | `app.run-proposal-reject` |
| `RunProposals.restore` | Undo or Redo of a proposal step, writing each file back only while it still holds what the step left; the rest are listed under `changedOnDisk` and keep their decision, and the files written back get the step's decision. A later decision on one of the step's files keeps all of it from coming back (`decidedAfter`); one on another file of the run doesn't | `app.run-proposal-accept` |
|  | Accept and restore refuse any file inside `.git/` or `.halonic/`, a path the assistant may never write and one the store won't serve (a symlink), listed under `refused` as `under-git`, `under-halonic` or `outside-workspace`, marked not applicable; nothing of it is written, and accepting starts nothing | `app.run-proposal-trust` |
| `RunProposals.settle` | once the toast has gone and no file is left undecided (a file that may never be written counts as decided), deletes the run's proposal ref, keeps the decisions record marked settled and returns `settled`, so the run's steps leave the undo history; returns `open` and changes nothing while a file is undecided; a settled proposal takes no more Accept, Reject or Undo | `app.run-proposal-done` |
| `RunProposals.settleExpired` | settles every proposal whose run finished 30 days ago or more as expired (its undecided files were not reviewed), deletes the ref a crash left on a settled one, and returns the runs settled now; call it at start and once a day | `app.run-proposal-done` |
| `RunProposals.isUnavailable` | true for an open proposal whose ref was deleted outside Halonic: its texts can't be shown, and Accept, its parts and Compare throw `ProposalUnavailableError` and write nothing; a settled proposal is never unavailable. The proposal service reads the run's texts only through one seam, `ProposalTexts` (`src/run-proposal-texts.ts`), never through version control directly | `app.run-proposal-unavailable` |
| `ProposalRecordLock` | the `recordLock` option of `RunProposals`: holds a run's record lock around every read and write of the run's record, after this process's turn, so two processes that open the same records (the engine and `halonic proposals`) never write over each other's decision; without it, only this process's turns keep them apart | `app.run-proposal-record-lock` |
| `RunProposals.removeUnavailable` | removes an unavailable proposal: keeps its record, settled as unavailable, with each file still undecided left as not reviewed; refuses one whose ref is still there | `app.run-proposal-unavailable` |
| `ProposalFolders` | the engine's proposal folders on the run proposal service, in the shape of the engine's `RunProposalFolders` (the engine declares it, so it depends on no app service): `open` makes the folder of a top-level run that writes workspace files at the commit of the version its start names (`ProposalFolderRun.version`), or as a copy of the saved files when the run read those or names no version, and gives an open run its folder again; `folderOf` finds it, also after a restart; `end` ends it as `RunProposals.end` does and never throws; `start(openRuns)`, before the engine starts any run, ends the folders of runs the engine already ended, then removes what is left of ends that couldn't finish, and keeps the folders of `openRuns` | `app.run-proposal-folders` |
| `ConnectionSettings` | each connector's "allow sending", off without settings; only a person changes it, tool calls get the read side only | `app.connection-settings` |
| `ConnectorFactories` | the connector factories a host serves, one per transport kind (a second for the same kind is refused): `create` connects a workspace's connector with the factory for its transport, trust grant unchanged, and names the connector when none serves it; `listTools` reads what a connector lists, then closes it, also when the listing fails; `connectorConfigOf` turns a connector file into the factories' config, with no `pin` | `app.connector-factories` |
| `connectorBaseEnv` | the variables of the app's own environment a local connector program gets without its connector naming them: program lookup, home, user, temp and locale, the person's proxy, certificate and library folders, and on Windows the system folders, any letter case; a value starting with `()` is left out | `app.connector-base-env`, `app.package-manager-variable` |
| `connectorInheritedEnv` | the base and each variable the connector names in `inheritEnv` that is set, matched in any letter case on Windows and kept as written there; a value starting with `()` is left out, and a name that says it holds a secret is never taken | `app.connector-inherited-env` |
| `readToolListing` | the tools a server lists, checked, rebuilt and named `<source>__<name>`, with their texts marked untrusted, and the refusals | `ports.untrusted-tool-listings` |
| `readListedTool` | one listed tool checked and rebuilt, with its texts marked untrusted, or why it is refused; for a caller that keeps the server's names | `ports.untrusted-tool-listings` |
| `workspaceRisksOf` | the `workspaceRisks` for `readToolListing` from a connector file's `tools`: `read` for each tool its `read` list names and `approve` doesn't | `ports.untrusted-tool-listings` |
| `toolForModel` | the tool definition the model gets, with every text a server wrote inside the untrusted fence | `ports.untrusted-tool-listings` |
| `toolResultForModel` | the text the model gets for a tool's result: inside the untrusted fence when the tool's results are untrusted, as every listed tool's are | `ports.untrusted-tool-listings` |
| `fencedTextsNotice` | the fixed system prompt line saying who wrote the fenced texts (tool descriptions, tool results, passages), when a model request holds any | `ports.untrusted-tool-listings` |
| `checkToolCall` | refuses arguments the offered parameters don't name, and asks before a tool above `read` runs | `ports.untrusted-tool-listings` |
| `checkOutsideRunCall` | a connector call from chat runs only if the lists allow it, sending is on for `send`, and `checkToolCall` wouldn't ask | `app.outside-run-connector-gate` |
| `refusalStatusLine` | one line of plain text for a refusal in the integration status, never for the model | `ports.untrusted-tool-listings` |
| `fenceUntrusted` | puts outside text inside the untrusted fence, which holds when the text holds its markers | `ports.untrusted-tool-listings` |
| `checkPinVersion` | refuses a `ConnectorPin` whose version isn't one exact version, such as a tag (`latest`) or a range (`^2.3.1`) | `app.connector-pin-version` |
| `checkResolvedVersion` | refuses a resolved package or version other than the pin's | `app.connector-pin-version` |
| `readPackageSpec` | reads `name@1.2.3` (npm) or `name==1.2.3` (PyPI), and refuses no version, a tag, a range, a URL or a git source | `app.connector-pin-spec` |
| `isPackageRunner` | whether a command starts `npx`, `uvx` or another runner, any folder, case and ending, or via a shell; 10c's `unpinned` too | `app.package-runner-launch` |
| `checkPackageRunnerLaunch` | refuses an inexact pin, a pin on a shell or other non-runner, and a pinned launch whose args or `env` could change what runs | `app.package-runner-launch` |
| `revertParts` | sets some parts of an item's YAML back to a reference (latest version, assistant's baseline or run's base), keeping the rest | `app.revert-parts` |
| `describeWorkflowChange` | one line per changed step or workflow field, each with the parts to undo it and the lines that can't be undone before it | `app.change-line-parts` |
| `describeAgentChange` | one line per changed agent field or method, each with its part; instructions, access and sandbox marked important | `app.change-line-important` |
| `describeRoutineChange` | one line per changed routine field, each with its part; what it runs marked important | `app.change-line-important` |
| `nameFromId` | an id as a name for an item or step without a name field: `page-oncall` → "Page oncall" | `app.change-line-parts` |
| `describeItemChange` | any kind: the workflow, agent or routine describer, or one "Changed", "New" or "Deleted" line without parts | `app.change-parts-cut` |
| `describeFileChange` | what changed in one workspace file from its two texts: the kind from where it sits, `describeItemChange`'s lines with Important first, or one line without parts for a file that isn't an item, doesn't read, or changed only in comments | `app.change-file-lines` |
| `newItemFields` | a new item's fields from its text, each with the label an edited item's line gives it (a skill's as the Library names them), without the id; nothing for a file no kind places or a text that doesn't read | `app.new-item-fields` |
| `instructionTrust` | whether a run's instruction pin is the one a person trusted, or an ask that names the files added, removed and changed | `app.instruction-trust` |
| `InstructionTrustService` | reads the trusted pin from the profile's store and checks a run's pin against it; saves a pin only when a person trusts it; a record it can't read or that isn't the agent's asks, with the reason | `app.instruction-trust-service` |
| `DoctorService` | the lines of `halonic doctor`, checked at the same time, with the summary and whether it exits 1; no provider is called over the internet; a check that hasn't answered after 5 seconds (`doctorCheckLimitMs`, on the host's `timers`) is a warning `TimedOutLine`, and the other lines still come | `app.doctor-service`, `app.doctor-time-limit` |
| `workspaceLine` | the Workspace line: a warning when trust is needed, or when the workspace is on a Windows drive under WSL (`windowsDrive`, such as `/mnt/c`), or has more files than Studio watches (`tooManyFilesToWatch`, the limit) | `app.doctor-workspace`, `app.doctor-workspace-drive`, `app.doctor-workspace-watch` |
| `nodeLine` | the Node.js line, only when the host found a `NodeProblem` (`windows-node-in-wsl`, or `windows-pnpm` with its path); always a warning, never failed | `app.doctor-node` |
| `networkLine` | the Network line, only when the host found a `NetworkProblem`: `proxy-not-http` with the variable and the scheme, or `proxy-unusable` with the variable and the setting's own reason. The host reads it without any network call and passes it as `DoctorService`'s `network` option; always a warning, never failed | `app.doctor-network` |
| `profileLine` | the Profile line, only when the host found a `ProfileProblem`: `profile-in-workspace` with the variable that put the profile in the workspace, or `workspace-in-profile` with the profile's path as the person reads it. The host passes it as `DoctorService`'s `profile` option; always failed, and counted with the problems (HAL-15201) | `app.doctor-profile` |
| `modelsLine`, `harnessesLine` | the Models line (shown only in a workspace with model aliases: a provider on this computer that doesn't answer is failed, an alias whose provider has no stored key is a warning, never a call over the internet) and the Harnesses line (an agent's harness that isn't installed, or in a version Halonic doesn't support, is a warning; with settings folders, a harness with no sign-in for an agent is one too; never failed) | `app.doctor-models`, `app.doctor-harnesses`, `app.doctor-agent-sign-in` |
| `secretsLine` | the Secrets line, only while a secret a run needs isn't set (failed) or the store couldn't be asked about it (warning), each with what uses it (`SecretUser`: a connector, provider or routine); never a value | `app.doctor-secrets` |
| `diskLine`, `sandboxLine`, `mxcLine` | the Disk line (free space, what Halonic's data takes and the run logs' part; a warning under 1 GiB, never failed), the Sandbox line (ok with its capabilities, or failed with the check's reason code) and the MXC line (only where the computer offers MXC: its state and whether the person chose it; anything but in use is failed when they chose it, and a failed trust check is a warning when nobody did) | `app.doctor-disk`, `app.doctor-sandbox`, `app.doctor-mxc` |
| `doctorSummary` | the failed lines as problems and the warnings as warnings; only a failed line makes `halonic doctor` exit 1 | `app.doctor-summary` |
| `ResourceReport` | read once when the host asks, through the `ResourceProbe`: the engine's memory and that of every process below it, the size of each data folder the host names, the free space (the disk is low under 1 GiB) and the models each local provider has loaded; a part that can't be read carries its error and the rest is still given; no timer. It also lists what running and waiting runs wait for, oldest first, with overdue ones marked | `app.resource-report`, `app.resource-report-waits` |
| `detectLocalModels` | which models Ollama on this computer has downloaded, for the first run's model screen: `one`, `several` (in Ollama's order), `none-downloaded`, or `not-found` with the cause; never throws. It asks a `DownloadedModelSource`; `ollamaDownloadedModels` reads Ollama's `/api/tags` answer, without `:latest`, and `ollamaDownloadedModelSource` makes the source from the request (`readOllamaTags` in `@halonicjs/adapter-http-kit`) | `app.local-models-one`, `app.local-models-several`, `app.local-models-none-downloaded`, `app.local-models-not-found`, `app.local-models-ollama-list` |
| `SandboxChoiceService`, `defaultBackendOrder` | the active sandbox backend from the person's saved setting (`SandboxSettingStore`): the backend it names, `none`, or with no setting the first of the platform's default list that passes (`srt-wsl` only on Windows, `srt` elsewhere). Each backend reports its state, reason, limits and the residuals seen at this start. Every backend runs its trust check (a canary session) first, and when it fails it stays off until Halonic starts again, with nothing run in another backend in its place | `app.sandbox-choice` |
| `NoSandboxService` | the person's "no sandbox" choice: `choose()` saves `none` with the time and app version, `takeBack()` deletes it, and no command line flag can run without the sandbox | `app.no-sandbox` |
| `ModelChoice`, `firstRunProviders`, `keyProblem`, `testTimeLimitMs` | what the first run's model screen lets a person pick (a key for Anthropic, OpenAI or Gemini, or a model Ollama has downloaded), the one table of each provider's file and cheapest current general model, the check that pasted text can be a key (empty, spaces inside, a web address, the wrong start), and the test's time limit (5 s for a key, 180 s for a local model) | `app.model-choice-not-a-key`, `app.model-choice-test-call` |
| `modelTestRequest`, `readTestReply`, `testOutcome` | the one tiny test call, shaped like Acme's Sorter step, and what its answer or error means: `ok`, `key-refused`, `no-credit`, `offline`, `provider-error`, `local-not-answering` or `local-not-usable`. A key passes on any answer; a local model only on one of the Sorter's labels | `app.model-choice-ok`, `app.model-choice-key-refused`, `app.model-choice-no-credit`, `app.model-choice-offline`, `app.model-choice-provider-error`, `app.model-choice-local-not-answering`, `app.model-choice-local-not-usable` |
| `choiceEdits` | the file texts that save a tested choice, without writing them: the provider's file when it is missing, the `default` alias (dropping the old model's description, params and price) and, on the key path only, Local only off; with the facts for the "Changed …" line and the secret name to save the key under. A provider file the choice can't use stops it | `app.model-choice-alias`, `app.model-choice-provider-file`, `app.model-choice-local-only` |
| `noSandboxLine` | the No sandbox line of `halonic doctor`: a warning with the time, the version and the limit codes `no-file-fence` and `no-network-fence`, only while the choice is `none` | `app.doctor-no-sandbox` |
| `runTrustCheck` | a backend's check, then one canary session whose probes must all be blocked while both controls work and the fence proof is `fenced`; otherwise exactly one failure code from a closed list | `app.sandbox-trust-check` |
| `sandboxStartWords`, `isSandboxStartReason` | the one words module for a sandbox that can't start: per reason code a catalogue key, the reason, the fix, the fix as a Callout sentence, the fix for a phone and a docs key, so the Inbox, the run page and the run controls read the same sentence; an unknown code reads as `other`; the words are placeholders until HAL-1784 | `app.sandbox-start-words` |
| `sandboxStartCheck`, `SandboxStartCheck`, `sandboxStartCheckKey` | wraps the host's raw sandbox check for a screen's "Check again": it answers only ok, or the reason code (`other` for an unknown one); the check's own sentences come along only for `other`, as `details` for Copy details | `app.sandbox-start-check` |
| `runnerFence` | the fence status of plugin and integration code: `not-fenced` with the reason `windows` on Windows, `not-fenced` with the check's reason when the check fails, `stopped` when the session's fence proof isn't `fenced`, else `fenced`; with `noSandbox` always `not-fenced` with `no-sandbox` | `app.runner-fence`, `app.runner-fence-no-sandbox` |
| `runnerUnfencedWords` | the reason, fix and docs link Studio shows for plugin or integration code that runs without the sandbox, one table for every `runnerFence` reason: `windows` points to WSL 2, `no-sandbox` to Settings › Agent sandbox, the others use the sandbox's own words; a code it doesn't know reads as `other` | `app.runner-unfenced-words` |
| `UnfencedRuns` | runs plugin or integration code without the sandbox only when the status, asked before every start, is `not-fenced` and the saved yes is for that same reason; otherwise `needs-yes`, and `stopped` never runs; Take back removes the yes and stops every run without the sandbox | `app.unfenced-runs` |
| `noUnfencedRunConsent` | the consent store for a host that offers no yes to run without the sandbox, which today is the `halonic` command for plugin backends: it never holds a yes, so `UnfencedRuns` answers `needs-yes` wherever the fence isn't there, and a file placed in the profile by hand starts nothing | `app.no-unfenced-run-consent` |
| `RunnerStartGate` | the one way plugin and integration code starts: it asks the check again at every start and decides with `UnfencedRuns`: `fenced` starts in the fenced sandbox and stops it again if the fence proof isn't `fenced`, `allowed` starts in the launcher's sandbox, `needs-yes` and `stopped` start nothing | `app.runner-start-gate` |
| `RunnerStartGate.status()` | what a start would decide now, from the same fenced sandbox, check and saved yes, for the trust check and Settings; it starts nothing. Not free of effects: like a start, it removes the saved yes once the computer is in the sandbox, which is intended | `app.runner-start-gate-status` |
| `RunnerStartGate.allow(reason)` | saves the user's yes only when `reason` is why code runs without the sandbox at that moment, and answers it; `null` and nothing saved for any other reason or a computer in the sandbox. A host saves a yes only through this | `app.runner-start-gate-status` |
| `ReviewService` | the assistant's file changes kept for review in the profile, never in the workspace: `propose`, `proposeDelete`, `accept` and `reject` by file, part or all, `restore` for Undo, `changesIn`, `itemsWithChangesToReview` (sorted by path, each with its card), `tryItSource`, and `check` on open and when files change outside Halonic. It refuses any path inside `.git/` or `.halonic/` (in a code folder, given `layout`, all but a kind's place in its `.halonic/`), and in an untrusted workspace anything but Halonic item files; what it writes then is marked untrusted until the record goes. `proposalRefusal` and `isNeverWritten` give that rule, so the Build chat's read tools keep to it too | `app.review-record`, `app.review-items-to-review`, `app.review-on-open`, `app.assistant-no-git-or-halonic`, `app.assistant-untrusted-items-only`, `app.untrusted-changes-held` |
| `pinnedRunnerArgs` | the arguments to start a pinned package runner with: each value of `-p`, `--package`, `--from`, `--with` or `--spec` that names the pin's package is set to the pin's version, and nothing else is changed | `app.pinned-runner-args` |
| `reviewListedTools` | one review of a source's listed tools for Studio and the CLI to format: tools with an approval ("Changed") before those without ("Not approved"), the refused tools with why, and tools their server keeps changing, shown but not asked about | `app.listed-tool-review` |
| `CommandBus.call`, `EventBus.subscribe`, `plainDataProblem` | the app boundary a second client (a web or phone renderer, maybe in another process) uses: a command as a message `{ id, command, args }` answered by a reply that never rejects (`ok: true` with the result, or `ok: false` with the error's name and message, also for a result that isn't plain data), and every event as an envelope `{ id, seq, event, payload }` numbered from 1 without gaps, its id starting with the workspace's location (and `#<openId>` when the host passes `openId`, so ids stay unique after a reopen). `@halonicjs/adapter-app-stdio` carries these over stdio. Only plain data crosses: what survives `structuredClone` and JSON unchanged. This package's tests check every command result and event payload (`src/plain-data-guard.test-helper.ts`); `@halonicjs/testing-headless-app` does the same for a feature's | `app.boundary` |
| `appBoundarySpec`, `appBoundaryVersion` | the boundary's messages, written once with `@halonicjs/schema-kit`: the TypeScript types come from them, and so does `spec/app.schema.json` (`$id` `…/app/v1.schema.json`), which a test keeps equal to the code (`SPEC_WRITE=1` rewrites it). A breaking change needs `v2`, or `pnpm check api-specs` fails against `spec/released/` | `app.boundary` |
| `pageOf`, `changesBetween`, `ListRange`, `ListPage`, `ListChange` | lists read by range: `count` items (at most 500) from a position, or older or newer than an item's id, answered with the items, the position, the total and the next cursors; a change names added, updated and removed items by id instead of resending the list | `app.ranged-lists` |
| `Route`, `formatRoute`, `parseRoute`, `RouteTable`, `navigationAt`, `navigatedTo`, `navigatedBack`, `navigatedForward`, `registerNavigationCommands` | navigation as data: a route is `{ view, params }` with string params, and its stable text form `view?name=value&…` (names sorted, values URI-encoded) is what a deep link carries. Features register their views in a `RouteTable`. A window's or tab's history is plain data `{ entries, position }` that the host holds, at most `maxNavigationEntries` (100) routes, and the `navigated*` functions return a new one. `registerNavigationCommands` adds `nav.go` (`{ route, replace? }`), `nav.back`, `nav.forward` and `nav.current`, and sends `nav.changed`; a route that doesn't parse or names no registered view comes back as a `RouteProblem`, never thrown | `app.navigation-routes` |

## Example

Opens a made-up `acme` workspace, edits one file, saves it and undoes the
edit. This example is [`examples/edit-save-undo.ts`](examples/edit-save-undo.ts),
which `src/example.test.ts` runs and checks.

```ts
import type {
  DefinitionStore,
  DefinitionWatch,
  Digest,
  RemoveResult,
  WriteResult,
} from "@halonicjs/ports";
import { openWorkspace, workspaceFilesKey } from "@halonicjs/app";

const agentPath = "hubs/acme/agents/clerk.agent.yaml";

/**
 * Stands in for the platform's `Digest` adapter. The example never writes
 * with `expected` and the assistant changes nothing, so the bytes don't matter.
 */
const digest: Digest = { sha256: async () => new Uint8Array(32) };

/**
 * A few lines of in-memory store. Core may not use an adapter, so this stands in
 * for the memory adapter; a real store also refuses unsafe and private paths.
 */
class MapStore implements DefinitionStore {
  readonly location = "memory:acme";
  private writes = 0;

  private readonly files: Map<string, string>;

  constructor(files: Map<string, string>) {
    this.files = files;
  }

  async list(): Promise<string[]> {
    return [...this.files.keys()].sort();
  }
  async read(path: string): Promise<string | null> {
    return this.files.get(path) ?? null;
  }
  async version(): Promise<string> {
    return `v${this.writes}`;
  }
  // The example saves without `expected`, so this store always writes.
  async write(path: string, content: string): Promise<WriteResult> {
    this.files.set(path, content);
    this.writes++;
    return { status: "written" };
  }
  async remove(path: string): Promise<RemoveResult> {
    this.files.delete(path);
    this.writes++;
    return { status: "removed" };
  }
  // Nothing else changes the map, so there is nothing to watch.
  async watch(): Promise<DefinitionWatch> {
    return { close: async () => {} };
  }
}

/** Opens a made-up `acme` workspace, edits one file, saves, then undoes, and describes each step. */
export async function runExample(): Promise<string[]> {
  const store = new MapStore(new Map([[agentPath, "name: Clerk\n"]]));
  const scope = openWorkspace({
    store,
    reviewRecords: new MapStore(new Map()),
    digest,
    isTrusted: () => true,
    onListenerError: (error) => {
      throw error;
    },
  });
  const files = scope.services.get(workspaceFilesKey);
  const lines: string[] = [];
  // What a step left behind: the file in the store, what the workspace shows, and what is unsaved.
  const report = async (step: string): Promise<void> => {
    const unsaved = Object.keys(files.pending);
    lines.push(
      `${step}: store ${JSON.stringify(await store.read(agentPath))}, workspace ${JSON.stringify(await files.read(agentPath))}, unsaved: ${unsaved.length === 0 ? "nothing" : unsaved.join(", ")}`,
    );
  };
  // Every change and save sends an event; the labels tell what happened.
  scope.events.on("files.changed", ({ label }) => lines.push(`event: ${label}`));
  scope.events.on("files.saved", ({ paths }) => lines.push(`event: wrote ${paths.join(", ")}`));

  await report("opened");

  files.change("Renamed the agent", { [agentPath]: "name: Senior Clerk\n" });
  await report("edited");

  const saved = await scope.commands.execute("workspace.save");
  lines.push(`workspace.save wrote ${saved} file`);
  await report("saved");

  // Undoing the edit changes what the workspace shows and marks the file unsaved; the store keeps the saved text.
  await scope.commands.execute("workspace.undo");
  await report("undone");

  await scope.close();
  return lines;
}
```

### Adding a feature command

A feature adds its own commands and events with `declare module` on
`AppCommands` and `AppEvents`, then registers the one handler of each command.
This example is [`examples/feature-command.ts`](examples/feature-command.ts),
which `src/feature-command-example.test.ts` runs and checks.

```ts
import { type CommandSpec, WorkspaceScope } from "@halonicjs/app";

// A feature adds its commands and events to the workspace's own lists, so
// every name and payload is checked where it is used.
declare module "@halonicjs/app" {
  interface AppCommands {
    "agents.create": CommandSpec<{ name: string }, string>;
  }
  interface AppEvents {
    "agents.created": { id: string };
  }
}

/** Registers a made-up `agents.create` command, runs it once, and describes what happened. */
export async function runExample(): Promise<string[]> {
  const scope = new WorkspaceScope({
    location: "memory:acme",
    onListenerError: (error) => {
      throw error;
    },
  });
  const lines: string[] = [];
  scope.events.on("agents.created", ({ id }) => lines.push(`event: created ${id}`));

  // Exactly one handler per command; it answers the id of the new agent.
  scope.commands.register("agents.create", ({ name }) => {
    const id = name.toLowerCase().replaceAll(" ", "-");
    scope.events.emit("agents.created", { id });
    return id;
  });

  const id = await scope.commands.execute("agents.create", { name: "Senior Clerk" });
  lines.push(`agents.create answered ${id}`);

  await scope.close();
  return lines;
}
```
