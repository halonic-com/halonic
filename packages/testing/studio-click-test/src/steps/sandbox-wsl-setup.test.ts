import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { runSteps, type StepContext } from "../runner.ts";
import type { SandboxPart } from "../sandbox-parts.ts";
import { buttonLabels, sandboxChipText, screenText, settingsText } from "../words.ts";
import { sandboxWslSetup } from "./sandbox-wsl-setup.ts";

const release = "https://github.com/acme/halonic-preview/releases/download/v0.1.3-preview.7";
const downloading = `${settingsText.sandboxDownloading.text} 12 of 80 MB`;
const settingUp = `${settingsText.sandboxSettingUp.text} Setting up the agent sandbox…`;

function part(name: string, size: number, changes: Partial<SandboxPart> = {}): SandboxPart {
  return {
    name,
    pin: { size, url: `${release}/${name}.tar.gz` },
    beside: false,
    kept: false,
    ...changes,
  };
}

const pinnedParts = [part("halonic-wsl", 80_000_000), part("halonic-runtime", 20_000_000)];

/**
 * Settings › Agent sandbox showing `chip`, whose Set up the sandbox shows `screens` one after
 * another, a screen for each read the step waits through.
 */
function studioWithSandbox(chip: string, screens: readonly string[] = []) {
  const studio: FakeStudio = fakeStudio("Acme");
  const setText = (text: string) => {
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = text;
  };
  const waiting = [...screens];
  let pressed = false;
  button(studio, "main", screenText.places.text, () => {
    button(studio, "main", buttonLabels.settings.text, () => {
      button(studio, "main", settingsText.agentSandbox.text, () => {
        setText(`Agent sandbox ${chip}`);
        button(studio, "main", settingsText.sandboxSetUp.text, () => {
          pressed = true;
          setText(waiting.shift() ?? "");
        });
      });
    });
  });
  studio.sandboxParts = pinnedParts;
  // Each wait between two reads after the press shows the setup's next screen.
  const context: StepContext = {
    ...studio.context,
    sleep: async () => {
      const next = pressed ? waiting.shift() : undefined;
      if (next !== undefined) setText(next);
    },
  };
  return { studio, context };
}

verifies("studio-click-test.sandbox-setup-step", () => {
  describe("the WSL setup step", () => {
    it("sets up the sandbox and names the bytes it downloaded from the pre-release", async () => {
      const ready = `Agent sandbox ${sandboxChipText.ready} Checked just now`;
      const { studio, context } = studioWithSandbox(sandboxChipText.needsSetUp, [
        downloading,
        settingUp,
        ready,
      ]);

      const outcome = await sandboxWslSetup.run(context);

      expect(studio.clicks).toContain(settingsText.sandboxSetUp.text);
      expect(outcome).toEqual({
        passed: true,
        note: `Downloaded 100,000,000 bytes from ${release}: halonic-wsl 80,000,000 bytes, halonic-runtime 20,000,000 bytes.`,
      });
    });

    it("counts only the parts the profile didn't keep already", async () => {
      const { studio, context } = studioWithSandbox(sandboxChipText.needsSetUp, [
        settingUp,
        `Agent sandbox ${sandboxChipText.ready}`,
      ]);
      studio.sandboxParts = [
        part("halonic-wsl", 80_000_000),
        part("halonic-runtime", 20_000_000, { kept: true }),
      ];

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({
        passed: true,
        note: expect.stringContaining("Downloaded 80,000,000 bytes"),
      });
    });

    it("fails without pressing Set up when a part is beside the app", async () => {
      const { studio, context } = studioWithSandbox(sandboxChipText.needsSetUp);
      studio.sandboxParts = [part("halonic-wsl", 80_000_000, { beside: true })];

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({ passed: false, code: "PARTS_BESIDE_APP" });
      expect(studio.clicks).not.toContain(settingsText.sandboxSetUp.text);
    });

    it("is skipped, with the reason, when the runner can't run WSL 2", async () => {
      const { studio, context } = studioWithSandbox(sandboxChipText.notAvailable);

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({ passed: true, skipped: true });
      expect(outcome.note).toMatch(/^Skipped: this runner can't run Halonic's WSL 2 sandbox\./);
      expect(studio.clicks).not.toContain(settingsText.sandboxSetUp.text);
    });

    it("fails with the screen's words when the setup ends on its failure line", async () => {
      const failed = `${settingsText.sandboxNotSetUp.text}Windows didn't give Halonic administrator rights.`;
      const { context } = studioWithSandbox(sandboxChipText.needsSetUp, [downloading, failed]);

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({ passed: false, code: "SETUP_FAILED" });
      expect(outcome.note).toContain("administrator rights");
    });

    it("doesn't take the chip before the setup's busy one for its end", async () => {
      const { context } = studioWithSandbox(sandboxChipText.needsSetUp, [
        `Agent sandbox ${sandboxChipText.needsSetUp} Ready to start`,
      ]);

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({ passed: false, code: "SETUP_TIMED_OUT" });
    });

    it("ends Ready while the sandbox choice's row still says Needs setting up", async () => {
      // The engine step closes the first-start modal choosing nothing, so the choice's row above the
      // section's chip keeps Needs setting up after the setup (Preview run 46425915940).
      const row = sandboxChipText.needsSetUp;
      const { context } = studioWithSandbox(`${row} ${sandboxChipText.needsSetUp}`, [
        `${row} ${settingUp}`,
        `${row} ${sandboxChipText.ready} Checked today at 13:59`,
      ]);

      const outcome = await sandboxWslSetup.run(context);

      expect(outcome).toMatchObject({ passed: true });
    });
  });

  it("the results table shows a step that skipped itself as skipped, with its reason", async () => {
    const results = await runSteps(
      [
        {
          id: "wsl",
          title: "WSL",
          requirements: ["studio-click-test.sandbox-setup-step"],
          run: async () => ({ passed: true, skipped: true, note: "Skipped: no WSL 2." }),
        },
      ],
      fakeStudio().context,
      async () => undefined,
      async () => fakeStudio().context,
    );

    expect(results[0]).toMatchObject({ verdict: "skipped", note: "Skipped: no WSL 2." });
  });
});
