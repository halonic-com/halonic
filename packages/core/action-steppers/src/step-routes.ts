import { isActionKeptName } from "@halonicjs/events";
import {
  type ActionBodyField,
  type ActionCallRoute,
  type ActionOperationRoute,
  type ActionRoute,
  actionOperationFields,
  actionOperations,
} from "@halonicjs/ports";
import { assert } from "@halonicjs/std";
import { assertNoSharedName, callTargetOf } from "./call-target.ts";
import { assertCheckFind } from "./check-find.ts";
import { assertKeptRef, keptPlaceholdersOf, pickOf } from "./kept-routes.ts";
import type {
  CallBodyField,
  CallStep,
  CheckStep,
  OperationStep,
  Step,
  StepperDefinition,
} from "./stepper-types.ts";
import { type ParameterField, parameterFieldsOf } from "./strict-parameters.ts";

type Fields = Readonly<Record<string, ParameterField>>;

const placeholder = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

/** Escapes a choice so it matches itself and nothing else inside a pattern. */
const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/**
 * The pattern the shell checks a value with. The route list holds a pattern
 * without flags, so a text parameter that a route uses may not use `i`: the
 * shell would refuse values the page took. A text pattern goes in as it is
 * written, since the shell reads no groups (`action-send`'s `pattern.rs`);
 * only one with a `|` is wrapped, so `^a|b$` can't match more than the whole
 * value in a JavaScript check.
 */
function patternOf(name: string, field: ParameterField): string {
  switch (field.kind) {
    case "text": {
      assert(
        !field.pattern.flags.includes("i"),
        `parameter ${name}: a pattern a route uses can't have the i flag`,
      );
      const source = field.pattern.source;
      return source.includes("|") ? `^(?:${source.slice(1, -1)})$` : source;
    }
    case "choice":
      return `^(?:${field.options.map(literal).join("|")})$`;
    case "integer":
      return field.min < 0 ? "^-?[0-9]{1,16}$" : "^[0-9]{1,16}$";
  }
}

function fieldOf(fields: Fields, name: string, where: string): ParameterField {
  const field = Object.hasOwn(fields, name) ? fields[name] : undefined;
  assert(field !== undefined, `${where}: {${name}} isn't a parameter`);
  return field;
}

/** Each `{name}` in a template. */
function namesIn(template: string): string[] {
  return [...template.matchAll(placeholder)].map(([, name = ""]) => name);
}

/**
 * Each `{name}` in a template and its pattern, except the `kept` names, which the shell fills
 * itself. A placeholder always fills a segment, so its parameter can't be optional.
 */
function placeholdersOf(
  template: string,
  fields: Fields,
  where: string,
  kept: ReadonlySet<string> = new Set(),
): Record<string, string> {
  const placeholders: Record<string, string> = {};
  for (const name of namesIn(template)) {
    if (kept.has(name)) continue;
    const field = fieldOf(fields, name, where);
    assert(field.optional !== true, `${where}: {${name}} can't be an optional parameter`);
    placeholders[name] = patternOf(name, field);
  }
  return placeholders;
}

/** A prefix holds only these characters, which the shell's pattern reader takes once escaped. */
const plainPrefix = /^[A-Za-z0-9/_-]{1,64}$/;

/**
 * A string field whose pattern is the escaped prefix followed by the parameter's own pattern.
 * The shell reads a `/` only escaped (`action-send`'s `pattern.rs`), so `refs/tags/` goes in as
 * `refs\/tags\/`. The parameter's leading `^` is dropped rather than its whole source unwrapped,
 * so a choice or a `|` pattern keeps its `(?:…)` group and the prefix can't join only its first
 * branch; the shell reads no groups, so the catalog's discover test refuses such a definition.
 */
function prefixedFieldOf(
  field: Extract<CallBodyField, { kind: "prefixed-parameter" }>,
  fields: Fields,
  where: string,
): ActionBodyField {
  assert(
    plainPrefix.test(field.prefix),
    `${where}: prefixed field ${field.name} needs a prefix of letters, digits, /, _ or -`,
  );
  const parameter = fieldOf(fields, field.parameter, where);
  assert(
    parameter.kind !== "integer",
    `${where}: prefixed field ${field.name} needs a text or choice parameter, and {${field.parameter}} isn't one`,
  );
  assert(
    parameter.optional !== true,
    `${where}: prefixed field ${field.name} can't take the optional parameter {${field.parameter}}`,
  );
  const pattern = `^${literal(field.prefix)}${patternOf(field.parameter, parameter).slice(1)}`;
  return { name: field.name, kind: "string", pattern };
}

