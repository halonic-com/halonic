import { PLUGIN_RPC_ERROR_CODES } from "@paperclipai/plugin-sdk";

/**
 * What counts as a Paperclip call that never got Paperclip's answer
 * (HAL-18132 item 6). Kept apart from the guard so a reader such as
 * `resolveSecretSetting` can pass an outage on instead of reporting it as
 * a missing setting.
 */

/** Why a Paperclip call didn't reach Paperclip. */
export interface Unreachable {
  readonly reason: string;
  /** An empty 403: Cloudflare Access refused the request before Paperclip saw it. */
  readonly emptyForbidden: boolean;
}

/** The empty 403's wording, in the pass summary and the recovery comment. */
export const emptyForbiddenText =
  "empty 403: likely a Cloudflare Access audience mismatch (path under the wrong Access app)";

/** The reason as the log line and the recovery comment give it. */
export const reasonText = (unreachable: Unreachable) =>
  unreachable.emptyForbidden ? emptyForbiddenText : unreachable.reason;

/** Thrown for every Paperclip call after the first failure in a pass. */
export class PaperclipUnreachable extends Error {
  readonly unreachable: Unreachable;

  constructor(unreachable: Unreachable) {
    super(`Paperclip unreachable: ${reasonText(unreachable)}`);
    this.unreachable = unreachable;
  }
}

/**
 * A pass's closing error that only counts failures it already logged one
 * by one, such as the PR watcher's tasks it couldn't check. In a pass that
 * hit an outage those failures are the outage's, so the guard doesn't
 * throw it again; each one is still in the log.
 */
export class LoggedFailures extends Error {}

const transportCodes: readonly unknown[] = [
  PLUGIN_RPC_ERROR_CODES.TIMEOUT,
  PLUGIN_RPC_ERROR_CODES.WORKER_UNAVAILABLE,
];

/**
 * A failed in-process call that never got Paperclip's answer, or undefined for an answer.
 * The reason names the call and the code only: an error message may quote what was sent.
 */
export function unreachableCall(error: unknown, call = "Paperclip call"): Unreachable | undefined {
  if (error instanceof PaperclipUnreachable) {
    return error.unreachable;
  }
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (transportCodes.includes(code)) {
    const codeName = Object.entries(PLUGIN_RPC_ERROR_CODES).find(([, value]) => value === code);
    return { reason: `${call}: ${codeName?.[0] ?? String(code)}`, emptyForbidden: false };
  }
  if (typeof message === "string" && /worker RPC host is not running/i.test(message)) {
    return { reason: `${call}: worker RPC host not running`, emptyForbidden: false };
  }
  return undefined;
}

/**
 * A Paperclip API fetch that failed on the network or timed out, or undefined for any other
 * failure. Node keeps a network failure's code in `cause`; a fetch it refuses before sending
 * (a key with a line break, a URL with a password) has none, and its message quotes them.
 */
export function unreachableFetch(error: unknown): Unreachable | undefined {
  if (error instanceof PaperclipUnreachable) {
    return error.unreachable;
  }
  const { cause, name } = error as { cause?: { code?: unknown }; name?: unknown };
  const code = cause?.code;
  if (error instanceof TypeError && typeof code === "string" && /^[A-Z0-9_]+$/.test(code)) {
    return { reason: `fetch failed: ${code}`, emptyForbidden: false };
  }
  if (name === "TimeoutError") {
    return { reason: "fetch failed: TimeoutError", emptyForbidden: false };
  }
  return undefined;
}

/** A response that came from the way to Paperclip, not from Paperclip; undefined for Paperclip's own. */
export async function unreachableResponse(response: Response): Promise<Unreachable | undefined> {
  if (response.status === 403 && (await response.clone().text()).trim() === "") {
    return { reason: "empty 403", emptyForbidden: true };
  }
  if (response.status >= 502 && response.status <= 504) {
    return { reason: `HTTP ${response.status}`, emptyForbidden: false };
  }
  return undefined;
}
