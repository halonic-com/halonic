import { readFile } from "node:fs/promises";
import { verifies, waitUntil } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it } from "vitest";
import { runCli } from "../../run-cli.ts";
import {
  type AcmeRuns,
  acmeRunsSetup,
  makeAcmeRuns,
  removeAcmeRuns,
  writeFiles,
} from "../../test/acme-runs.ts";
import { captureIo } from "../../test/capture-io.ts";
import { fakeSignals } from "../../test/fake-signals.ts";
import { openWorkspaceRuns } from "../../workspace-runs.ts";
import { serveCommandWith } from "./command.ts";

// The runbook's test routine must run under `serve`, not only read well: its
// workflow once had a step type `serve` couldn't run, so every run failed
// (HAL-19129). This test writes the runbook's files and runs the workflow.

const runbookUrl = new URL("../../../../../docs/guides/server-engine.md", import.meta.url);

/** The first start opens the engine and the listener from cold imports. */
const slowTest = { timeout: 60_000 };

/**
 * The files of the runbook's step 5, by their path in the workspace: each a
 * name line, then its code block.
 */
function workspaceFiles(runbook: string): Record<string, string> {
  const step = runbook.slice(
    runbook.indexOf("### 5. Write the test routine"),
    runbook.indexOf("### 6. Install the unit"),
  );
  return Object.fromEntries(
    [...step.matchAll(/^`([^`\n]+\.(?:yaml|js))`:\n\n```\w+\n([\s\S]*?)^```$/gmu)].map((match) => [
      match[1] ?? "",
      match[2] ?? "",
    ]),
  );
}

let acmeRuns: AcmeRuns;
let running: { signals: ReturnType<typeof fakeSignals>; serving: Promise<number> } | undefined;

beforeEach(async () => {
  acmeRuns = await makeAcmeRuns("loopback-runbook-routine");
});

afterEach(async () => {
  if (running !== undefined) {
    running.signals.send("SIGINT");
    await running.serving.catch(() => undefined);
    running = undefined;
  }
  await removeAcmeRuns(acmeRuns);
});

/** Starts `halonic serve` on the workspace and gives its address. */
async function startServe(): Promise<string> {
  const io = captureIo(acmeRuns.acme);
  const signals = fakeSignals();
  const command = serveCommandWith({ ...acmeRunsSetup(acmeRuns), studioFolder: null });
  const serving = runCli(["serve", "--port", "0"], io, [command], {
    stop: { signals, exitNow: () => undefined },
  });
  running = { signals, serving };
  await waitUntil("the server to print its address", () => io.stdout.length >= 1, slowTest);
  const found = /(http:\/\/localhost:\d+)/u.exec(io.stdout[0] ?? "");
  if (found?.[1] === undefined) throw new Error(`No address in ${JSON.stringify(io.stdout[0])}.`);
  return found[1];
}

async function statusOf(address: string, id: string): Promise<string> {
  return ((await (await fetch(`${address}/api/runs/${id}`)).json()) as { status: string }).status;
}

verifies("cli.commands.serve.loopback-runbook-routine", () => {
  it(
    "runs the test routine's workflow to completed under serve, with no model",
    slowTest,
    async () => {
      const files = workspaceFiles(await readFile(runbookUrl, "utf8"));
      expect(Object.keys(files)).toEqual([
        "workspace.yaml",
        "hubs/checks/hub.yaml",
        "hubs/checks/rules/count.rule.js",
        "hubs/checks/workflows/serve-check.workflow.yaml",
        "hubs/checks/workflows/routines/serve-check.routine.yaml",
      ]);
      await writeFiles(acmeRuns.acme, files);

      const address = await startServe();
      const started = await fetch(`${address}/api/runs`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hubId: "checks", workflowId: "serve-check", input: {} }),
      });
      expect(started.status).toBe(200);
      const id = ((await started.json()) as { id: string }).id;
      await waitUntil(
        "the run to end",
        async () => (await statusOf(address, id)) !== "running",
        slowTest,
      );

      expect(await statusOf(address, id)).toBe("completed");
      const events = await (await openWorkspaceRuns(acmeRuns.acme, acmeRuns.profile)).events(id);
      expect(events.length).toBeGreaterThan(0);
      expect(events.filter((event) => event.type.startsWith("llm."))).toEqual([]);
    },
  );
});
