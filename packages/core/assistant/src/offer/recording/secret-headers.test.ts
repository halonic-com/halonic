import { describe, expect, it } from "vitest";
import { isSecretHeader } from "./secret-headers.ts";

/*
 * The header names come from the recorder's `scrub/headers.test.ts` at
 * halonic-com/integrations d04a951713eedbccef3b6ce1a3a0fa7b4722eebe; that
 * file tests the scrubber, so only its judgement of names is checked here.
 */
describe("isSecretHeader", () => {
  it.each(["authorization", "X-Api-KEY", "cookie", "set-cookie", "x-access-token"])(
    "says %s holds a secret",
    (name) => {
      expect(isSecretHeader(name)).toBe(true);
    },
  );

  it.each(["access-control-allow-credentials", "content-type", "location"])(
    "says %s doesn't",
    (name) => {
      expect(isSecretHeader(name)).toBe(false);
    },
  );
});
