import type { CloudSignInPorts } from "@halonicjs/host-server";
import { importSigningKey } from "@halonicjs/host-signed-request";
import { systemClock } from "@halonicjs/std";
import { cloudSignInPorts, type Wait } from "./cloud-sign-in-ports.ts";
import { ConfigurationError } from "./env.ts";
import { cloudProductVariable } from "./limits-push.ts";

/** The Worker variable with Cloud's sign-in origin, such as `https://signin.example.com`. */
export const cloudSignInOriginVariable = "HALONIC_CLOUD_SIGN_IN_ORIGIN";

/** The Worker variable with the deployment key's id, which every signature names. */
export const deploymentKeyIdVariable = "HALONIC_CLOUD_DEPLOYMENT_KEY_ID";

/**
 * The Worker secret with the deployment key's private half, PKCS #8 in base64url. It isn't a
 * `HALONIC_SECRET_<NAME>` variable, so no run can read it through the secrets port.
 */
export const deploymentKeyVariable = "HALONIC_CLOUD_DEPLOYMENT_KEY";

const cloudSignInVariables = [
  cloudSignInOriginVariable,
  cloudProductVariable,
  deploymentKeyIdVariable,
  deploymentKeyVariable,
] as const;

/** What only a test sets: Cloud's `fetch` and the time limit's timer. */
export interface CloudSignInConfigOptions {
  readonly fetch?: typeof fetch;
  readonly wait?: Wait;
}

/**
 * The deployment's sign-in ports from the Worker's `env`, or `undefined` when the deployment
 * isn't sold through Cloud (none of the sign-in origin, the key's id and the key is there).
 *
 * @throws ConfigurationError when only some of the variables are there, the origin isn't an
 * `https` origin or the key can't be read; it names the variables, never a value
 */
export async function cloudSignInPortsOf(
  env: object,
  options: CloudSignInConfigOptions = {},
): Promise<CloudSignInPorts | undefined> {
  const [signInOrigin, product, keyId, keyText] = cloudSignInVariables.map((name) =>
    variable(env, name),
  );
  // The product alone also serves the limits push, so it doesn't turn sign-in on.
  if (signInOrigin === undefined && keyId === undefined && keyText === undefined) return undefined;
  const missing = cloudSignInVariables.filter((name) => variable(env, name) === undefined);
  if (
    signInOrigin === undefined ||
    product === undefined ||
    keyId === undefined ||
    keyText === undefined
  ) {
    throw new ConfigurationError(missing);
  }
  const key = await importSigningKey(keyId, keyText);
  if (!key.ok) throw new ConfigurationError([deploymentKeyIdVariable, deploymentKeyVariable]);
  try {
    return cloudSignInPorts({
      signInOrigin,
      product,
      key: key.value,
      clock: systemClock,
      randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
      // Called through a function: the Worker's `fetch` throws when called on another object.
      fetch: options.fetch ?? ((input, init) => fetch(input, init)),
      ...(options.wait === undefined ? {} : { wait: options.wait }),
    });
  } catch {
    throw new ConfigurationError([cloudSignInOriginVariable]);
  }
}

function variable(env: object, name: string): string | undefined {
  const value = (env as Record<string, unknown>)[name];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}
