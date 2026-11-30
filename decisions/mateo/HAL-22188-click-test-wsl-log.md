# Decision: the click test keeps the app's logs

- Task: HAL-22188
- Approval: HAL-22188; Liam reviews it and signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:gj8z4cEwqiZcqvSRiUijbBmEweixa4Cx7Ebgt0yH7ze7578HeOAN9BRab8qG8t/lGDAkqb+Z1oJ+gOn7Xpr4CQ==

## What changes

In `.github/workflows/studio-preview.yml`, the click-test job gets one new step, "Keep the app's
logs and its parts folder's listing", that runs always (also when the click test failed). It
copies every `*.log` under `%LOCALAPPDATA%\halonic` into `click-test/app-logs`, writes a listing
of the `parts` folder (size, time, path; the archives themselves are not copied) and the output
of `wsl --list --verbose`. The existing `halonic-click-test` artifact upload picks them up. The
step always exits 0, so it never changes the job's result.

## Why

Step 67 failed with `SETUP_FAILED` on Preview run 46394299520, and the artifact held only the
click test's own results, so nobody could see why the WSL setup ended without a distro. With these
logs the next runs showed the causes, which this pull request fixes: the import folder's parents
were never created, and the WSL image lacked `libatomic1`.

No check is loosened: the step adds files to an artifact and reads nothing secret. No permission,
trigger, secret or action changes.

## Covers

- .github/
