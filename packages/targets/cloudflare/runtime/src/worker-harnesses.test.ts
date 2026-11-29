import {
  MemoryBlobStore,
  MemoryCoordination,
  MemoryRunStore,
  MemorySecrets,
  ScriptedLlmProvider,
} from "@halonicjs/adapter-memory";
import type { RunDefinitions } from "@halonicjs/engine";
import type { Agent, Workflow } from "@halonicjs/format";
import type {
  Clock,
  HarnessBridgeServer,
  HarnessTask,
  SandboxCommand,
  SandboxProcess,
  SandboxProfile,
  SandboxSession,
  ScheduledTimer,
  Scheduler,
} from "@halonicjs/ports";
import { fixedIds } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { RuntimeEnv } from "./env.ts";
import { workerBridgeServices } from "./worker-bridge-services.ts";
import { WorkerInstructionFiles, workerClaudeCode } from "./worker-claude-code.ts";
import { workerExecutor } from "./worker-executor.ts";
import {
  harnessesInRunObjectOnly,
  type RunContainerStub,
  runContainerSandbox,
  runObjectHarnesses,
  workerHarnesses,
} from "./worker-harnesses.ts";
import { workerInstructionsFolder } from "./worker-instructions.ts";

const clock: Clock = { now: () => new Date("2026-11-29T09:00:00.000Z") };

const replyWorkflow: Workflow = {
  version: 1,
  id: "reply",
  name: "Reply to a customer",
  initial: "draft",
  context: {},
  states: {
    draft: {
      type: "task",
      agent: "writer",
      input: "Reply to {{input.from}}",
      output: "reply",
      on: [{ to: "sent", event: "done" }],
    },
    sent: { type: "final", on: [] },
  },
  layout: {},
};

const writer: Agent = {
  version: 1,
  id: "writer",
  name: "Writer",
  params: {},
  instructions: "",
  skills: [],
  knowledge: [],
  connectors: [],
  runLogs: false,
  collections: [],
  subagents: [],
  methods: {},
  output: { type: "text" },
  maxSteps: 6,
  harness: "claude-code",
};

/** Keeps the timers a run object's alarm would deliver. */
class RunObjectTimers implements Scheduler {
  readonly timers: ScheduledTimer[] = [];

  async schedule(key: string, timerId: string, at: string): Promise<void> {
    this.timers.push({ key, timerId, at });
  }

  async cancel(key: string, timerId: string): Promise<void> {
    const index = this.timers.findIndex((t) => t.key === key && t.timerId === timerId);
    if (index >= 0) this.timers.splice(index, 1);
  }

  async pending(key: string): Promise<ScheduledTimer[]> {
    return this.timers.filter((timer) => timer.key === key);
  }
}

/** A run container object that records each call; `available` says whether it has a container. */
function containerObject(available: boolean): RunContainerStub & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    available: async () => available,
    begin: async () => {
      calls.push("begin");
    },
    exec: async () => {
      calls.push("exec");
      throw new Error("The test's container runs nothing.");
    },
    end: async () => {
      calls.push("end");
    },
  };
}

/** A bridge server no step may reach in these tests. */
const unusedBridgeServer: HarnessBridgeServer = {
  open: async () => {
    throw new Error("No bridge opens in this test.");
  },
};

const replyStart = { hubId: "acme", workflowId: "reply", input: { from: "support" } };

function ports() {
  return {
    clock,
    secrets: new MemorySecrets(),
    runStore: new MemoryRunStore(),
    blobs: new MemoryBlobStore(),
    scheduler: new RunObjectTimers(),
    coordination: new MemoryCoordination(clock),
  };
}

const definitions: RunDefinitions = { workflow: replyWorkflow, agents: { writer } };

/** A session in the run's container that records each command and the text sent to it. */
function recordingSession(): SandboxSession & { sent: { path: string; text: string }[] } {
  const sent: { path: string; text: string }[] = [];
  const profile = {
    settingsFolder: "/halonic/home/.claude",
    tempFolder: "/halonic/temp",
    workingFolder: "/work",
  } as SandboxProfile;
  const emptyStream = () => new ReadableStream<Uint8Array>({ start: (c) => c.close() });
  return {
    profile,
    sent,
    fence: { state: "fenced" },
    onBlocked: () => () => undefined,
    close: async () => undefined,
    async start(command: SandboxCommand): Promise<SandboxProcess> {
      const entry = { path: command.args[3] ?? command.program, text: "" };
      sent.push(entry);
      const decoder = new TextDecoder();
      return {
        stdin: new WritableStream<Uint8Array>({
          write: (chunk) => {
            entry.text += decoder.decode(chunk);
          },
        }),
        stdout: emptyStream(),
        stderr: emptyStream(),
        exited: Promise.resolve({ code: 0, signal: null, reason: "exited" }),
        kill: async () => undefined,
      };
    },
  };
}

