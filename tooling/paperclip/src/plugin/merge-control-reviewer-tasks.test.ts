import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import {
  headOf,
  pull,
  said,
  snapshot,
  testSettings,
} from "../merge-control/merge-control.test-helper.ts";
import type { ReviewerTasks } from "../merge-control/reviewer-asks.ts";
import type { GatePull, MergeSnapshot } from "../merge-control/snapshot.ts";
import {
  type ReviewerTaskSettings,
  type ReviewerTasksApi,
  reviewerTasksPass,
} from "./merge-control-reviewer-tasks.ts";
import { sentLog } from "./merge-control-sent.ts";

const live: ReviewerTaskSettings = { dryRun: false, noraShadow: true };

const liam = (number: number) => said(`Liam: approved on head \`${headOf(number).slice(0, 7)}\``);
const nora = (number: number) => said(`Nora: approved on head \`${headOf(number).slice(0, 7)}\``);
const signOff = (number: number) =>
  said(`Julian: security sign-off on head \`${headOf(number).slice(0, 12)}\``, 20);

/** #6833's shape: a trust path, Liam's approval, green, no sign-off. */
function securityPull(changes: Partial<GatePull> = {}): GatePull {
  const files = ["packages/core/app/src/trusted-runner-start.ts"];
  return pull(6833, { files, filesTotal: 1, texts: [liam(6833)], ...changes });
}

/** #6678's shape: a routine file, only Nora's approval. */
function noraPull(changes: Partial<GatePull> = {}): GatePull {
  const view = "packages/studio/features/inbox/src/view.tsx";
  return pull(6678, { files: [view], fileNet: { [view]: 30 }, texts: [nora(6678)], ...changes });
}

function fakeHost() {
  let made = 0;
  const statuses = new Map<string, string>();
  const origins: { id: string; originId: string }[] = [];
  const create = vi.fn(async (input: { assigneeAgentId?: string; originId?: string }) => {
    const id = `task-${++made}`;
    origins.push({ id, originId: input.originId ?? "" });
    return { id, ...input };
  });
  // Every status, as the SDK's host lists them.
  const list = vi.fn(async (input: { originId?: string }) =>
    origins
      .filter((origin) => origin.originId === input.originId)
      .map(({ id }) => ({ id, status: statuses.get(id) ?? "todo" })),
  );
  const update = vi.fn(async (id: string, patch: { status?: string }) => {
    if (patch.status !== undefined) {
      statuses.set(id, patch.status);
    }
    return {};
  });
  const comments: { task: string; body: string }[] = [];
  const createComment = vi.fn(async (task: string, body: string, _companyId: string) => {
    comments.push({ task, body });
    return {};
  });
  const listComments = vi.fn(async (task: string) =>
    comments.filter((comment) => comment.task === task),
  );
  const requestWakeup = vi.fn(async (_task: string, _companyId: string, _options: object) => ({}));
  // A made task by its id, with the status the fake keeps; anything else is the author's task.
  const get = vi.fn(async (id: string) =>
    id.startsWith("task-")
      ? { id, status: statuses.get(id) ?? "todo", activeRun: null }
      : { id: `id-${id}`, projectId: "project-1" },
  );
  const agents = [
    { urlKey: "julian", id: "agent-julian" },
    { urlKey: "liam", id: "agent-liam" },
  ];
  const ctx = {
    issues: { create, list, update, createComment, listComments, requestWakeup, get },
    agents: { list: async () => agents },
    logger: { info: () => undefined, error: () => undefined },
  } as unknown as ReviewerTasksApi;
  return { ctx, create, update, createComment, requestWakeup, statuses };
}

/** The plugin state the sent keys are kept in; each pass gets a fresh one, as after a reinstall. */
function freshState() {
  const rows = new Map<string, unknown>();
  return {
    get: async (key: { stateKey: string }) => rows.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      rows.set(key.stateKey, value);
    },
  };
}

async function passOf(
  ctx: ReviewerTasksApi,
  read: MergeSnapshot,
  before: ReviewerTasks = {},
  settings: ReviewerTaskSettings = live,
  state = freshState(),
): Promise<ReviewerTasks> {
  return await reviewerTasksPass(ctx, {
    companyId: "c",
    repo: "halonic-com/halonic",
    snapshot: read,
    rules: testSettings,
    settings,
    before,
    sent: await sentLog(ctx, state, "c", new Date()),
  });
}

