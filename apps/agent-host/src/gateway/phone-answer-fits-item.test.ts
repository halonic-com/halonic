import type { InboxItem } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Desktop, startDesktop } from "../messaging/desktop-messaging.test-helper.ts";
import { answered, risky } from "../messaging/risky-answer.test-helper.ts";
import { online, phoneAnswers } from "./phone-answer.test-helper.ts";
import { phoneWorkspaceMessaging } from "./phone-workspace.ts";

let desktop: Desktop | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await desktop?.close();
  desktop = undefined;
});

/** A Paperclip approval as the provider maps it: Request changes requires a note. */
const approval: InboxItem = risky("approval", "Raise the acme budget?", {
  options: [
    { id: "approve", label: "Approve" },
    { id: "reject", label: "Reject", declines: true },
    {
      id: "request-changes",
      label: "Request changes",
      declines: true,
      noteRequired: true,
      noteLabel: "What should change?",
    },
  ],
});

verifies("agent-host.answer-fits-item", () => {
  describe("a paired phone's answer", () => {
    // The phone draws Request changes as a plain button for now, so it sends it without the note.
    it("refuses Request changes without its note and passes it on with one", async () => {
      desktop = await startDesktop();
      const workspace = await desktop.messaging.of(desktop.workspace);
      if (workspace === undefined) throw new Error("The helper's workspace isn't served.");
      vi.spyOn(workspace.messaging, "listInboxItems").mockResolvedValue([approval]);
      vi.spyOn(workspace.messaging, "listSources").mockResolvedValue([online]);
      vi.spyOn(workspace, "freshInboxItem").mockResolvedValue(approval);
      const answer = vi.spyOn(workspace.messaging, "answer").mockResolvedValue(answered);
      const view = phoneWorkspaceMessaging(async () => workspace);
      const bare = { kind: "option", option: "request-changes" } as const;
      const noted = { ...bare, note: "Keep it under 500 euros." };

      expect(JSON.stringify(await phoneAnswers(view, approval.id, bare))).toContain("bad-answer");
      expect(answer).not.toHaveBeenCalled();
      expect(JSON.stringify(await phoneAnswers(view, approval.id, noted))).not.toContain("refused");
      expect(answer).toHaveBeenCalledOnce();
    });
  });
});
