import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { fakeStudio } from "../fake-studio.test-helper.ts";
import { railWaitingCount } from "./rail-waiting-count.ts";

const inboxWithCount =
  "//nav[@aria-label='Apps']//*[starts-with(@aria-label, 'Inbox, ') and contains(@aria-label, ' waiting')]";
const inboxAlone = "//nav[@aria-label='Apps']//*[@aria-label='Inbox']";

verifies("studio-click-test.rail-count-step", () => {
  it("passes when the rail's Inbox is named with its waiting count, then gives the size back", async () => {
    const studio = fakeStudio("Acme");
    studio.elements.set(inboxWithCount, 1);
    await expect(railWaitingCount.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("waits for the facts to count the waiting reply", async () => {
    const studio = fakeStudio("Acme");
    const context = {
      ...studio.context,
      sleep: async () => {
        studio.elements.set(inboxWithCount, 1);
      },
    };
    await expect(railWaitingCount.run(context)).resolves.toEqual({ passed: true });
  });

  it("fails as NO_RAIL_COUNT when the Inbox keeps its name alone", async () => {
    const studio = fakeStudio("Acme");
    studio.elements.set(inboxAlone, 1);
    await expect(railWaitingCount.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RAIL_COUNT",
    });
  });

  it("fails as NO_INBOX_IN_RAIL when the rail has no Inbox, and gives the size back", async () => {
    const studio = fakeStudio("Acme");
    await expect(railWaitingCount.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_INBOX_IN_RAIL",
    });
    expect(studio.resizes).toHaveLength(2);
  });
});
