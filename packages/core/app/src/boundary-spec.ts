import {
  JSON_SCHEMA_DRAFT,
  type JsonSchema,
  type JsonValue,
  type Schema,
  toJsonSchema,
} from "@halonicjs/schema-kit";
import {
  commandMessage,
  commandReply,
  eventEnvelope,
  listChange,
  listPage,
  listRange,
  navigationView,
  route,
} from "./boundary-schema.ts";

/**
 * The version of the app boundary. A breaking change to its messages bumps
 * it, and with it the `$id` of `spec/app.schema.json`; the `api-specs` check
 * fails a breaking change that doesn't.
 */
export const appBoundaryVersion = 1;

/** The messages of the boundary by their name in the spec's `$defs`. */
const messages: Readonly<Record<string, Schema>> = {
  commandMessage,
  commandReply,
  eventEnvelope,
  listRange,
  listPage,
  listChange,
  route,
  navigationView,
};

/** `value` with every `$ref` to a nested definition renamed as `renames` says. */
function withRefs(value: JsonValue, renames: ReadonlyMap<string, string>): JsonValue {
  if (Array.isArray(value)) {
    return value.map((item) => withRefs(item, renames));
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const result: JsonSchema = {};
  for (const [key, child] of Object.entries(value)) {
    const renamed = key === "$ref" && typeof child === "string" ? renames.get(child) : undefined;
    result[key] = renamed ?? withRefs(child, renames);
  }
  return result;
}

/**
 * Every message's JSON Schema under one `$defs`. `toJsonSchema` puts a
 * recursive part, such as a JSON value, in the message's own `$defs` and
 * points at it from the document's root (`#/$defs/__schema0`), which is wrong
 * once the message sits inside this document. So those parts move up to the
 * root, and the same part used by several messages is written once.
 */
function definitions(): Record<string, JsonValue> {
  const $defs: Record<string, JsonValue> = {};
  const namesByContent = new Map<string, string>();
  for (const [name, schema] of Object.entries(messages)) {
    const { $schema: _draft, $defs: nested = {}, ...definition } = toJsonSchema(schema);
    const parts = Object.entries(nested as JsonSchema);
    const renames = new Map<string, string>();
    for (const [nestedName, part] of parts) {
      const content = JSON.stringify(part);
      const shared = namesByContent.get(content) ?? `jsonValue${namesByContent.size || ""}`;
      namesByContent.set(content, shared);
      renames.set(`#/$defs/${nestedName}`, `#/$defs/${shared}`);
    }
    for (const [nestedName, part] of parts) {
      const shared = renames.get(`#/$defs/${nestedName}`)?.slice("#/$defs/".length) ?? nestedName;
      $defs[shared] = withRefs(part, renames);
    }
    $defs[name] = withRefs(definition, renames);
  }
  return $defs;
}

/**
 * The JSON Schema (2020-12) of the app boundary, as committed in
 * `spec/app.schema.json`: every message a client sends or receives, under
 * `$defs`. It describes the messages for clients outside this repo; the
 * kernel doesn't validate against it.
 *
 * @example
 * appBoundarySpec()["$id"]; // "https://halonic.com/spec/app/v1.schema.json"
 */
export function appBoundarySpec(): JsonSchema {
  return {
    $schema: JSON_SCHEMA_DRAFT,
    $id: `https://halonic.com/spec/app/v${appBoundaryVersion}.schema.json`,
    title: "Halonic app boundary",
    $defs: definitions(),
  };
}
