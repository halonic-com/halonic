import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { runStepperShapes, type StepperShapesInput, stepperShapesUsage } from "./run.ts";
import { shapeTaskTitle } from "./shape.ts";

const fixture = new URL("./acme-finished-requests.fixture.json", import.meta.url).pathname;
const env = {
  PAPERCLIP_API_URL: "https://paperclip.acme.example/api",
  PAPERCLIP_API_KEY: "acme-test-key",
  PAPERCLIP_COMPANY_ID: "acme-company",
};
const shape = "step github.set-variable@1 → browser console.cloud.google.com";

function resultDocument(revision: string, outcome: string): { key: string; body: string } {
  const body = `# Stepper result\n\n- Request: \`stepper-request\` revision \`${revision}\`, "Acme"\n- Outcome: **${outcome}**\n`;
  return { key: "stepper-result", body };
}

function requestDocument(blocks: unknown[]): { key: string; body: string } {
  const request = { format: "halonic.stepper-request/1", title: "Acme", reason: "", blocks };
  return { key: "stepper-request", body: JSON.stringify(request) };
}

const variableThenPage = [
  { kind: "step", ref: "github.set-variable@1", parameters: { value: "eu-west" } },
  { kind: "browser", url: "https://console.cloud.google.com/run", instructions: ["Copy the id."] },
];

/** A fake Paperclip: answers by path, records each call, and says 404 for any other read. */
function fakePaperclip(answers: Record<string, unknown>) {
  const calls: { method: string; path: string; body: unknown; authorization: string | null }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("https://paperclip.acme.example", "");
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({
      method: init?.method ?? "GET",
      path,
      body,
      authorization: headers.get("Authorization"),
    });
    if (init?.method === "POST") return Response.json({ id: "new" }, { status: 201 });
    if (path in answers) return Response.json(answers[path]);
    // Paperclip answers a search that finds nothing with an empty list.
    if (path.includes("/issues?q=")) return Response.json([]);
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { calls, fetcher };
}

const search = "/api/companies/acme-company/issues?q=stepper-result&limit=500";
const boardAnswers: Record<string, unknown> = {
  [search]: [
    { identifier: "ACME-1" },
    { identifier: "ACME-2" },
    { identifier: "ACME-3" },
    { identifier: "ACME-4" },
    { identifier: "ACME-5" },
    { identifier: "ACME-6" },
    { identifier: "ACME-7" },
    { title: "no identifier" },
  ],
  "/api/issues/ACME-1/documents/stepper-result": resultDocument("rev-1", "succeeded"),
  "/api/issues/ACME-1/documents/stepper-request/revisions/rev-1": requestDocument(variableThenPage),
  "/api/issues/ACME-2/documents/stepper-result": resultDocument("rev-2", "failed"),
  "/api/issues/ACME-2/documents/stepper-request/revisions/rev-2": requestDocument(variableThenPage),
  "/api/issues/ACME-3/documents/stepper-result": resultDocument("rev-3", "declined"),
  "/api/issues/ACME-3/documents/stepper-request/revisions/rev-3": requestDocument(variableThenPage),
  "/api/issues/ACME-4/documents/stepper-result": resultDocument("rev-4", "succeeded"),
  "/api/issues/ACME-4/documents/stepper-request/revisions/rev-4": requestDocument(variableThenPage),
  "/api/issues/ACME-5/documents/stepper-result": resultDocument("rev-5", "succeeded"),
  "/api/issues/ACME-5/documents/stepper-request/revisions/rev-5": {
    key: "stepper-request",
    body: "{",
  },
  "/api/issues/ACME-6/documents/stepper-result": {
    key: "stepper-result",
    body: "# Something else",
  },
  "/api/issues/ACME-7/documents/stepper-result": resultDocument("rev-7", "expired"),
  "/api/issues/ACME-7/documents/stepper-request/revisions/rev-7": requestDocument(variableThenPage),
  "/api/issues/HAL-17488": {
    id: "parent-id",
    projectId: "acme-project",
    assigneeAgentId: "acme-agent",
  },
};

function input(
  args: string[],
  fetcher: typeof fetch,
  given: StepperShapesInput["env"] = env,
): StepperShapesInput {
  return { args, env: given, readFile: (path) => readFile(path, "utf8"), fetch: fetcher };
}

