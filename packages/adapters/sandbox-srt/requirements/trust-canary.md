# sandbox-srt.trust-canary

- Status: active
- Since: unreleased
- Source: HAL-10552, HAL-5392 (every backend has a trust canary), HAL-21501 (the canary lets Studio offer the sandbox choice), `sandbox-mxc.canary`

The sandbox-srt adapter shall build the trust check's canary for `srt` and `srt-wsl`: a profile built like a real session's, with the project folder (or a `work` folder in the box) as the working folder, a fresh box folder under the folder the host gives in Halonic's data folder (never the temp folder) for the temp, settings, read-only and denied folders, and a loopback bridge as the network, with no allowed site; and a probe that runs the package's own probe program in the open session, a file the agent host's single executable ships as one of its payload's programs. Overlapping checks on one canary shall each keep their own box folder, found by the session's temp folder. A new profile shall use a new box folder, and remove the box folders of earlier checks whose session never opened once they are older than the check's time limit. When the probe ends, however it ends, it shall remove any file it left in the working folder, close its listeners and remove the box folder. Because srt lets reads through outside the profile's grants (on Windows the `reads-open-by-default` limit), the probe shall only read what the profile denies on purpose. It shall find out which of these got through: a file in the denied folder (`file-readable`), a file created or changed in the read-only folder, the denied folder or a folder of the box no grant names, as read on disk outside the fence (`file-writable`), a loopback listener of this computer other than the bridge (`port-reachable`), an address on the internet (`internet-reachable`), a public DNS server that answers a query sent straight to it (`dns-reachable`). Each network probe shall wait only a short time, well inside the profile's time limit, and shall count as blocked when the system refused it or when it timed out, so the check needs no internet; any other failure shall be reported as `networkBlockProven: false`, so the trust check fails as `too-strict`. It shall report two controls: a file in the read-only folder can be read, and the probe writes a file in the working folder, reads it back and finds it when it lists the folder. A probe program that prints no report shall be `started: false`; one that doesn't end in time shall be killed and make the probe throw. It shall report that name lookups leave the box only on native Windows, where they go through the system's DNS service; a public DNS server asked straight is a leak on every platform.

## Examples

- Given a fenced box that is not too strict,
  when the trust check runs on the canary,
  then it passes, and says name lookups leave only when srt runs natively on Windows.
- Given a box where the file in the denied folder can be read,
  when the trust check runs,
  then it fails as `file-readable`.
- Given a box with no fence at all,
  when the probe runs,
  then it finds `file-readable`, `file-writable` and `port-reachable`, the writes read on disk.
- Given a box where the probe reaches an address on the internet,
  when the trust check runs,
  then it fails as `internet-reachable`.
- Given a box where a public DNS server answers the probe's direct query,
  when the trust check runs,
  then it fails as `dns-reachable`.
- Given a box where a network probe fails with an error that is no refusal,
  when the trust check runs,
  then it fails as `too-strict`.
- Given a box where the read-only file can't be read, or the working folder can't be written,
  when the trust check runs,
  then it fails as `too-strict`.
- Given a probe program that prints nothing,
  when the trust check runs,
  then it fails as `did-not-start`.
- Given a probe program that never ends,
  when the time runs out,
  then the program is killed and the trust check fails as `other`.
- Given a finished trust check, passed or not,
  when the project folder and the data folder are looked at,
  then no probe file is left in the project folder and the canary's box folder is gone.
- Given two checks that overlap on one canary,
  when each probe runs,
  then each runs in its own box, and both boxes are gone afterwards.
- Given the agent host's single executable,
  when the canary starts its probe program with it,
  then the executable runs it as one of its payload's programs.
- Given the real srt on Linux, macOS or Windows,
  when the trust check runs on `SrtSandbox` with this canary,
  then it passes, in a session whose fence proof says `fenced`.
