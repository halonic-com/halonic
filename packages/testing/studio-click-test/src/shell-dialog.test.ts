import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PowershellResult, RunPowershell } from "./powershell.ts";
import { pressShellDialog } from "./shell-dialog.ts";

/** A runner that never starts PowerShell and leaves `result`, remembering what it was given. */
function fakeRunner(result: PowershellResult): {
  run: RunPowershell;
  calls: Record<string, string>[];
} {
  const calls: Record<string, string>[] = [];
  const run: RunPowershell = async (_script, values = {}) => {
    calls.push(values);
    return result;
  };
  return { run, calls };
}

const dialog = "Approve this?";
const button = "Approve";

verifies("studio-click-test.paperclip-steps", () => {
  describe("pressShellDialog", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("gives the dialog, the button and the wait to the script in its environment", async () => {
      const runner = fakeRunner({ code: 0, output: "" });
      await pressShellDialog(dialog, button, 30_000, runner.run);
      expect(runner.calls).toEqual([
        { CLICK_TEST_DIALOG: dialog, CLICK_TEST_BUTTON: button, CLICK_TEST_WAIT_MS: "30000" },
      ]);
    });

    it("resolves to undefined on exit 0 and logs nothing when the script printed nothing", async () => {
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      await expect(
        pressShellDialog(dialog, button, 30_000, fakeRunner({ code: 0, output: "" }).run),
      ).resolves.toBeUndefined();
      expect(log).not.toHaveBeenCalled();
    });

    it("resolves to undefined on exit 0 and puts what the script printed in the job log", async () => {
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const printed = "Sent BM_CLICK to Approve's window.\r\n";
      await expect(
        pressShellDialog(dialog, button, 30_000, fakeRunner({ code: 0, output: printed }).run),
      ).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith(
        `Shell dialog "Approve this?": Sent BM_CLICK to Approve's window.`,
      );
    });

    it("says the dialog didn't show in time on exit 3", async () => {
      const runner = fakeRunner({ code: 3, output: "" });
      await expect(pressShellDialog(dialog, button, 30_000, runner.run)).resolves.toBe(
        `The shell's "Approve this?" dialog with Approve didn't show within 30 s.`,
      );
    });

    it("adds the script's output to the exit 3 reason", async () => {
      const runner = fakeRunner({ code: 3, output: "Access denied.\n" });
      await expect(pressShellDialog(dialog, button, 1_500, runner.run)).resolves.toBe(
        `The shell's "Approve this?" dialog with Approve didn't show within 1.5 s. Access denied.`,
      );
    });

    it("names any other exit code with the script's output, such as the dialog dump on 4", async () => {
      const dump = "No Approve; the dialog holds: ControlType.Pane 'Cancel' (CCPushButton)";
      await expect(
        pressShellDialog(dialog, button, 30_000, fakeRunner({ code: 4, output: dump }).run),
      ).resolves.toBe(`Pressing Approve in the shell's "Approve this?" dialog exited 4. ${dump}`);
    });

    it("names exit 1 and a null code, from a signal, the same way", async () => {
      await expect(
        pressShellDialog(dialog, button, 30_000, fakeRunner({ code: 1, output: "" }).run),
      ).resolves.toBe(`Pressing Approve in the shell's "Approve this?" dialog exited 1.`);
      await expect(
        pressShellDialog(dialog, button, 30_000, fakeRunner({ code: null, output: "" }).run),
      ).resolves.toBe(`Pressing Approve in the shell's "Approve this?" dialog exited null.`);
    });
  });
});
