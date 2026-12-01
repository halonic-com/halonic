# Checks

Every pull request runs the same checks as `pnpm verify --full`.
`pnpm verify` runs the fast checks and then typecheck, lint and test for the
packages your change affects. Agents and anyone on a shared machine don't run
it, or `--full`, locally; see [Running checks on your
machine](#running-checks-on-your-machine).

| Command | What it does |
| --- | --- |
| `pnpm verify` | everything below, for the affected packages (`--full` for every package, as CI does) |
| `pnpm check [rule …]` | our own repo checks (table below) except `trace`; with rule names, only those |
| `pnpm check:enqueue` | before you queue a PR: merges the latest `origin/main`, checks the subject that will land (the title, and a one-commit branch's commit subject), then lockfile, typecheck of every package, format spec tests, process-starts and requirement guards |
| `pnpm check:leaks` | the leak guard over the working tree; see [leak-guard.md](leak-guard.md) |
| `pnpm check:licences` | every installed package's licence, and every vendored file, against `tooling/check/licences.json` |
| `pnpm check:sbom --name <product> --version <v> --out <dir> [--package <name>] [--notices [--cargo <dir> --cargo-target <triple>]… [--gradle <file>] [--with-licence]]` | release only: writes the CycloneDX SBOM (of one package, or of the workspace without `--package`), and with `--notices` also `THIRD-PARTY-NOTICES.txt`, with the vendored files in `tooling/check/licences.json`; fails on a library that isn't in `tooling/check/dependencies.json` and that no listed package depends on. `--cargo` adds the Rust crates the Cargo workspace in `<dir>` links for each `--cargo-target` (from `cargo metadata`), and fails on a crate whose licence `<dir>/deny.toml` doesn't allow or that has no licence text. A crate that ships no licence file needs one stored in `tooling/check/licence-texts/crates/<crate>.txt`, whose first line is `<crate> <version> <source URL>`; when `Cargo.lock` moves to another version, check its licence again and update that line. `--gradle` adds the Android app's Gradle libraries from the file its `thirdPartyLicences` task writes, and fails on a POM licence that `gradle.names` in `tooling/check/licences.json` doesn't map to a shipped licence, or that has no text in `tooling/check/licence-texts/<SPDX ID>.txt`. Google's libraries under their own terms (ML Kit, Play services) are allowed only when `gradle.proprietary` names them with the terms their POM gives; they get a line with the terms' address and the `third_party_licenses.txt` their AAR carries. Every library's `META-INF/NOTICE` files (from its JAR, or the `classes.jar` of its AAR) follow its licence; BOMs (`pom` packaging) ship no code and aren't listed. `--with-licence` puts the repo's `LICENSE` and `NOTICE` at the top, for the Android app, which ships one file. A licence text printed once is not repeated: later packages point back to it |
| `pnpm check:audit [options]` | `pnpm audit` with the ignored advisories from `tooling/check/advisories-ignored.json` (see [Ignoring an advisory](#ignoring-an-advisory)); CI runs it |
| `pnpm check:bundle --target <t> <metafile>` | after a cloud runtime build: the bundle holds only our code, the provider's and `zod` ([dependencies.md](dependencies.md#cloud-runtime-bundles)) |
| `pnpm check:pr-title` | the pull request title as a Conventional Commits title (`PR_TITLE` when run locally); CI runs it |
| `pnpm check:coverage-floors <base-sha> <head-sha>` | fails when the change lowers a package's coverage floor; CI runs it (see [Coverage floors](#coverage-floors)) |
| `node tooling/check/src/cli/cloud-affected.ts --base <commit>` | whether a change touches a cloud path and so needs the live cloud suites; `--inputs-hash` prints what a live result depends on. CI runs it (`live-cloud.yml`) |
| `node tooling/check/src/cli/live-sweep.ts [--fail-on-delete]` | deletes `hlt-` live test resources older than 2 hours on the test account; CI runs it |
| `node tooling/check/src/cli/live-probe.ts` | checks that the CI token reaches the live test account and can list Workers scripts, D1 databases and R2 buckets; CI runs it before the live suites |
| `node tooling/check/src/cli/live-turn.ts` | waits until no other live-cloud run holds the test account or is ahead of this one (lowest run ID first among the runs that have a runner), so the runs use the account one at a time; goes ahead with a warning after 45 minutes, or at once if GitHub can't be read; CI runs it before the probe |
| `pnpm discover [--fix \| --check]` | writes the generated files (`pnpm install` runs it too); `--fix` also rewrites the Studio's feature list and the folder-discovery globs in `turbo.json` |
| `pnpm new package <layer>/<name>` | creates an empty package that passes every check (adapters: add `--runtime <r>`) |
| `pnpm new feature <name>` | creates an empty Studio feature and adds it to the Studio's feature list |
| `pnpm who-touches [<package>]` | the open pull requests that change a package; run it before you start |

## Running checks on your machine

Check only what you changed and let CI run the rest:

```sh
git fetch origin
HALONIC_TEST_TIMEOUT=30000 pnpm exec turbo run typecheck lint test --filter=...[origin/main]
```

Then run `pnpm check:enqueue` on a clean, committed tree right before you
queue the pull request. It is the check that catches what breaks the merge
queue.

- Outside CI, `turbo.json` caps Turbo at 2 tasks at once, and Vitest uses 2
  workers. `HALONIC_TEST_WORKERS` changes the workers (it applies in CI too).
  CI sets `TURBO_CONCURRENCY` itself.
- `HALONIC_TEST_TIMEOUT` (milliseconds) raises the timeout of every test and
  hook. On a busy machine a fast test can get no CPU for 5 seconds and fail
  with Vitest's default. CI sets 30000 for its loaded jobs (the merge base's
  tests, the scaffold job and the Windows tests); a real hang still fails.
- To reproduce one failing test, run only its file, in its package folder:
  `pnpm exec vitest run <file> --coverage.enabled=false --maxWorkers=1`.

## `pnpm check` rules

| Rule | Fails when |
| --- | --- |
| `packages` | a package's name doesn't follow from its folder; it isn't `private` (unless listed under `published` in `tooling/check/policy.json`); it doesn't declare `"halonic": { "layer", "owner", "coverage" }` or its coverage floor is below its layer's (see below); its `exports` expose more than `.` (and `./api` and `./service-keys` for features, and the subpaths listed for it under `extraExports` in `policy.json`) or point at a test file; an internal dependency isn't `workspace:*`; a core package is missing from `coreOrder`; `apiTypes` lists a package that isn't core; `toolingUsesCore` lists a package that isn't a tooling package in this repo |
| `agents-md` | a package has no `AGENTS.md`, its `Owner:` or `Layer:` line differs from `package.json`, or its purpose line is still the `pnpm new` placeholder |
| `layers` | a dependency or an import breaks the layer table below; a relative import leaves its package; an import goes past another package's `exports`; core, host or Studio code uses Node APIs; non-test code imports a test file; core, host or Studio code loads code the check can't follow (`import(x)` or `require(x)` with a computed name, `createRequire`, `process.getBuiltinModule`, `/// <reference types\|lib>`, `eval(…)` or `Function(…)`, a global object's `process`, `require`, `Buffer`, `eval` or `Function`, and `process.binding`, `process._linkedBinding` or `process.dlopen`); a feature uses another feature other than through its `/api` or its React-free `/service-keys` |
| `dependencies` | an external dependency isn't in `tooling/check/dependencies.json`, is used outside its `allowedIn` packages or `layers`, doesn't use a `catalog:` version, or is dev tooling outside `devDependencies`; an entry doesn't fit its category; a catalog version isn't a plain version (`1.2.3`, `^1.2.3`, `~1.2.3`); an `overrides:` key isn't in `overrides-allowed.json` (or isn't `parent>child` at the catalog version, or has no override); `resolutions`, `packageExtensions`, `patchedDependencies` or named catalogs are used. See [dependencies.md](dependencies.md) |
| `deny-toml` | `apps/studio/src-tauri/deny.toml`: `[licenses] allow` differs from `shipped` in `licences.json`, or an `[advisories] ignore` entry has no reason, no or several expiry dates in its reason, a date that has passed or is more than 90 days out, or repeats an ID |
| `advisories` | `tooling/check/advisories-ignored.json` has an unknown field, a missing or thin reason, a bad advisory ID or date, a repeated advisory, an expired entry or one expiring more than 90 days out; or an advisory is ignored anywhere else (`auditConfig` and `ignoreGhsas` in the workspace file, an `--ignore` on an audit command in a workflow or `package.json`) |
| `names` | a file or path contains a package name in the `@halonic` or `@studio` npm scope. Both scopes belong to someone else |
| `features` | `apps/studio/package.json` doesn't list exactly the folders in `packages/studio/features/`. Fix with `pnpm discover --fix && pnpm install` |
| `catalog-hashes` | a package that declares `"halonic": { "catalog": { "export": "<name>" } }` (the stepper catalog, `packages/core/action-catalog`) has a committed `src/catalog.generated.ts` that doesn't list exactly its `src/<group>/<name>.ts` files, each with the SHA-256 of its current source and of the files it reaches through relative imports, or an entry file isn't named in lowercase words joined by hyphens. Fix with `pnpm discover --fix` and commit the file |
| `file-size` | a source file has more than 500 lines (a warning above 300; a warning for functions above 60). On a pull request, a file the change grows must also stay at 480 lines or fewer (`prHeadroomLines` in `src/rules/file-size.ts`), so two pull requests that each pass can't together push it over in the merge queue; CI compares with the main commit the merge ref is built on (`SIZE_BASE`), and a local `pnpm check` with where your branch left `origin/main` (`git merge-base`), so a branch behind `main` isn't blamed for what `main` changed since. Locally, a new file counts once you `git add` it. The merge queue and `main` keep the plain 500. Generated files and fixtures are exempt, and so is a barrel whose statements are all re-exports (`export … from`, `export * from`, `export type … from`, each with a quoted path, with comments between them): it holds no code and grows a line with each feature. One statement of its own (a declaration, an import, a local `export { x }`) makes the whole file count |
| `lockfile` | a `pnpm-lock.yaml` entry has no sha512 hash, or comes from a tarball URL, git, a local folder or another registry. The only exception is the Node runtime from `devEngines`, which must come from the Node.js release hosts with a hash per platform |
| `absolute-paths` | docs, code or config hold an absolute path from one machine, such as a Windows user folder or a Linux home folder. Tests and fixtures are exempt |
| `versions` | the Studio app's version in `apps/studio/src-tauri/tauri.conf.json`, the `[workspace.package]` table of its `Cargo.toml` or a workspace crate in `Cargo.lock` differs from `apps/studio/package.json`, or a crate sets its own version instead of `version.workspace = true`. Fix with `pnpm version:sync` |
| `changesets` | a `.changeset/*.md` file names another package than `@halonicjs/app-studio` (only the Studio app has a version, the CLI included), or asks for a bigger step than `patch`. The allowed step is the rule's `maxBump` setting, raised only when the board approves a minor release on a release card |
| `invisible-characters` | docs, code, config or tests hold a character nobody can see: a format character (zero-width, bidi control, tag letter, byte order mark), a variation selector, or a control character other than tab, line feed and carriage return. Emoji with their joiners and selectors, and other visible non-ASCII such as umlauts or CJK, are fine. Write such a character as an escape (`\u202E`) in code; name it in words in docs |
| `conflict-markers` | a tracked file holds a line git writes for a merge conflict: one starting with `<<<<<<< ` or `>>>>>>> `, or `=======` alone. Inside a comment or a Markdown file these pass typecheck and tests. Resolve the conflict and remove the lines; a test that needs one builds it from parts (`"<".repeat(7)`). Binary files are skipped |
| `environment-secrets` | a job in `.github/workflows/` reads a secret other than `GITHUB_TOKEN` (or passes `secrets: inherit`) without its own `environment:`. A repository secret reaches a run from any branch of the repository, and that branch's copy of the workflow decides what to do with it. Give the job an environment limited to the branches or tags that need the secret, and keep the secret there. Whether the environment is limited is a repository setting the check can't see. A secret a pull request's own run must read (so no `main`-only environment can hold it) carries `# environment-secrets: allow <reason>` on its line, which the reviewer of `.github/` checks |
| `markdown-tables` | a Markdown table is padded to equal column widths, so one longer cell rewrites every row and two pull requests that each add a row conflict in the merge queue. Fix with `pnpm check:tables`, which writes `\| a \| b \|` rows |
| `tracker-links` | a Markdown file links to the task tracker (a link target starting with `/HAL/issues/`). Readers outside the team can't open it. Write the task id as plain text (`HAL-136`), and link the requirement or ADR that records the substance if the reader needs it. Code blocks and code spans are exempt |
| `docs-readers` | a test reads a doc under `docs/` by a path out of its package (after `../`, or joined to `findRepoRoot()`), and `docsReaders` in `tooling/check/src/lib/affected-tests.ts` doesn't list the test's package for that doc, so a change to the doc wouldn't run the test. Also fails on an entry naming a package whose tests don't read the doc, or a doc that doesn't exist, and when a listed package's `test` or `test:…` task in its `turbo.json` doesn't list `$TURBO_ROOT$/<doc>` as an input (CI's cache would replay those tests when only the doc changes). Add or remove the package in the doc's entry (a change to that file needs both guardians' signatures) |
| `notes-signed` | a decision note under `decisions/` has no signature line, a signature in the wrong form or from a key `tooling/check/approvers.json` doesn't pin, or a header the note format doesn't accept. On a pull request the branch's own note is left to the note check; in the merge queue and on `main` every note counts. The notes merged unsigned before the note check was required are listed in `decisions/liam/HAL-11244-note-record.md` and pass |
| `native-disabled` | a `.tsx` or `.jsx` file outside `packages/studio/kit` gives a `<button>` a native `disabled` attribute. A disabled button loses focus and hides why it can't be used; use the kit's Button with `unavailable={{ reason }}` (component specs 23, A1). Tests are exempt |
| `readme-examples` | a package's `examples/` file has no block in its README, or the block (the first `ts` block after the line linking to `examples/<file>`) differs from the file. Only the `../src/index.ts` import may differ: the README names the package. Fix by copying the file into the block |
| `process-starts` | a product file imports `child_process`, `worker_threads`, `cluster` or `vm` (with or without `node:`), or loads a module the check can't follow, without an entry in `tooling/check/process-starters.json`, or an entry's file no longer starts a process, or an entry has no reason or names no existing test, or a listed file starts a program without `windowsHide: true`. An entry whose file doesn't exist yet is a warning. See [process-starts](#process-starts) |
| `webview-apis` | code that Studio's page loads (the Studio app and every workspace package in its `dependencies`, `peerDependencies` or `optionalDependencies`, directly or through others) uses a web API that Studio's oldest webviews lack: `URL.parse`, which came with Safari 18 and Chromium 126, where the oldest are WebKitGTK 2.44 (Safari 17.5) and Chromium 123 (see `packages/studio/kit/README.md`). Write `new URL(…)` in a `try` instead. Tests, their `*.test-helper.ts` helpers and tool config files are exempt. The list is `tooNew` in `tooling/check/src/rules/webview-apis.ts` |
| `renderer-free` | a Studio feature's non-test `.ts` file imports `react` or `react-dom`, or a Studio package other than `@halonicjs/studio-services` imports `@tauri-apps/*` or reads `localStorage`, or a feature's `src/service-keys.ts` loads React, a `.tsx` file or its `api.ts` (also through relative imports), without an entry in `tooling/check/renderer-free-exceptions.json`, or an entry names a use its file no longer has. See [renderer-free](#renderer-free) |
| `api-specs` | a public API's `spec/<name>.schema.json` breaks its newest copy in `spec/released/` but its `$id` still names the same API version; bump the version or keep the change additive |

### The DCO sign-off

`dco` fails when a commit in a pull request has no `Signed-off-by: Name
<email>` trailer for its author's email address (how to sign off
is in `CONTRIBUTING.md`). The address is compared without regard to case,
the name may differ, and merge commits are skipped.

Commits by the agents' `halonic-dev` account need no sign-off:
Halonic certifies the DCO for them in
[`docs/legal/dco-standing-statement.md`](../legal/dco-standing-statement.md).
The rule skips a commit only when both its author address and the account
that opened the pull request are on that statement's list, so borrowing
the address in another account's pull request doesn't help. The list
lives in `coveredAccounts` in `tooling/check/src/lib/dco.ts`, and a test
keeps it the same as the statement.

The other way round, a pull request a covered account opened may hold only
that account's own commits. Any other author fails, even with a sign-off
that names it: the runner's default git identity (`Paperclip`) signing off
its own commit would otherwise slip into `halonic-dev`'s history. Agents
therefore set the identity in every clone before their first commit and
never add a `Signed-off-by` line:

```sh
git config user.name halonic-dev
git config user.email 353861737+halonic-dev@users.noreply.github.com
```

To fix commits that already have the wrong author, set the identity as
above, then re-author every commit on the branch and drop its sign-off, and
push with a lease:

```sh
git rebase origin/main --exec 'git log -1 --format=%B | grep -v "^Signed-off-by:" | git commit --amend --reset-author -F -'
git push --force-with-lease
```

CI checks the pull request's commits by setting `DCO_RANGE=BASE..HEAD`
and `DCO_PR_AUTHOR` to the login that opened it; a local `pnpm check` has
no range and skips it. To check your branch yourself:

```sh
DCO_RANGE=origin/main..HEAD pnpm check dco
```

### process-starts

Halonic never runs a file under a skill's `scripts/` folder (HAL-188). Any
code that can start a process could break that, so every such file is
listed and reviewed. `process-starts` fails when a source file imports
`child_process`, `worker_threads`, `cluster` or `vm` (with or without
`node:`) and isn't listed under `starters` in `tooling/check/process-starters.json`.
A load the check can't follow counts too, in every layer: `import(x)` or
`require(x)` with a computed name, `createRequire`,
`process.getBuiltinModule`, `eval(…)`, `Function(…)`, a global object's
`process`, `require`, `Buffer`, `eval` or `Function` (also destructured or
by a computed name), and `process.binding`, `process._linkedBinding` or
`process.dlopen` could load these modules or run code under any name.
Tests and the testing and tooling packages are exempt: they never ship.
Tool config files such as `vitest.config.ts` aren't, because shipped code
could import one.

To let a file start processes, add an entry with its repo-relative path:

```json
{
  "starters": {
    "packages/adapters/<name>/src/launch.ts": {
      "reason": "Starts stdio connectors the user configured.",
      "scriptsTest": "packages/adapters/<name>/src/launch.test.ts"
    }
  }
}
```

`reason` says why the file needs to start processes, and `scriptsTest` is
an existing test file that shows it refuses to start a file under a
skill's `scripts/` folder. An entry needs Liam's review. CI checks a pull
request against the base's list, so a new entry merges before its code, and
an entry goes in the same pull request as the code that stops starting
processes. The rule warns about an entry whose file doesn't exist yet. An
entry whose file no longer imports any of these modules (or loads one the
check can't follow) fails against the tree's own list, so that pull request
removes it, and only warns against the base's list (`--lists-from`), which
still names it until the pull request merges.

A listed file also passes `windowsHide: true` in an options object
literal to every `child_process` function it starts a program with
(`spawn`, `execFile`, `exec`, `fork` and their `Sync` forms), so the rule
fails a call with no options, or with options in a variable (HAL-13197).
On Windows the agent host runs without a console, so a console program it
starts without the option opens a console window that flashes up and
closes. Build and CI scripts in a `scripts/` folder are exempt: they run in
a terminal. The Rust shell has the same guard in clippy: see
`apps/studio/src-tauri/clippy.toml`.

CI checks a pull request against the base's list (see the policy rules
below), so a new entry merges first, in a pull request of its own, and its
code follows. Until the code lands, an entry whose file doesn't exist is
only a warning, and its `scriptsTest` isn't checked yet. Remove an entry
whose code is gone for good.

### renderer-free

The Studio is getting a second renderer (web, phone) next to the desktop
app (HAL-21548). Feature logic can only move to it when it doesn't depend on
React or on the desktop shell, so `renderer-free` keeps new code that way
(what a renderer may use instead: [The app boundary](app-boundary.md)):

- In a Studio feature (layer `studio`, name starting
  `@halonicjs/studio-feature-`), a `.ts` file may not import `react`,
  `react-dom` or a subpath of either. Keep the logic plain TypeScript and
  put what needs React (hooks, context, components) in a `.tsx` file next
  to it.
- Outside `@halonicjs/studio-services`, no Studio package may import
  `@tauri-apps/*` or read the global `localStorage` (as `localStorage`,
  `window.localStorage`, `globalThis["localStorage"]` or destructured).
  Add or use a service in `studio-services` and take it through the
  feature's ports.
- A feature's `src/service-keys.ts`, which `feature.ts` and other features
  import without loading React (HAL-21562), may not load `react`,
  `react-dom`, a `.tsx` file or the feature's own `src/api.ts`, directly or
  through a chain of relative imports. `import type`, `export type … from`
  and a lazy `import()` load nothing then, so they're allowed. The error
  sits on the `service-keys.ts` import that starts the chain and names the
  file that loads React; move the type or value into a plain `.ts` file.
  The exceptions list below doesn't apply to this.

The rule finds packages by `halonic.layer` and `name` in `package.json`,
not by folder, so it keeps working when packages move. Tests, their
helpers (`*.test-helper.ts` and `test-support/` folders), end-to-end tests
(`e2e/`) and tool config files are exempt. Comments, strings, object keys
and another object's `localStorage` property don't count.

The files that broke the rule when it landed are listed in
`tooling/check/renderer-free-exceptions.json`, one entry per file with the
uses it still has and a reason:

```json
{
  "exceptions": {
    "packages/studio/features/<name>/src/use-thing.ts": {
      "uses": ["react"],
      "reason": "Imports React (useEffect, useState) in a feature .ts file."
    }
  }
}
```

The uses are `react`, `tauri` and `local-storage`. The list only shrinks:
an entry for a use its file no longer has (or for a file that no longer
exists) fails the rule, so remove the use, and the entry once none are left,
in the pull request that fixes the file. When a listed file moves, move its
entry with it. Never add an entry for new code: fix the code instead. Adding
an entry is a guard change that Liam reviews.

## `trace`: requirements and their tests

`pnpm check trace` reads every `requirements/*.md` file,
every `verifies(…)` call in test files and every package's
`test-results/vitest.json`, which the shared Vitest preset writes on each
test run. It reads the tests that actually ran, so run the tests first.
Plain `pnpm check` leaves it out for that reason; it runs only when named.
`pnpm verify` and CI run it last, after the tests. It fails when:

- a requirement file is malformed: the heading isn't the ID its path gives,
  `Status`, `Since` or `Source` is missing or wrong, the sentence isn't in
  EARS form, or an example doesn't read "Given …, (when …,) then …"
- the same requirement ID is in two places
- a test names a requirement that doesn't exist or is retired, or names it
  with something other than a plain string
- a `verifies(…)` never ran, because the package's Vitest config doesn't
  collect its file, or a package with tests has no result file or one that
  can't be read
- an active requirement has no test that ran and passed
- a requirement's `Since` names a release that doesn't hold it (see below)

`pnpm check trace --report` also writes each package's requirement report
to `test-results/requirements.md`: every requirement, its status, its
tests and whether they passed. `pnpm verify` writes it too. The docs site
will publish it later.

The ID of `packages/core/workflow/requirements/timer-fires.md` is
`workflow.timer-fires`; in a Studio feature,
`packages/studio/features/agents/src/explorer/requirements/filter-by-hub.md`
is `agents.explorer.filter-by-hub`.

### A user-visible Studio requirement comes with a click step

A requirement for something a user sees or does in the installed Studio adds
or extends a step of the click test
(`packages/testing/studio-click-test/README.md`) in the same pull request. The
step names the requirement's id in its `requirements` list, and the click
test's own tests fail when a step names an id that isn't a requirement file.
`trace` doesn't check that a user-visible requirement has a step; the reviewer
does. A requirement with nothing a user sees (an engine rule, a package
detail) needs no step: say so in the pull request's Requirements section.

### What `Since` says

`Since` is the version that first ships the requirement. A requirement
written after the last release tag isn't in any release yet, so it says
`Since: unreleased`. Don't guess the next version: what goes into it is the
board's release scope. The release checklist replaces every
`Since: unreleased` with the version being released, in the release's own
pull request. The check accepts `unreleased` or a version such as `0.1.0`
and nothing else.

A version must also be true (`check.trace-since-is-released`): the tag
`v<version>` exists and holds the requirement, under its path or its ID.
Otherwise trace fails with "No tag v0.3.0" or "`<id>` isn't in v0.1.0", and
the fix is `Since: unreleased`. The one exception is the release pull
request: the app version in `apps/studio/package.json` passes before its tag
exists, because the release bot tags the commit only after the merge. Trace
reads the tags from the checkout's git objects, never the network; CI's
checkouts fetch them. A local clone without them gets one error that says
`git fetch --tags` and checks no version, not even the app version, until
it has them.

## Requirement guard: nothing that works may break

The requirement guard compares a pull request with the main commit its merge
ref was built on, including both sides' test results, so it lists only the pull
request's own changes, not what main changed after the branch point. It blocks:
a finding fails `ci-ok`. It runs on pull requests only:
the merge queue holds the same change, so it would give the same verdict. It fails on any of these, unless the branch's decision note
covers it:

| Change | The note lists |
| --- | --- |
| an active requirement is edited, retired, demoted to draft, renamed or deleted | the requirement ID |
| fewer tests ran for a requirement (even if the total stays the same), or its tests make fewer `expect` calls (only when the pull request changes a file in the package that owns its tests, or its requirement file: a helper, a fixture or the code under test can weaken a test without editing it, but counts in a package nothing changed in vary from run to run) | the requirement ID |
| a test file is deleted, or fewer of its tests ran | the test file |
| a new `.skip`, `.only`, `.todo`, `skipIf`, `runIf`, `ctx.skip()`, `test.fails` or `retry` option in a test file or Vitest config | the file |
| a new `vi.mock` of a module in the package a `verifies(…)` test file's requirements are about | the test file |
| a golden file (`golden/`, `__snapshots__/`, `.snap`) changed, added or deleted, or an inline snapshot changed | the golden/test file |
| a lower coverage floor in `package.json`, a new `v8`/`c8`/`istanbul ignore` comment, or changed `coverage` settings | the changed file |
| a file under the guard's own paths changed, added or deleted: `.github/`, `packages/core/std/src/secret-rules.ts`, `packages/testing/parity/allowed-differences.json`, `packages/testing/spec/`, `tooling/check/`, `tooling/config/src/vitest-preset.ts`, `turbo.json` | that path, as written here |
| `tooling/check/policy.json` changed in `extraExports` only (a note of either kind is enough, so the CTO can sign it as `internal`) | `tooling/check/policy.json` |
| the lines for `@typescript/typescript6` (the parser the guard runs) changed in `pnpm-workspace.yaml` or `pnpm-lock.yaml` (a note of either kind is enough) | that file |

The guard compares only the packages the change affects, the ones whose
tests ran (see the build job below). An affected package with tests but no
readable result file on either side always fails: no note can stand in for
a comparison the guard couldn't make.

`vi.waitFor` runs its callback, `expect` calls included, again until it
passes. `verifies()` counts only the calls of the attempt that passed, so a
test that uses it makes the same number of calls on a slow runner as on a fast
one, and the guard holds it to the same rule as any other test.
`check.guard-fewer-assertions` has the exact rule.

**Before you ask for a signature**, go through this list. Most failed note
checks come from one of these:

1. The file is `decisions/<branch name>.md`, so renaming the branch means
   renaming the note. A note under another name is
   an error, and so is a name the base branch already has.
2. `- Approval:` holds the link to the Paperclip task where the change was
   approved. The guard only checks that it isn't empty, so you are the check.
3. `- Kind:` is `user-visible` if the change touches one of the guard's own
   paths (the second-to-last row of the table above) or anything a user sees.
   Otherwise it is `internal`. Routine changes under `.github/`,
   `tooling/check/` and `.gitattributes` may be `internal`, unless they reach
   a trust root (see the two guardians below).
4. `## Covers` lists every requirement ID, test file or guard path the guard
   flags, one per `- ` line, with a path written exactly as in the table, for
   example `- packages/testing/spec/` ([the table above](#requirement-guard-nothing-that-works-may-break)).
5. Run the formatter on the note (`pnpm format`): the `Fast gates` job checks
   Markdown as well, and the signature covers the note's final text.
6. Push and wait for CI. The only guard error left should be
   "the note has no signature line".
7. Then ask for review: a red `ci-ok` whose only failure is that line counts
   as ready for review. Don't ask for the signature on its own first. The
   reviewer signs in the same run as the review, last, because the signature
   covers the note and the covered files at that head. Any later edit to
   either needs a new signature (the signed text is listed below).

A note for a change under `packages/testing/spec/`, on the branch
`maya/HAL-9999-spec-helper`, is
`decisions/maya/HAL-9999-spec-helper.md`:

```markdown
# Decision: add a shared helper to the spec package

- Approval: <link to the Paperclip task where it was approved>
- Kind: user-visible

The spec package gets a helper that several packages need, so each of them
doesn't write its own copy.

## Covers

- packages/testing/spec/
```

The approver adds the `- Signature:` line last.

**The decision note** is `decisions/<branch-name>.md`, so the branch
`alex/HAL-42-retire-timer-rule` adds `decisions/alex/HAL-42-retire-timer-rule.md`:

```markdown
# Decision: retire the old timer rule

- Approval: <link to the Paperclip task where it was approved>
- Kind: internal
- Signature: ed25519:sha256:<key ID>:<signature>

What changes and why.

## Covers

- workflow.timer-fires
- packages/core/workflow/src/timer.test.ts
```

`Kind` says what the change is: `user-visible` or `internal`. Both are approved by
signature, and no person has to approve on GitHub. The `Approval` link is the audit
trail; the guard doesn't call Paperclip. It checks the **signature line**
instead, offline, with no token and no network, so fork pull requests are
checked the same way. The approver signs with their Ed25519 key, and the
guard accepts the signature only from a key that the base branch's
`tooling/check/approvers.json` pins for the note's kind (today the CTO's key and the security reviewer's for both, so that neither signs a pull request they wrote and the other can). A pull request
can't add its own key: the guard reads that file from the base branch's
commit (`pull_request.base.sha`), never from the pull request.

The signature covers this text, one field per line:

```text
halonic-decision-v1
repo <owner/name>
pr <pull request number>
kind <internal or user-visible>
note <sha256 of the note without its signature line>
object <git object ID at the pull request's head, or missing> <path>
```

with one `object` line per covered path, per covered requirement's file and
per test file at the head that names a covered requirement ID as a quoted
string (a file that only quotes it, say in a comment, counts too), sorted by
path. So a signature can't be reused on another pull request (a fork's
branch with the same name included), and editing the note, a covered file
or a test file that names a covered requirement ID after signing (or
removing one) breaks it. Editing other files or rebasing
doesn't. The note fails when it has no signature or more than two, when the
signature isn't in the header (the `- ` lines above the first paragraph),
when it has a carriage return (save it with LF line endings), and when the
base branch already has the note: a branch name that was used before needs
a new name. Both guards fail the pull request when they find an error. A
change to a requirement needs an approved note of either kind. A change to
the guard's own paths needs a `user-visible` note, except routine changes
under `.github/`, `tooling/check/` and `.gitattributes`, where a signed
`internal` note is enough, unless the change reaches a trust root
(see the two guardians above).

**Notes on `main` are append-only.** A pull request that edits or deletes a
`decisions/` note the base branch already has, other than its own note, fails the
note check. The notes are the record of what was approved, so nobody rewrites
an `Approval` or `Covers` line quietly. If there is a real case for it (a typo
fix), the pull request needs a `user-visible` note of its own that lists the
edited note's path under Covers, signed like any other (a deleted note's path
counts too). The `notes-signed` rule of `pnpm check` (table above) checks
every note on `main` for a signature from a pinned key, so a note that got
past the note check unsigned fails the next run.

**Two guardians for the trust roots.** A change to the guard's trust roots needs
two `- Signature:` lines from two different guardians, one under the other in
the header, both over the same text above. The trust roots are
`tooling/check/approvers.json`, `tooling/check/package.json`, `.gitattributes`,
`tooling/check/policy.json` outside `extraExports`, `.github/workflows/guard-notes.yml`,
`tooling/check/src/guard/`, the two guard commands (`guard-notes.ts`,
`requirement-guard.ts`) and the `lib/` helpers they import. The guardians are
the keys under `guardians` in `approvers.json`: the CTO's and the security
reviewer's. A key counts once, so the same key twice fails, and neither
guardian passes alone. Nobody can add themselves: the list comes from the base
branch, so adding or removing a guardian is approved under the list as it is
now, never under the pull request's version. Until a second guardian is pinned
(and for a file with no `guardians` list, which means the `internal` keys),
the threshold is the number of guardians there are, up to two; that is how the
second key is added, and it can't be lowered again because lowering it changes
the list. The reason is agent-only approval, with two keys so that one agent
that is wrong or compromised can't change the guard. Both keys live in
Paperclip, so a compromise of Paperclip itself would reach both.

A process rule the code can't enforce: a guardian doesn't sign a pull request
they wrote. If one of the two guardians wrote it, the other signs, and Mateo
(who is not a guardian in `approvers.json`) checks it and signs off on the
review task before that. The code still asks for the two guardian keys.

**Signing.** The approver signs only from a clean worktree of
`origin/main`, never from the pull request's checkout: there the
pull request's own code, hooks and pnpm config would run while the private
key is loaded.

```sh
git fetch origin && git worktree add --detach ../sign origin/main
cd ../sign && pnpm decision sign <pull request number>
```

`pnpm decision sign` refuses any other checkout. It signs for a pull request
into `main` or a release branch (`release/<name>`), the bases the note check
runs on, against that base's `approvers.json`. It reads the note and the
covered files from git's objects at the pull request's head (as
`git show <head>:decisions/<branch>.md` would), prints exactly the text it
signs and then the `- Signature:` line. The author adds that line under
`- Kind:` and pushes, or the reviewer runs `pnpm decision sign <number> --push`
(below). The second guardian of a trust-root change runs it again
on the pushed head and adds their line under the first; the text they sign is the
same, because it leaves out every signature line. The key comes from `PAPERCLIP_AGENT_PRIVATE_KEY`, and
the tool never writes it anywhere. It refuses a note that already has two
signatures from other keys or a still-matching one from the same key, a malformed
note or one already on `main`, and a key that `approvers.json` pins neither for the
note's kind nor as a guardian. When your own line no longer matches (a rebase
changed a covered file), it prints a new line and says it replaces your old one:
swap the line in the same push, without removing the old one first.

