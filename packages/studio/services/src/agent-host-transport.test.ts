import { AgentHostError } from "@halonicjs/adapter-agent-host-client";
import { EngineNotAnswering } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { AgentHostNotAnswering } from "./agent-host-not-answering.ts";
import { TauriAgentHostTransport, tauriAgentHostTransport } from "./agent-host-transport.ts";
import { FakeShell } from "./fake-shell.test-helper.ts";

const health = "GET /v1/health";

verifies("services.agent-host-transport", () => {
  describe("TauriAgentHostTransport.securityUpdates", () => {
    it("reads the shell's answer, null for a host beside the shell, and refuses another shape", async () => {
      const answers: unknown[] = [
        { overdue: true, last: "2026-11-01T00:00:00Z", isDefaultDistro: true },
        { overdue: false, isDefaultDistro: "yes" },
        null,
        { overdue: 1 },
      ];
      const shell = new FakeShell().answer("agent_host_security_updates", () => answers.shift());
      const transport = new TauriAgentHostTransport(shell);

      await expect(transport.securityUpdates()).resolves.toEqual({
        overdue: true,
        last: "2026-11-01T00:00:00Z",
        isDefaultDistro: true,
      });
      await expect(transport.securityUpdates()).resolves.toEqual({
        overdue: false,
        last: null,
        isDefaultDistro: false,
      });
      await expect(transport.securityUpdates()).resolves.toBeNull();
      await expect(transport.securityUpdates()).rejects.toMatchObject({ kind: "answer_invalid" });
    });
  });

  describe("TauriAgentHostTransport.request", () => {
    it("calls agent_host_request with the route and body, and returns the host's answer", async () => {
      const shell = new FakeShell().answer("agent_host_request", () => ({
        status: 200,
        body: { ok: true },
      }));

      const answer = await new TauriAgentHostTransport(shell).request(health);

      expect(answer).toEqual({ status: 200, body: { ok: true } });
      expect(shell.callsOf("agent_host_request")).toEqual([{ route: health, body: undefined }]);
    });

    it("passes on the host's own refusal as an answer", async () => {
      const refusal = { status: 404, body: { error: { kind: "unknown_session" } } };
      const shell = new FakeShell().answer("agent_host_request", () => refusal);

      const answer = await new TauriAgentHostTransport(shell).request(
        "POST /v1/sandbox/sessions/close",
        { session: "s1" },
      );

      expect(answer).toEqual(refusal);
    });

    it("turns the shell's refusal into an AgentHostError with status 0 and its kind", async () => {
      const shell = new FakeShell().answer("agent_host_request", () => {
        throw { kind: "unknown_route", message: "not a route of the agent host" };
      });

      const failure = new TauriAgentHostTransport(shell).request(health);

      await expect(failure).rejects.toBeInstanceOf(AgentHostError);
      await expect(failure).rejects.toMatchObject({
        status: 0,
        kind: "unknown_route",
        message: expect.stringContaining("not a route of the agent host"),
      });
    });

    it("keeps the sandbox reason the shell gives for a host it can't start", async () => {
      const shell = new FakeShell().answer("agent_host_request", () => {
        throw { kind: "host_unavailable", reason: "distro-missing", message: "no distro" };
      });

      await expect(new TauriAgentHostTransport(shell).request(health)).rejects.toMatchObject({
        code: "host_unavailable",
        reason: "distro-missing",
      });
    });

    it.each([
      ["a kind without a message", { kind: "io" }, "io", /: io\./],
      ["an Error", new Error("IPC gone"), "shell_failed", /IPC gone/],
      ["a string", "command not allowed", "shell_failed", /command not allowed/],
    ])("turns %s from the shell into an AgentHostError", async (_, thrown, kind, message) => {
      const shell = new FakeShell().answer("agent_host_request", () => {
        throw thrown;
      });

      await expect(new TauriAgentHostTransport(shell).request(health)).rejects.toMatchObject({
        status: 0,
        kind,
        message: expect.stringMatching(message),
      });
    });

    it("turns a command the shell doesn't allow on this page into an AgentHostError", async () => {
      await expect(
        new TauriAgentHostTransport(new FakeShell()).request(health),
      ).rejects.toMatchObject({
        kind: "shell_failed",
        message: expect.stringContaining("not allowed"),
      });
    });

    it.each([
      ["null", null],
      ["without a status", { body: {} }],
      ["without a body", { status: 200 }],
    ])("refuses an answer from the shell that is %s", async (_, answer) => {
      const shell = new FakeShell().answer("agent_host_request", () => answer);

      await expect(new TauriAgentHostTransport(shell).request(health)).rejects.toMatchObject({
        kind: "answer_invalid",
      });
    });

    it("stops waiting when the signal aborts, with its reason", async () => {
      const shell = new FakeShell().answer("agent_host_request", () => new Promise(() => {}));
      const caller = new AbortController();

      const call = new TauriAgentHostTransport(shell).request(health, undefined, {
        signal: caller.signal,
      });
      caller.abort(new Error("gave up"));

      await expect(call).rejects.toThrow("gave up");
    });

    it("doesn't call the shell for a signal that has already aborted", async () => {
      const shell = new FakeShell();

      const call = new TauriAgentHostTransport(shell).request(health, undefined, {
        signal: AbortSignal.abort(new Error("too late")),
      });

      await expect(call).rejects.toThrow("too late");
      expect(shell.calls).toEqual([]);
    });

    it("waits for the answer under a signal that doesn't abort", async () => {
      const shell = new FakeShell().answer("agent_host_request", () => ({ status: 200, body: 1 }));

      const answer = await new TauriAgentHostTransport(shell).request(health, undefined, {
        signal: new AbortController().signal,
      });

      expect(answer).toEqual({ status: 200, body: 1 });
    });
  });

  describe("tauriAgentHostTransport", () => {
    it("finds no transport on a page outside the shell", () => {
      expect(tauriAgentHostTransport({})).toBeUndefined();
    });

    it("finds the shell's transport on a page in the shell", () => {
      expect(tauriAgentHostTransport({ __TAURI_INTERNALS__: new FakeShell() })).toBeInstanceOf(
        TauriAgentHostTransport,
      );
    });
  });
});

