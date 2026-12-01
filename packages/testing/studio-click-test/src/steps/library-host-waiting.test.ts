import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { acmeNotesFile, acmeNotesName, reporterFile } from "./acme-notes-seed.ts";
import { switcherXpath } from "./demo-workspace.ts";
import {
  approveOne,
  hostWaitingText,
  libraryWaitingAfterRestart,
  libraryWaitingRun,
  waitingLine,
  wordsFrom,
} from "./library-host-waiting.ts";
import { noticeBell, noticeText, startedTitle } from "./notice-bell.ts";
import { runsFilterParts } from "./runs-filters.ts";
import { runsColumnParts } from "./runs-list-column.ts";
import { sandboxWslSetup } from "./sandbox-wsl-setup.ts";

const repo = new URL("../../../../../", import.meta.url);

const reporter = "id: reporter\nname: Reporter\n";
const { welcomeTitle, welcomeLine, recent, demoFolder, demoTag } = basicsText;
const welcome = `${welcomeTitle.text} ${welcomeLine.text} ${recent.text} Acme ~/Documents/${demoFolder.text} ${demoTag.text} ${buttonLabels.openDemo.text}`;
const waitingStatus = `${acmeNotesName} Status ${hostWaitingText.waitingHeading.text} ${waitingLine}`;
const approvedStatus = `${acmeNotesName} Status ${hostWaitingText.nothingRefused.text} Approved 1 tool from Acme notes`;

function setText(studio: FakeStudio, text: string): void {
  const window = studio.windows.get("main");
  if (window !== undefined) window.text = text;
}

/** What the fake's connector page shows, and what Approve all (1) does to it. */
interface PageScript {
  /** Whether the connector's Status lists the tool. */
  readonly lists: boolean;
  /** What Approve all (1) leaves: the loaded Status with nothing listed, the line still there, or a blank page. */
  readonly approves: "approved" | "still listed" | "blank";
}

/**
 * The demo open with the Reporter's file: Library holds Routines and the Connectors tab, Run now
 * asks to trust Acme and Trust starts Weekly report's run, as on the installed app, and the Acme
 * notes row opens the connector's page as `page` says.
 */
function studioOnDemo(page: PageScript = { lists: true, approves: "approved" }): FakeStudio {
  const studio = fakeStudio("Acme");
  studio.demoFiles.set(reporterFile, reporter);
  button(studio, "main", switcherXpath);
  button(studio, "main", buttonLabels.closeWorkspace.text, () => setText(studio, welcome));
  button(studio, "main", buttonLabels.openDemo.text, () => setText(studio, "Acme"));
  button(studio, "main", screenText.inbox.text, () => setText(studio, "Inbox"));
  button(studio, "main", screenText.library.text, () => {
    button(studio, "main", noticeText.routines.text, () => setText(studio, "Weekly report"));
    // A kit filter chip is a radio in a label, not a button: a click by name finds nothing on the
    // installed app (run 46510618590), so only a click inside the chips' radio group lands.
    button(studio, "main", "Connectors");
    studio.shownWithin.set("Connectors", "//*[@role='radiogroup']");
  });
  button(studio, "main", noticeText.weeklyReport.text);
  button(studio, "main", noticeText.runNow.text, () => {
    setText(studio, `Weekly report Run now Trust Acme? Not now ${buttonLabels.trust.text}`);
    button(studio, "main", buttonLabels.trust.text, () =>
      setText(studio, `Weekly report Run now ${startedTitle} · Run 7addda`),
    );
  });
  button(studio, "main", acmeNotesName, () =>
    setText(studio, page.lists ? waitingStatus : `${acmeNotesName} Status`),
  );
  button(studio, "main", hostWaitingText.reviewTools.text);
  button(studio, "main", approveOne, () => {
    if (page.approves === "approved") setText(studio, approvedStatus);
    if (page.approves === "blank") setText(studio, "");
  });
  return studio;
}

/** The demo's files as the run step leaves them on a pass. */
function seeded(studio: FakeStudio): void {
  studio.demoFiles.set(reporterFile, `${reporter}connectors: [acme-notes]\n`);
  studio.demoFiles.set(acmeNotesFile, "id: acme-notes\n");
}

