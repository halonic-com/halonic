import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FakeHost, ok, refused } from "./fake-host.test-helper.ts";
import { AgentHostPluginList } from "./plugin-list.ts";

const route = "GET /v1/plugins/list";

verifies("agent-host-client.plugin-list", () => {
  describe("list", () => {
    it("asks the host with no body and answers its plugins", async () => {
      const plugins = [
        { id: "acme", trusted: true },
        { id: "zeta", trusted: false },
      ];
      const host = new FakeHost().answer(route, ok({ plugins }));

      expect(await new AgentHostPluginList(host).list()).toEqual(plugins);
      expect(host.calls).toEqual([{ route, body: undefined }]);
    });

    it("fails with answer_invalid for an extra field or a trust that isn't a boolean", async () => {
      for (const body of [
        { plugins: [{ id: "acme", trusted: true, path: "plugins/acme" }] },
        { plugins: [{ id: "acme", trusted: "yes" }] },
        {},
      ]) {
        const host = new FakeHost().answer(route, ok(body));
        await expect(new AgentHostPluginList(host).list()).rejects.toMatchObject({
          kind: "answer_invalid",
        });
      }
    });

    it("fails with the host's kind when it serves no list", async () => {
      const host = new FakeHost().answer(route, refused(404, "not_found", "x"));

      await expect(new AgentHostPluginList(host).list()).rejects.toMatchObject({
        status: 404,
        kind: "not_found",
      });
    });
  });
});
