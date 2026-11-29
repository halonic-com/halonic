import { type FolderFacts, phonePlaceTops } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { messengerRailEntry } from "./rail-entry.ts";

const workspaceProject: FolderFacts = {
  kind: "workspace-project",
  hasItems: true,
  hasCodeFolderInside: false,
  git: "repository",
  runsRecorded: false,
  waitingCount: 0,
};

verifies("messenger.rail-entry", () => {
  it("shows for a workspace project", () => {
    expect(messengerRailEntry.shows(workspaceProject)).toBe(true);
  });

  it("doesn't show for a code folder without items", () => {
    expect(
      messengerRailEntry.shows({ ...workspaceProject, kind: "code-folder", hasItems: false }),
    ).toBe(false);
  });

  it("shows for a code folder with items", () => {
    expect(messengerRailEntry.shows({ ...workspaceProject, kind: "code-folder" })).toBe(true);
  });

  it("opens no page yet, or the page the phone's Messenger tab reads", () => {
    // The phone's bottom navigation shows Messenger's tab only while the entry opens this page
    // (`shell.phone-bars`). An entry that opened any other page would leave the phone without its
    // Messenger tab while every shell test stayed green, so this is where it fails.
    expect([undefined, phonePlaceTops.messenger.key]).toContain(messengerRailEntry.opens);
  });
});
