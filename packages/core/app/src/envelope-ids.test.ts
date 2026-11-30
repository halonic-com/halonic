import type { Digest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { openWorkspace } from "./open-workspace.ts";
import { TestDefinitionStore } from "./testing/memory-definition-store.ts";
import { WorkspaceScope } from "./workspace-scope.ts";

/** SHA-256 from Web Crypto, as the platform's `Digest` adapter gives it. */
const digest: Digest = {
  async sha256(data) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)));
  },
};

/** The id of the first envelope a workspace opened through `openWorkspace` sends. */
async function firstIdOpenedWith(openId?: string): Promise<{ id: string; location: string }> {
  const store = new TestDefinitionStore({}, digest);
  const scope = openWorkspace({
    store,
    reviewRecords: new TestDefinitionStore({}, digest),
    digest,
    isTrusted: () => true,
    onListenerError: (error) => {
      throw error;
    },
    ...(openId === undefined ? {} : { openId }),
  });
  const ids: string[] = [];
  scope.events.subscribe(({ id }) => ids.push(id));
  scope.events.emit("files.saved", { paths: [] });
  await scope.close();
  return { id: ids[0] ?? "", location: store.location };
}

verifies("app.envelope-ids", () => {
  it("keeps ids unique when a workspace is closed and opened again with a new open id", async () => {
    const ids: string[] = [];
    for (const openId of ["first", "second"]) {
      const scope = new WorkspaceScope({ location: "acme", onListenerError: () => {}, openId });
      scope.events.subscribe(({ id }) => ids.push(id));
      scope.events.emit("files.saved", { paths: ["agents/a.yaml"] });
      await scope.close();
    }
    expect(ids).toEqual(["acme#first:1", "acme#first:2", "acme#second:1", "acme#second:2"]);
  });

  it("passes the open id through openWorkspace", async () => {
    const { id, location } = await firstIdOpenedWith("o1");
    expect(id).toBe(`${location}#o1:1`);
  });

  it("starts ids with the location alone when no open id is passed", async () => {
    const { id, location } = await firstIdOpenedWith();
    expect(id).toBe(`${location}:1`);
  });
});
