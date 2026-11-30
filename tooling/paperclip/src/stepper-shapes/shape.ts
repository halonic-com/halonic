/**
 * The learning loop of the action steppers (architecture note on HAL-17491,
 * 7.5): each finished stepper request is counted by its shape, the list of
 * its blocks by kind and reviewed type, with only the host of a `browser`
 * block's address. Parameter values, instructions, titles and reasons never
 * reach a shape, so a shape can go into a task title on the board.
 */

/** A shape seen this many times gets a task to become a library definition. */
export const repeatThreshold = 3;

/** One finished stepper request on a Paperclip task. */
export interface FinishedRequest {
  /** The task that holds the `stepper-request` document, such as HAL-42. */
  readonly task: string;
  /** The pinned `stepper-request` revision's JSON body, as it ran. */
  readonly request: unknown;
}

/** A shape seen on at least `repeatThreshold` tasks. */
export interface RepeatedShape {
  readonly shape: string;
  /** The tasks it was seen on, in the order they were read. */
  readonly tasks: readonly string[];
}

const referencePattern = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+@[1-9][0-9]{0,3}$/;
const hostPattern = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function referenceOf(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const reference = value["ref"];
  return typeof reference === "string" && referencePattern.test(reference) ? reference : undefined;
}

function hostOf(url: unknown): string | undefined {
  if (typeof url !== "string" || !URL.canParse(url)) return undefined;
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") return undefined;
  // A parsed hostname can still hold backticks, quotes or brackets; a shape
  // goes into a task's title and description, so take plain DNS names only.
  return hostPattern.test(parsed.hostname) ? parsed.hostname : undefined;
}

function browserShape(block: Record<string, unknown>): string | undefined {
  const host = hostOf(block["url"]);
  if (host === undefined) return undefined;
  if (block["check"] === undefined) return `browser ${host}`;
  const check = referenceOf(block["check"]);
  return check === undefined ? undefined : `browser ${host} (check ${check})`;
}

function blockShape(block: unknown): string | undefined {
  if (!isRecord(block)) return undefined;
  const kind = block["kind"];
  if (kind === "use" || kind === "step") {
    const reference = referenceOf(block);
    return reference === undefined ? undefined : `${kind} ${reference}`;
  }
  if (kind === "browser") return browserShape(block);
  if (kind === "server-session") return "server-session";
  return undefined;
}

/**
 * The shape of one stepper request, such as
 * `step github.set-variable@1 → browser console.cloud.google.com`, or
 * `undefined` when the document isn't a request in the format
 * `halonic.stepper-request/1` that names only kinds and types we know.
 */
export function stepperShape(request: unknown): string | undefined {
  if (!isRecord(request) || request["format"] !== "halonic.stepper-request/1") return undefined;
  const blocks = request["blocks"];
  if (!Array.isArray(blocks) || blocks.length === 0) return undefined;
  const shapes = blocks.map(blockShape);
  if (shapes.some((shape) => shape === undefined)) return undefined;
  return shapes.join(" → ");
}

/**
 * The shapes seen on `repeatThreshold` or more different tasks, most often
 * first and then by shape. A task counts once per shape, however often its
 * request ran; a request without a readable shape is left out.
 */
export function repeatedShapes(requests: readonly FinishedRequest[]): readonly RepeatedShape[] {
  const tasksByShape = new Map<string, string[]>();
  for (const { task, request } of requests) {
    const shape = stepperShape(request);
    if (shape === undefined) continue;
    const tasks = tasksByShape.get(shape) ?? [];
    if (!tasks.includes(task)) tasks.push(task);
    tasksByShape.set(shape, tasks);
  }
  return [...tasksByShape]
    .filter(([, tasks]) => tasks.length >= repeatThreshold)
    .map(([shape, tasks]) => ({ shape, tasks }))
    .sort((a, b) => b.tasks.length - a.tasks.length || a.shape.localeCompare(b.shape));
}

/** The title of the task that turns `shape` into a reviewed library definition. */
export function shapeTaskTitle(shape: string): string {
  return `[approvals] Library action for a repeated stepper: ${shape}`;
}

/** The report the command prints: one line per repeated shape, or that there is none. */
export function shapesReport(shapes: readonly RepeatedShape[]): string {
  if (shapes.length === 0) {
    return `No stepper shape was seen ${repeatThreshold} or more times.`;
  }
  return shapes
    .map(({ shape, tasks }) => `${tasks.length}× ${shape} (${tasks.join(", ")})`)
    .join("\n");
}
