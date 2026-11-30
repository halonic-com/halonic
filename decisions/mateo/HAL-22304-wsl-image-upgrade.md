# Decision: the WSL setup imports the pinned image again over an older distro

- Task: HAL-22304
- Approval: HAL-22304 (Liam's finding on #7355); Liam reviews it and signs this note as the CTO
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:N6gNkuLfgUvn+R82n0U0Xe1/Ti0M042CiQSl9ZTO74FnrA+BRj+CMWBjEFqwTBZd/8S6BVRDv0CLdSPEZawhBQ==

## What changes

`WSL_IMAGE_MIN` goes from 1 to 3. In the `checking` step, when `halonic-runtime status` reads an
image version below it (none counts as 0), the setup exports Halonic's distro to
`<distro folder>-image-<n>.tar` beside its folder (`wsl --export`), unregisters it and imports the
pinned image again, at most once in a run. A failed backup or unregister ends with the new failure
`image-upgrade-failed` (reason `other`); after a failed backup nothing is unregistered. When
`status` fails, the distro is kept and reported as `image-outdated`, as before.

This reverses part of `decisions/mateo/HAL-15161-image-version.md`. In `sandbox-srt.wsl-setup`:

- The sentence "and shall not unregister or import the distro for it" is replaced by the
  backup-then-re-import rule above. The import rule gains "or in place of its own import whose
  image is too old".
- The example "image below the lowest … then `image-outdated`, and the distro was neither
  unregistered nor imported again" is replaced by four: the upgrade itself, a failed backup, a
  status that can't be read (still `image-outdated`, nothing unregistered), and a pinned image
  that is itself too old (one import, then `image-outdated`).

In `sandbox-srt.wsl-runtime-by-shell`, the `image-outdated` example now reads "whose pinned image is
older", because an older distro is now upgraded.

The test "reports an older image as image-outdated and keeps the distro" in `image.test.ts` is
replaced by the tests for these examples. Two fakes now report image 3 by default, the image the
repo builds (`fake-wsl-host.test-helper.ts`, and the agent host's `wsl-setup-command.test.ts`), so
the tests of a fresh setup don't upgrade.

## Why

Images 1 and 2 lack `libatomic1`, which the agent host's Node links (HAL-22188): the host exits 127
in them, so the setup's copy of the sandbox choice and every host start fail. v0.2.0 downloads
image 2. Reporting `image-outdated` alone leaves those installs broken, and Studio has no words or
flow for it.

The HAL-15161 note kept the distro because a re-import deletes the projects in `halonic`'s home
folder. A distro on image 1 or 2 never ran the agent host, which is what puts projects there, so it
holds nothing the person made. The backup still keeps a copy of whatever is there, as
`sandbox-srt.wsl-remove` does before an unregister. The person's sandbox choice stays on Windows,
and Studio's shell copies it into the distro again at every host start (HAL-13319), so it survives
the re-import. There is no new screen or wording: the setup Studio already runs simply ends `done`.

## Trust

The setup unregisters only the distro it recorded as its own import (W8: `checking` refuses any
other first), and only after the backup ended with 0. The image it imports is the pinned one,
hashed as it streams (HAL-20593). A failing `status` never counts as an old image, so a distro
that is busy or broken isn't deleted. The once-a-run limit stops a loop when the pinned image is
itself below the minimum.

## Covers

- sandbox-srt.wsl-setup
- sandbox-srt.wsl-runtime-by-shell
