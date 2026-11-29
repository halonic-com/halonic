/**
 * Reads the query of a URL as `new URL(url).searchParams` does. The core has
 * no `URL` class (see `url-host.ts` in `@halonicjs/format`), so the ported
 * secret-field check reads queries with this instead.
 *
 * It errs towards blocking: an escape it can't decode stays as written,
 * and written text is never a stand-in, so a value under a secret name
 * still counts as found.
 */

/** The `name=value` pairs of the query, in order, decoded. Empty when there is no query. */
export function queryParameters(url: string): [string, string][] {
  const withoutFragment = url.split("#", 1)[0] ?? "";
  const start = withoutFragment.indexOf("?");
  if (start === -1) {
    return [];
  }
  const pairs: [string, string][] = [];
  for (const part of withoutFragment.slice(start + 1).split("&")) {
    if (part === "") {
      continue;
    }
    const equals = part.indexOf("=");
    const name = equals === -1 ? part : part.slice(0, equals);
    const value = equals === -1 ? "" : part.slice(equals + 1);
    pairs.push([decodeQueryText(name), decodeQueryText(value)]);
  }
  return pairs;
}

/** A run of `%XX` escapes, decoded together so a character of several UTF-8 bytes stays whole. */
const ESCAPE_RUN = /(?:%[0-9A-Fa-f]{2})+/g;

/** `+` is a space in a query; escapes are UTF-8. */
function decodeQueryText(text: string): string {
  return text.replaceAll("+", " ").replace(ESCAPE_RUN, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}
