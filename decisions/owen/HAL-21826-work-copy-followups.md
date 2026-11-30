# Decision: a cloud run's /work copy ends with a marker, and the deploy check skips private paths

- Approval: Liam asked for both fixes on HAL-21826, the two [minor] findings of his review of
  #7171 (HAL-18240); Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:bJhTcFl8R116uiVOexCn623d3lh1o6tEeTRFv8BnFa6mBg8Rmle3HFwe8eQx5hU/IedOgDTtf/9OCnle3QdJAw==
- Task: HAL-21826

## What changes

- Requirement `runtime.worker-work-files` no longer says that a `/work` holding anything is never
  copied again. The copy ends by writing a marker outside `/work`, in the program's temp folder; a
  step that finds the marker leaves `/work` as it is, and a copy that stopped before the marker runs
  again whole. The requirement also says that a removed marker makes the next step copy the
  snapshot over `/work` again. The third example becomes a copy that finished, and two examples are
  added: a copy that stopped partway, and an empty working folder, which writes only the marker.
- Requirement `deploy.work-files-check` says the check counts and names only the files the snapshot
  keeps: a path the snapshot drops as private is neither counted against the caps nor named. Its
  first example names `.drafts.md` instead of `.env`, which is now dropped before the check, and
  one example is added for a private file over the size cap.

## Tests

No requirement was retired and no test was skipped or deleted. Two tests (`deploy.test.ts` and
`work-files-check.test.ts`) used `.env` as a file the copy leaves out; it is now private and dropped
before the check, so they use `.drafts.md`, keeping what each test checks. New tests cover a copy
that stops partway, an empty working folder and a private file over the cap.

## Covers

- runtime.worker-work-files
- deploy.work-files-check
- packages/targets/cloudflare/runtime/requirements/worker-work-files.md
- packages/targets/cloudflare/deploy/requirements/work-files-check.md
