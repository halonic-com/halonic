# Decision: the apt-install action installs cached packages through apt, not dpkg

- Task: HAL-22231
- Approval: Liam reviews and signs this note on the review task for the pull request
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:FwC4gnqpU3go0HwA6/Eg2PUcD8k5HpooNVa4bi1no004WMjX6+r6jLquRSmyZ92Fil2aHFCgceRdaW/383amDA==

## What changes

In `.github/actions/apt-install`, the step that installs the cached `.deb` set runs
`apt-get install --no-download` on the cached files instead of `dpkg --install`. When apt can't
install the whole set from the cache, it changes nothing and the step falls back to the mirror
tries as before. No retries or sleeps were added.

## Why

The cache built on `main` held `libasound2-data` and `libasound2t64` 1.2.11-1ubuntu0.5, newer
than the runner image's. `dpkg --install` handles each file on its own: it refused the data package
and still installed `libasound2t64`, which left the system half installed, so every mirror try
then stopped on "Unmet dependencies" (#7321, run 46411711550). apt installs the set as one
transaction or not at all, so a stale or incomplete cache can no longer break the mirror path.

## Tests

CI on this pull request: the "ToolScript Web Worker under its CSP (Playwright)" job's dependency
step passed (run 46413311089, job 141829705666). The cache attempt changed nothing and the mirror
try installed the 0.5 packages. The Studio Playwright job uses the same action.

## Covers

- .github/