function bodyFieldOf(field: CallBodyField, fields: Fields, where: string): ActionBodyField {
  if (field.kind === "constant") return { name: field.name, kind: "constant", value: field.value };
  if (field.kind === "parameter-list") {
    const item = fieldOf(fields, field.parameter, where);
    assert(
      item.kind === "integer",
      `${where}: list field ${field.name} needs an integer parameter, and {${field.parameter}} isn't one`,
    );
    return { name: field.name, kind: "integer-list" };
  }
  if (field.kind === "prefixed-parameter") return prefixedFieldOf(field, fields, where);
  const parameter = fieldOf(fields, field.name, where);
  if (parameter.kind === "integer") return { name: field.name, kind: "integer" };
  return { name: field.name, kind: "string", pattern: patternOf(field.name, parameter) };
}

/**
 * Each field a check's `requires` and `requiredExpect` name must be kept, and each parameter exist.
 * A `requiredExpect` name must also be plain, since a request's `expect` takes no dotted name.
 */
function assertCheckNames(
  steps: readonly Step[],
  number: number,
  step: CheckStep,
  fields: Fields,
  where: string,
): void {
  for (const rule of step.requires ?? []) {
    assert(step.keep.includes(rule.name), `${where}: requires ${rule.name} isn't a kept field`);
    if ("equalsParameter" in rule) fieldOf(fields, rule.equalsParameter, where);
    if ("equalsKept" in rule) assertKeptRef(steps, number, rule.equalsKept, where);
  }
  for (const name of step.requiredExpect ?? []) {
    assert(step.keep.includes(name), `${where}: requiredExpect ${name} isn't a kept field`);
    assert(!name.includes("."), `${where}: requiredExpect ${name} isn't a plain name`);
  }
}

/** The step's kept names, each one `isActionKeptName` allows, as the shell's route list checks them. */
function keptOf(keep: readonly string[], where: string): readonly string[] {
  for (const name of keep) {
    assert(isActionKeptName(name), `${where}: "${name}" isn't a kept field name`);
  }
  return keep;
}

/**
 * An operation step's route: the operation's own placeholders and `secret-input` fields, nothing
 * kept, and `admin` risk, as the shell's operation routes must be (its `operation_route.rs`). The
 * definition's parameters must be exactly the operation's placeholders, so no request value is left
 * that the shell would refuse or the preview would show without the operation using it.
 */
function operationRouteOf(
  definition: StepperDefinition,
  step: OperationStep,
  base: { definition: string; version: number; step: number },
  fields: Fields,
  where: string,
): ActionOperationRoute {
  const { operation } = step;
  const service = actionOperations[operation];
  assert(
    definition.service === service,
    `${where}: the operation ${operation} belongs to ${service}, not ${definition.service}`,
  );
  assert(definition.risk === "admin", `${where}: an operation step's definition must be admin`);
  const expected = [...actionOperationFields[operation].placeholders].sort();
  const parameters = Object.keys(fields).sort();
  assert(
    expected.join(",") === parameters.join(","),
    `${where}: the parameters must be exactly ${operation}'s placeholders (${expected.join(", ")}), not ${parameters.join(", ")}`,
  );
  const placeholders: Record<string, string> = {};
  for (const name of expected) {
    const field = fieldOf(fields, name, where);
    assert(field.optional !== true, `${where}: {${name}} can't be an optional parameter`);
    placeholders[name] = patternOf(name, field);
  }
  const body = actionOperationFields[operation].secrets.map(
    (name): ActionBodyField => ({ name, kind: "secret-input" }),
  );
  return {
    ...base,
    kind: "operation",
    operation,
    service,
    risk: "admin",
    placeholders,
    body,
    keep: [],
  };
}

/**
 * A call step's route. Its `kept` names fill the path or the target from an earlier step's
 * answer, so they aren't placeholders the page fills, and the target may name them.
 */
function callRouteOf(
  definition: StepperDefinition,
  step: CallStep,
  base: { definition: string; version: number; step: number },
  fields: Fields,
  where: string,
): ActionCallRoute {
  const keptNames = new Set(Object.keys(step.kept ?? {}));
  const placeholders = placeholdersOf(step.path, fields, where, keptNames);
  const body = step.body.map((field) => bodyFieldOf(field, fields, where));
  const textFields = body.filter((field) => field.kind === "string").map(({ name }) => name);
  assertNoSharedName(Object.keys(placeholders), textFields, where);
  const names = new Set([...Object.keys(placeholders), ...textFields, ...keptNames]);
  const target = callTargetOf(step.target, definition.risk, names, where);
  const used = new Set([...namesIn(step.path), ...namesIn(step.target ?? "")]);
  const parameters = new Set(Object.keys(fields));
  const kept = keptPlaceholdersOf(definition.steps, base.step, step, parameters, used, where);
  return {
    ...base,
    kind: "call",
    service: definition.service,
    risk: definition.risk,
    method: step.method,
    path: step.path,
    body,
    keep: keptOf(step.keep, where),
    placeholders,
    ...(target === undefined ? {} : { target }),
    ...(kept === undefined ? {} : { keptPlaceholders: kept }),
  };
}

