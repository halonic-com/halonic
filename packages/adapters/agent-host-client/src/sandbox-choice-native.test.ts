import type { SandboxBackendStatus, SandboxChoice } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FakeHost, ok, refused } from "./fake-host.test-helper.ts";
import {
  AgentHostSandboxChoice,
  type NativeSandboxChoice,
  type SandboxChoiceSave,
} from "./sandbox-choice.ts";
import { AgentHostError } from "./transport.ts";

function backend(id: SandboxBackendStatus["id"], state: SandboxBackendStatus["state"]) {
  return {
    id,
    offered: true,
    state,
    reason: null,
    setup: null,
    missing: [],
    limits: ["project-folder-writable"],
    residuals: [],
  } satisfies SandboxBackendStatus;
}

const distroChoice: SandboxChoice = {
  active: "srt-wsl",
  setting: null,
  backends: [backend("srt-wsl", "in-use")],
};

/** The messaging host's answer: native srt works, and it says nothing runs, as it can't run agents. */
const nativeChoice: SandboxChoice = {
  active: null,
  setting: { backend: "srt-wsl", chosenAt: "2026-11-29T09:00:00.000Z" },
  backends: [backend("srt", "available"), backend("srt-wsl", "available")],
};

const unusedSave: SandboxChoiceSave = () => Promise.reject(new Error("nothing should save here"));
const nativeAnswers: NativeSandboxChoice = async () => ok(nativeChoice);
const distroDown = () =>
  new FakeHost().answer(
    "GET /v1/sandbox/choice",
    refused(503, "host_unavailable", "The distro's host didn't start."),
  );

verifies("agent-host-client.sandbox-choice-native", () => {
  describe("AgentHostSandboxChoice with the native host", () => {
    it("lists srt-wsl as check-failed and srt as it is when only the distro's host fails", async () => {
      const choice = await new AgentHostSandboxChoice(
        distroDown(),
        unusedSave,
        nativeAnswers,
      ).choice();

      expect(choice.active).toBeNull();
      expect(choice.setting).toEqual(nativeChoice.setting);
      expect(choice.backends).toEqual([
        {
          ...backend("srt-wsl", "check-failed"),
          reason: "did-not-start",
          missing: ["The distro's host didn't start."],
          limits: [],
        },
        backend("srt", "available"),
      ]);
    });

    it("takes active, the setting and srt-wsl from the distro's host and only srt from the native one", async () => {
      const host = new FakeHost().answer("GET /v1/sandbox/choice", ok(distroChoice));
      const choice = await new AgentHostSandboxChoice(host, unusedSave, nativeAnswers).choice();

      expect(choice).toEqual({
        active: "srt-wsl",
        setting: null,
        backends: [backend("srt-wsl", "in-use"), backend("srt", "available")],
      });
    });

    it("lists srt as check-failed when only the native host fails", async () => {
      const host = new FakeHost().answer("GET /v1/sandbox/choice", ok(distroChoice));
      const nativeFails: NativeSandboxChoice = () =>
        Promise.reject(new AgentHostError(0, "io", "The messaging host didn't start."));
      const choice = await new AgentHostSandboxChoice(host, unusedSave, nativeFails).choice();

      expect(choice.active).toBe("srt-wsl");
      expect(choice.backends.map((each) => [each.id, each.state])).toEqual([
        ["srt-wsl", "in-use"],
        ["srt", "check-failed"],
      ]);
    });

    it("throws the distro host's error when neither host answers", async () => {
      const nativeFails: NativeSandboxChoice = () => Promise.reject(new Error("no native host"));
      await expect(
        new AgentHostSandboxChoice(distroDown(), unusedSave, nativeFails).choice(),
      ).rejects.toMatchObject({ status: 503, kind: "host_unavailable" });
    });

    it("answers the one host's choice unchanged where the shell has no native host", async () => {
      const noNative: NativeSandboxChoice = async () => null;
      const host = new FakeHost().answer("GET /v1/sandbox/choice", ok(distroChoice));
      expect(await new AgentHostSandboxChoice(host, unusedSave, noNative).choice()).toEqual(
        distroChoice,
      );
      await expect(
        new AgentHostSandboxChoice(distroDown(), unusedSave, noNative).choice(),
      ).rejects.toMatchObject({ kind: "host_unavailable" });
    });

    it("puts the native answer together with the choice after a save", async () => {
      const save: SandboxChoiceSave = async () => ok(distroChoice);
      const choice = await new AgentHostSandboxChoice(new FakeHost(), save, nativeAnswers).save(
        "srt-wsl",
      );
      expect(choice.backends.map((each) => each.id)).toEqual(["srt-wsl", "srt"]);
    });
  });
});
