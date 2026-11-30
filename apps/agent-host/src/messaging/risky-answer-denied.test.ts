import type { InboxItem } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerDigest } from "./answer-confirmation.ts";
import { acme, type Desktop, startDesktop, testKey } from "./desktop-messaging.test-helper.ts";
import { answered, approve, risky } from "./risky-answer.test-helper.ts";

let desktop: Desktop | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await desktop?.close();
  desktop = undefined;
});

const refused = { status: 200, body: { result: { outcome: "refused", reason: "bad-answer" } } };

/** Iris's hire, whose variables hold a plain `LD_PRELOAD`, as the Paperclip provider maps it. */
const hire: InboxItem = risky("hire", "Hire an agent", {
  reach: {
    agent: "Iris",
    adapter: "process",
    env: [
      { name: "LD_PRELOAD", bindsSecret: false, denied: true },
      { name: "ACME_DEPLOY_TOKEN", bindsSecret: true },
    ],
  },
});

verifies("agent-host.risky-answer-denied", () => {
  describe("an approve that sets a variable on row C5's deny list", () => {
    it("refuses the approve of Paperclip's binding proposal for env.NODE_OPTIONS, sending nothing", async () => {
      desktop = await startDesktop();
      const on = desktop;
      on.paperclip.servesInbox = true;
      on.paperclip.secretProposals = [
        {
          id: "5e000000-0000-4000-8000-000000000001",
          kind: "binding",
          status: "pending",
          secretName: "Acme deploy token",
          target: { id: "agent-bo", name: "Bo" },
          configPath: "env.NODE_OPTIONS",
          proposedByAgentId: "agent-ada",
          createdAt: "2026-11-27T09:40:00.000Z",
          updatedAt: "2026-11-27T09:40:00.000Z",
        },
      ];
      await on.paperclipKey.handOver({
        workspace: on.workspace,
        connection: "halonic",
        key: testKey,
        ...acme,
      });
      await on.wait(30_000);
      const item = (await on.studio.listInboxItems()).find((each) => each.risk === "risky");
      expect(item?.reach?.secret?.denied).toBe(true);
      const body = { workspace: on.workspace, item: item?.id, answer: approve };

      expect(await on.transport.request("POST /v1/messaging/answer", body)).toMatchObject(refused);
      const digest = item === undefined ? "" : answerDigest(item, approve);
      const confirmed = await on.shell("POST /v1/messaging/answer-confirmed", { ...body, digest });
      expect(confirmed).toMatchObject(refused);
      expect(on.paperclip.seen.filter((seen) => seen.method === "POST")).toEqual([]);
    });

    it("refuses the approve of a binding proposal whose setting path isn't env.<NAME>", async () => {
      desktop = await startDesktop();
      const on = desktop;
      on.paperclip.servesInbox = true;
      on.paperclip.secretProposals = ["env[NODE_OPTIONS]", "adapterConfig.env.NODE_OPTIONS"].map(
        (configPath, index) => ({
          id: `5e000000-0000-4000-8000-00000000000${index + 2}`,
          kind: "binding",
          status: "pending",
          secretName: "Acme deploy token",
          target: { id: "agent-bo", name: "Bo" },
          configPath,
          proposedByAgentId: "agent-ada",
          createdAt: "2026-11-27T09:40:00.000Z",
          updatedAt: "2026-11-27T09:40:00.000Z",
        }),
      );
      await on.paperclipKey.handOver({
        workspace: on.workspace,
        connection: "halonic",
        key: testKey,
        ...acme,
      });
      await on.wait(30_000);
      const items = (await on.studio.listInboxItems()).filter((each) => each.risk === "risky");
      expect(items.map((each) => each.reach?.envUnreadable)).toEqual([true, true]);

      for (const item of items) {
        const body = { workspace: on.workspace, item: item.id, answer: approve };
        expect(await on.transport.request("POST /v1/messaging/answer", body)).toMatchObject(
          refused,
        );
      }
      expect(on.paperclip.seen.filter((seen) => seen.method === "POST")).toEqual([]);
    });

    it("refuses the approve of a hire with a denied variable, and lets its Reject through", async () => {
      desktop = await startDesktop();
      const started = desktop;
      const workspace = await started.messaging.of(started.workspace);
      if (workspace === undefined) throw new Error("The helper's workspace isn't served.");
      vi.spyOn(workspace.messaging, "listInboxItems").mockResolvedValue([hire]);
      vi.spyOn(workspace, "freshInboxItem").mockResolvedValue(hire);
      const answer = vi.spyOn(workspace.messaging, "answer").mockResolvedValue(answered);
      const send = (option: string) =>
        started.transport.request("POST /v1/messaging/answer", {
          workspace: started.workspace,
          item: hire.id,
          answer: { kind: "option", option },
        });

      expect(await send("approve")).toMatchObject(refused);
      expect(answer).not.toHaveBeenCalled();
      expect(await send("reject")).toMatchObject({ status: 200, body: { result: answered } });
      expect(answer).toHaveBeenCalledOnce();
    });

    it("refuses the approve of a hire whose variables couldn't be read", async () => {
      desktop = await startDesktop();
      const started = desktop;
      const workspace = await started.messaging.of(started.workspace);
      if (workspace === undefined) throw new Error("The helper's workspace isn't served.");
      const unreadable = { ...hire, reach: { agent: "Iris", envUnreadable: true as const } };
      vi.spyOn(workspace.messaging, "listInboxItems").mockResolvedValue([unreadable]);
      vi.spyOn(workspace, "freshInboxItem").mockResolvedValue(unreadable);
      const answer = vi.spyOn(workspace.messaging, "answer").mockResolvedValue(answered);

      const reply = await started.transport.request("POST /v1/messaging/answer", {
        workspace: started.workspace,
        item: hire.id,
        answer: approve,
      });

      expect(reply).toMatchObject(refused);
      expect(answer).not.toHaveBeenCalled();
    });
  });
});
