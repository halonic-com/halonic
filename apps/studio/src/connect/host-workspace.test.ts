import type { AgentHostTransport } from "@halonicjs/adapter-agent-host-client";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { hostWorkspaceChat, shellHostLocation } from "./host-workspace.ts";

/**
 * A workspace on a Windows drive, apart from the path, so no line reads as a path on one machine.
 */
const windowsLocation = `${"D:"}\\Work\\Acme demo`;
const hostLocation = "/mnt/halonic/acme-demo";

/** An agent host that answers every chat, and records the workspace each one named. */
function chatHost(roots: unknown[]): AgentHostTransport {
  return {
    request: async (_route, body) => {
      roots.push((body as { workspaceRoot?: unknown }).workspaceRoot);
      const usage = { inputTokens: 1, outputTokens: 1 };
      return {
        status: 200,
        body: { content: "Hello.", toolCalls: [], usage, finishReason: "stop" },
      };
    },
    stream: () => Promise.reject(new Error("This test streams nothing.")),
  };
}

const request = { model: "acme-small", messages: [{ role: "user" as const, content: "Hi" }] };

verifies("studio.host-workspace-location", () => {
  it("asks the shell for the host's path of the folder, and passes a path or null on", async () => {
    const calls: unknown[] = [];
    const answers: unknown[] = [hostLocation, null];
    const hostLocationOf = shellHostLocation({
      invoke: async (command, args) => {
        calls.push([command, args]);
        return answers.shift();
      },
    });

    expect(await hostLocationOf(windowsLocation)).toBe(hostLocation);
    expect(await hostLocationOf(windowsLocation)).toBeNull();
    expect(calls[0]).toEqual(["agent_host_workspace_location", { folder: windowsLocation }]);
  });

  it("refuses an answer from the shell that is neither a path nor null", async () => {
    const hostLocationOf = shellHostLocation({ invoke: async () => 42 });

    await expect(hostLocationOf(windowsLocation)).rejects.toThrow("answered something else");
  });

  it("calls a model under the host's path of a Windows workspace, or its own location beside the shell", async () => {
    const roots: unknown[] = [];
    const transport = chatHost(roots);

    await hostWorkspaceChat(transport, async () => hostLocation, windowsLocation)("acme", request);
    await hostWorkspaceChat(transport, async () => null, windowsLocation)("acme", request);

    expect(roots).toEqual([hostLocation, windowsLocation]);
  });
});
