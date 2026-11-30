# runtime.cloud-sign-in-ports

- Status: active
- Since: unreleased
- Source: HAL-17659, HAL-21841; Cloud's `control-plane.app-session-routes`; the security review of HAL-17539

The deployment's sign-in ports shall make Cloud's three app-session calls on the sign-in origin, `POST /v1/app-sessions/exchange` with `{ code, state }`, `/refresh` and `/sign-out` with `{ refreshCredential }`, each signed with the deployment key in the `deployment-to-cloud` direction of the signed-request format, sent once and never following a redirect. For an exchange, 200 shall give the session and 400 `{ error: { code } }` the refusal with that code. For a refresh, 200 shall give the session, 403 `session.ended` the end with its `reason`, and 401 an end with no reason. For a sign-out, 204 shall resolve. Any other answer, a 3xx and a sign-out's 401 included, a body longer than 16 KiB or one that isn't the call's JSON, a request that fails, and no full answer within 10 seconds shall make the call throw `CloudSignInUnavailable` with the path, the reason (`status`, `body`, `network` or `timeout`) and the status. The body shall be read only up to its limit, a body the call doesn't read shall be let go without waiting for it, and the error shall never hold the body, the request, a code, a token or a credential. The sign-in origin shall be `https`.

Rationale: a throw is what the routes already treat as an unreachable Cloud: a refresh keeps the cookies and answers 503, a sign-out still clears the cookies and logs the failure. Without a time limit, a Cloud that hangs would hold the customer's sign-out for ever. A redirect could carry a signed request to another origin, so the request asks for `manual` redirects, which workerd accepts where it refuses `error`, and treats the 3xx as an unexpected answer. Cloud answers a sign-out with a refused signature with the same 401 as an unknown credential, and leaves the session alive, so that 401 throws and reaches the error log; the cookies are cleared either way. The error goes to the logs, so it holds nothing that could sign in.

## Examples

- Given Cloud answers an exchange with 200 and a session, then the exchange gives that session's token, credential and end times, and the request verifies with the deployment's public key.
- Given Cloud answers an exchange with 400 `signin.link_expired`, then the exchange gives the refusal `signin.link_expired`.
- Given Cloud answers a refresh with 403 `session.ended` and `signed_out`, then the refresh gives the end `signed_out`; with 401 and no body, an end with no reason.
- Given Cloud answers a sign-out with 204, then the sign-out resolves; with 401 or 500, it throws with reason `status`.
- Given Cloud answers a sign-out with 503 and a body whose cancel never settles, then the sign-out throws with reason `status` without waiting for the time limit.
- Given Cloud never answers, then the call is still waiting just before 10 seconds and throws with reason `timeout` at 10 seconds, on a fake clock.
