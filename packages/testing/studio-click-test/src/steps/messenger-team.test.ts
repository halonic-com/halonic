import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { screenText } from "../words.ts";
import { messengerTeam, messengerTeamParts as parts } from "./messenger-team.ts";

/** How the fake Messenger strays from the app's; it strays in nothing by default. */
interface Strays {
  /** The rail has no Messenger. */
  readonly noRailEntry?: boolean;
  /** The list column has no Team. */
  readonly noTeam?: boolean;
  /** The Team row says nothing the agent does. */
  readonly noStatus?: boolean;
  /** The window still shows the sidebar's Team group. */
  readonly teamGroup?: boolean;
}

/** A demo whose rail opens Messenger's list with the Team as the app does, but for `strays`. */
function studioWithTeam(strays: Strays = {}): { studio: FakeStudio; context: StepContext } {
  const studio = fakeStudio("Acme");
  let onMessenger = false;
  button(studio, "main", screenText.library.text, () => {
    onMessenger = false;
  });
  if (strays.noRailEntry !== true) {
    button(studio, "main", screenText.messenger.text, () => {
      onMessenger = true;
    });
  }
  const counts = (): Map<string, number> => {
    if (!onMessenger) return new Map();
    const team = strays.noTeam === true ? 0 : 1;
    return new Map([
      [parts.agentRow, team],
      [parts.agentStatus, strays.noStatus === true ? 0 : team],
      [parts.teamGroup, strays.teamGroup === true ? 1 : 0],
    ]);
  };
  const driver = {
    ...studio.context.driver,
    count: async (xpath: string) => counts().get(xpath) ?? 0,
  };
  return { studio, context: { ...studio.context, driver } };
}

verifies("studio-click-test.messenger-team-step", () => {
  it("passes with the agent's Team row and its status, then opens Library and gives the size back", async () => {
    const { studio, context } = studioWithTeam();

    await expect(messengerTeam.run(context)).resolves.toEqual({ passed: true });
    expect(studio.clicks.slice(-2)).toEqual([screenText.messenger.text, screenText.library.text]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_MESSENGER_IN_RAIL when the rail has no Messenger", async () => {
    const { context } = studioWithTeam({ noRailEntry: true });

    await expect(messengerTeam.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_MESSENGER_IN_RAIL",
    });
  });

  it("fails as NO_TEAM_ROW without a Team, and still opens Library", async () => {
    const { studio, context } = studioWithTeam({ noTeam: true });

    await expect(messengerTeam.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_TEAM_ROW",
    });
    expect(studio.clicks.at(-1)).toBe(screenText.library.text);
  });

  it("fails as NO_STATUS when the row says nothing the agent does", async () => {
    const { context } = studioWithTeam({ noStatus: true });

    await expect(messengerTeam.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_STATUS",
    });
  });

  it("fails as TEAM_GROUP_SHOWN while the window still shows the Team group", async () => {
    const { context } = studioWithTeam({ teamGroup: true });

    await expect(messengerTeam.run(context)).resolves.toMatchObject({
      passed: false,
      code: "TEAM_GROUP_SHOWN",
    });
  });

  it("runs just after the Messenger's account pins and needs the message step", () => {
    const ids = clickTestSteps.map((step) => step.id);

    expect(ids.indexOf("messenger-team")).toBe(ids.indexOf("messenger-account-pins") + 1);
    expect(messengerTeam.needs).toEqual(["messenger-send"]);
    expect(messengerTeam.requirements).toEqual(["messenger.team-list"]);
  });

  it("runs while Paperclip is connected, before Disconnect, as the Team lists its agents (HAL-22081)", () => {
    const ids = clickTestSteps.map((step) => step.id);

    expect(ids.indexOf("messenger-team")).toBeGreaterThan(ids.indexOf("messenger-send"));
    expect(ids.indexOf("messenger-team")).toBeLessThan(ids.indexOf("disconnect"));
  });
});
