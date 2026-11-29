# runtime.cloud-sign-in-config

- Status: active
- Since: unreleased
- Source: HAL-21841; `runtime.cloud-sign-in-ports`

The Worker shall build its Cloud sign-in ports from four `env` values: `HALONIC_CLOUD_SIGN_IN_ORIGIN`, `HALONIC_CLOUD_PRODUCT`, `HALONIC_CLOUD_DEPLOYMENT_KEY_ID` and the secret `HALONIC_CLOUD_DEPLOYMENT_KEY` (the private half, PKCS #8 in base64url), with the system clock, `crypto.getRandomValues` and the Worker's `fetch`. When none of the origin, the key's id and the key is set, the deployment has no Cloud sign-in and there are no ports. When only some of the four are set, the key can't be read or the origin isn't an `https` origin, it shall throw `ConfigurationError` naming the variables, never a value. Inside workerd, a sign-in through the many-user server's routes with these ports shall reach Cloud signed with the key and get a session.

Rationale: the key isn't a `HALONIC_SECRET_<NAME>` variable, so no run reads it through the secrets port. The product alone also turns on the limits push, so it doesn't turn sign-in on. The workerd case is what shows the ports' request options are ones the Worker's `fetch` accepts.

## Examples

- Given an `env` with none of the variables, or with only `HALONIC_CLOUD_PRODUCT`, then there are no ports.
- Given an `env` with only the key, then it throws naming the origin, the product and the key's id.
- Given all four, inside workerd, then a return from Cloud with a code gives the browser the session cookie, and the fake Cloud verified the exchange's signature.
