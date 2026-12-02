/**
 * The shape of a plugin's settings schema, and what in a new one would lose
 * settings the board saved (HAL-18132 item 9). The host keeps the settings
 * and checks them against the installed manifest's schema, so an upgrade
 * loses a value whose key is gone, renamed or of another type, and refuses
 * the saved settings when a new required key has no default.
 */

/** One setting: its JSON type, and whether the schema requires it and gives a default. */
export interface SettingShape {
  readonly type: string;
  readonly required: boolean;
  readonly hasDefault: boolean;
}

/** Every setting by its path: `repos`, `chiefLine.enabled`, `seats[].id`. */
export type SettingsShape = Readonly<Record<string, SettingShape>>;

/** The part of a JSON schema the shape reads. */
interface SchemaNode {
  readonly type?: unknown;
  readonly properties?: Readonly<Record<string, unknown>>;
  readonly required?: readonly string[];
  readonly items?: unknown;
  readonly default?: unknown;
}

function typeOf(node: SchemaNode): string {
  if (typeof node.type === "string") {
    return node.type;
  }
  return Array.isArray(node.type) ? node.type.join("|") : "any";
}

function addNode(
  shape: Record<string, SettingShape>,
  path: string,
  node: SchemaNode,
  required: boolean,
): void {
  shape[path] = { type: typeOf(node), required, hasDefault: node.default !== undefined };
  addChildren(shape, path, node);
}

function addChildren(shape: Record<string, SettingShape>, path: string, node: SchemaNode): void {
  const required = new Set(node.required ?? []);
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    addNode(shape, path === "" ? key : `${path}.${key}`, child as SchemaNode, required.has(key));
  }
  if (typeof node.items === "object" && node.items !== null) {
    addChildren(shape, `${path}[]`, node.items as SchemaNode);
  }
}

/** The settings a manifest's `instanceConfigSchema` declares, by path. */
export function settingsShape(schema: unknown): SettingsShape {
  const shape: Record<string, SettingShape> = {};
  addChildren(shape, "", (schema ?? {}) as SchemaNode);
  return shape;
}

/**
 * Whether a saved setting can already hold `path`'s parent: a top-level key's
 * is the settings themselves. A required key inside a new optional object
 * breaks nothing saved, since no saved setting has that object.
 */
function savedUnder(released: SettingsShape, path: string): boolean {
  const parent = path.replace(/\.[^.]+$|^[^.]+$/, "").replace(/\[\]$/, "");
  return parent === "" || released[parent] !== undefined;
}

/**
 * What in `current` would lose a setting saved under `released`: a key gone
 * or renamed, a key of another type, or a new required key with no default.
 * An optional key, or a required one with a default, is never a break.
 */
export function schemaBreaks(released: SettingsShape, current: SettingsShape): string[] {
  const breaks: string[] = [];
  for (const [path, before] of Object.entries(released)) {
    const now = current[path];
    if (now === undefined) {
      breaks.push(`\`${path}\` is gone or renamed`);
    } else if (now.type !== before.type) {
      breaks.push(`\`${path}\` changed type from ${before.type} to ${now.type}`);
    }
  }
  for (const [path, now] of Object.entries(current)) {
    const newlyRequired = released[path]?.required !== true;
    if (now.required && !now.hasDefault && newlyRequired && savedUnder(released, path)) {
      breaks.push(`\`${path}\` is a new required setting with no default`);
    }
  }
  return breaks;
}
