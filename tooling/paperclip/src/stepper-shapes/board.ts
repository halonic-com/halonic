import { type FinishedRequest, type RepeatedShape, shapeTaskTitle } from "./shape.ts";

/**
 * Reads the finished stepper requests on our own board and opens a task per
 * repeated shape (architecture note on HAL-17491, 7.5). A finished request is
 * a task whose `stepper-result` document names the `stepper-request`
 * revision that ran; the shape comes from that exact revision, so a later
 * edit of the request can't change what was counted.
 */

/** A GET on the Paperclip API: the parsed JSON answer, or `undefined` for a 404. Any other failure throws. */
export type PaperclipGet = (path: string) => Promise<unknown>;

/** A POST on the Paperclip API with a JSON body: the parsed JSON answer. A failure throws. */
export type PaperclipPost = (path: string, body: unknown) => Promise<unknown>;

/** Outcomes where the board didn't run the request, so it doesn't count as a need. */
const notRun = new Set(["declined", "expired"]);

/** Search text that finds the tasks with a stepper result: its summary comment names the document. */
const resultSearch = "stepper-result";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listOf(answer: unknown): readonly unknown[] {
  if (Array.isArray(answer)) return answer;
  if (isRecord(answer) && Array.isArray(answer["items"])) return answer["items"];
  throw new Error("Paperclip's answer isn't a list of tasks");
}

function textField(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === "string" ? field : undefined;
}

/** The revision and outcome a `stepper-result` document names (`renderStepperResult` in paperclip-client). */
export function resultRun(markdown: string): { revision: string; outcome: string } | undefined {
  const revision = /^- Request: `stepper-request` revision `([^`]+)`/m.exec(markdown)?.[1];
  const outcome = /^- Outcome: \*\*([a-z-]+)\*\*/m.exec(markdown)?.[1];
  if (revision === undefined || outcome === undefined) return undefined;
  return { revision, outcome };
}

async function finishedRequestOf(
  get: PaperclipGet,
  task: string,
): Promise<FinishedRequest | undefined> {
  const result = textField(await get(`/api/issues/${task}/documents/stepper-result`), "body");
  const run = result === undefined ? undefined : resultRun(result);
  if (run === undefined || notRun.has(run.outcome)) return undefined;
  const revision = encodeURIComponent(run.revision);
  const pinned = await get(`/api/issues/${task}/documents/stepper-request/revisions/${revision}`);
  const body = textField(pinned, "body");
  if (body === undefined) return undefined;
  try {
    return { task, request: JSON.parse(body) };
  } catch {
    // A body that isn't JSON never ran in Studio, so it has no shape to count.
    return undefined;
  }
}

/** Every finished stepper request on the company's tasks, read from the revisions that ran. */
export async function readFinishedRequests(
  get: PaperclipGet,
  companyId: string,
): Promise<readonly FinishedRequest[]> {
  const search = encodeURIComponent(resultSearch);
  const tasks = listOf(await get(`/api/companies/${companyId}/issues?q=${search}&limit=500`));
  const finished: FinishedRequest[] = [];
  for (const task of tasks) {
    const identifier = textField(task, "identifier");
    if (identifier === undefined) continue;
    const request = await finishedRequestOf(get, identifier);
    if (request !== undefined) finished.push(request);
  }
  return finished;
}

/** Where the command files the tasks it opens: under a parent, in its project, for its holder. */
export interface TaskPlace {
  readonly companyId: string;
  readonly parentId: string;
  readonly projectId: string | null;
  readonly assigneeAgentId: string | null;
}

/** The place under parent task `parent` (such as HAL-17488): its id, project and holder. */
export async function readTaskPlace(
  get: PaperclipGet,
  companyId: string,
  parent: string,
): Promise<TaskPlace> {
  const task = await get(`/api/issues/${parent}`);
  const parentId = textField(task, "id");
  if (parentId === undefined) throw new Error(`Paperclip has no task ${parent}`);
  return {
    companyId,
    parentId,
    projectId: textField(task, "projectId") ?? null,
    assigneeAgentId: textField(task, "assigneeAgentId") ?? null,
  };
}

function taskDescription(shape: RepeatedShape): string {
  return [
    `The stepper shape \`${shape.shape}\` ran on ${shape.tasks.length} tasks: ${shape.tasks.join(", ")}.`,
    "",
    "Make it a reviewed library definition in `core/action-catalog`, so the next request is one",
    "click (architecture note on HAL-17491, 7.5): its requirement, its tests and checked",
    "instructions for any guided step.",
  ].join("\n");
}

/**
 * Opens one task per repeated shape that has none yet, under `place`'s
 * parent, and returns the titles it opened. A shape whose title already
 * names a task (open or closed) is left alone, so running it twice opens
 * nothing new.
 */
export async function openShapeTasks(
  get: PaperclipGet,
  post: PaperclipPost,
  place: TaskPlace,
  shapes: readonly RepeatedShape[],
): Promise<readonly string[]> {
  const opened: string[] = [];
  for (const shape of shapes) {
    const title = shapeTaskTitle(shape.shape);
    const search = encodeURIComponent(shape.shape);
    const found = listOf(
      await get(`/api/companies/${place.companyId}/issues?q=${search}&limit=50`),
    );
    if (found.some((task) => textField(task, "title") === title)) continue;
    await post(`/api/companies/${place.companyId}/issues`, {
      title,
      description: taskDescription(shape),
      parentId: place.parentId,
      projectId: place.projectId,
      assigneeAgentId: place.assigneeAgentId,
      status: "todo",
      priority: "medium",
    });
    opened.push(title);
  }
  return opened;
}
