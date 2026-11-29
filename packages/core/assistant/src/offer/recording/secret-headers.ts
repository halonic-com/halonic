/*
 * Ported from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe:
 * `isSecretHeader` and its header list from `tooling/record/src/scrub/headers.ts`,
 * unchanged. The rest of that file scrubs, which the offer scan never does.
 */
import { isSecretName } from "./secret-names.ts";

/** Headers that carry the integration's own key for every integration. */
const SECRET_HEADERS = new Set([
  "authorization",
  "proxy-authorization",
  "x-api-key",
  "api-key",
  "x-auth-token",
  "cookie",
  "set-cookie",
]);

/**
 * True when a header holds a secret: a standard key header, or one whose
 * name says so. The safety net uses this too, so both judge headers the
 * same way.
 */
export function isSecretHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return SECRET_HEADERS.has(lower) || isSecretName(lower, "header", []);
}