/** #6833 on a newer head, with Liam's approval on it. */
const securityOnNewHead = () =>
  securityPull({
    head: headOf(6833, 1),
    texts: [said(`Liam: approved on head \`${headOf(6833, 1).slice(0, 7)}\``)],
  });

/** Each wake's task and idempotency key, in order. */
const wakesOf = (host: ReturnType<typeof fakeHost>) =>
  host.requestWakeup.mock.calls.map(([task, , options]) => ({
    task,
    key: (options as { idempotencyKey?: string }).idempotencyKey,
  }));

verifies("paperclip.merge-control-reviewer-tasks", () => {
  test("a gate waiting for Julian's security sign-off gives Julian exactly one task", async () => {
    const host = fakeHost();
    const read = snapshot({ pulls: [securityPull()] });
    const tasks = await passOf(host.ctx, read);
    await passOf(host.ctx, read, tasks);
    expect(host.create).toHaveBeenCalledTimes(1);
    expect(host.create.mock.calls[0]?.[0]).toMatchObject({
      assigneeAgentId: "agent-julian",
      parentId: "id-HAL-6833",
      projectId: "project-1",
      status: "todo",
      priority: "high",
      title: "Review #6833: Julian's security sign-off",
    });
    expect(host.requestWakeup).toHaveBeenCalledTimes(1);
  });

  test("Nora's approval while she is in shadow gives Liam exactly one task", async () => {
    const host = fakeHost();
    const read = snapshot({ pulls: [noraPull()] });
    const tasks = await passOf(host.ctx, read);
    await passOf(host.ctx, read, tasks);
    expect(host.create).toHaveBeenCalledTimes(1);
    expect(host.create.mock.calls[0]?.[0]).toMatchObject({ assigneeAgentId: "agent-liam" });
    expect(await passOf(fakeHost().ctx, read, {}, { ...live, noraShadow: false })).toEqual({});
  });

  test("Nora's approval outside her scope gives Liam a task, also with the shadow off", async () => {
    const host = fakeHost();
    const outside = noraPull({ files: ["turbo.json"], fileNet: {} });
    const tasks = await passOf(
      host.ctx,
      snapshot({ pulls: [outside] }),
      {},
      {
        ...live,
        noraShadow: false,
      },
    );
    expect(Object.keys(tasks)).toEqual(["6678:liam"]);
    expect(host.create.mock.calls[0]?.[0]).toMatchObject({ assigneeAgentId: "agent-liam" });
  });

  test("nothing is made while something else holds the pull request", async () => {
    const host = fakeHost();
    const conflicting = { mergeable: "CONFLICTING" as const };
    const read = snapshot({ pulls: [securityPull(conflicting), noraPull(conflicting)] });
    await passOf(host.ctx, read);
    expect(host.create).not.toHaveBeenCalled();
  });

  test("the task closes when the sign-off lands or the pull request merges", async () => {
    const host = fakeHost();
    const tasks = await passOf(host.ctx, snapshot({ pulls: [securityPull()] }));
    const signed = securityPull({ texts: [liam(6833), signOff(6833)] });
    expect(await passOf(host.ctx, snapshot({ pulls: [signed] }), tasks)).toEqual({});
    expect(host.update).toHaveBeenCalledWith("task-1", { status: "done" }, "c");

    const other = fakeHost();
    const open = await passOf(other.ctx, snapshot({ pulls: [noraPull()] }));
    expect(await passOf(other.ctx, snapshot({ pulls: [] }), open)).toEqual({});
    expect(other.update).toHaveBeenCalledWith("task-1", { status: "done" }, "c");
  });

  test("a new head wakes the same task, or a new one once the reviewer closed it", async () => {
    const host = fakeHost();
    const tasks = await passOf(host.ctx, snapshot({ pulls: [securityPull()] }));
    const onHead = (head: string) =>
      securityPull({ head, texts: [said(`Liam: approved on head \`${head.slice(0, 7)}\``)] });
    const kept = await passOf(host.ctx, snapshot({ pulls: [onHead(headOf(6833, 1))] }), tasks);
    expect(host.create).toHaveBeenCalledTimes(1);
    expect(host.createComment.mock.calls[0]?.[0]).toBe("task-1");
    expect(host.requestWakeup).toHaveBeenCalledTimes(2);

    host.statuses.set("task-1", "done");
    const again = snapshot({ pulls: [onHead(headOf(6833, 2))] });
    expect(await passOf(host.ctx, again, kept)).toMatchObject({
      "6833:julian": { task: "task-2" },
    });
  });

  test("the dry run writes nothing", async () => {
    const host = fakeHost();
    const dry = { ...live, dryRun: true };
    await passOf(host.ctx, snapshot({ pulls: [securityPull(), noraPull()] }), {}, dry);
    expect(host.create).not.toHaveBeenCalled();
    expect(host.requestWakeup).not.toHaveBeenCalled();
  });
});

