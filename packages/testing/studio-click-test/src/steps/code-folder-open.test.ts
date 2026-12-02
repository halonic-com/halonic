import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { makeFolder, pickInFolderPicker } from "../folder-picker.ts";
import type { PowershellResult, RunPowershell } from "../powershell.ts";
import { clickTestSteps } from "../steps.ts";
import { acmeCodeFiles, acmeCodeFolder, codeFolderOpen } from "./code-folder-open.ts";
import { switcherXpath } from "./demo-workspace.ts";
import { railEntryNamed } from "./more-follows-rail.ts";

/** The folder a person would pick; the fake runner never looks at it. */
const pickedFolder = "Acme billing code";
const codeOnRail = railEntryNamed("Code");
const libraryOnRail = railEntryNamed("Library");

/** A Studio on the demo whose Open a folder… opens the picked folder with the rail it is given. */
function studioThat(rail: { code: boolean; library: boolean }): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", switcherXpath);
  button(studio, "main", "Open a folder…");
  studio.onPickFolder = () => {
    studio.elements.set(codeOnRail, rail.code ? 1 : 0);
    studio.elements.set(libraryOnRail, rail.library ? 1 : 0);
    return undefined;
  };
  return studio;
}

/** A runner that never starts PowerShell and leaves `result`, remembering what it was given. */
function fakeRunner(result: PowershellResult): {
  run: RunPowershell;
  calls: unknown[];
  scripts: string[];
} {
  const calls: unknown[] = [];
  const scripts: string[] = [];
  const run: RunPowershell = async (script, values = {}) => {
    calls.push(values);
    scripts.push(script);
    return result;
  };
  return { run, calls, scripts };
}

