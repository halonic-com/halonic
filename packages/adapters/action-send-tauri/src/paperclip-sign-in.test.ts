import type { ActionRoute } from "@halonicjs/ports";
import { FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FakeActionShell } from "./fake-shell.test-helper.ts";
import { TauriActionSender } from "./tauri-action-sender.ts";

const setSecret: ActionRoute = {
  kind: "operation",
  definition: "paperclip.set-secret",
  version: 1,
  step: 1,
  operation: "paperclip.set-secret",
  service: "paperclip",
  risk: "admin",
  placeholders: { company: "^[A-Z]{1,16}$", host: "^[a-z.]{1,253}$", name: "^[A-Z_]{1,64}$" },
  body: [{ name: "value", kind: "secret-input" }],
  keep: [],
};

const approveRun: ActionRoute = {
  kind: "call",
  definition: "github.approve-run",
  version: 1,
  step: 1,
  service: "github",
  risk: "routine",
  method: "POST",
  path: "/repos/{owner}/{repo}/actions/runs/{runId}/approve",
  placeholders: { owner: "[a-z]+", repo: "[a-z]+", runId: "[0-9]+" },
  body: [],
  keep: [],
};

function setUp() {
  const routes = [setSecret, approveRun];
  const decider = new FakeActionSender({
    routes,
    signInAs: { paperclip: "Acme Board", github: "acme-dev" },
  });
  const shell = new FakeActionShell(decider, routes);
  return { shell, sender: new TauriActionSender(shell) };
}

verifies("action-send-tauri.paperclip-sign-in", () => {
  describe("the Paperclip admin key's sign-in", () => {
    it("calls action_paperclip_sign_in with the connection alone, and opens no code channel", async () => {
      const { shell, sender } = setUp();
      const result = await sender.signIn("paperclip", "paperclip-acme");
      expect(result).toEqual({
        outcome: "signed-in",
        account: { service: "paperclip", name: "Acme Board" },
      });
      expect(shell.calls).toEqual([
        { command: "action_paperclip_sign_in", args: { connection: "paperclip-acme" } },
      ]);
      expect(shell.openChannels).toEqual([]);
    });

    it("rejects without a connection and sends the shell nothing", async () => {
      const { shell, sender } = setUp();
      await expect(sender.signIn("paperclip")).rejects.toThrow(
        "A Paperclip sign-in needs the id of the connection it signs in to.",
      );
      await expect(sender.signIn("paperclip", "")).rejects.toThrow();
      expect(shell.calls).toEqual([]);
    });

    it("ignores the connection for another service", async () => {
      const { shell, sender } = setUp();
      await sender.signIn("github", "paperclip-acme");
      expect(shell.calls).toEqual([
        { command: "action_sign_in", args: { service: "github", code: "__CHANNEL__:0" } },
      ]);
    });
  });
});
