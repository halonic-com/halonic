// The Build chat's tools in a code folder, whose items are in `.halonic/`
// (HAL-22574): the chat that "Add an agent to this folder" starts writes the
// agent there, and Halonic's own data stays out of reach.

import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { chatTools } from "../testing/call-tool.test-helper.ts";
import { testWorkspace } from "../testing/test-workspace.test-helper.ts";

const clerk = ".halonic/agents/clerk.agent.yaml";
const review = ".halonic/review/files/0123abcd.json";
const cantRead = (path: string) => `Couldn't read ${path}: it can't be read.`;
const cantWrite = (path: string) => `Couldn't change ${path}: it can't be written to.`;

verifies("app.assistant-no-git-or-halonic", () => {
  describe("in an acme code folder", () => {
    it.each([true, false])(
      "propose_file writes an agent in .halonic/agents/ (trusted: %s)",
      async (trusted) => {
        const workspace = testWorkspace({ "src/index.ts": "export {};\n" }, trusted, "code-folder");
        const call = chatTools(workspace);
        const answer = await call("propose_file", {
          path: clerk,
          content: "name: Clerk\n",
          why: "x",
        });
        expect(answer).not.toBe(cantWrite(clerk));
        expect(workspace.store.files.get(clerk)).toBe("name: Clerk\n");
      },
    );

    it("refuses to read, list or write Halonic's own data", async () => {
      const workspace = testWorkspace(
        { [review]: "{}\n", [clerk]: "name: Clerk\n" },
        true,
        "code-folder",
      );
      const call = chatTools(workspace);
      expect(await call("read_file", { path: review })).toBe(cantRead(review));
      expect(await call("list_files", { under: ".halonic/review" })).toBe(
        cantRead(".halonic/review"),
      );
      expect(await call("list_files", { under: ".halonic" })).toBe(clerk);
      expect(await call("propose_file", { path: review, content: "{}\n", why: "x" })).toBe(
        cantWrite(review),
      );
      expect(workspace.store.files.get(review)).toBe("{}\n");
    });
  });

  it("still refuses .halonic/agents/ in a workspace project", async () => {
    const workspace = testWorkspace({});
    const call = chatTools(workspace);
    expect(await call("propose_file", { path: clerk, content: "name: Clerk\n", why: "x" })).toBe(
      cantWrite(clerk),
    );
    expect(workspace.store.files.has(clerk)).toBe(false);
  });
});
