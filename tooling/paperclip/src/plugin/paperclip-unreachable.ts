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

const transportCodes: readonly unknown[] = [
  PLUGIN_RPC_ERROR_CODES.TIMEOUT,
  PLUGIN_RPC_ERROR_CODES.WORKER_UNAVAILABLE,
];

/** A failed in-process call that never got Paperclip's answer, or undefined for an answer. */
export function unreachableCall(error: unknown): Unreachable | undefined {
  if (error instanceof PaperclipUnreachable) {
    return error.unreachable;
  }
  const { code, message } = error as { code?: unknown; message?: unknown };
  const text = typeof message === "string" ? message : String(error);
  if (transportCodes.includes(code) || /worker RPC host is not running/i.test(text)) {
    return { reason: text, emptyForbidden: false };
  }
  return undefined;
}

/** A Paperclip API fetch that failed on the network; Node keeps the reason in `cause`. */
export function unreachableFetch(error: unknown): Unreachable {
  if (error instanceof PaperclipUnreachable) {
    return error.unreachable;
  }
  const { cause, message } = error as { cause?: { code?: unknown }; message?: unknown };
  const code = cause?.code;
  const detail = typeof code === "string" ? code : String(message ?? error);
  return { reason: `fetch failed: ${detail}`, emptyForbidden: false };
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
