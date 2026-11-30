import { type Infer, s } from "@halonicjs/schema-kit";

// The app boundary's messages, written once: the TypeScript types below come
// from these schemas with `Infer`, and `spec/app.schema.json` is generated from
// them (`appBoundarySpec`), so the two can't drift (HAL-21561). A second client,
// such as a web or phone renderer in another process, speaks only these shapes.

/** The most items one ranged read may ask for, so a client can't pull a whole list at once. */
export const maxRangeCount = 500;

const id = s.string().min(1);
const count = s.number().int().min(1).max(maxRangeCount);
const position = s.number().int().min(0);

/** A command as a message: its name and its plain-data arguments. `id` pairs it with its reply. */
export const commandMessage = s
  .object({
    id,
    command: s.string().min(1),
    args: s.json().optional(),
  })
  .strict();

/** Why a command failed, as plain data: the error's `name` (such as `CommandError`) and its message. */
export const commandFailure = s.object({ name: s.string(), message: s.string() }).strict();

/** The answer to one {@link commandMessage}: its result, or why it failed. */
export const commandReply = s.discriminatedUnion("ok", [
  s.object({ id, ok: s.literal(true), result: s.json().optional() }).strict(),
  s.object({ id, ok: s.literal(false), error: commandFailure }).strict(),
]);

/**
 * One event as a client receives it: a unique `id`, its place `seq` in the
 * stream (1, 2, 3, … with no gaps, so a client sees what it missed), the
 * event's name and its plain-data payload.
 */
export const eventEnvelope = s
  .object({
    id,
    seq: s.number().int().min(1),
    event: s.string().min(1),
    payload: s.json().optional(),
  })
  .strict();

/**
 * Which part of a list to read: `count` items from position `start` of the
 * (filtered) view, or `count` items older or newer than the item with the id
 * `cursor`.
 */
export const listRange = s.discriminatedUnion("from", [
  s.object({ from: s.literal("index"), start: position, count }).strict(),
  s.object({ from: s.literal("older"), cursor: id, count }).strict(),
  s.object({ from: s.literal("newer"), cursor: id, count }).strict(),
]);

/** An item of a ranged list: any plain object with an `id`. */
export const listedItem = s.object({ id }).catchall(s.json());

/**
 * One read of a list: the items, where the first one sits in the whole view,
 * and how many the view holds. `older` and `newer` are the cursors for the
 * next read in each direction, left out at the list's end.
 */
export const listPage = s
  .object({
    items: s.array(listedItem),
    start: position,
    total: position,
    older: id.optional(),
    newer: id.optional(),
  })
  .strict();

/**
 * How a list changed, by id rather than as the whole list: items added at a
 * position, items whose content changed, ids removed, and the new total.
 */
export const listChange = s
  .object({
    list: s.string().min(1),
    total: position,
    added: s.array(s.object({ index: position, item: listedItem }).strict()),
    updated: s.array(listedItem),
    removed: s.array(id),
  })
  .strict();

/** A view's name: a feature id (`inbox`), with optional `/` segments of the same form (`runs/step`). */
export const viewPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*(\/[a-z][a-z0-9]*(-[a-z0-9]+)*)*$/;

/** A route parameter's name, such as `item` or `askedAt`. */
export const paramNamePattern = /^[a-z][a-zA-Z0-9]*$/;

/**
 * Where a window or tab is, as plain data: a view and its parameters. Values
 * are strings only, so a route always has the same text form (`formatRoute`)
 * and a deep link stays stable.
 */
export const route = s
  .object({
    view: s.string().regex(viewPattern),
    params: s.record(s.string().regex(paramNamePattern), s.string()),
  })
  .strict();

/** What `nav.changed` sends and the `nav.*` commands answer: the current route and where it can go. */
export const navigationView = s
  .object({ route, canGoBack: s.boolean(), canGoForward: s.boolean() })
  .strict();

/** A command as a message. */
export type CommandMessage = Infer<typeof commandMessage>;
/** Why a command failed, as plain data. */
export type CommandFailure = Infer<typeof commandFailure>;
/** The answer to a {@link CommandMessage}. */
export type CommandReply = Infer<typeof commandReply>;
/** One event as a client receives it. */
export type EventEnvelope = Infer<typeof eventEnvelope>;
/** Which part of a list to read. */
export type ListRange = Infer<typeof listRange>;
/** An item of a ranged list. */
export type ListedItem = Infer<typeof listedItem>;
/** What a typed list holds: anything with an `id`. Its content must be plain data. */
export interface Identified {
  readonly id: string;
}
/** How a list changed, by id. */
export type ListChange<Item extends Identified = ListedItem> = Omit<
  Infer<typeof listChange>,
  "added" | "updated"
> & { added: { index: number; item: Item }[]; updated: Item[] };
/** One read of a list. */
export type ListPage<Item extends Identified = ListedItem> = Omit<
  Infer<typeof listPage>,
  "items"
> & { items: Item[] };
/** Where a window or tab is: a view and its string parameters. */
export type Route = Infer<typeof route>;
/** The current route and whether back and forward can go anywhere. */
export type NavigationView = Infer<typeof navigationView>;
