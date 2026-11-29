# Decision: a cloud run's /work starts with the agent's working folder

- Requirements: `runtime.worker-executor` (`packages/targets/cloudflare/runtime/requirements/worker-executor.md`)
- Task: HAL-18240, follow-up of the B1b decision on HAL-18239
- Approval: plan v2 on HAL-18240, reviewed by Julian and approved by Liam
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ZZLa6pPvPQA+AKpSYGI4KRcBDdOSh3YXQZ41l+e/YSjRK2ueBG9vOn5/ZX0peUUJ+4HOWQgbQaxV0de4XEMjDw==

B1b said a run container's working folder starts empty apart from the instruction files. Now `/work`
starts with the agent's working folder from the deployed snapshot, as the new requirement
`runtime.worker-work-files` copies it: the same files a local run's working folder holds, never a
credential file or a dot folder, within fixed caps, checked at deploy (`deploy.work-files-check`) and
again at run start. One sentence of `runtime.worker-executor` changes to point at the new rule; its
examples don't change.

## Covers

- runtime.worker-executor
