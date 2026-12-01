# Decision: the Google setup requirements say which step numbers apply in Testing

- Task: HAL-22130
- Approval: Liam asked for these requirement changes on HAL-22130 (follow-up to his review of #7287); Liam signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:lqdb3dKO548D1AUJze+ss2JpfWUTo/DCVymHYkUj8rLxhofM5s97rac31sW64hvmuMmmir9e8xZdBHtjuEygDQ==

## What changes

A personal app in *Testing* has six steps and no Scopes step, so its client is step 4, its ID and
secret step 5 and its sign-in step 6. Five requirements gave only the seven-step numbers:

- `google-setup.secret-replace`: both "Step 7 checks it." texts now say step 6 in *Testing*, and
  the refused-secret step is step 5 there. One example is added for *Testing*.
- `google-setup.google-error-list`, `google-setup.sign-in` and `google-setup.sign-in-ended`: one
  sentence each says which step numbers their fixes use in *Testing*.
- `google-setup.personal-testing-step`: one sentence lists those numbers and the four
  requirements they apply to, with one example for the error list.

Seven-step flows keep their numbers. No example was removed or weakened.

## Why

In *Testing*, Studio said "Step 7 checks it." in a flow whose progress shows "Step 6 of 6". The
code now takes the number from the step it is in. #7287 already does this for the sign-in step's
fixes, and its tests check those numbers under `google-setup.personal-testing-step`, but the
requirements didn't say it.

## Covers

- google-setup.secret-replace
- google-setup.google-error-list
- google-setup.sign-in
- google-setup.sign-in-ended
- google-setup.personal-testing-step