function routeOf(
  definition: StepperDefinition,
  step: Step,
  number: number,
  fields: Fields,
): ActionRoute | undefined {
  const where = `${definition.id}@${definition.version} step ${number}`;
  const base = { definition: definition.id, version: definition.version, step: number };
  const service = definition.service;
  switch (step.kind) {
    case "guided": {
      const placeholders = placeholdersOf(step.address, fields, where);
      return {
        ...base,
        kind: "guided",
        service,
        risk: definition.risk,
        address: step.address,
        placeholders,
      };
    }
    case "call":
      return callRouteOf(definition, step, base, fields, where);
    case "check": {
      assert(
        step.changedAfterStart === undefined || step.keep.includes(step.changedAfterStart),
        `${where}: changedAfterStart "${step.changedAfterStart}" isn't a kept field`,
      );
      assertCheckNames(definition.steps, number, step, fields, where);
      assert(
        step.pick === undefined || step.find === undefined,
        `${where}: a check takes a pick or a find, not both`,
      );
      if (step.find !== undefined) assertCheckFind(step.find, where);
      const pick = pickOf(step, where);
      // The pick's value is a parameter the path needn't name, as in `GET /user/installations`.
      const picked = pick === undefined ? "" : `{${pick.placeholder}}`;
      const placeholders = placeholdersOf(`${step.path}${picked}`, fields, where);
      // A read runs without the native dialog, whatever the definition's risk (ToolScript ADR, S9).
      return {
        ...base,
        kind: "call",
        service,
        risk: "routine",
        method: "GET",
        path: step.path,
        body: [],
        keep: keptOf(step.keep, where),
        placeholders,
        ...(pick === undefined ? {} : { pick }),
        ...(step.find === undefined ? {} : { find: step.find }),
      };
    }
    case "operation":
      return operationRouteOf(definition, step, base, fields, where);
    case "input":
    case "script":
    case "sign-in":
      return undefined;
  }
}

/**
 * The routes of a definition's steps, as the shell's generated route list
 * holds them (architecture note, 2.4): a `guided` step's address, a `call`
 * step's method, path, body, kept fields and, for an `irreversible` call, its
 * target over its placeholders, text body fields and kept names, and its `kept` names as
 * `keptPlaceholders` the shell fills from an earlier step's answer, with the source check's fixed
 * and kept-field rules (HAL-21193); a `check` as a `GET` with no
 * body that runs without the native dialog, with its list `pick` if any, and an `operation` as the
 * operation's own placeholders and `secret-input` fields. Each placeholder and body field
 * takes its pattern from the parameter of the same name; a `parameter-list`
 * field is an `integer-list`, and a
 * `prefixed-parameter` field a string field whose pattern is its escaped prefix followed by its
 * parameter's pattern. An `input`,
 * `script` or `sign-in` step has no route.
 *
 * @throws Error when a step names a placeholder or body field that isn't a
 *   parameter, has a target the shell's route list would refuse (see
 *   `callTargetOf`), keeps a field under a name `isActionKeptName` refuses (more
 *   than 3 dotted keys, or a list index), a list field whose parameter isn't an
 *   integer, a prefixed field whose prefix isn't 1 to 64 letters, digits, `/`, `_` or
 *   `-` or whose parameter is an integer or optional, a `requires` rule or `requiredExpect` name a field its check doesn't
 *   keep or a parameter that doesn't exist, a kept placeholder or `equalsKept` rule that names no
 *   field an earlier check or call keeps, a kept name that is also a parameter, isn't used or has
 *   no anchored pattern, a list `pick` over a field the check doesn't keep or a placeholder not in its path, a dotted `requiredExpect` name,
 *   a check with both a `pick` and a `find`, a check's `find` the
 *   shell would refuse (see `assertCheckFind`), a call whose path placeholder shares its name with
 *   a text body field (see `assertNoSharedName`), an operation step whose
 *   definition isn't `admin`, isn't the operation's service or has parameters other than exactly the
 *   operation's placeholders, or the parameters weren't built with
 *   `strictParameters`: a bug in the reviewed definition, which the catalog's tests catch
 *
 * @example
 * routesOf(definition).find((route) => route.step === 2);
 * // => { kind: "call", method: "PATCH", path: "/repos/{owner}/{repo}/…", placeholders: { owner: "^(?:…)$", … }, … }
 */
export function routesOf(definition: StepperDefinition): ActionRoute[] {
  const fields = parameterFieldsOf(definition.parameters) ?? {};
  return definition.steps.flatMap((step, index) => {
    const route = routeOf(definition, step, index + 1, fields);
    return route === undefined ? [] : [route];
  });
}
