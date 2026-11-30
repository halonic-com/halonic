import type { InboxItem } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Desktop, startDesktop } from "../messaging/desktop-messaging.test-helper.ts";
import { answered, approve, risky } from "../messaging/risky-answer.test-helper.ts";
import { online, phoneAnswers } from "./phone-answer.test-helper.ts";
import { phoneWorkspaceMessaging } from "./phone-workspace.ts";

let desktop: Desktop | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await desktop?.close();
  desktop = undefined;
});

/** Iris's hire, whose variables hold a plain `LD_PRELOAD`, as the Paperclip provider maps it. */
const hire: InboxItem = risky("hire", "Hire an agent", {
  reach: {
    agent: "Iris",
    adapter: "process",
    env: [{ name: "LD_PRELOAD", bindsSecret: false, denied: true }],
  },
});

const reject = { kind: "option", option: "reject" } as const;

verifies("agent-host.risky-answer-denied", () => {
  describe("a paired phone's answer", () => {
    it("refuses the phone's approve of a hire with a denied variable, read fresh, and lets Reject through", async () => {
      desktop = await startDesktop();
      const workspace = await desktop.messaging.of(desktop.workspace);
      if (workspace === undefined) throw new Error("The helper's workspace isn't served.");
      // The cache still holds the item without its reach; only the fresh read shows the denied variable.
      const { reach: _reach, ...stale } = hire;
      vi.spyOn(workspace.messaging, "listInboxItems").mockResolvedValue([stale]);
      vi.spyOn(workspace.messaging, "listSources").mockResolvedValue([online]);
      const fresh = vi.spyOn(workspace, "freshInboxItem").mockResolvedValue(hire);
      const answer = vi.spyOn(workspace.messaging, "answer").mockResolvedValue(answered);
      const view = phoneWorkspaceMessaging(async () => workspace);

      expect(JSON.stringify(await phoneAnswers(view, hire.id, approve))).toContain("bad-answer");
      expect(fresh).toHaveBeenCalledWith(hire.id);
      expect(answer).not.toHaveBeenCalled();
      expect(JSON.stringify(await phoneAnswers(view, hire.id, reject))).not.toContain("refused");
      expect(answer).toHaveBeenCalledOnce();
    });
  });
});
