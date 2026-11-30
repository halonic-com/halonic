import { plainDataProblem } from "@halonicjs/app";

/** Thrown when a value a feature hands across the app boundary isn't plain data. */
export class NotPlainDataError extends TypeError {
  override name = "NotPlainDataError";
}

/**
 * Throws unless `value` can cross the app boundary unchanged: it must survive
 * `structuredClone` and JSON, so a renderer in another process gets the same
 * value (no class instances, functions or React state). {@link HeadlessApp}
 * runs it on every command result and event; a test may call it on any value.
 *
 * @param source - what the value is, for the error, such as `The result of "inbox.list"`
 * @throws NotPlainDataError naming where the value stops being plain data
 *
 * @example
 * requirePlainData(await service.list(), "The Inbox list");
 */
export function requirePlainData(value: unknown, source = "The value"): void {
  const problem = plainDataProblem(value);
  if (problem !== undefined) {
    throw new NotPlainDataError(`${source} is not plain data: ${problem}`);
  }
}
