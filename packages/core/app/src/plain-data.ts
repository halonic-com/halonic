/** Whether `value` is an object made with `{}` (or with no prototype), not a class instance. */
function isPlainObject(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function primitiveProblem(value: unknown, path: string): string | undefined {
  if (typeof value === "number" && !Number.isFinite(value)) {
    return `${path} is ${String(value)}, which JSON can't carry.`;
  }
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") {
    return `${path} is a ${typeof value}, which is not plain data.`;
  }
  return undefined;
}

function problemAt(value: unknown, path: string, seen: Set<object>): string | undefined {
  if (typeof value !== "object" || value === null) {
    return primitiveProblem(value, path);
  }
  if (seen.has(value)) {
    return `${path} refers back to itself, which JSON can't carry.`;
  }
  if (!Array.isArray(value) && !isPlainObject(value)) {
    return `${path} is a ${value.constructor?.name ?? "class instance"}, not a plain object.`;
  }
  seen.add(value);
  for (const [key, child] of Object.entries(value)) {
    const problem = problemAt(
      child,
      Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`,
      seen,
    );
    if (problem !== undefined) {
      return problem;
    }
  }
  seen.delete(value);
  return undefined;
}

/**
 * Why a value can't cross the app boundary, or `undefined` when it can: it
 * must survive `structuredClone` and JSON unchanged, so a client in another
 * process gets the same value. Allowed are strings, finite numbers, booleans,
 * `null`, `undefined`, arrays and objects made with `{}`; not functions,
 * class instances (such as `Date`, `Map` or an `Error`), symbols, bigints or
 * a value that contains itself. A value shared twice, not as its own child,
 * is allowed: it arrives as two equal copies.
 *
 * @example
 * plainDataProblem({ items: [{ id: "a" }] }); // undefined
 * plainDataProblem({ at: new Date() }); // "$.at is a Date, not a plain object."
 */
export function plainDataProblem(value: unknown, path = "$"): string | undefined {
  return problemAt(value, path, new Set());
}
