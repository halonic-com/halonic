# Decision: a self-test token left on a live version is a deploy warning, not a failed deploy

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21576 (a team decision with no board card, HAL-2282 rule)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:06Sq16nZIt0fF0WdSmbg2HmNo+RtkjV5IvAXRiaKl/pJM0fsCjd63a2fn/fWfj+barCx9++UPJ35ZrPDZ3cuBQ==
- Task: HAL-21576

When removing the self-test token still fails after 3 tries, the version already serves all
traffic. The deploy now ends as deployed, writes its deploy record and carries a warning naming
the secret to remove, instead of stopping with `cloudflare-request-failed`.

## Covers

- `deploy.selftest-token-removed`

## What changes

- The requirement's failure sentence and its third example: "the deploy shall stop with
  `cloudflare-request-failed`" becomes "the deploy shall still end as deployed and write its
  deploy record, with a warning".
- The test "tries the removal again, then says the route stays open" now checks the warning
  (still 3 tries, the secret's name, never its value) instead of the error.

## Why

A thrown error after the switch made the caller treat a live version as a failed deploy: no deploy
record, so the next plan counts everything as new, and a failure report for a version that serves
(the [minor] on PR #7106). The person still learns which secret to remove, from the warning.
