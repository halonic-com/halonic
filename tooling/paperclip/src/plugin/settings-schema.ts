/**
 * The shape of a plugin's settings schema, and what in a new one would lose
 * settings the board saved (HAL-18132 item 9). The host keeps the settings
 * and checks them against the installed manifest's schema, so an upgrade
 * loses a value whose key is gone, renamed or of another type, and refuses
 * the saved settings when a new required key has no default.
 */

/**
 * One setting: its JSON type, whether the schema requires it and gives a
 * default, the values an enum allows, and an array's item type. Patterns and
 * bounds aren't recorded, so a narrower one isn't compared.
 */
export interface SettingShape {
  readonly type: string;
  readonly required: boolean;
  readonly hasDefault: boolean;
  readonly enum?: readonly unknown[];
  readonly items?: string;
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
  readonly enum?: readonly unknown[];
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
  const items = itemsOf(node);
  shape[path] = {
    type: typeOf(node),
    required,
    hasDefault: node.default !== undefined,
    ...(Array.isArray(node.enum) ? { enum: node.enum } : {}),
    ...(items === undefined ? {} : { items: typeOf(items) }),
  };
  addChildren(shape, path, node);
}

function itemsOf(node: SchemaNode): SchemaNode | undefined {
  return typeof node.items === "object" && node.items !== null
    ? (node.items as SchemaNode)
    : undefined;
}

function addChildren(shape: Record<string, SettingShape>, path: string, node: SchemaNode): void {
  const required = new Set(node.required ?? []);
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    addNode(shape, path === "" ? key : `${path}.${key}`, child as SchemaNode, required.has(key));
  }
  const items = itemsOf(node);
  if (items !== undefined) {
    addChildren(shape, `${path}[]`, items);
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

/** How a released key that `current` still has would refuse a saved value, if it would. */
function narrowed(path: string, before: SettingShape, now: SettingShape): string | undefined {
  if (now.type !== before.type) {
    return `\`${path}\` changed type from ${before.type} to ${now.type}`;
  }
  // An array that loses its item type takes more values, not fewer.
  if (now.items !== undefined && now.items !== before.items) {
    return `\`${path}\` changed its item type from ${before.items ?? "any"} to ${now.items}`;
  }
  const allowed = now.enum;
  if (allowed === undefined) {
    return undefined;
  }
  if (before.enum === undefined) {
    return `\`${path}\` now allows only ${allowed.join(", ")}`;
  }
  const dropped = before.enum.filter((value) => !allowed.includes(value));
  return dropped.length > 0 ? `\`${path}\` no longer allows ${dropped.join(", ")}` : undefined;
}

/**
 * Whether `now` requires a value that a saved setting may lack: a required
 * key with no default, unless it was already required with no default.
 */
function newlyRequired(now: SettingShape, before: SettingShape | undefined): boolean {
  const alreadyRequired = before?.required === true && !before.hasDefault;
  return now.required && !now.hasDefault && !alreadyRequired;
}

/**
 * What in `current` would lose a setting saved under `released`: a key gone
 * or renamed, a key of another type or item type, a dropped enum value, or a
 * required key with no default that wasn't one before. An optional key, or a
 * required one with a default, is never a break.
 */
export function schemaBreaks(released: SettingsShape, current: SettingsShape): string[] {
  const breaks: string[] = [];
  for (const [path, before] of Object.entries(released)) {
    const now = current[path];
    const change =
      now === undefined ? `\`${path}\` is gone or renamed` : narrowed(path, before, now);
    if (change !== undefined) {
      breaks.push(change);
    }
  }
  for (const [path, now] of Object.entries(current)) {
    const before = released[path];
    if (newlyRequired(now, before) && savedUnder(released, path)) {
      const lostDefault = before?.required === true && before.hasDefault;
      breaks.push(
        lostDefault
          ? `\`${path}\` is required and lost its default`
          : `\`${path}\` is a new required setting with no default`,
      );
    }
  }
  return breaks;
}

function sameShape(a: SettingShape, b: SettingShape): boolean {
  return (
    a.type === b.type &&
    a.required === b.required &&
    a.hasDefault === b.hasDefault &&
    a.items === b.items &&
    JSON.stringify(a.enum) === JSON.stringify(b.enum)
  );
}

/**
 * The settings in `current` that the released copy lacks or records with
 * another shape. Any merged setting can ship with the next build of `main`,
 * and the board can save a value it allows, so the copy has to hold its
 * widest shape before the test can catch a later PR narrowing it again.
 */
export function unrecordedSettings(released: SettingsShape, current: SettingsShape): string[] {
  return Object.entries(current)
    .filter(([path, now]) => {
      const recorded = released[path];
      return recorded === undefined || !sameShape(recorded, now);
    })
    .map(([path]) => path);
}