verifies("runtime.worker-executor", () => {
  describe("harness steps on the Worker", () => {
    it("takes a harness step where run containers are bound, and leaves it to the run object's timer", async () => {
      const workerPorts = ports();
      const model = new ScriptedLlmProvider();
      const engine = workerExecutor(workerPorts, {
        definitionsOf: async () => definitions,
        resolveModel: async () => ({ provider: model, model: "scripted", local: true }),
        ids: fixedIds(),
        harnesses: harnessesInRunObjectOnly,
      });

      const started = await engine.executor.start(replyStart);

      expect(started.status).toBe("running");
      expect(workerPorts.scheduler.timers.map((timer) => timer.key)).toEqual([started.id]);
      expect(model.calls().started).toBe(0);
      await engine.close();
    });

    it("fails a step as sandbox-not-ready when its container isn't available, never starting one", async () => {
      const workerPorts = ports();
      const container = containerObject(false);
      const engine = workerExecutor(workerPorts, {
        definitionsOf: async () => definitions,
        resolveModel: async () => {
          throw new Error("A harness step calls no model here.");
        },
        ids: fixedIds(),
        harnesses: workerHarnesses({
          containerName: "run_1",
          container,
          bridgeServer: unusedBridgeServer,
          bridge: workerBridgeServices({
            workspace: { files: [] },
            secrets: new MemorySecrets(),
            deployment: "acme-cloud",
          }),
          readIndex: async () => ({}),
          reportError: () => undefined,
        }),
      });

      const started = await engine.executor.start({ ...replyStart, runId: "run_1" });
      const [timer] = workerPorts.scheduler.timers;
      if (timer !== undefined) await engine.executor.onTimer(timer);

      expect(await workerPorts.runStore.get("run_1")).toMatchObject({
        status: "failed",
        reason: "sandbox-not-ready",
      });
      expect(started.status).toBe("running");
      expect(container.calls).toEqual([]);
      await engine.close();
    });

    it("starts a scoped run object's container under the object's full name (HAL-21409)", async () => {
      const begun: string[] = [];
      // Each container object refuses any run id but its own name, as `RunContainerState` does.
      const runContainers = {
        idFromName: (name: string) => ({ name }),
        get: (id: { name: string }): RunContainerStub => ({
          ...containerObject(true),
          begin: async (setup) => {
            if (setup.runId !== id.name) {
              throw new Error(`This container belongs to another run than ${setup.runId}.`);
            }
            begun.push(setup.runId);
          },
        }),
      };
      const harnesses = await runObjectHarnesses({
        env: { RUN_CONTAINER: runContainers } as unknown as Pick<RuntimeEnv, "RUN_CONTAINER">,
        runContainers: true,
        objectName: "u/acme/run_1",
        bridgeServer: unusedBridgeServer,
        bridge: async () =>
          workerBridgeServices({
            workspace: { files: [] },
            secrets: new MemorySecrets(),
            deployment: "acme-cloud",
          }),
        readIndex: async () => ({}),
        reportError: () => undefined,
      });
      const profile = {
        env: {},
        timeLimitMs: 60_000,
        network: { bridge: null, allowedSites: [] },
      } as unknown as SandboxProfile;

      await harnesses?.sandboxes.sandbox.open(profile);

      expect(begun).toEqual(["u/acme/run_1"]);
    });

    it("checks the run's container object before a step starts", async () => {
      const without = runContainerSandbox("run_1", containerObject(false));
      const withContainer = runContainerSandbox("run_1", containerObject(true));

      expect(await without.check()).toMatchObject({ ok: false, reason: "not-offered" });
      expect(await withContainer.check()).toMatchObject({ ok: true });
      expect(withContainer.capabilities()).toMatchObject({ strength: "remote" });
    });

    it("refuses a harness step outside its run object, and opens no bridge there", async () => {
      const sandbox = harnessesInRunObjectOnly.sandboxes.sandbox;

      expect(await sandbox?.check()).toMatchObject({ ok: false, reason: "not-offered" });
      expect(sandbox?.capabilities()).toEqual({ files: "copied", strength: "remote" });
      await expect(sandbox?.open({} as SandboxProfile)).rejects.toThrow(/only from its run object/);
      await expect(
        harnessesInRunObjectOnly.bridges.open({} as never, {} as never, {} as never),
      ).rejects.toThrow(/only in its run object/);
    });

    it("writes the step's instruction files into its container before Claude Code's own settings", async () => {
      const files = [
        { name: "AGENTS.md", text: "Be brief." },
        { name: "skills/tone/SKILL.md", text: "---\nname: tone\n---\n\nBe kind.\n" },
      ];
      const instructions = new WorkerInstructionFiles({
        open: async () => ({
          pin: { files: [], sha256: "" },
          folder: workerInstructionsFolder,
          files,
          release: async () => undefined,
        }),
      });
      const agent = { runId: "run_1", hubId: "acme", agentId: "writer" };
      await instructions.open({ ...agent, harness: "claude-code", file: writer } as never);
      const session = recordingSession();
      const task: HarnessTask = {
        ...agent,
        instructions: "",
        instructionsFolder: workerInstructionsFolder,
        prompt: "Reply to support",
      };

      const run = workerClaudeCode(instructions).start(task, session, {
        url: "http://bridge.halonic.invalid",
        token: "acme-token-not-real",
      });
      await expect.poll(() => session.sent.length).toBeGreaterThan(files.length);
      await run.cancel();

      expect(session.sent.slice(0, 2)).toEqual([
        { path: "/halonic/temp/instructions/AGENTS.md", text: "Be brief." },
        { path: "/halonic/temp/instructions/skills/tone/SKILL.md", text: files[1]?.text },
      ]);
      expect(session.sent[2]?.path).not.toContain(workerInstructionsFolder);
    });
  });
});