verifies("studio-click-test.code-folder-open-step", () => {
  it("runs after every other step but the offer, which runs on the code folder it leaves open", () => {
    expect(clickTestSteps.at(-2)?.id).toBe("code-folder-open");
    expect(clickTestSteps.at(-1)?.id).toBe("code-folder-offer");
  });

  it("picks Acme's code folder, without workspace.yaml, and passes on Code without Library", async () => {
    const studio = studioThat({ code: true, library: false });
    await expect(codeFolderOpen.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([switcherXpath, "Open a folder…"]);
    expect(studio.pickedFolders).toEqual([{ name: acmeCodeFolder, files: acmeCodeFiles }]);
    expect(Object.keys(acmeCodeFiles).some((path) => path.includes("workspace.yaml"))).toBe(false);
    expect(Object.keys(acmeCodeFiles).some((path) => path.startsWith(".halonic/"))).toBe(false);
  });

  it("fails as LIBRARY_IN_RAIL when the folder opens as a workspace project", async () => {
    const studio = studioThat({ code: true, library: true });
    await expect(codeFolderOpen.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "LIBRARY_IN_RAIL",
    });
  });

  it("fails as NO_CODE_IN_RAIL when the rail shows no Code", async () => {
    const studio = studioThat({ code: false, library: false });
    await expect(codeFolderOpen.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CODE_IN_RAIL",
    });
  });

  it("fails as FOLDER_NOT_PICKED with the reason when no picker showed", async () => {
    const studio = studioThat({ code: true, library: false });
    studio.onPickFolder = () => "No folder picker showed within 30 s.";
    const outcome = await codeFolderOpen.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "FOLDER_NOT_PICKED" });
    expect(outcome.note).toContain("No folder picker showed within 30 s.");
  });

  describe("the folder picker", () => {
    let folder: string | undefined;
    afterEach(async () => {
      if (folder !== undefined) await rm(folder, { recursive: true, force: true });
      folder = undefined;
    });

    it("makes the folder afresh, leaving out what an earlier run left there", async () => {
      folder = await mkdtemp(join(tmpdir(), "acme-code-"));
      await makeFolder(folder, { "old.txt": "left over\n" });
      await makeFolder(folder, acmeCodeFiles);
      expect((await readdir(folder)).sort()).toEqual(["README.md", "src"]);
      expect(await readFile(join(folder, "src", "main.ts"), "utf8")).toBe(
        acmeCodeFiles["src/main.ts"],
      );
    });

    it("gives the script the folder and the wait, and resolves to undefined once picked", async () => {
      const runner = fakeRunner({ code: 0, output: "" });
      await expect(pickInFolderPicker(pickedFolder, 30_000, runner.run)).resolves.toBeUndefined();
      expect(runner.calls).toEqual([
        { CLICK_TEST_FOLDER: pickedFolder, CLICK_TEST_WAIT_MS: "30000" },
      ]);
    });

    it("looks for the picker among the top-level windows' children, where its owner puts it", async () => {
      // The shell parents the picker to Studio's window, so UI Automation lists it there and not
      // as a child of the desktop (HAL-22815).
      let script = "";
      const run: RunPowershell = async (given) => {
        script = given;
        return { code: 0, output: "" };
      };
      await pickInFolderPicker(pickedFolder, 30_000, run);
      expect(script).toContain("foreach ($window in $root.FindAll($children");
      expect(script).toContain("Find-PickerIn $window");
    });

    it("lists every window of Halonic's processes, hidden ones too, when no picker showed", async () => {
      // On main the shell waited on pick_folder while UI Automation showed no picker anywhere, so
      // the job log has to say whether the picker exists hidden or never came (HAL-22815).
      const runner = fakeRunner({ code: 3, output: "" });
      await pickInFolderPicker(pickedFolder, 30_000, runner.run);
      const [script] = runner.scripts;
      expect(script).toContain("Get-Process -Name 'Halonic*'");
      expect(script).toContain("[ClickTest.Picker]::ProcessWindows($halonic)");
      expect(script).toContain('IsWindowVisible(window) ? "shown" : "hidden"');
    });

    it("finds the picker's box by the common dialog's id too, not only by its name", async () => {
      // On the runner the Select Folder dialog showed with no edit named "Folder:" (HAL-22695).
      const runner = fakeRunner({ code: 0, output: "" });
      await pickInFolderPicker(pickedFolder, 30_000, runner.run);
      const [script] = runner.scripts;
      expect(script).toContain("$folderBoxIds = @('1152', '1148')");
      expect(script).toContain("$current.AutomationId -in $folderBoxIds");
      expect(script).toContain(
        "if ($null -eq $dialog.FindFirst($descendants, $selectIs)) { continue }",
      );
    });

    it("takes the dialog's Win32 folder box when UI Automation shows only the search box", async () => {
      // On the runner UI Automation listed only 'Search Box' in the Select Folder dialog (HAL-22695).
      const runner = fakeRunner({ code: 0, output: "" });
      await pickInFolderPicker(pickedFolder, 30_000, runner.run);
      const [script] = runner.scripts;
      expect(script).toContain(
        "[ClickTest.Picker]::FolderBox([System.IntPtr]$dialog.Current.NativeWindowHandle)",
      );
      expect(script).toContain("if (id == 1148 || id == 1152) return true;");
      expect(script).toContain("[void][ClickTest.Picker]::SetText($box, $env:CLICK_TEST_FOLDER)");
    });

    it("says when no picker showed in time, and passes on what the script printed", async () => {
      const notShown = fakeRunner({ code: 3, output: "" });
      await expect(pickInFolderPicker(pickedFolder, 30_000, notShown.run)).resolves.toBe(
        "No folder picker showed within 30 s.",
      );
      const stayed = fakeRunner({ code: 4, output: "The folder picker stayed open.\n" });
      await expect(pickInFolderPicker(pickedFolder, 30_000, stayed.run)).resolves.toBe(
        `Picking ${pickedFolder} in the folder picker exited 4. The folder picker stayed open.`,
      );
    });
  });
});
