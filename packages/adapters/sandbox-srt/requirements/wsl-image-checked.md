# sandbox-srt.wsl-image-checked

- Status: draft
- Since: unreleased
- Source: HAL-20583 (plan revision 3, design 4 and the Security section), HAL-20593; `sandbox-srt.wsl-setup`

When the WSL setup imports Halonic's distro, the sandbox-srt adapter shall open the image once, hash every byte it reads from that one handle with SHA-256, unpack it, and stream it into `wsl --import <name> <location> - --version 2`, so the bytes it checks are the bytes WSL imports. When the hash isn't the image's pinned SHA-256 (`rootfsSha256`), or the image wasn't read to its end, it shall unregister the distro (`wsl --unregister <name>`) before anything starts in it, not record the import as its own, and end with the failure `image-mismatch`, whatever the import's exit code was.

## Examples

- Given the pinned SHA-256 of the image,
  when the setup imports an image whose bytes hash to it,
  then the import goes on to `checking`, as before.
- Given an image whose bytes hash to anything else,
  when the setup imports it,
  then `wsl --unregister halonic` runs straight after the import, nothing runs in the distro, and the setup ends `failed` with the code `image-mismatch`.
- Given `wsl --import` stops reading before the end of the image,
  then the hash is unknown, and the setup unregisters the distro and ends with `image-mismatch`.
