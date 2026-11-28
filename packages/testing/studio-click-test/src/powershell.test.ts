import { EventEmitter, once } from "node:events";
import { PassThrough } from "node:stream";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  type PowershellResult,
  powershell,
  powershellRunner,
  type RunPowershell,
  type SpawnChild,
} from "./powershell.ts";

/** A child process that never starts anything: the test drives its streams and events. */
class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
}

/** A spawn that hands out one fake child and remembers what it was asked to start. */
function fakeSpawn(): { spawnChild: SpawnChild; child: FakeChild; commands: string[] } {
  const child = new FakeChild();
  const commands: string[] = [];
  const spawnChild = ((command: string, args: string[]) => {
    commands.push([command, ...args].join(" "));
    return child;
  }) as unknown as SpawnChild;
  return { spawnChild, child, commands };
}

/** A runner that leaves `result` without starting PowerShell. */
function leaves(result: PowershellResult): RunPowershell {
  return async () => result;
}

verifies("studio-click-test.paperclip-steps", () => {
  describe("powershellRunner", () => {
    it("starts powershell.exe without a profile, with the script after -Command", async () => {
      const fake = fakeSpawn();
      const running = powershellRunner(fake.spawnChild)("Write-Output hi");
      fake.child.emit("close", 0);
      await running;
      expect(fake.commands).toEqual(["powershell.exe -NoProfile -Command Write-Output hi"]);
    });

    it("waits for close, so output that arrives after exit still reaches the result", async () => {
      const fake = fakeSpawn();
      let settled = false;
      const running = powershellRunner(fake.spawnChild)("script").then((result) => {
        settled = true;
        return result;
      });
      fake.child.stdout.write("the dialog holds: ");
      fake.child.emit("exit", 4);
      fake.child.stdout.end("Approve, Cancel");
      fake.child.stderr.end();
      await Promise.all([once(fake.child.stdout, "end"), once(fake.child.stderr, "end")]);
      expect(settled).toBe(false);
      fake.child.emit("close", 4);
      await expect(running).resolves.toEqual({
        code: 4,
        output: "the dialog holds: Approve, Cancel",
      });
    });

    it("rejects when the process can't start", async () => {
      const fake = fakeSpawn();
      const running = powershellRunner(fake.spawnChild)("script");
      fake.child.emit("error", new Error("spawn powershell.exe ENOENT"));
      await expect(running).rejects.toThrow("ENOENT");
    });
  });

  describe("powershell", () => {
    it("resolves on exit 0", async () => {
      await expect(
        powershell("Start-Process x", {}, leaves({ code: 0, output: "noise" })),
      ).resolves.toBeUndefined();
    });

    it("throws with PowerShell's output on any other exit", async () => {
      await expect(
        powershell("Stop-Process x", {}, leaves({ code: 1, output: " no such process \n" })),
      ).rejects.toThrow("Stop-Process x exited 1: no such process");
    });

    it("throws without a colon when PowerShell printed nothing", async () => {
      await expect(
        powershell("Stop-Process x", {}, leaves({ code: 1, output: "" })),
      ).rejects.toThrow(/^Stop-Process x exited 1$/);
    });
  });
});
