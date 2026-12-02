# Decision: the MXC fence job checks its runner before the fence tests

- Task: HAL-22818
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22818 (the security reviewer's diagnosis and condition on the task: label a machine fault, never skip or pass the fence on one); Liam wrote the pull request, so its reviewer signs this note
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:ZtUIUnKDHtw4PXF32FTsiv5hkUmLUX40MhGB0c7u0myE/i91blfbGZfvlt5Kug/yijfP/5159tXeNPfP/fOsBg==

## What changes

The `Sandbox fence (MXC on Windows 11)` job in `.github/workflows/ci.yml` gets two steps before
the fence tests. **Machine facts** prints the runner's Windows build revision and its drives.
**Machine check** runs `packages/adapters/sandbox-mxc/fence/machine-check.test.ts`, which starts one
program in a BaseContainer box through the MXC SDK alone. When that fails with the known fault
(`CreateProcessSecurityEnvironment`, HRESULT 0x8007000F), the step fails with "Machine fault, not a
fence result" and tells you to rerun the job; any other failure fails it with its own message.
The fence tests then run without that file, so it runs once per job.

Nothing is skipped and nothing may fail quietly: no `continue-on-error`, and the fence tests keep
their verdict. On a faulty runner the job still fails, only now with a message that says why.

## Why

Since 1 Dec 18:03 CET some GitHub-hosted `windows-11-arm` runners can't create any MXC session
(HRESULT 0x8007000F), so the fence job fails without a code change. A fence test that skipped or
passed on such a runner would let a real fence break merge unseen. Naming the fault, and printing
what the faulty runners share, keeps the fence's verdict honest and gives us the facts to report
it.

## Covers

- .github/