verifies("studio-click-test.library-host-waiting-steps", () => {
  describe("the order", () => {
    it("runs both steps after the WSL setup and before the notice bell's Run now, the restart second", () => {
      // Before the setup no agent host runs on Windows, so no connector starts (run 46557466573).
      const run = clickTestSteps.indexOf(libraryWaitingRun);
      expect(clickTestSteps[run - 1]).toBe(sandboxWslSetup);
      expect(clickTestSteps[run + 1]).toBe(libraryWaitingAfterRestart);
      expect(clickTestSteps[run + 2]).toBe(noticeBell);
      expect(libraryWaitingRun.needs).toEqual(["engine-answers", sandboxWslSetup.id]);
      // The agent host the setup started didn't answer the Library until a restart (run 46597118190).
      expect(libraryWaitingRun.restartsFirst).toBe(true);
      expect(libraryWaitingAfterRestart.restartsFirst).toBe(true);
      expect(libraryWaitingAfterRestart.needs).toEqual([libraryWaitingRun.id]);
      for (const step of [libraryWaitingRun, libraryWaitingAfterRestart]) {
        expect(step.requirements).toEqual(["studio.library-host-waiting"]);
      }
    });
  });

  describe("the run step", () => {
    it("seeds the connector, runs Weekly report and reads the tool waiting, leaving the files", async () => {
      const studio = studioOnDemo();
      await expect(libraryWaitingRun.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([
        switcherXpath,
        buttonLabels.closeWorkspace.text,
        buttonLabels.openDemo.text,
        screenText.library.text,
        noticeText.routines.text,
        noticeText.weeklyReport.text,
        noticeText.runNow.text,
        buttonLabels.trust.text,
        screenText.inbox.text,
        screenText.library.text,
        "Connectors",
        acmeNotesName,
      ]);
      expect(studio.demoFiles.get(reporterFile)).toBe(`${reporter}connectors: [acme-notes]\n`);
      expect(studio.demoFiles.get(acmeNotesFile)).toContain(`name: ${acmeNotesName}`);
      expect(studio.demoRemoves).toEqual([]);
    });

    it("fails as TOOL_NOT_WAITING when the Status never lists the tool, and takes the connector away", async () => {
      const studio = studioOnDemo({ lists: false, approves: "approved" });
      await expect(libraryWaitingRun.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "TOOL_NOT_WAITING",
        note: expect.stringContaining(waitingLine),
      });
      expect(studio.demoFiles.get(reporterFile)).toBe(reporter);
      expect(studio.demoRemoves).toEqual([acmeNotesFile, "library/connectors/"]);
    });

    it("gives the connector's page, not the status bar under it, in a TOOL_NOT_WAITING note", async () => {
      const studio = studioOnDemo({ lists: false, approves: "approved" });
      button(studio, "main", acmeNotesName, () =>
        setText(
          studio,
          `Connectors ${acmeNotesName}\n${acmeNotesName} Tools: none listed ${"✓ Saved ".repeat(40)}`,
        ),
      );
      const outcome = await libraryWaitingRun.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "TOOL_NOT_WAITING" });
      expect(outcome.note).toContain(`${acmeNotesName} Tools: none listed`);
    });

    it("presses Try again while the tools couldn't be listed, then reads the tool waiting", async () => {
      const studio = studioOnDemo();
      const { toolsNotListed, tryAgain } = hostWaitingText;
      button(studio, "main", acmeNotesName, () =>
        setText(
          studio,
          `${acmeNotesName} ${toolsNotListed.text}the engine isn't answering. ${tryAgain.text}`,
        ),
      );
      button(studio, "main", tryAgain.text, () => setText(studio, waitingStatus));
      await expect(libraryWaitingRun.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks.at(-1)).toBe(tryAgain.text);
    });

    it("adds Weekly report's run page, by the toast's run id, to a TOOL_NOT_WAITING note", async () => {
      const studio = studioOnDemo({ lists: false, approves: "approved" });
      button(studio, "main", screenText.runs.text, () => setText(studio, "Runs"));
      studio.elements.set(runsFilterParts.textFilter, 1);
      studio.elements.set(runsColumnParts.firstRow, 1);
      button(studio, "main", runsColumnParts.firstRow, () =>
        setText(studio, "Run 7addda Failed Weekly report failed in the step Write the report."),
      );
      const outcome = await libraryWaitingRun.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "TOOL_NOT_WAITING" });
      expect(outcome.note).toContain(
        "Run 7addda: Run 7addda Failed Weekly report failed in the step",
      );
    });

    it("adds what Copy details copied, pasted in Runs' text filter, to a TOOL_NOT_WAITING note", async () => {
      const studio = studioOnDemo({ lists: false, approves: "approved" });
      const { toolsNotListed, copyDetails } = hostWaitingText;
      let clipboard = "";
      button(studio, "main", acmeNotesName, () =>
        setText(studio, `${acmeNotesName} ${toolsNotListed.text}a problem. ${copyDetails.text}`),
      );
      button(studio, "main", copyDetails.text, () => {
        clipboard = "spawn perl ENOENT\n  at start";
      });
      button(studio, "main", screenText.runs.text, () => setText(studio, "Runs"));
      studio.elements.set(runsFilterParts.textFilter, 1);
      button(studio, "main", runsFilterParts.textFilter, () => undefined);
      button(studio, "main", `${keys.control}+a`, () => undefined);
      button(studio, "main", `${keys.control}+v`, () => {
        studio.rootAttributes.set("value", clipboard);
      });
      const outcome = await libraryWaitingRun.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "TOOL_NOT_WAITING" });
      expect(outcome.note).toContain(`${copyDetails.text}: spawn perl ENOENT at start`);
    });

    it("passes without Trust when the demo is already trusted and the toast closes after one read", async () => {
      const studio = studioOnDemo();
      let toastShown = false;
      button(studio, "main", noticeText.runNow.text, () => {
        setText(studio, `Weekly report Run now ${startedTitle} · Run 7addda`);
        toastShown = true;
      });
      const context = {
        ...studio.context,
        // The toast closes at the first wait after it showed, as the installed app's does in 5–10 s.
        sleep: async () => {
          if (toastShown) setText(studio, "Weekly report Run now");
        },
      };
      await expect(libraryWaitingRun.run(context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).not.toContain(buttonLabels.trust.text);
    });

    it("fails as RUN_NOT_STARTED when Run now's toast never shows, and takes the connector away", async () => {
      const studio = studioOnDemo();
      button(studio, "main", noticeText.runNow.text, () => setText(studio, "Weekly report"));
      await expect(libraryWaitingRun.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "RUN_NOT_STARTED",
      });
      expect(studio.demoFiles.get(reporterFile)).toBe(reporter);
      expect(studio.demoFiles.has(acmeNotesFile)).toBe(false);
    });

    it("fails as REPORTER_NOT_SEEDED, writing nothing, when the Reporter already names connectors", async () => {
      const studio = studioOnDemo();
      studio.demoFiles.set(reporterFile, `${reporter}connectors: [notes]\n`);
      await expect(libraryWaitingRun.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "REPORTER_NOT_SEEDED",
      });
      expect(studio.demoWrites).toEqual([]);
    });
  });

  describe("a failure's page words", () => {
    it("start at the last mark and stop at 700 characters", () => {
      const page = `Acme notes row\nAcme notes   page ${"x".repeat(800)}`;
      const words = wordsFrom(page, acmeNotesName);
      expect(words.startsWith("Acme notes page x")).toBe(true);
      expect(words).toHaveLength(701);
      expect(words.endsWith("…")).toBe(true);
    });

    it("start at the beginning when the mark isn't there", () => {
      expect(wordsFrom("Run 7addda Done", "Every step")).toBe("Run 7addda Done");
    });
  });

  describe("the step after the restart", () => {
    it("reads the tool, approves it and sees it leave with no other click, then takes the connector away", async () => {
      const studio = studioOnDemo();
      seeded(studio);
      await expect(libraryWaitingAfterRestart.run(studio.context)).resolves.toEqual({
        passed: true,
      });
      expect(studio.clicks).toEqual([
        screenText.inbox.text,
        screenText.library.text,
        "Connectors",
        acmeNotesName,
        hostWaitingText.reviewTools.text,
        approveOne,
      ]);
      expect(studio.demoFiles.get(reporterFile)).toBe(reporter);
      expect(studio.demoRemoves).toEqual([acmeNotesFile, "library/connectors/"]);
    });

    it("fails as NOT_LISTED_AFTER_RESTART when the host lists nothing, and takes the connector away", async () => {
      const studio = studioOnDemo({ lists: false, approves: "approved" });
      seeded(studio);
      await expect(libraryWaitingAfterRestart.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_LISTED_AFTER_RESTART",
      });
      expect(studio.demoFiles.get(reporterFile)).toBe(reporter);
      expect(studio.demoRemoves).toEqual([acmeNotesFile, "library/connectors/"]);
    });

    it("fails as STILL_LISTED when the line stays after Approve all (1)", async () => {
      const studio = studioOnDemo({ lists: true, approves: "still listed" });
      seeded(studio);
      await expect(libraryWaitingAfterRestart.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "STILL_LISTED",
      });
    });

    it("fails as STILL_LISTED when the page goes blank after Approve all (1)", async () => {
      const studio = studioOnDemo({ lists: true, approves: "blank" });
      seeded(studio);
      await expect(libraryWaitingAfterRestart.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "STILL_LISTED",
      });
    });

    it("fails as NO_APPROVE_ALL when the review has no Approve all (1)", async () => {
      const studio = studioOnDemo();
      studio.windows.get("main")?.buttons.delete(approveOne);
      seeded(studio);
      await expect(libraryWaitingAfterRestart.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_APPROVE_ALL",
      });
    });
  });

  it("reads the Library's words from its words files", async () => {
    for (const word of Object.values(hostWaitingText)) {
      const source = await readFile(new URL(word.file, repo), "utf8");
      expect(source).toContain(word.text);
    }
  });
});