verifies("paperclip.merge-control-restart", () => {
  test("a pass whose state save was lost makes no second task and sends no second wake", async () => {
    const host = fakeHost();
    const read = snapshot({ pulls: [securityPull()] });
    // The first pass made the task, then its state save was lost: the next starts from nothing.
    const tasks = await passOf(host.ctx, read);
    expect(await passOf(host.ctx, read)).toEqual(tasks);
    expect(host.create).toHaveBeenCalledTimes(1);

    const woken = snapshot({ pulls: [securityOnNewHead()] });
    await passOf(host.ctx, woken, tasks);
    // Thrown before its save: the next pass has the old state again, and finds the comment's key.
    await passOf(host.ctx, woken, tasks);
    expect(host.createComment).toHaveBeenCalledTimes(1);
    expect(host.createComment.mock.calls[0]?.[1]).toContain(
      `<!-- merge-control: review-julian-new-head:6833:${headOf(6833, 1)} -->`,
    );
    expect(host.create).toHaveBeenCalledTimes(1);
  });

  test("the wake asked for again carries the first attempt's idempotency key", async () => {
    const host = fakeHost();
    const read = snapshot({ pulls: [securityPull()] });
    const tasks = await passOf(host.ctx, read);
    await passOf(host.ctx, read);
    const woken = snapshot({ pulls: [securityOnNewHead()] });
    await passOf(host.ctx, woken, tasks);
    await passOf(host.ctx, woken, tasks);
    const [made, madeAgain, newHead, newHeadAgain] = wakesOf(host);
    expect(wakesOf(host)).toHaveLength(4);
    expect(made).toEqual({
      task: "task-1",
      key: `merge-control reviewer 6833:julian@${headOf(6833)}`,
    });
    expect(madeAgain).toEqual(made);
    expect(newHead?.task).toBe("task-1");
    expect(newHead?.key).toContain(`6833:julian@${headOf(6833, 1)}`);
    expect(newHeadAgain).toEqual(newHead);
  });

  test("an ask that comes back on the same head after its task was closed gets a new open task", async () => {
    const host = fakeHost();
    const read = snapshot({ pulls: [noraPull()] });
    const tasks = await passOf(host.ctx, read);
    // Nora's approval withdrawn: the close step closes task-1; given again on the same head.
    const closed = await passOf(host.ctx, snapshot({ pulls: [noraPull({ texts: [] })] }), tasks);
    expect(host.statuses.get("task-1")).toBe("done");
    expect(await passOf(host.ctx, read, closed)).toMatchObject({ "6678:liam": { task: "task-2" } });
    expect(wakesOf(host).at(-1)?.task).toBe("task-2");
  });

  test("the key is in the plugin state after a send and after a failed one", async () => {
    const host = fakeHost();
    const state = freshState();
    const tasks = await passOf(host.ctx, snapshot({ pulls: [securityPull()] }), {}, live, state);
    host.createComment.mockRejectedValueOnce(new Error("Paperclip unavailable"));
    await passOf(host.ctx, snapshot({ pulls: [securityOnNewHead()] }), tasks, live, state);
    const sent = await state.get({ stateKey: "sent" });
    expect(Object.keys(sent as object)).toEqual([
      `review-julian:6833:${headOf(6833)}`,
      `review-julian-new-head:6833:${headOf(6833, 1)}`,
    ]);
  });

  test("a wake whose comment failed to post is sent on the next pass", async () => {
    const host = fakeHost();
    const tasks = await passOf(host.ctx, snapshot({ pulls: [securityPull()] }));
    const newHead = securityOnNewHead();
    host.createComment.mockRejectedValueOnce(new Error("Paperclip unavailable"));
    await passOf(host.ctx, snapshot({ pulls: [newHead] }), tasks);
    await passOf(host.ctx, snapshot({ pulls: [newHead] }), tasks);
    expect(host.createComment).toHaveBeenCalledTimes(2);
    expect(host.requestWakeup).toHaveBeenCalledTimes(2);
  });
});
