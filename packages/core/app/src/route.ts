import { err, ok, type Result } from "@halonicjs/std";
import { paramNamePattern, type Route, viewPattern } from "./boundary-schema.ts";

/** Why a route was refused, as plain data so it crosses the app boundary as it is. */
export interface RouteProblem {
  readonly kind:
    | "bad-request"
    | "empty-view"
    | "bad-view"
    | "bad-param"
    | "duplicate-param"
    | "bad-encoding"
    | "unknown-view"
    | "unknown-param";
  readonly message: string;
}

/**
 * The stable text form of a route, for deep links: the view, then `?` and
 * its parameters as `name=value` joined by `&`, sorted by name, with values
 * URI-encoded. A route without parameters is its view alone.
 *
 * It doesn't check its input: the round trip through {@link parseRoute}
 * holds only for a route that passes the boundary schema, so a hand-built
 * route such as `{ view: "Inbox", params: {} }` formats to text that
 * `parseRoute` refuses.
 *
 * @example
 * formatRoute({ view: "inbox", params: { item: "run 7" } }); // "inbox?item=run%207"
 */
export function formatRoute(route: Route): string {
  const names = Object.keys(route.params).sort();
  if (names.length === 0) {
    return route.view;
  }
  const pairs = names.map((name) => `${name}=${encodeURIComponent(route.params[name] ?? "")}`);
  return `${route.view}?${pairs.join("&")}`;
}

/**
 * Reads a route from its text form ({@link formatRoute}). It accepts the
 * parameters in any order, so `formatRoute(parseRoute(text))` is the
 * canonical text of `text`. A trailing `?` with nothing after it reads as no
 * parameters.
 *
 * @returns the route, or the problem: an empty or malformed view, a malformed
 *   or repeated parameter, or a value that isn't valid URI encoding
 *
 * @example
 * parseRoute("inbox?item=run%207"); // { ok: true, value: { view: "inbox", params: { item: "run 7" } } }
 * parseRoute("inbox?item=a&item=b"); // { ok: false, error: { kind: "duplicate-param", … } }
 */
export function parseRoute(text: string): Result<Route, RouteProblem> {
  const question = text.indexOf("?");
  const view = question === -1 ? text : text.slice(0, question);
  if (view === "") {
    return err({ kind: "empty-view", message: `The route "${text}" names no view.` });
  }
  if (!viewPattern.test(view)) {
    return err({ kind: "bad-view", message: `"${view}" is not a view name.` });
  }
  // A trailing `?` with nothing after it means no parameters: hand-edited deep links end up like that.
  if (question === -1 || question === text.length - 1) {
    return ok({ view, params: {} });
  }
  const params = parseParams(text.slice(question + 1), text);
  return params.ok ? ok({ view, params: params.value }) : params;
}

/** The parameters after a route's `?`, each name once. */
function parseParams(query: string, text: string): Result<Record<string, string>, RouteProblem> {
  const params: Record<string, string> = {};
  for (const pair of query.split("&")) {
    const equals = pair.indexOf("=");
    const name = equals === -1 ? pair : pair.slice(0, equals);
    if (equals === -1 || !paramNamePattern.test(name)) {
      return err({
        kind: "bad-param",
        message: `"${pair}" in the route "${text}" is not a name=value parameter.`,
      });
    }
    if (Object.hasOwn(params, name)) {
      return err({
        kind: "duplicate-param",
        message: `The route "${text}" names the parameter "${name}" more than once.`,
      });
    }
    const value = decodeValue(pair.slice(equals + 1));
    if (value === undefined) {
      return err({
        kind: "bad-encoding",
        message: `The value of "${name}" in the route "${text}" is not valid URI encoding.`,
      });
    }
    params[name] = value;
  }
  return ok(params);
}

/** A URI-encoded value decoded, or `undefined` when its encoding is malformed (such as `%E0%A4%A`). */
function decodeValue(encoded: string): string | undefined {
  try {
    return decodeURIComponent(encoded);
  } catch (error) {
    // `decodeURIComponent` throws only a URIError, for malformed encoding: that is the answer.
    if (error instanceof URIError) {
      return undefined;
    }
    throw error;
  }
}