verifies("paperclip.stepper-shapes", () => {
  describe("runStepperShapes --from", () => {
    test("prints the shapes seen 3 or more times in the acme fixture", async () => {
      const { fetcher, calls } = fakePaperclip({});
      const output = await runStepperShapes(input(["--from", fixture], fetcher));
      expect(output).toEqual({
        exitCode: 0,
        text: `3× ${shape} (ACME-11, ACME-12, ACME-14)`,
      });
      expect(calls).toEqual([]);
    });

    test("a file that isn't a list fails", async () => {
      const output = await runStepperShapes({
        ...input(["--from", "acme.json"], fakePaperclip({}).fetcher),
        readFile: async () => "{}",
      });
      expect(output).toEqual({
        exitCode: 1,
        text: "stepper-shapes: acme.json isn't a list of finished requests",
      });
    });
  });

  describe("runStepperShapes on the board", () => {
    test("counts finished requests from the revision that ran, leaving out declined and expired ones", async () => {
      const { fetcher, calls } = fakePaperclip(boardAnswers);
      const output = await runStepperShapes(input([], fetcher));
      expect(output).toEqual({ exitCode: 0, text: `3× ${shape} (ACME-1, ACME-2, ACME-4)` });
      expect(calls.every((call) => call.authorization === "Bearer acme-test-key")).toBe(true);
      expect(calls.some((call) => call.method === "POST")).toBe(false);
    });

    test("--open-tasks opens a task per new shape under the parent, for its holder", async () => {
      const { fetcher, calls } = fakePaperclip(boardAnswers);
      const output = await runStepperShapes(input(["--open-tasks", "HAL-17488"], fetcher));
      const title = shapeTaskTitle(shape);
      expect(output.text).toBe(`3× ${shape} (ACME-1, ACME-2, ACME-4)\nOpened: ${title}`);
      const posted = calls.filter((call) => call.method === "POST");
      expect(posted).toEqual([
        expect.objectContaining({
          path: "/api/companies/acme-company/issues",
          body: expect.objectContaining({
            title,
            parentId: "parent-id",
            projectId: "acme-project",
            assigneeAgentId: "acme-agent",
            status: "todo",
          }),
        }),
      ]);
      expect(JSON.stringify(posted[0]?.body)).not.toMatch(/eu-west|Copy the id/);
    });

    test("--open-tasks opens nothing for a shape that already has its task", async () => {
      const existing = `/api/companies/acme-company/issues?q=${encodeURIComponent(shape)}&limit=50`;
      const { fetcher, calls } = fakePaperclip({
        ...boardAnswers,
        [existing]: { items: [{ title: shapeTaskTitle(shape) }] },
      });
      const output = await runStepperShapes(input(["--open-tasks", "HAL-17488"], fetcher));
      expect(output.text).toMatch(/\nOpened no new task\.$/);
      expect(calls.some((call) => call.method === "POST")).toBe(false);
    });

    test("a parent Paperclip doesn't have fails", async () => {
      const { fetcher } = fakePaperclip(boardAnswers);
      const output = await runStepperShapes(input(["--open-tasks", "HAL-9"], fetcher));
      expect(output).toEqual({ exitCode: 1, text: "stepper-shapes: Paperclip has no task HAL-9" });
    });

    test("a failing Paperclip answer fails with its status, never the key", async () => {
      const fetcher = (async () => new Response("down", { status: 503 })) as typeof fetch;
      const output = await runStepperShapes(input([], fetcher));
      expect(output.exitCode).toBe(1);
      expect(output.text).toContain("Paperclip answered 503 to GET /api/companies/");
      expect(output.text).not.toContain("acme-test-key");
    });

    test("an answer that isn't a list of tasks fails", async () => {
      const { fetcher } = fakePaperclip({ [search]: { nothing: true } });
      const output = await runStepperShapes(input([], fetcher));
      expect(output).toEqual({
        exitCode: 1,
        text: "stepper-shapes: Paperclip's answer isn't a list of tasks",
      });
    });

    test("without the board's settings it says what is missing", async () => {
      const output = await runStepperShapes(input([], fakePaperclip({}).fetcher, {}));
      expect(output.exitCode).toBe(2);
      expect(output.text).toContain("PAPERCLIP_API_KEY");
    });

    test("a key that isn't one line of printable characters fails before any call, never printed", async () => {
      const { fetcher, calls } = fakePaperclip(boardAnswers);
      const key = "acme-key\nmore";
      const output = await runStepperShapes(input([], fetcher, { ...env, PAPERCLIP_API_KEY: key }));
      expect(output).toEqual({
        exitCode: 2,
        text: "stepper-shapes: PAPERCLIP_API_KEY isn't one line of printable characters.",
      });
      expect(output.text).not.toContain("acme-key");
      expect(calls).toEqual([]);
    });
  });

  describe("runStepperShapes arguments", () => {
    test.each([[["--from"]], [["--open-tasks", "the parent"]], [["--what", "x"]]])(
      "%j prints the usage",
      async (args) => {
        const output = await runStepperShapes(input(args, fakePaperclip({}).fetcher));
        expect(output).toEqual({ exitCode: 2, text: `stepper-shapes: ${stepperShapesUsage}` });
      },
    );

    test("--open-tasks can't take --from", async () => {
      const args = ["--from", fixture, "--open-tasks", "HAL-17488"];
      const output = await runStepperShapes(input(args, fakePaperclip({}).fetcher));
      expect(output.exitCode).toBe(2);
    });
  });
});
