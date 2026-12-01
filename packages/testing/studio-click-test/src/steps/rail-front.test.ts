import { readdir } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { codeAnnounced, codeAppeared, demoCodeFile, railFront } from "./rail-front.ts";

const repo = new URL("../../../../../", import.meta.url);
const codeOnRail = railEntryNamed("Code");
const fileText = '{ "question": "Where is my refund?" }';

/** What the fake Studio does when a page script ran: `hide` first, then `restore`. */
interface Follows {
  /** Whether the rail drops Code once the file is removed. */
  readonly drops?: boolean;
  /** Whether Code is on the rail again once the file is back, and with the mark. */
  readonly back?: boolean;
  readonly marked?: boolean;
  /** Whether the polite live region says Code is in the sidebar once Code is back. */
  readonly announced?: boolean;
  /** What the scripts answer, in turn. */
  readonly answers?: readonly unknown[];
}

function studioThat(follows: Follows = {}): FakeStudio {
  const { drops = true, back = true, marked = true, announced = true } = follows;
  // What the rail and the live region show once the file is back.
  const afterRestore: readonly (readonly [string, boolean])[] = [
    [codeOnRail, back],
    [codeAppeared, back && marked],
    [codeAnnounced, back && announced],
  ];
  const studio = fakeStudio("Acme");
  button(studio, "main", "Library");
  studio.elements.set(codeOnRail, 1);
  studio.scriptAnswers.push(...(follows.answers ?? [{ kept: fileText }, "restored"]));
  const runAsync = studio.context.driver.runAsync;
  studio.context.driver.runAsync = async (script, args) => {
    const answer = await runAsync(script, args);
    if (answer === "restored") {
      for (const [xpath, shown] of afterRestore) studio.elements.set(xpath, shown ? 1 : 0);
    } else if (typeof answer === "object" && drops) {
      studio.elements.set(codeOnRail, 0);
    }
    return answer;
  };
  return studio;
}

verifies("studio-click-test.rail-front-step", () => {
  it("runs right before Code's page step, which reads the rail after the file is back", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("rail-front")).toBe(ids.indexOf("code-page") - 1);
  });

  it("removes the demo's one code file, which the Acme example still holds alone", async () => {
    const folder = demoCodeFile.slice(0, demoCodeFile.indexOf("/"));
    const files = await readdir(new URL(`examples/acme/${folder}/`, repo));
    expect(files.map((name) => `${folder}/${name}`)).toEqual([demoCodeFile]);
  });

  it("passes when Code leaves the rail and comes back marked as appeared", async () => {
    const studio = studioThat();
    await expect(railFront.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toContain("Library");
    // The second script writes back the text the first one read.
    expect(studio.scripts).toEqual([
      [demoCodeFile, ""],
      [demoCodeFile, fileText],
    ]);
  });

  it("sends the window its focus event after each change of the folder", async () => {
    const studio = studioThat();
    await railFront.run(studio.context);
    for (const body of studio.scriptBodies) {
      expect(body).toContain('window.dispatchEvent(new Event("focus"))');
    }
    expect(studio.scriptBodies[0]).toContain('invoke("fs_remove"');
    expect(studio.scriptBodies[1]).toContain('invoke("fs_write"');
  });

  it("fails as CODE_STAYED when the rail keeps Code, and writes the file back first", async () => {
    const studio = studioThat({ drops: false });
    await expect(railFront.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "CODE_STAYED",
    });
    expect(studio.scripts.at(-1)).toEqual([demoCodeFile, fileText]);
  });

  it("fails as CODE_NOT_BACK when the rail shows no Code with the file back", async () => {
    const studio = studioThat({ back: false });
    await expect(railFront.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "CODE_NOT_BACK",
    });
  });

  it("fails as NO_FADE_MARK when Code comes back in an entry without the mark", async () => {
    const studio = studioThat({ marked: false });
    await expect(railFront.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_FADE_MARK",
    });
  });

  it("fails as NOT_ANNOUNCED when the live region doesn't say Code is now in the sidebar", async () => {
    const studio = studioThat({ announced: false });
    await expect(railFront.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NOT_ANNOUNCED",
    });
    expect(codeAnnounced).toContain("'Code is now in the sidebar.'");
  });

  it("fails as FILE_NOT_REMOVED when no open demo folder holds the file, and removes nothing", async () => {
    const studio = studioThat({ answers: ["NO_DEMO_FOLDER refused"] });
    const outcome = await railFront.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "FILE_NOT_REMOVED" });
    expect(outcome).toMatchObject({ note: expect.stringContaining("NO_DEMO_FOLDER refused") });
    expect(studio.scripts).toHaveLength(1);
  });

  it("fails as FILE_NOT_RESTORED when the file can't be written back", async () => {
    const studio = studioThat({ answers: [{ kept: fileText }, "FAILED refused"] });
    await expect(railFront.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "FILE_NOT_RESTORED",
    });
  });

  it("writes the file back before it passes on an error of its own", async () => {
    const studio = studioThat();
    const count = studio.context.driver.count;
    let hidden = false;
    const runAsync = studio.context.driver.runAsync;
    studio.context.driver.runAsync = async (script, args) => {
      hidden = true;
      return runAsync(script, args);
    };
    studio.context.driver.count = async (xpath) => {
      if (hidden && xpath === codeOnRail && studio.scripts.length === 1) throw new Error("gone");
      return count(xpath);
    };
    await expect(railFront.run(studio.context)).rejects.toThrow("gone");
    expect(studio.scripts.at(-1)).toEqual([demoCodeFile, fileText]);
  });

  it("fails when the rail lacks Library or Code at the start", async () => {
    const noLibrary = fakeStudio("Acme");
    await expect(railFront.run(noLibrary.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIBRARY_IN_RAIL",
    });
    const noCode = fakeStudio("Acme");
    button(noCode, "main", "Library");
    await expect(railFront.run(noCode.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CODE_IN_RAIL",
    });
  });
});