**Signing with the review (HAL-17893).** The reviewer signs in the same run
as the review, so the note costs no extra round:

1. Review the pull request's head.
2. If it is good, sign from the clean `origin/main` worktree with
   `pnpm decision sign <number> --push`. The tool adds the line to the note at
   the head you signed (under `- Kind:`, under the first guardian's line, or in
   place of your own old line), commits only that as `halonic-dev`, without
   checking the pull request out, and pushes it to the pull request's branch
   without force. If the author pushed in the meantime, the push fails: review
   the new head and run it again. A pull request from a fork can't be pushed
   to: sign without `--push` and give the author the line.
3. Approve the head the tool printed, the one with the signature, in the same
   run. That commit changes only the signature line, so it needs no new review.
4. If you request changes instead, don't sign: the author's next push would
   break the signature anyway.

The second guardian of a trust-root change does the same on the head with the
first signature, and approves that head.

A pull request that adds a file under `decisions/` with any other name than
`decisions/<branch-name>.md` fails the note check ("isn't this branch's note;
rename it"), because only the branch's own note is checked and signed. Notes
already on the base branch stay as they are.

**The note check runs in its own workflow**, `.github/workflows/guard-notes.yml`,
on `pull_request_target` and in the merge queue. On `pull_request_target`
GitHub runs that file from the base branch, so a pull request can't edit or
remove it, and the job runs only the base's code: the pull request's head is fetched as git
objects and only read, with no install, cache or secret. So nothing the note
check runs may load an npm package, the TypeScript parser included:
`src/guard/signatures.ts` takes its path helpers from `src/lib/source-paths.ts`
and finds tests by their quoted IDs. It fails a change
under the guard's own paths (`.github/`, `.gitattributes`, `tooling/check/`
with its `approvers.json`, `packages/testing/spec/`,
`packages/core/std/src/secret-rules.ts` (the leak guard's secret rules),
`packages/testing/parity/allowed-differences.json`,
`tooling/config/src/vitest-preset.ts`, `turbo.json`) unless the note lists
that path as written here and its approval is verified. The note must be
`user-visible`, except for `.github/`, `tooling/check/` and `.gitattributes`,
where the CTO's signed `internal` note is enough. That cover ends where the
change reaches one of the guard's trust roots: `tooling/check/approvers.json`,
`tooling/check/package.json`, `.gitattributes`, `tooling/check/policy.json` outside `extraExports`,
`.github/workflows/guard-notes.yml`, `tooling/check/src/guard/`, the two
guard commands `tooling/check/src/cli/guard-notes.ts` and
`tooling/check/src/cli/requirement-guard.ts`, and the `tooling/check/src/lib/`
helpers they import (a test walks the imports to keep the list whole). A change to one of those needs a
`user-visible` note with two different guardians' signatures (see above), so
an agent key alone can't loosen the guard or add a signer. Any other own
path needs a `user-visible` note with the CTO's signature. These folders
change about 45 times a day, so the routine ones stay with the CTO (decided on HAL-7701). One
more exception: a change to `tooling/check/policy.json` that touches
nothing but `extraExports` (a package's deliberate extra entry point) needs
a note that lists `tooling/check/policy.json`, and an `internal` note the
CTO signs is enough. Any other change to `policy.json`, even in the same
pull request, is a trust-root change. The same goes for the npm package the guard
runs: the `check.guard-dependency` rule counts a change to the catalog entry of
`@typescript/typescript6` in `pnpm-workspace.yaml`, or to the lockfile lines that resolve it
(its `tooling/check` importer entry, its package and snapshot entries and those of its own
dependencies). Other changes to those two files, such as another dev dependency, are not
reported. A lockfile layout the reader doesn't know counts any difference as a change. A note of
either kind that lists the file under Covers is enough. The check also
checks any note's approval again in the merge queue, against the queue
base's `approvers.json`. The run that blocks the merge is the
organisation's required copy of the workflow: the ruleset on `main` pins
it to `refs/heads/main`, so a pull request that edits the workflow can't
change the copy that gates it. GitHub runs that copy on `opened`,
`synchronize` and `reopened` and in the merge queue, where it compares the
queued head with `main`. The repository's own file also runs in the queue
from the merge group's commit, but that run isn't the required one. It
can't be part of `ci-ok`, because it runs in a different workflow.

The check compares the pull request's head with its base, so the
repository's file also runs on `edited`: after a base change it gives an
early red on the pull request. The gate that blocks the merge is still the
required run against `main` in the queue. It runs only for pull requests
into `main` or a `release/` branch, and its first step fails on any other
base (`check.guard-notes-base`). It runs in full on every `edited` event, a
title or body change too; that is one short job.

**CI runs the policy rules from the base commit's copy.** The `Policy rules`
job runs `layers`, `dependencies`, `process-starts`, `lockfile`,
`advisories` and `deny-toml` with the base's code and the base's lists
(`dependencies.json`, `policy.json`, `process-starters.json`,
`advisories-ignored.json`, `overrides-allowed.json` and `licences.json`) over
the pull request's files, including its `deny.toml`, which is what `deny-toml`
checks and not a list. A list missing in the base fails the job,
 with
`pnpm check <rules> --lists-from <base checkout>`. A pull request that adds
a dependency together with its allow-list entry fails: the base's list
doesn't know it. The change takes effect after it merges. The `Fast gates`
job still runs the pull request's own copy, for early feedback; only the
base's verdict counts as a gate. A new core package therefore lands in two
steps: first the empty package with its `coreOrder` entry (the `packages`
check rejects an entry with no core package behind it, and the base's copy
rejects a package that uses core packages it doesn't list), then its code. The empty package carries the smallest real piece of its
code, because a package with no tests fails `pnpm test`.
What isn't enforced: the other `pnpm check`
rules (names, file size and so on) run from the pull request's own copy, so
a pull request can change them, and `guard-notes` is blocking only as a
required check (above).

**CI runs the guard and `trace` from the merge base's copy** of
`tooling/check`, not the pull request's, so a pull request can't weaken
the checks that judge it. The merge base's test results are the guard's
baseline, so a separate job produces them where no pull-request code
runs: it switches to the main commit the pull request's merge ref was built
on (its first parent) before anything runs and reads no
cache (neither Turbo's nor the pnpm store, which a pull request's runs can
write). A third job, which also runs no pull-request code, installs only
the merge base's dependencies, takes both sides' result files and runs
both checks with the merge base's code and Node.
The guard's checks that read only files (everything but the test-result
comparison) also run at the start of the run, in `Requirement guard, file
checks (merge base's copy)`: the same merge base's copy, dependencies and
Node, with `--skip-test-runs` and no wait for the tests, so a missing or
unsigned decision note fails in about 2 minutes instead of about 14
(HAL-17892). The full guard still runs every check at the end.

If the main commit the merge ref was built on has a failing test, the merge
base's tests job walks back to the newest green main commit and uses that
commit for the guard's code and test results only. The guard still compares
files (requirements and tests) with the commit the merge ref was built on
(`--built-on`), so other commits' edits on main aren't blamed on the pull
request. Tests in files main changed between the two commits are left out
on both sides. To run the guard locally:

```sh
git worktree add --detach ../merge-base "$(git merge-base origin/main HEAD)"
(cd ../merge-base && pnpm install && pnpm exec turbo run test --force)
pnpm exec turbo run test
pnpm exec node ../merge-base/tooling/check/src/cli/requirement-guard.ts --base ../merge-base --branch "$(git branch --show-current)"
```

`pnpm check:enqueue` runs the guard without the tests: `requirement-guard.ts --skip-test-runs` leaves
out the one check that compares test results (CI runs it in full).
It passes the guard the branch's pull request (repo, number and head from
`gh pr view`, and the fetched `origin/main` as the base), as CI does, so a signed decision note verifies locally
too. Without a pull request, or without `gh`, no note's signature verifies.
It checks the head that GitHub has, so push before you run it.

Biome's `noSkippedTests` and `noFocusedTests` and Vitest's
`expect.requireAssertions` back the guard up on every run.

## Sharing Turbo's cache between checkouts

Turbo keeps the results of typecheck, lint, test and build in a local cache,
keyed by the package's inputs, so an unchanged package is a cache hit. By
default each checkout has its own cache in `node_modules/.cache/turbo`. On a
machine with many checkouts (agents' worktrees, say), set `TURBO_CACHE_DIR` to
one folder for all of them and they share the results: `pnpm verify` needs no
other change, because Turbo reads the variable itself.

Parallel runs may write to the same folder. Each entry is stored under a name made from its hash, and two runs that
build the same package write the same content. We tried six cold runs at once
on the same hashes, and runs that started while others were still writing, and
every restored output matched its checksum. Nothing in this setup is known to
guard against a run killed halfway through a write; if a restore ever looks
wrong, delete that entry's files.

The folder grows, so prune it:

```sh
TURBO_CACHE_DIR=/path/to/turbo-cache pnpm turbo:prune             # entries unused for 7 days
TURBO_CACHE_DIR=/path/to/turbo-cache pnpm turbo:prune --days 3 --dry-run
```

An entry's last use is its newest access or modification time, so on a
filesystem that doesn't record access times an entry goes 7 days after it was
written, and the next run rebuilds it. A run that reads an entry while it is
deleted just misses and rebuilds. CI keeps its own cache setup in
`ci.yml` and doesn't read this variable from outside.

## Coverage floors

Every package keeps its coverage floor in its own `package.json`, and the
floor only goes up:

```json
"halonic": { "layer": "core", "owner": "maya", "coverage": { "lines": 90, "branches": 85 } }
```

`pnpm test` measures the package's `src` (without tests, `test/` folders
and generated files) and fails below the floor. `pnpm new package` writes
the default for the layer; `pnpm check` fails when a floor is missing or
below the minimum:

| Layer | Minimum |
| --- | --- |
| core | 90% of lines, 85% branches |
| studio | 85% of lines |
| adapters, host | 80% of lines |
| apps (CLI) | 80% of lines |
| testing, tooling | none set; new packages get 80% of lines |

A testing package whose code only runs inside another package's tests, such as
the contract suites inside the adapters, can be measured there instead:

```json
"coverage": { "lines": 80, "measuredIn": "@halonicjs/adapter-memory" }
```

The named package's `pnpm test` then also measures this package's `src`, and
holds each folder to its own floor (its own `src/**` to its own floor, this
package's `src/**` to this one), so neither number flatters the other. This
package's own run still runs its tests, without a floor. `pnpm check` allows
`measuredIn` only in the testing layer, with at least 80% of lines, and only
when the named package lists this one in `dependencies` or `devDependencies`
and runs its tests through the shared preset.

**Code that runs in workerd.** Node's coverage can't see code running in
workerd, so a package that declares `"runtime": "workers"` is measured another
way: the preset gives it a coverage provider that adds what workerd counted to
the Node run's report. The contract suites run through
`@halonicjs/target-cloudflare-testing` count this way, with no stand-in Node
test beside them. How it works is in that package's README.

In a pull request, CI compares the floor of every package whose `package.json`
the pull request changes with its floor at the merge base (where the branch left
the target branch), and fails if a value went down or was removed (`pnpm check:coverage-floors <base> <head>`).
New packages and packages with no floor on the target branch pass. If lowering
a floor is deliberate, the maintainer adds the `coverage-floor-lowered` label
to the pull request; the "PR details" workflow then re-runs the check, which
passes.

To run one test file without the floor: `pnpm exec vitest run <file> --coverage.enabled=false`.

A package whose tests take too long for one Turbo task may split them into
parts that run at once, as the CLI does (`apps/cli`, HAL-17930): `test:part-1`,
`test:part-2`, … each run a `--shard` and write a blob report, and the `test`
script is exactly `vitest run --config vitest.merge.config.ts --merge-reports=test-results/blob`,
which merges them and checks the floor for all parts together.

If a run says test files "never ran", the coverage it prints leaves those
files out and is not the code's real coverage. Vitest gives each worker 60
seconds to start and set up its test environment, and on a busy machine a
worker can miss that, jsdom ones first. Run the tests again when the machine
is less busy; don't change the tests or the floor.

If the same jsdom files never run, even in a package tested on its own, the
disk is probably too slow. Vitest can't give a worker more than 60 seconds,
and a worker loads jsdom's thousand modules from the pnpm store before it
starts. pnpm puts its store on the same drive as the repo, so a repo on a
Windows drive shared into WSL, or on a network drive, reads every module
through that slow link. Check how long jsdom takes to load from a package
that uses it:

```sh
node -e "const t = performance.now(); require('jsdom'); console.log(Math.round(performance.now() - t), 'ms')"
```

A healthy disk takes under a second. If it takes tens of seconds, put the
store on a local disk and install again:
`pnpm install --store-dir <a folder on a local disk>`.

## Licences

`pnpm check:licences` reads the installed packages' licences. Production
dependencies must use a licence from the `shipped` list in
`tooling/check/licences.json`; dev tooling may also use the `devOnly`
list. `OR` needs one allowed side, `AND` both. A package whose licence
field is wrong upstream goes under `corrections` as `name@version`, after
Julian has checked that version by hand. A correction without a version is
an error.

The same check reads the comment block at the top of every file under
`packages/` and `apps/`. A file whose header carries a third-party licence
(an `@license` tag, the Mozilla or a GNU General Public License, or an
`SPDX-License-Identifier` other than `Apache-2.0`) is a vendored file: it
fails the check until Julian has reviewed it and it has its own entry under
`vendored` in `licences.json`, with its path, name, SPDX ID, source and the
task that accepted it. The check also fails when an entry's file is gone, or
when `tooling/check/licence-texts/<SPDX ID>.txt` has no full text of its
licence. `pnpm check:sbom --notices` adds one block per vendored file to
`THIRD-PARTY-NOTICES.txt`, with that text. A licence like MIT or BSD carries
the author's copyright line, which each copy must keep: when a vendored file
comes from another author than the one in `<SPDX ID>.txt`, give its entry a
`text` that names its own file in `tooling/check/licence-texts/` (for
example `MIT-<author>.txt`), with its own copyright line. A vendored entry is an exception for that one
file only: `MPL-2.0` stays on `devOnly` for packages.

## Package names and layers

A package's layer and npm name follow from its folder, so nobody has to
invent a name:

| Folder | Layer | Name |
| --- | --- | --- |
| `packages/core/<name>` | core | `@halonicjs/<name>` |
| `packages/adapters/<name>` | adapters | `@halonicjs/adapter-<name>` |
| `packages/host/<name>` | host | `@halonicjs/host-<name>` |
| `packages/targets/<t>/runtime` | targets | `@halonicjs/target-<t>-runtime` |
| `packages/targets/<t>/harness` | targets | `@halonicjs/target-<t>-harness` |
| `packages/targets/<t>/deploy` | targets | `@halonicjs/target-<t>-deploy` |
| `packages/targets/<t>/testing` | testing | `@halonicjs/target-<t>-testing` |
| `packages/studio/<name>` | studio | `@halonicjs/studio-<name>` |
| `packages/studio/features/<name>` | studio | `@halonicjs/studio-feature-<name>` |
| `packages/testing/<name>` | testing | `@halonicjs/testing-<name>` |
| `apps/cli` | apps | `halonic` (published without staging) |
| `apps/<name>` | apps | `@halonicjs/app-<name>` |
| `tooling/<name>` | tooling | `@halonicjs/tooling-<name>` |

Who may use what:

| Layer | May use | Never |
| --- | --- | --- |
| core | core packages listed **before** it in `coreOrder`; its `core-exception` libraries | other third-party code, Node APIs, browser APIs |
| adapters | core, other adapters' public entry points, its approved libraries; Node APIs only with `"runtime": "node"` | Studio packages |
| host | core; Web-standard APIs | Node APIs, adapters, third-party code, Studio packages |
| targets | runtime and harness: core, host, adapters, its platform's APIs. Deploy: core, adapters, Node APIs, the runtime packages it ships | Studio packages; a runtime or harness never uses a deploy package or another target package |
| studio | core, other Studio packages, React, Tauri, Vite | adapters (only `studio/services` may), Node APIs, a feature (shared Studio packages) |
| apps | the public entry point of any package | the CLI (`halonic`): any target package other than `target-node-runtime`, `target-node-harness` and `target-paperclip-runtime` (its plugin builder copies that runtime's `worker.js`), even in `devDependencies`. It loads a deploy target by name when the user deploys, so users install only the targets they use |
| testing | anything | being a runtime dependency |
| tooling | other tooling packages; a target's `runtime` package as a dev dependency only; core packages too for the packages listed under `toolingUsesCore` | being a runtime dependency; adapters, Studio packages and other target packages, even for a listed package |

`node:*` is allowed in adapters with `"runtime": "node"`, in
`targets/node/runtime`, `targets/node/harness` and in every deploy package. `cloudflare:*` is allowed only in
`targets/cloudflare/runtime` and `cloudflare-*` adapters with `"runtime": "workers"` or `"any"`. The API
types packages, listed under `apiTypes` in `policy.json`, use only each other and no third-party code
([decision](../adr/2026-11-09-api-types-stand-alone.md)). The tooling packages listed under
`toolingUsesCore` in `policy.json` may also use core packages. It exists for the Agent tools plugin
(`@halonicjs/tooling-paperclip`), whose workflow host runs on our own engine (HAL-18009). The leak guard
runs with nothing installed, so it imports the secret rules it shares with Studio's offer scans by path,
from `packages/core/std/src/secret-rules.ts`: the only import allowed to reach into another package
(HAL-20537). A core package
may not be named `root`, a layer word (`core`, `adapters`, `host`, `targets`, `apps`), a group word
(`adapter`, `target`, `studio`, `testing`, `tooling`), an app folder name (`agent-host`, `cli`,
`studio`) or the CLI's package name (`halonic`), or start with another layer's prefix
(`app-`, `adapter-`, `host-`, `target-`, `studio-`, `testing-`, `tooling-`).

Contract-suite `src/` files (`packages/testing/contracts`, except tests) run on every
target, so they may not use `node:*` outside `src/node/`.

Tests (`*.test.ts`, `*.spec.ts`), tool config files in a package's own
folder (`vitest.config.ts`, not `src/app.config.ts`) and every file of a
testing package may use dev tooling and Node APIs in every layer. A helper
in a `test/` folder is ordinary code: name it `*.test.ts`, or move it into
a testing package. Only tests may import test files.

`tooling/check/policy.json` and `dependencies.json` are read strictly: a
missing field, an unknown one (often a typo) or a wrong type stops
`pnpm check` with the file and field named, instead of skipping a rule.

`extraExports` in `policy.json` lets a package have a deliberate extra
entry point, such as `{ "@halonicjs/format": ["./recording"] }`. Each entry
names a package in this repo and lists different subpaths: `./` and
lower-case words joined by `-`, never a wildcard, a nested path or
`./api`. A malformed entry stops `pnpm check`; a name that is not a
package here is a `packages` error. Adding an entry is a public interface
change, so it needs Liam's review.

`published` in `policy.json` lists every package that reaches npm. The CLI
`halonic` is bundled to JavaScript by `stage-cli` in tooling/publish, because Node
doesn't run TypeScript inside `node_modules`. A package with `halonic.publish` in its
`package.json` stays `private` in the workspace and becomes one subpath of
its layer's npm package, such as `@halonicjs/adapters/integration-kit`;
[tooling/publish](../../tooling/publish/README.md) stages that package.
Such a package must be listed too, or `packages` fails. Its
`halonic.publish.name` must be the layer package with the folder as
subpath (`packages/adapters/integration-kit` gives
`@halonicjs/adapters/integration-kit`), or the bare layer package for the
layer's main entry; `packages` fails otherwise. Adding a name needs Liam's
review.

CI stages every layer package in the tests of `tooling/publish`. Its
`turbo.json` adds the sources of all workspace packages to that task's
inputs, so a change to a published package, or to code it bundles, reruns
the staging tests instead of taking them from the cache. An undeclared
import or an import from inside another layer's entry fails that pull
request, not the publish run.

## Ignoring an advisory

`pnpm audit` fails the daily run and the pull request check on a high or
critical advisory in shipped code. When the fix doesn't exist yet, or
the code can't be reached, the decision is written down in
`tooling/check/advisories-ignored.json`, the only place an advisory can be
ignored. `pnpm check:audit` reads it and passes each ID to `pnpm audit
--ignore`; `pnpm check` rejects an ignore anywhere else.

To add an entry, open a pull request that adds this and nothing else:

```json
{
  "ignored": [
    {
      "ghsa": "GHSA-xxxx-xxxx-xxxx",
      "cve": "CVE-2026-12345",
      "package": "name-of-the-package",
      "reason": "Why this is safe for now and what we are waiting for.",
      "expires": "2027-01-31"
    }
  ]
}
```

- `cve` is optional; every other field is required and no others are allowed.
- `reason` is plain language: why we can live with it and what ends it
  (a fix release, a replacement). At least 20 characters.
- `expires` is a real day, `YYYY-MM-DD`, at most 90 days from today.
- Each advisory appears once.

The file is part of the guard, so Liam reviews the pull request. At
expiry the entry stops working: `pnpm check` and `pnpm check:audit` fail
until the dependency is fixed (remove the entry) or someone renews it in a new
pull request with a fresh reason and date. A renewal is a new decision, not
an edit of the date alone.

`cargo-deny` has an ignore list too, in `apps/studio/src-tauri/deny.toml`.
It follows the same rule: each `ignore` entry under `[advisories]` has a
plain-language reason with the expiry date in it, at most 90 days out, and
Liam reviews the pull request. `pnpm check` reads this file (rule
`deny-toml`) and fails on an ignore without exactly one expiry date in its
reason, with a date that has passed or is more than 90 days out. The
"Tauri shell (Rust checks)" job runs `cargo-deny` on every pull request that
touches `apps/studio/src-tauri/`, and `.github/workflows/scheduled.yml` runs
`cargo-deny check advisories` on `main` every week, because a new advisory
can appear against a lockfile nobody touched.

Its licence list is the `shipped` list in `tooling/check/licences.json`, and
the two must stay the same: `pnpm check` fails when they differ. A Rust crate under another licence gets its own
`exceptions` entry in `deny.toml`, which Julian reviews.

## What the TypeScript presets allow

Core and host code may only use Web-standard APIs, so the same code runs
on Node, Workers and in the browser (multi-cloud ADR 5.1). The presets
in `tooling/config/tsconfig/` make that a compile error, not a review
comment:

| Preset | Used by | Can name the Web types | Can call `fetch`, `new Request()`, timers | DOM (`document`, `window`) | Node (`process`, `Buffer`, `node:*`) |
| --- | --- | --- | --- | --- | --- |
| `core.json` | core packages | yes | no | no | no |
| `host.json` | host packages, Workers code, adapters that run anywhere | yes | yes | no | no |
| `node.json` | Node adapters, CLI, tests, tools | yes | yes | no | yes |
| `web.json` | browser adapters | yes | yes | yes | no |
| `studio.json` | Studio packages | yes | yes | yes | no |

"The Web types" are `Request`, `Response`, `Headers`, `URL`,
`URLSearchParams`, `ReadableStream`, `WritableStream`, `TransformStream`,
`AbortSignal`, `TextEncoder`, `TextDecoder` and the `crypto.subtle` types.
Core and host get them from two short files we own,
`tooling/config/types/web-types.d.ts` (interfaces only) and
`web-globals.d.ts` (the values, host only), instead of `lib.dom`, which
would also bring `document` and `window`. A port that needs a member
that isn't there yet adds it, copying the `lib.dom` signature.
`tooling/config/test/fixtures/web-types/` proves each line of the core
and host rows; it fails if a forbidden global starts to compile.

Store a timer as `ReturnType<typeof setTimeout>`, so host code also
type-checks in tests, which use `node.json`.

## The leak guard

Secrets and keys, private key blocks, `.env` and key files, absolute local
paths and personal terms must never reach the repo. The git hooks refuse
them on every commit and push, and CI runs the same rules as the final
gate. See [leak-guard.md](leak-guard.md) for what it checks, how to set up
your deny-terms file and how to allow a false positive.

## CI

`.github/workflows/ci.yml` runs on every pull request, in the merge queue
and on `main`. The only check this repo's code makes required is `ci-ok`: it always runs,
waits for every other job in this workflow and fails if any failed. The
note check in `guard-notes.yml` is another workflow; the organisation's
ruleset requires it on `main`. Jobs that only run for some
changes (such as the scaffold check, which proves `pnpm new` still
produces packages that pass) are then skipped without blocking the merge.

**Drafts get a light run.** A draft pull request runs the fast gates, the
leak and secret scans, the workflow lint, the policy rules, the coverage
floors, the build with its tests (Turbo runs only what changed) and the Linux
Tauri and bubblewrap jobs. The merge base's tests, the requirement guard, the
scaffold check, Studio's end-to-end tests, Android and every macOS and Windows
job wait until it is marked ready for review. The hosted runners are shared
with the merge queue, and drafts get new commits often. A draft's result
shows as `ci-ok (draft, light run)`; the required `ci-ok` check stays
pending, because the light run didn't run the guard. So: open the pull
request as a draft and wait for `ci-ok (draft, light run)`. Then mark it
ready (`gh pr ready`), which starts the full run, and ask for review once
that run's `ci-ok` is green. That `ci-ok` is the one the merge queue needs.

CI starts when a pull request is opened, reopened, gets new commits or is
marked ready for review, not when its title, body or labels change: that would cancel the run in progress
and build everything again. `.github/workflows/pr-details.yml` handles those
changes. It checks the new title and, if CI's title, leak or coverage-floor
job failed, re-runs CI's failed jobs, which read the pull request's current
title, body and labels. A run can only be re-run once it has ended, and
nothing waits for that on a runner: if CI is still running, the workflow's
`Re-run CI after a details change` job does the re-run when CI ends. Before a pull request merges, the merge queue runs the
leak guard again and checks the subject of the squash commit, which is what
lands on `main`: the title as it was when the pull request was queued, or,
for a single commit, that commit's own subject. A title changed after queueing
doesn't count, so remove the pull request from the queue, fix the title and
queue it again. After changing a pull request's
base, push a commit so CI runs against the new base.

If the requirement guard fails because a requirement's tests made fewer
`expect` calls, *Re-run failed jobs* doesn't help. The guard reads the test
results that the build job and the merge base's tests job saved. Those jobs
passed, so they don't run again, and the guard sees the same counts. Use
*Re-run all jobs* to get new counts.

**A push that only signs the decision note reuses the previous results**
(HAL-17896). The signature covers the note without its signature lines and
the covered files' git objects, not the head commit, so a push that only adds
it changes nothing the build or the tests read. CI's `Signature-only push` job
(`infra/ci-runner/signature-reuse.mjs`) checks every new commit of a pull
request that isn't a draft. When the commit is the only one on top of the
previous head, changes only `decisions/<branch name>.md`, and every line it
adds or removes there is a `- Signature: ed25519:` line (the first signature,
a second guardian's line, or a replaced one), and the previous head's full run
passed every job except `ci-ok`, the fail-fast job and the requirement guard's
two jobs (its file checks and the full guard),
this run skips the build shards, the merge base's tests and every area job
(scaffold, end-to-end, docs, Tauri, sandbox, installer, Android). The fast
gates, the leak and secret scans, the workflow lint, the policy rules and the
coverage floors still run. The requirement guard runs in full on the new head,
with that run's test results and merge base: it tests the new head merged
into the same `main` commit as that run, even when `main` has moved since, so
it compares like with like. That guard run is what checks the new signature.
The run's notice names the run it reused. Anything else runs every job: a
second file, another line of the note, a rebase, a previous run with another
failed or cancelled job, results that have expired (after a day), or any doubt.
To force a full run, use *Re-run all jobs* on the run (a re-run never
reuses), or set the repo variable `CI_PR_SIGNATURE_REUSE` to `off`. This is not
a trust boundary: a pull request runs its own copy of `ci.yml`. The merge queue
still runs every job, and `guard-notes.yml` still checks the note with the
base's code.

On a pull request, the `Changed areas` job decides which of those jobs run
from the pull request's diff against the `main` it is merged into, so what
`main` merged since the pull request's base doesn't count (HAL-15970). In the merge queue it reads the group's diff
against the commit the group is built on (`main`, or the entry ahead of it
in the queue) and applies the same area rules to the Linux jobs, so a group that doesn't
touch `apps/studio/src-tauri` skips Tauri and Android. Each entry ahead
checks its own areas before it merges. An empty diff or a diff that can't
be read runs every job. On `main` every job runs, so a gap in the area
rules still shows there ([broken-main.md](broken-main.md)).

The merge queue reruns what a newer base can break: the fast gates, the
leak guard and secret scan, the build with `trace` (from the queued
change's own copy, as on `main`) and the Linux area jobs. It leaves out what
depends only on the pull request itself and already passed on it: the
title and coverage-floor checks, the merge base's tests and the
requirement guard, and the workflow lint unless the group changes
`.github/`.

| Job | What |
| --- | --- |
| Fast gates | `halonic --help` on a fresh install, the pull request title (in the queue, the squash commit's subject), `pnpm check` (with the DCO sign-off), licences, the spend-guard and turbo-cache tests, formatting, the feature list, `pnpm audit` for shipped dependencies |
| Leak guard | the leak guard over the change; runs only our own script, no dependencies, so the secret never meets third-party code |
| Secret scan | `gitleaks` over the pull request's commits, checksum-verified |
| Workflow lint | `zizmor` over `.github/`, installed from `.github/zizmor-requirements.txt` by hash; in the merge queue only when `.github/` changes |
| Typecheck, lint, test, build | every task through Turbo; unchanged packages are cache hits. It runs as the nine shards in `BUILD_SHARDS` at the top of `ci.yml`, split by folder: `adapters-a`, `adapters-b`, `features-a`, `features-b`, `core`, `studio-testing`, `apps-host`, `app-studio` and `tooling-targets`. The `-a` shards name their packages and the `-b` shards take the rest of the folder, so a new adapter or feature needs no change there. `app-studio` holds only `@halonicjs/app-studio`, whose tests miss the cache in almost every merge group. In the merge queue and on a push the same packages run as the four shards in `QUEUE_BUILD_SHARDS` (HAL-17908): `adapters-core` (`adapters-a`, `adapters-b` and `core`), `studio` (`features-a`, `features-b` and `studio-testing`), `apps-host-tooling` (`apps-host` and `tooling-targets`) and `app-studio`. There most tasks are cache hits, so nine shards mostly waited for a slot on our CI server; `trace` and the merge base's reuse of main's results read the archives by these four names. A pull request keeps the nine and checks both lists. On our own CI server the shards run at most 4 Turbo tasks at once with 2 test workers each (the repo variables `CI_SELF_HOSTED_TURBO_CONCURRENCY` and `CI_SELF_HOSTED_TEST_WORKERS` change that), so a large slot (6 CPUs, 10 GB) doesn't run out of memory; `app-studio` uses 6 test workers (its `test-workers` in the build job's matrix). Each runs typecheck, test and build for its own packages through Turbo, then lints them in one Biome run over the shard's package folders (`biome check`, the same command and config as each package's `lint` script; one run per package cost about 34 s of start-up each, HAL-17928). The step fails if a package's `lint` script is anything but `biome check .`. On a pull request, tests run only for the affected packages (`tooling/check`'s `affected-tests`: the changed packages, their dependants, the packages whose tests verify their requirements, and the publish package's tests for a change to published code under `packages/` or `apps/cli/` or to `examples/`), and for every package when the change touches the files every test depends on (root files such as `package.json` and the lockfile, `.github/workflows/`, `.github/actions/`, `tooling/check/`, `tooling/config/`, `packages/testing/spec/` or `patches/`: `fullSuitePaths` in `tooling/check/src/lib/affected-tests.ts`). A file elsewhere outside every package tests every package too, except docs, `infra/ci-runner/`, `infra/spend-guard/` and `infra/turbo-cache/` (`noPackageTestPaths`), whose own tests run in the fast gates' "Infra tests" step. The queue and `main` test every package. The first shard's dry run proves every package is in exactly one shard of each list. In the queue and on `main` the trace job then runs `trace` over every shard's test results; on a pull request the guard job does |
| Policy rules (base's copy) | pull requests and the queue: `layers`, `dependencies`, `process-starts`, `lockfile`, `advisories` and `deny-toml`, run from the base commit's `tooling/check` with the base's allow-lists (`--lists-from`), so a change can't approve itself |
| Merge base's tests | pull requests only: the guard's baseline. Usually the merge base's results from `main`'s own green push or merge-group run for that commit (or the newest such commit within 20), with no test run here ([broken-main.md](broken-main.md)); otherwise the merge base's tests, with no cache and no pull-request code. They test the same affected packages, picked by the merge base's own copy of `affected-tests`, and every package when that copy fails or the job walks back to an older green commit |
| Requirement guard, file checks | pull requests only, at the start of the run: the requirement guard without the test-result comparison (blocking), run from the merge base's copy with the merge base's dependencies; `fail-fast` doesn't cancel the run for it |
| Requirement guard | pull requests only: `trace` (blocking) and the requirement guard (both blocking), run from the merge base's copy with the merge base's dependencies, over both sides' test results |
| Empty package and feature | when tooling changes: `pnpm new package`, `pnpm new feature`, `pnpm verify --full` |
| Tauri shell (Rust checks) | when `apps/studio/src-tauri` changes: `rustfmt`, `clippy` and `cargo test` for the shell and its crates on Linux, and `cargo-deny` |
| Tauri shell on Windows | when `apps/studio/src-tauri` changes: `clippy` and `cargo test` again on Windows, for the Windows-only paths |
| Coverage floors | pull requests only: `pnpm check:coverage-floors`; the `coverage-floor-lowered` label allows a lower floor |
| Sandbox fence | when `sandbox-srt`, the integration runner, the integration kit, the sandboxed stdio connector or the ports change: bubblewrap (Linux) and Seatbelt (macOS) fence tests for `sandbox-srt`, the integration runner and local tools through the stdio connector, and canary probes on Windows (required; it retries only when the probes didn't run) |
| Sandbox fence (MXC on Windows 11) | when `sandbox-mxc`, the integration runner, the sandbox choice and trust check in `core/app`, the ports or the lockfile change: the contract suite, the fence proof and the attack cases of `sandbox-mxc` against the real process container on Windows 11 (required; it never skips itself there) |
| Sandbox packages | when sandbox adapters or the ports change: typecheck and test on macOS and Windows. The Windows leg also tests the changed packages (and their dependants) among those that touch paths, files and processes, such as the CLI, the agent host and the file and system adapters |
| Agent host executable | when `apps/agent-host` changes: builds the executable on Linux, macOS and Windows (Linux only in the queue), runs it and reports its size |
| Keychain contract on macOS | when `apps/studio/src-tauri` changes: the keychain crate's contract test against a real macOS Keychain |
| Windows installer | when the installer area changes (the installer's build and what it ships, the shell's updater and agent-host code, the agent host's build, this workflow; `installer` in the `changes` job): builds the installer from the custom NSIS template, installs it silently into a temporary folder and uninstalls it |
| Windows update (0.1.0 to 0.1.1) | when the installer area changes: updates an installed 0.1.0 to 0.1.1 and opens it again, refuses a bad signature and a failed download, and goes back to 0.1.1 from a 0.1.2 that doesn't start |
| Android shell | when the Tauri shell, Studio's connect page, the lockfile or the notices check changes: builds the debug APK, then lists the release build's Gradle libraries and checks their licences with `pnpm check:sbom --notices --gradle` |
| End-to-end, docs | the Studio's Playwright tests when their area changes; the docs job is a stub until `apps/docs` exists |
| Live cloud suites passed | pull requests and the queue, when the change touches a cloud path (`cloud-affected.ts`). In the merge queue it waits for `live-cloud.yml`'s `live-cloud` job on the group's commit (HAL-15970). On a pull request it passes with a notice, unless the change touches what the suites exercise directly (`on-pull-request`: the Cloudflare and S3 adapters, `packages/targets/cloudflare`, the live suites, the deploy command, the live workflow and its code): then a ready pull request fails at once until that job passed on its head, and `live-cloud-gate.yml` re-runs it when they pass. A draft gets only a notice; a fork's pull request that touches any cloud path fails. Only a notice while `LIVE_CLOUD_ENABLED` isn't `true` |
| Cancel the run on the first failure | pull requests and the queue: watches the run's other jobs and cancels the run when one fails, so `ci-ok` fails at once and names it (HAL-17684). On a pull request, a failure in `Fast gates`, `Leak guard`, `Coverage floors don't go down` or `Live cloud suites passed` doesn't cancel the run, as another workflow re-runs those jobs alone once the cause is fixed, and neither does one in the requirement guard's two jobs, so the rest of the run finishes and a signature-only push can reuse it. After a cancel, "Re-run failed jobs" runs the failed and cancelled jobs again |

**The merge queue.** `main` merges through GitHub's merge queue. The queue builds each pull request
on top of the latest `main` (or the entry ahead of it), runs `ci.yml` on that
commit and merges it when `ci-ok` passes. A queue entry that has failed would
keep its place and hold up everyone behind it until its slowest job ended, so
the `Cancel the run on the first failure` job cancels the run at the first
failed job and `ci-ok` fails within a minute. Fix the pull request, wait for
green and queue it again. Run `pnpm check:enqueue` first: it checks what the
queue would break, on top of the latest `main`.

The queue runs only the Linux jobs. The macOS and Windows jobs above
(Tauri shell on Windows, Sandbox fence on macOS and Windows, Sandbox fence
(MXC on Windows 11), Sandbox packages, the macOS and Windows legs of Agent
host executable, Keychain contract on macOS, Windows installer and Windows
update) are skipped in the queue, and a skipped job counts as passed for
`ci-ok`. They run on the pull request and on pushes to `main`. A failure
there shows on `main`, and the next daily check gives the area's owner a task
([area-owners.md](area-owners.md)).

Pushes to `main` don't wait for each other: each push's run is keyed on its
commit, so its Linux jobs start at once. The macOS and Windows jobs above
share one group per job across pushes to `main`: one runs, one waits, and a
newer push's job replaces the waiting one, because running them on every merge
would need more macOS runners than GitHub gives us. Such a replaced job shows
as cancelled and counts as skipped for `ci-ok`, but only if it never started
(no runner, no steps): one that started and hit its timeout still fails
`ci-ok` (HAL-15187). A main run with a replaced job then ends grey
(`cancelled`) while its `ci-ok` is green; for "done means merged" it counts
as green, because its `ci-ok` passed.

**The built-on label.** Every pull request needs a `built-on:paperclip` or `built-on:halonic` label,
which says which tool built the change. The `Built-on label` workflow
(`built-on-label` check) fails a pull request without one and re-runs when a
label is added or removed. It reads the pull request's current labels, so a
re-run after the label was added passes. In the merge queue it passes, because
the label was checked on the pull request. An outside contributor can't add the label; a
maintainer does during review.

`.github/workflows/scheduled.yml` runs the advisories, the lockfile and
the licence check daily, and the full leak guard and secret scan over the whole history
and `cargo-deny check advisories` on the Tauri shell weekly, including every pull request's head commits. A failure opens an issue.

CI caches the pnpm store, Gradle, and the Rust registry and build folders
(keyed on `Cargo.lock` and `rust-toolchain.toml`). Only runs on `main` save
them; pull requests and the merge queue read `main`'s copy. GitHub keeps
10 GB of cache per repo, and a pull request's or queue entry's copy would
never be read again, so saving there evicted `main`'s. The Windows installer
and update jobs share their own Rust key (`rust-installer-*`, the release
build folder), which only `main`'s hourly installer run saves. The release
workflow restores no cache, so a signed installer is always built from
scratch. Turbo's cache works the same way, one entry per build shard. On our own CI server `main` and the merge
queue use the server's disk cache instead and save nothing to GitHub, so after
a push to `main` the `pr-turbo-cache` job copies each shard's current task
results from that disk cache into `main`'s GitHub copy, at most once per
`CI_PR_TURBO_CACHE_MINUTES` (50 by default). It builds nothing: a dry run lists
the task hashes, and it copies the entries that exist. Without it, pull
requests on GitHub's runners hit about 1% of their tasks (HAL-17923). A pull request
first restores the entry saved for its merge commit's first parent, the `main`
it was merged with, and falls back to the newest entry only when that one is
missing; the newest alone is often a later `main` whose tasks miss.

It also runs **mutation testing** every night: Stryker on
`workflow`, `routines`, `schema-kit` and `yaml`, for each package that has
code. The score per package goes into the job summary. It only reports for
now; see [tooling/mutation](../../tooling/mutation/README.md). To run it on a
branch without running Stryker locally, start `.github/workflows/mutation.yml`:
`gh workflow run mutation.yml --ref <branch> -f packages=<folder>`.

`.github/workflows/live-cloud.yml` runs the live suites against the
Cloudflare test account (ADR 5.9). They run in the merge queue, on each
group whose own change touches a cloud path, so a pull request's checks
don't wait for them (HAL-15970); CI's "Live cloud suites passed" job fails
the group until they passed on its commit. A failure there drops that pull
request and rebuilds the groups behind it, like any failed group. A pull
request that touches what the suites exercise directly (`cloud-affected`'s
`on-pull-request`) still runs them once it is ready for review: until that
pass is there, CI's job is red, so `ci-ok` is red and the pull request isn't
queued; `.github/workflows/live-cloud-gate.yml` re-runs that job when the
suites pass (HAL-14858), and the group reuses the pass. A run reuses an
earlier pass when none of its inputs changed. A fork never gets the
token, not even in the merge queue: a group that changes a cloud path while
it holds a fork's pull request, or is built on a commit that isn't on `main`
(an entry that left the queue), fails before the suites start (HAL-15992), and
that cloud change merges once the fork's pull request has. Every night it runs every live suite on `main` again, without reuse,
and every 6 hours it deletes the `hlt-` test resources older than 2 hours. The
token is in the protected `cloudflare-live` environment. Until the repository
variable `LIVE_CLOUD_ENABLED` is `true`, every job skips with a notice.

The adapter suite runs the contract suites of the Cloudflare storage and
Durable Object adapters (R2, D1, Durable Objects and alarms) inside a test
Worker. The transfer and webhook suites check the deployed fixture Worker. There
is no contract suite for a Workers secret store: Halonic has no secrets adapter
for Workers yet (the runtime reads its secrets straight from `env`), so there is
nothing to run. When one lands, add its contract spec to the test Worker in
`packages/testing/cloudflare-live/live/adapters.live.test.ts`.

`.github/workflows/cargo-lock.yml` runs only by hand. It regenerates the
Tauri shell's `Cargo.lock` for a branch, for anyone without a Rust
toolchain: run `gh workflow run cargo-lock.yml --ref <branch>`, download
the `cargo-lock` artifact into `apps/studio/src-tauri` and commit it. It
never pushes; the pull request's own CI checks the lockfile.

## The remote cache in CI

CI shares Turbo results through a remote cache: a small Cloudflare Worker with
an R2 bucket (`infra/turbo-cache`). The `build` job uses it only on `main` and
in the merge queue. A pull request uses the local cache, so it can't put
anything into the cache that other runs trust, and it holds none of the cache's
secrets. On `main` and in the merge queue, the job gets a 30-minute token from
the Worker against its GitHub OIDC token. A push to `main` gets a write token.
The merge queue runs the queued change's own code, so it gets a queue token: it
uploads only to the cache's own queue area (`q/`), and reads that area first,
then `main`'s entries. So each queue entry reuses what the entries ahead of
it built, but nothing the queue uploads is ever read by `main` (HAL-14149).
Queue entries expire after 7 days. Entries are signed (`remoteCache.signature` in `turbo.json`) with
`TURBO_REMOTE_CACHE_SIGNATURE_KEY`, a secret of the GitHub environment
`turbo-cache-write`, whose deployment branches are `main` and
`gh-readonly-queue/main/*`, so no pull request can read it. Don't keep that key
as a repository secret: a pull request's own workflow can read those. Entries
expire after 30 days. A run without the secrets, such as a fork, uses the local
cache only. Local runs and agents don't use the remote cache: they have no
token. `base-tests` stays uncached (`--force`) when it tests; usually it takes
`main`'s own results instead (HAL-17657). `actions/cache` stays as the fallback.

On our own CI server (`infra/ci-runner`) the `build` job's local cache is
`/cache/turbo`, a folder on the server's cache disk that every slot shares and
keeps between jobs, like the pnpm store, instead of `actions/cache`, which took
about 15 s of every shard (HAL-15467). Only pushes to `main` and merge groups
run there, so the folder holds only reviewed code's results. Unlike the remote
cache, it has no queue area: `main` can read what a merge group wrote, also
from an entry that never merged. That is the same trust as the pnpm store,
which the server's README describes. If the folder isn't mounted, the job says
so in a warning and uses `actions/cache` as on GitHub's runners.
