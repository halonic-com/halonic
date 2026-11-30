# Decision: the sign-in ports ask for manual redirects, let go of an unread body without waiting, and throw for a sign-out's 401

- Requirement: `runtime.cloud-sign-in-ports` (`packages/targets/cloudflare/runtime/requirements/cloud-sign-in-ports.md`)
- Task: HAL-21841
- Approval: HAL-21841, the review findings on halonic#7181 that the task lists (Julian's and Liam's on `redirect` and `cancelBody`), and Julian's [minor] on the task about the sign-out's 401
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:nUpI2zcUrzyLsmGUIAgONOl28QVAZ7YaqINQyCpAhbS3QArYCpoirI4mwAJK3ePjmloLdPMLmAnRFuZnNoEsDg==

## What changes

The requirement `runtime.cloud-sign-in-ports` is edited, not retired.

- The request asks for `redirect: "manual"` instead of `"error"`. workerd 1.20260730.1 refuses `"error"`, so every call would have failed as `network`. A 3xx is still an answer no call expects, so it throws `status` and is never followed.
- A body the call doesn't read is cancelled without being awaited, so a body whose cancel never settles can't hold the call.
- A sign-out's 401 now throws `status` instead of resolving. Cloud gives the same 401 for a refused signature, and then the session stays alive at Cloud, so the route now logs it. The route clears the cookies either way.

## Why

Each change follows a review finding. The first one was confirmed inside workerd: the new workerd case fails as `network` with `"error"` and passes with `"manual"`.

## Tests

No test was weakened, skipped or removed. The sign-out test that expected a 401 to resolve now expects it to throw, and the redirect assertion expects `"manual"`. New tests cover a 302, a body whose cancel never settles, and a sign-in through the many-user routes inside workerd.

## Covers

- runtime.cloud-sign-in-ports