verifies("services.agent-host-not-answering", () => {
  const notRunning = { kind: "host_unavailable", message: "the agent host didn't start" };

  it("rejects a call to a host that isn't running as the engine not answering", async () => {
    const shell = new FakeShell().answer("agent_host_request", () => {
      throw notRunning;
    });

    const refused = await new TauriAgentHostTransport(shell)
      .request(health)
      .catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(EngineNotAnswering);
    expect(refused).toBeInstanceOf(AgentHostNotAnswering);
    expect(refused).toMatchObject({
      kind: "unavailable",
      status: 0,
      code: "host_unavailable",
      reason: undefined,
    });
    // The shell's words stay in the log, never in the message a screen may show.
    expect((refused as Error).message).not.toContain("agent host");
    expect((refused as AgentHostNotAnswering).cause).toBeInstanceOf(AgentHostError);
    expect((refused as AgentHostNotAnswering).cause.message).toContain("didn't start");
  });

  it("rejects a stream the shell can't open for that reason the same way", async () => {
    const shell = new FakeShell().answer("agent_host_stream", () => {
      throw notRunning;
    });

    const refused = new TauriAgentHostTransport(shell).stream(
      "POST /v1/bridge/open",
      {},
      { signal: new AbortController().signal },
    );

    await expect(refused).rejects.toBeInstanceOf(EngineNotAnswering);
  });
});

verifies("services.shell-sandbox-choice-save", () => {
  const save = "agent_host_sandbox_choice_save";

  it("sends the backend, or null to remove the choice, and returns the host's answer", async () => {
    const answer = { status: 200, body: { active: "srt" } };
    const shell = new FakeShell().answer(save, () => answer);
    const transport = new TauriAgentHostTransport(shell);

    await expect(transport.saveSandboxChoice("srt")).resolves.toEqual(answer);
    await expect(transport.saveSandboxChoice(null)).resolves.toEqual(answer);
    expect(shell.callsOf(save)).toEqual([{ backend: "srt" }, { backend: null }]);
  });

  it("rejects with the shell's kind when it refuses the backend", async () => {
    const shell = new FakeShell().answer(save, () => {
      throw { kind: "invalid_choice", message: "not a sandbox backend" };
    });

    await expect(new TauriAgentHostTransport(shell).saveSandboxChoice("odd")).rejects.toMatchObject(
      { status: 0, kind: "invalid_choice" },
    );
  });

  it("refuses an answer that isn't the host's answer", async () => {
    const shell = new FakeShell().answer(save, () => ({ saved: true }));

    await expect(new TauriAgentHostTransport(shell).saveSandboxChoice("srt")).rejects.toMatchObject(
      { kind: "answer_invalid" },
    );
  });
});

