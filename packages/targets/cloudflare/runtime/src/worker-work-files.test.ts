import type { HarnessTask, SandboxCommand, SandboxProcess, SandboxSession } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { WorkerInstructionFiles, workerClaudeCode } from "./worker-claude-code.ts";
import { workerInstructionsFolder } from "./worker-instructions.ts";
import { copyWorkFiles, readWorkFiles, workFolderIsEmpty } from "./worker-work-files.ts";

const folder = "files/agents/writer";

/** A snapshot of `files`, by path, that counts its reads; `broken` fails as a hash mismatch does. */
function snapshot(files: Record<string, string>, broken: readonly string[] = []) {
  const reads: string[] = [];
  return {
    reads,
    list: async () => Object.keys(files),
    read: async (path: string) => {
      reads.push(path);
      if (broken.includes(path))
        throw new Error(`The file ${path} doesn't match its manifest hash.`);
      return files[path] ?? null;
    },
  };
}

/** A session that records each script's path and input; `listed` is what a list of `/work` gives back. */
function recordingSession(
  listed = "",
): SandboxSession & { sent: { path: string; text: string }[] } {
  const sent: { path: string; text: string }[] = [];
  const stream = (text: string) =>
    new ReadableStream<Uint8Array>({
      start: (controller) => {
        if (text !== "") controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
  return {
    profile: {
      settingsFolder: "/halonic/home/.claude",
      tempFolder: "/halonic/temp",
      workingFolder: "/work",
    } as SandboxSession["profile"],
    sent,
    fence: { state: "fenced" },
    onBlocked: () => () => undefined,
    close: async () => undefined,
    async start(command: SandboxCommand): Promise<SandboxProcess> {
      const path = command.args[3] ?? command.program;
      const entry = { path, text: "" };
      sent.push(entry);
      const isList = command.args[1]?.includes("for entry in") ?? false;
      return {
        stdin: new WritableStream<Uint8Array>({
          write: (chunk) => {
            entry.text += new TextDecoder().decode(chunk);
          },
        }),
        stdout: stream(isList ? listed : ""),
        stderr: stream(""),
        exited: Promise.resolve({ code: 0, signal: null, reason: "exited" }),
        kill: async () => undefined,
      };
    },
  };
}

verifies("runtime.worker-work-files", () => {
  describe("the agent's working folder in /work", () => {
    it("reads the working folder's files, leaving out dot and credential files", async () => {
      const source = snapshot({
        [`${folder}/notes.md`]: "Call Acme on Monday.",
        [`${folder}/.env`]: "KEY=not-real",
        [`${folder}/keys/prod.pem`]: "not a real key",
        "hubs/acme/hub.yaml": "id: acme",
      });

      const files = await readWorkFiles(source, folder);

      expect(files).toEqual([{ name: "notes.md", text: "Call Acme on Monday." }]);
      expect(source.reads).toEqual([`${folder}/notes.md`]);
    });

    it("refuses a copy over the file cap before reading anything, naming no file", async () => {
      const many = Object.fromEntries(
        Array.from({ length: 2_001 }, (_, index) => [`${folder}/note-${index}.md`, "x"]),
      );
      const source = snapshot(many);

      const read = readWorkFiles(source, folder);

      await expect(read).rejects.toThrow(/2001 files \(at most 2000\)/);
      await expect(read).rejects.not.toThrow(/note-/);
      expect(source.reads).toEqual([]);
    });

    it("refuses a file over the size cap, naming no file", async () => {
      const source = snapshot({ [`${folder}/big-plan.md`]: "x".repeat(1_048_577) });

      await expect(readWorkFiles(source, folder)).rejects.toThrow(/1 files over 1048576 bytes/);
      await expect(readWorkFiles(source, folder)).rejects.not.toThrow(/big-plan/);
    });

    it("refuses a file that doesn't match the snapshot, naming no file", async () => {
      const path = `${folder}/plan.md`;
      const source = snapshot({ [path]: "text" }, [path]);

      const read = readWorkFiles(source, folder);

      await expect(read).rejects.toThrow(/doesn't match the deployed snapshot/);
      await expect(read).rejects.not.toThrow(/plan\.md/);
    });

    it("refuses a working folder in hubs/, which an old snapshot's agent file might name", async () => {
      await expect(readWorkFiles(snapshot({}), "hubs/acme")).rejects.toThrow(/can't be copied/);
    });

    it("logs the source's error for the deployer, and keeps it out of the run's error", async () => {
      const path = `${folder}/plan.md`;
      const logged: unknown[] = [];
      const spy = vi.spyOn(console, "error").mockImplementation((...args) => logged.push(...args));
      try {
        await expect(readWorkFiles(snapshot({ [path]: "text" }), folder)).resolves.toHaveLength(1);
        await expect(readWorkFiles(snapshot({ [path]: "text" }, [path]), folder)).rejects.toThrow(
          /^A file of the agent's working folder doesn't match/,
        );
      } finally {
        spy.mockRestore();
      }

      expect(String(logged.at(-1))).toMatch(/plan\.md doesn't match its manifest hash/);
    });

    it("writes each file into /work", async () => {
      const session = recordingSession();

      await copyWorkFiles(session, [
        { name: "notes.md", text: "Call Acme." },
        { name: "drafts/reply.md", text: "Hello" },
      ]);

      expect(session.sent).toEqual([
        { path: "/work/notes.md", text: "Call Acme." },
        { path: "/work/drafts/reply.md", text: "Hello" },
      ]);
    });

    it("tells whether /work holds anything yet", async () => {
      expect(await workFolderIsEmpty(recordingSession())).toBe(true);
      expect(await workFolderIsEmpty(recordingSession("reply.md\0"))).toBe(false);
    });

    it("writes the instruction files first and /work's files before Claude Code's own settings", async () => {
      const instructions = new WorkerInstructionFiles({
        open: async () => ({
          pin: { files: [], sha256: "" },
          folder: workerInstructionsFolder,
          files: [{ name: "AGENTS.md", text: "Be brief." }],
          release: async () => undefined,
        }),
      });
      const agent = { runId: "run_1", hubId: "acme", agentId: "writer" };
      await instructions.open({ ...agent, harness: "claude-code", file: {} } as never);
      const session = recordingSession();
      const task: HarnessTask = {
        ...agent,
        instructions: "",
        instructionsFolder: workerInstructionsFolder,
        prompt: "Reply to support",
      };
      const readWork = async (workingFolder: string) =>
        readWorkFiles(snapshot({ [`${workingFolder}/notes.md`]: "Call Acme." }), workingFolder);

      const run = workerClaudeCode(instructions, readWork).start(task, session, {
        url: "http://bridge.halonic.invalid",
        token: "acme-token-not-real",
      });
      await expect.poll(() => session.sent.length).toBeGreaterThan(3);
      await run.cancel();

      expect(session.sent.slice(0, 3).map((sent) => sent.path)).toEqual([
        "/halonic/temp/instructions/AGENTS.md",
        "/work",
        "/work/notes.md",
      ]);
      expect(session.sent[3]?.path).not.toMatch(/^\/work/);
    });

    it("doesn't read the snapshot again when /work already holds files", async () => {
      const instructions = new WorkerInstructionFiles({ open: async () => null });
      const agent = { runId: "run_1", hubId: "acme", agentId: "writer" };
      await instructions.open({ ...agent, harness: "claude-code", file: {} } as never);
      const session = recordingSession("reply.md\0");
      const task: HarnessTask = { ...agent, instructions: "", prompt: "Reply to support" };
      const read: string[] = [];
      const readWork = async (workingFolder: string) => {
        read.push(workingFolder);
        return [];
      };

      const run = workerClaudeCode(instructions, readWork).start(task, session, {
        url: "http://bridge.halonic.invalid",
        token: "acme-token-not-real",
      });
      await expect.poll(() => session.sent.length).toBeGreaterThan(1);
      await run.cancel();

      expect(read).toEqual([]);
      expect(session.sent.filter((sent) => sent.path.startsWith("/work/"))).toEqual([]);
    });

    it("writes nothing when the working folder can't be copied", async () => {
      const instructions = new WorkerInstructionFiles({ open: async () => null });
      const agent = { runId: "run_1", hubId: "acme", agentId: "writer" };
      await instructions.open({ ...agent, harness: "claude-code", file: {} } as never);
      const session = recordingSession();
      const task: HarnessTask = { ...agent, instructions: "", prompt: "Reply to support" };
      const failing = async () => {
        throw new Error("The agent's working folder is over the cloud copy's caps.");
      };

      const run = workerClaudeCode(instructions, failing).start(task, session, {
        url: "http://bridge.halonic.invalid",
        token: "acme-token-not-real",
      });
      await expect(run[Symbol.asyncIterator]().next()).rejects.toThrow(/over the cloud/);

      // Only the list of /work ran: nothing was written.
      expect(session.sent).toEqual([{ path: "/work", text: "" }]);
    });
  });
});
