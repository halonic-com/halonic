import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, drawStyles, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { runsPlaceText } from "../place-words.ts";
import { clickTestSteps } from "../steps.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { changesPlainLists } from "./changes-plain-lists.ts";
import { switcherXpath } from "./demo-workspace.ts";
import {
  mockScriptFile,
  noticeBell,
  noticeText,
  noticeTitle,
  seededScript,
  startedTitle,
} from "./notice-bell.ts";
import { noticeRowParts } from "./notice-bell-look.ts";

const repo = new URL("../../../../../", import.meta.url);

/** The Reporter's part of an Acme test model script. */
const script = "options:\n  script:\n    reporter:\n      - This week: 12 emails.\n";
const failingReply = "      - refuse: The click test fails this run on purpose.";

const { welcomeTitle, welcomeLine, recent, demoFolder, demoTag } = basicsText;
const welcome = `${welcomeTitle.text} ${welcomeLine.text} ${recent.text} Acme ~/Documents/${demoFolder.text} ${demoTag.text} ${buttonLabels.openDemo.text}`;

function setText(studio: FakeStudio, text: string): void {
  const window = studio.windows.get("main");
  if (window !== undefined) window.text = text;
}

/** Draws the notice's row the kit's way: a 48px round, filled tile with the bell, no badge. */
function drawNotice(studio: FakeStudio): void {
  const parts = noticeRowParts(noticeTitle);
  studio.elements.set(parts.row, 1);
  studio.elements.set(parts.bell, 1);
  drawStyles(studio, parts.tile, {
    height: "48px",
    "border-top-left-radius": "3.40282e+38px",
    "background-color": "rgb(241, 243, 245)",
  });
}

/**
 * The demo open, whose Weekly report fails once Run now is pressed while the seeded script is in
 * place; the Inbox then lists its notice, drawn as `draw` does. Places lists Routines only once
 * Library on the rail is open, as `shell.rail-frame` leaves out the places another entry holds.
 */
function studioOnDemo(draw: (studio: FakeStudio) => void = drawNotice): FakeStudio {
  const studio = fakeStudio("Acme");
  studio.demoFiles.set(mockScriptFile, script);
  let failed = false;
  button(studio, "main", switcherXpath);
  button(studio, "main", buttonLabels.closeWorkspace.text, () => setText(studio, welcome));
  button(studio, "main", buttonLabels.openDemo.text, () => setText(studio, "Acme"));
  button(studio, "main", screenText.places.text);
  button(studio, "main", screenText.library.text, () => {
    button(studio, "main", noticeText.routines.text, () => setText(studio, "Weekly report"));
  });
  button(studio, "main", noticeText.weeklyReport.text);
  button(studio, "main", noticeText.runNow.text, () => {
    failed = studio.demoFiles.get(mockScriptFile)?.includes(failingReply) ?? false;
    setText(studio, `Weekly report Run now ${startedTitle} · Run 7addda`);
  });
  button(studio, "main", screenText.inbox.text, () => {
    if (!failed) return setText(studio, "Inbox Nothing is waiting for you.");
    setText(studio, `Inbox Notices ${noticeTitle} 14:02 Open run`);
    draw(studio);
  });
  return studio;
}

