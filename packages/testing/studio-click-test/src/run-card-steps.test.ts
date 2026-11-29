import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { cardStudio, shellApprove, statusOf } from "./card-studio.test-helper.ts";
import { joinCard, secretCard, toolCard, toolOptionLabels } from "./run-fixtures.ts";
import { cardJoin, cardSecret, cardTool } from "./steps/run-cards.ts";
import { seedNames } from "./test-paperclip.ts";
import { buttonLabels } from "./words.ts";

/** What the fake Paperclip leaves for an approved tool call: accepted, with the tool run. */
const toolRan = {
  status: "accepted",
  result: { toolAction: { status: "executed" } },
  confirms: true,
};

verifies("studio-click-test.run-card-steps", () => {
  describe("the tool call step", () => {
    it("approves in the Inbox, confirmed in the shell, and rejects in the chat", async () => {
      const studio = cardStudio(
        toolCard,
        { [toolOptionLabels.approve]: toolRan },
        { [toolOptionLabels.reject]: { status: "rejected" } },
      );
      await expect(cardTool.run(studio.context)).resolves.toEqual({ passed: true });
      expect(statusOf(studio, "inbox-tool")).toBe("accepted");
      expect(statusOf(studio, "messenger-tool")).toBe("rejected");
      expect(studio.shellPresses).toEqual([shellApprove]);
    });

    it("fails as WRONG_ANSWER when Paperclip accepted the call without running it", async () => {
      const studio = cardStudio(
        toolCard,
        { [toolOptionLabels.approve]: { status: "accepted", confirms: true } },
        { [toolOptionLabels.reject]: { status: "rejected" } },
      );
      await expect(cardTool.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_ANSWER",
        note: expect.stringMatching(/^Inbox:/),
      });
    });

    it("fails as NO_DETAILS when only Paperclip's own lines name the tool", async () => {
      const studio = cardStudio(
        toolCard,
        { [toolOptionLabels.approve]: toolRan },
        { [toolOptionLabels.reject]: { status: "rejected" } },
        { withoutDetails: true },
      );
      await expect(cardTool.run(studio.context)).resolves.toMatchObject({
        code: "NO_DETAILS",
        note: expect.stringMatching(/^Inbox: No Tool: Remote fixture echo\./),
      });
    });

    it("opens the agent's bundled row again when it first shows another card", async () => {
      const studio = cardStudio(
        toolCard,
        { [toolOptionLabels.approve]: toolRan },
        { [toolOptionLabels.reject]: { status: "rejected" } },
        { otherRows: 1 },
      );
      await expect(cardTool.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.rowOpens).toBe(2);
    });
  });

  describe("the secret proposal step", () => {
    it("approves in the Inbox, confirmed in the shell, and rejects in the chat", async () => {
      const studio = cardStudio(
        secretCard,
        { [buttonLabels.approve.text]: { status: "approved", confirms: true } },
        { [buttonLabels.reject.text]: { status: "rejected" } },
      );
      await expect(cardSecret.run(studio.context)).resolves.toEqual({ passed: true });
      expect(statusOf(studio, "inbox-secret")).toBe("approved");
      expect(statusOf(studio, "messenger-secret")).toBe("rejected");
    });

    it("finds the Inbox copy in the agent's bundled row, as its chat isn't listed (run 46207616901)", async () => {
      const studio = cardStudio(
        secretCard,
        { [buttonLabels.approve.text]: { status: "approved", confirms: true } },
        { [buttonLabels.reject.text]: { status: "rejected" } },
      );
      await cardSecret.run(studio.context);
      expect(studio.clicks).toContain(seedNames.agent);
      expect(studio.rowOpens).toBe(1);
    });
  });

  describe("the join request step", () => {
    it("approves in the Inbox and opens no Messenger window", async () => {
      const studio = cardStudio(
        joinCard,
        { [buttonLabels.approve.text]: { status: "approved", confirms: true } },
        {},
      );
      await expect(cardJoin.run(studio.context)).resolves.toEqual({ passed: true });
      expect(statusOf(studio, "inbox-join")).toBe("approved");
      expect(studio.shortcuts).toEqual([]);
    });

    it("fails as NO_SHELL_CONFIRMATION, leaving it pending, with no shell dialog", async () => {
      const studio = cardStudio(
        joinCard,
        { [buttonLabels.approve.text]: { status: "approved", confirms: true } },
        {},
      );
      const noDialog = async () => 'No "Approve this?" dialog with Approve showed.';
      Object.assign(studio.context, { pressShellDialog: noDialog });
      await expect(cardJoin.run(studio.context)).resolves.toMatchObject({
        code: "NO_SHELL_CONFIRMATION",
        note: expect.stringMatching(/^Inbox:/),
      });
      expect(statusOf(studio, "inbox-join")).toBe("pending");
    });
  });
});