verifies("services.shell-sandbox-choice-native", () => {
  const native = "agent_host_sandbox_choice_native";

  it("returns the messaging host's answer, or null where the shell runs none", async () => {
    const answers: unknown[] = [{ status: 200, body: { active: null } }, null, { choice: {} }];
    const shell = new FakeShell().answer(native, () => answers.shift());
    const transport = new TauriAgentHostTransport(shell);

    await expect(transport.nativeSandboxChoice()).resolves.toEqual({
      status: 200,
      body: { active: null },
    });
    await expect(transport.nativeSandboxChoice()).resolves.toBeNull();
    await expect(transport.nativeSandboxChoice()).rejects.toMatchObject({
      kind: "answer_invalid",
    });
    expect(shell.callsOf(native)).toEqual([{}, {}, {}]);
  });
});

verifies("services.shell-runtime-update", () => {
  const read = "agent_host_runtime_update";
  const retry = "agent_host_runtime_update_retry";

  it("reads whether the runtime's update waits, null when there is nothing to update", async () => {
    const answers: unknown[] = [{ waiting: true, hostStopped: false }, null, { waiting: "yes" }];
    const shell = new FakeShell().answer(read, () => answers.shift());
    const transport = new TauriAgentHostTransport(shell);

    await expect(transport.runtimeUpdate()).resolves.toEqual({
      waiting: true,
      hostStopped: false,
    });
    await expect(transport.runtimeUpdate()).resolves.toBeNull();
    await expect(transport.runtimeUpdate()).rejects.toMatchObject({ kind: "answer_invalid" });
    expect(shell.callsOf(read)).toEqual([{}, {}, {}]);
  });

  it("runs Retry through the shell and answers how it ended", async () => {
    const answers: unknown[] = [{ waiting: false, hostStopped: false }, { hostStopped: true }];
    const shell = new FakeShell().answer(retry, () => answers.shift());
    const transport = new TauriAgentHostTransport(shell);

    await expect(transport.retryRuntimeUpdate()).resolves.toEqual({
      waiting: false,
      hostStopped: false,
    });
    await expect(transport.retryRuntimeUpdate()).rejects.toMatchObject({
      kind: "answer_invalid",
    });
    expect(shell.callsOf(retry)).toEqual([{}, {}]);
  });
});

verifies("services.paperclip-restore", () => {
  const restore = "agent_host_paperclip_restore";

  it("asks the shell to restore the workspace's keys and answers how many went back", async () => {
    const shell = new FakeShell().answer(restore, () => 2);

    await expect(
      new TauriAgentHostTransport(shell).restorePaperclipKeys("/work/acme"),
    ).resolves.toBe(2);
    expect(shell.callsOf(restore)).toEqual([{ workspace: "/work/acme" }]);
  });

  it("rejects as the host not answering while the host can't list the workspace", async () => {
    const shell = new FakeShell().answer(restore, () => {
      throw { kind: "host_unavailable", message: "the agent host couldn't list" };
    });

    await expect(
      new TauriAgentHostTransport(shell).restorePaperclipKeys("/work/acme"),
    ).rejects.toMatchObject({ status: 0, kind: "unavailable" });
  });

  it("refuses an answer that isn't a count", async () => {
    for (const odd of [-1, 1.5, "2", null, { restored: 2 }]) {
      const shell = new FakeShell().answer(restore, () => odd);

      await expect(
        new TauriAgentHostTransport(shell).restorePaperclipKeys("/work/acme"),
      ).rejects.toMatchObject({ kind: "answer_invalid" });
    }
  });
});

verifies("services.service-sign-in", () => {
  const kept = "agent_host_paperclip_key_kept";

  it("asks the shell whether it keeps a connection's key, and answers yes or no", async () => {
    for (const answer of [true, false]) {
      const shell = new FakeShell().answer(kept, () => answer);

      await expect(
        new TauriAgentHostTransport(shell).paperclipKeyKept("/work/acme", "acme"),
      ).resolves.toBe(answer);
      expect(shell.callsOf(kept)).toEqual([{ workspace: "/work/acme", connection: "acme" }]);
    }
  });

  it("rejects the shell's refusal, and an answer that isn't yes or no", async () => {
    const refusing = new FakeShell().answer(kept, () => {
      throw { kind: "keychain", message: "the keychain is locked" };
    });
    await expect(
      new TauriAgentHostTransport(refusing).paperclipKeyKept("/work/acme", "acme"),
    ).rejects.toMatchObject({ status: 0, kind: "keychain" });
    for (const odd of ["true", 1, null, { kept: true }]) {
      const shell = new FakeShell().answer(kept, () => odd);

      await expect(
        new TauriAgentHostTransport(shell).paperclipKeyKept("/work/acme", "acme"),
      ).rejects.toMatchObject({ kind: "answer_invalid" });
    }
  });
});