verifies("studio-click-test.chips-bell-look", () => {
  // Run 46390425202: after Changes turned history on, the demo had no version, so Run now asked
  // to make Weekly report live first and no run started (HAL-21233).
  it("runs just before Changes turns history on, and names the bell and the notice", () => {
    expect(clickTestSteps[clickTestSteps.indexOf(changesPlainLists) - 1]).toBe(noticeBell);
    expect(noticeBell.requirements).toEqual(["inbox.notice-bell", "inbox.failed-run-notices"]);
    expect(noticeBell.needs).toEqual(["engine-answers"]);
  });

  it("fails Weekly report's run with the seeded script, reads its notice, and puts the script back", async () => {
    const studio = studioOnDemo();
    await expect(noticeBell.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([
      switcherXpath,
      buttonLabels.closeWorkspace.text,
      buttonLabels.openDemo.text,
      screenText.library.text,
      noticeText.routines.text,
      noticeText.weeklyReport.text,
      noticeText.runNow.text,
      screenText.inbox.text,
    ]);
    expect(studio.demoWrites.map((write) => write.text)).toEqual([seededScript(script), script]);
  });

  it("fails as NO_ROUTINES when Library can't be opened, so Places leaves Routines out", async () => {
    const studio = studioOnDemo();
    studio.windows.get("main")?.buttons.delete(screenText.library.text);
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({ code: "NO_ROUTINES" });
    expect(studio.demoFiles.get(mockScriptFile)).toBe(script);
  });

  it("puts the script back when the notice's tile is wrong", async () => {
    const studio = studioOnDemo((drawn) => {
      drawNotice(drawn);
      drawn.elements.delete(noticeRowParts(noticeTitle).bell);
    });
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_NOTICE_BELL",
    });
    expect(studio.demoFiles.get(mockScriptFile)).toBe(script);
  });

  it("puts the script back when there's no Run now", async () => {
    const studio = studioOnDemo();
    studio.windows.get("main")?.buttons.delete(noticeText.runNow.text);
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({ code: "NO_RUN_NOW" });
    expect(studio.demoFiles.get(mockScriptFile)).toBe(script);
  });

  it("fails as RUN_NOT_STARTED, naming what Run now said, when no run started", async () => {
    const studio = studioOnDemo();
    studio.windows.get("main")?.buttons.set(noticeText.runNow.text, () => {
      setText(studio, "Weekly report Not started: Acme isn't trusted yet");
    });
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({
      code: "RUN_NOT_STARTED",
      note: expect.stringContaining("Not started: Acme isn't trusted yet"),
    });
    expect(studio.demoFiles.get(mockScriptFile)).toBe(script);
  });

  // HAL-21398: main's first run of the step started the run but listed no notice, and the note
  // couldn't say whether the run had failed.
  it("fails as NO_NOTICE when the run didn't fail, with what Runs says of it", async () => {
    const studio = studioOnDemo();
    studio.windows.get("main")?.buttons.set(noticeText.runNow.text, () => {
      setText(studio, startedTitle);
    });
    // Runs' page is still loading when it opens, and lists the run a moment later.
    let runsOpen = false;
    button(studio, "main", runsPlaceText.text, () => {
      runsOpen = true;
      setText(studio, "Runs");
    });
    Object.assign(studio.context, {
      sleep: async () => {
        if (runsOpen) setText(studio, "Runs Today: 1 run   Weekly report · Done · 02:15");
        runsOpen = false;
      },
    });
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({
      code: "NO_NOTICE",
      note: expect.stringMatching(/Runs: Weekly report · Done · 02:15$/),
    });
    // The step goes back to the Inbox, so its screenshot shows the Inbox without the notice.
    expect(studio.windows.get("main")?.text).toBe("Inbox Nothing is waiting for you.");
  });

  it("fails as NO_NOTICE, noting Runs' last words, when Runs never lists the run", async () => {
    const studio = studioOnDemo();
    studio.windows.get("main")?.buttons.set(noticeText.runNow.text, () => {
      setText(studio, startedTitle);
    });
    button(studio, "main", runsPlaceText.text, () => setText(studio, "Runs No runs yet today."));
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({
      code: "NO_NOTICE",
      note: expect.stringMatching(/Runs: No Weekly report run\. Runs No runs yet today\.$/),
    });
  });

  it("fails as NO_REPORTER_SCRIPT, writing nothing, when the script has no Reporter", async () => {
    const studio = studioOnDemo();
    studio.demoFiles.set(mockScriptFile, "options:\n  script:\n    writer: [Hi]\n");
    await expect(noticeBell.run(studio.context)).resolves.toMatchObject({
      code: "NO_REPORTER_SCRIPT",
    });
    expect(studio.demoWrites).toEqual([]);
  });

  describe("seededScript", () => {
    it("puts the failing reply first in the Reporter's replies", () => {
      expect(seededScript(script)).toBe(
        `options:\n  script:\n    reporter:\n${failingReply}\n      - This week: 12 emails.\n`,
      );
    });

    it("keeps a Windows copy's CRLF line ends", () => {
      const crlf = script.replaceAll("\n", "\r\n");
      expect(seededScript(crlf)).toBe(seededScript(script)?.replaceAll("\n", "\r\n"));
    });

    it("seeds the demo's own script", async () => {
      const demo = await readFile(new URL("examples/acme/providers/mock.yaml", repo), "utf8");
      expect(seededScript(demo)).toContain(`    reporter:\n${failingReply}\n`);
    });
  });

  it.each(Object.values(noticeText))("$text is still in $file", async ({ text, file }) => {
    expect(await readFile(new URL(file, repo), "utf8")).toContain(text);
  });
});
