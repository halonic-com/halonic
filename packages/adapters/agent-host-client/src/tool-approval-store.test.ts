import {
  isUnreadableToolApprovalError,
  type ToolApproval,
  type WaitingVersion,
} from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FakeHost, ok, refused } from "./fake-host.test-helper.ts";
import { AgentHostToolApprovalStore } from "./tool-approval-store.ts";
import { AgentHostError } from "./transport.ts";

const key = { location: "/work/acme", source: "notes", name: "lookup" };
const approval: ToolApproval = {
  ...key,
  server: { kind: "http", url: "https://notes.example.com/mcp", headers: null },
  fingerprint: `htl1:${"a".repeat(64)}`,
  tool: { name: "notes__lookup", description: "Finds a note.", parameters: { type: "object" } },
  approvedAt: "2026-11-30T09:00:00.000Z",
};
const version: WaitingVersion = {
  fingerprint: `htl1:${"b".repeat(64)}`,
  firstSeenAt: "2026-11-30T08:00:00.000Z",
};

const unreadable = (toolName: string | null) => ({
  status: 409,
  body: {
    error: {
      kind: "approval_unreadable",
      message: "An approval of this source can't be read.",
      source: "notes",
      toolName,
    },
  },
});

verifies("agent-host-client.tool-approval-store", () => {
  describe("get and list", () => {
    it("gives the approval the host answers, sending only the key", async () => {
      const host = new FakeHost().answer("POST /v1/tool-approvals/get", ok({ approval }));
      expect(await new AgentHostToolApprovalStore(host).get({ ...approval })).toEqual(approval);
      expect(host.calls).toEqual([{ route: "POST /v1/tool-approvals/get", body: key }]);
    });

    it("answers null when the host has none", async () => {
      const host = new FakeHost().answer("POST /v1/tool-approvals/get", ok({ approval: null }));
      expect(await new AgentHostToolApprovalStore(host).get(key)).toBeNull();
    });

    it("refuses an approval of another tool or source", async () => {
      const other = { ...approval, name: "search" };
      const host = new FakeHost()
        .answer("POST /v1/tool-approvals/get", ok({ approval: other }))
        .answer("POST /v1/tool-approvals/list", ok({ approvals: [{ ...approval, source: "x" }] }));
      const store = new AgentHostToolApprovalStore(host);
      await expect(store.get(key)).rejects.toThrow(/isn't for this source and tool/u);
      await expect(store.list(key.location, key.source)).rejects.toThrow(/isn't for this source/u);
    });

    it("lists a source's approvals", async () => {
      const host = new FakeHost().answer(
        "POST /v1/tool-approvals/list",
        ok({ approvals: [approval] }),
      );
      expect(await new AgentHostToolApprovalStore(host).list(key.location, key.source)).toEqual([
        approval,
      ]);
      expect(host.calls[0]?.body).toEqual({ location: key.location, source: key.source });
    });

    it("throws the port's error, naming the tool, for an unreadable approval", async () => {
      const host = new FakeHost()
        .answer("POST /v1/tool-approvals/get", unreadable("lookup"))
        .answer("POST /v1/tool-approvals/list", unreadable(null));
      const store = new AgentHostToolApprovalStore(host);
      const got = await store.get(key).catch((error: unknown) => error);
      const listed = await store.list(key.location, key.source).catch((error: unknown) => error);

      expect(isUnreadableToolApprovalError(got)).toBe(true);
      expect(got).toMatchObject({ location: "/work/acme", source: "notes", toolName: "lookup" });
      expect(isUnreadableToolApprovalError(listed)).toBe(true);
      expect(listed).toMatchObject({ toolName: null });
    });

    it("throws the host's refusal for any other answer", async () => {
      const host = new FakeHost().answer(
        "POST /v1/tool-approvals/list",
        refused(404, "unknown_workspace", "The agent host was not told to serve this workspace."),
      );
      const error = await new AgentHostToolApprovalStore(host)
        .list(key.location, key.source)
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(AgentHostError);
      expect(error).toMatchObject({ status: 404, kind: "unknown_workspace" });
    });

    it("reads a 409 of another shape as the host's refusal", async () => {
      const host = new FakeHost().answer(
        "POST /v1/tool-approvals/get",
        refused(409, "conflict", "Something else."),
      );
      await expect(new AgentHostToolApprovalStore(host).get(key)).rejects.toMatchObject({
        kind: "conflict",
      });
    });
  });

  describe("changes", () => {
    it("approves the whole approval and revokes by the key alone", async () => {
      const host = new FakeHost()
        .answer("POST /v1/tool-approvals/approve", ok({}))
        .answer("POST /v1/tool-approvals/revoke", ok({}));
      const store = new AgentHostToolApprovalStore(host);
      await store.approve(approval);
      await store.revoke(approval);
      expect(host.calls).toEqual([
        { route: "POST /v1/tool-approvals/approve", body: { approval } },
        { route: "POST /v1/tool-approvals/revoke", body: key },
      ]);
    });

    it("notes a waiting version and gives back the versions", async () => {
      const host = new FakeHost().answer(
        "POST /v1/tool-approvals/note-waiting",
        ok({ versions: [version] }),
      );
      expect(await new AgentHostToolApprovalStore(host).noteWaiting(key, version)).toEqual([
        version,
      ]);
      expect(host.calls[0]?.body).toEqual({ ...key, version });
    });

    it("asks the host to forget what waits except the listed names", async () => {
      const host = new FakeHost().answer("POST /v1/tool-approvals/forget-waiting", ok({}));
      const store = new AgentHostToolApprovalStore(host);
      await store.forgetWaitingExcept(key.location, key.source, ["lookup"]);
      expect(host.calls).toEqual([
        {
          route: "POST /v1/tool-approvals/forget-waiting",
          body: { location: key.location, source: key.source, listedNames: ["lookup"] },
        },
      ]);
    });

    it("lists what waits, and refuses an answer of another shape", async () => {
      const tools = [{ name: "lookup", versions: [version] }];
      const host = new FakeHost().answer("POST /v1/tool-approvals/waiting", ok({ tools }));
      expect(await new AgentHostToolApprovalStore(host).waiting(key.location, key.source)).toEqual(
        tools,
      );

      const broken = new FakeHost().answer("POST /v1/tool-approvals/waiting", ok({ tools: "x" }));
      await expect(
        new AgentHostToolApprovalStore(broken).waiting(key.location, key.source),
      ).rejects.toMatchObject({ kind: "answer_invalid" });
    });
  });
});
