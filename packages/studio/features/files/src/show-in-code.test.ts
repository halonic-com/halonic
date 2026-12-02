import type { ItemRef } from "@halonicjs/studio-shell";
import type { FileWithErrors } from "@halonicjs/studio-shell/feature";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { brokenFileActions } from "./broken-file-actions.ts";
import { codePageItem } from "./code-page.ts";
import { takeFilesRevealRequests } from "./reveal-request.ts";
import { showInCode } from "./show-in-code.ts";

afterEach(() => takeFilesRevealRequests(() => "shown")());

const brokenWriter: FileWithErrors = {
  path: "hubs/support/agents/writer.agent.yaml",
  kind: "agent",
  hub: "support",
  id: "writer",
  name: "writer.agent.yaml",
  loaded: false,
  firstError: { line: 2, col: 7, reason: "A value has a colon in it." },
  errors: 1,
};

/** The path the tree is asked to show next, taken as a tree on screen would take it. */
function revealed(): string | undefined {
  let path: string | undefined;
  takeFilesRevealRequests((asked) => {
    path = asked;
    return "shown";
  })();
  return path;
}

verifies("files.code-page", () => {
  it("opens Code's page and asks its list column to show the path", async () => {
    const opened: ItemRef[] = [];
    const answer = showInCode((item) => opened.push(item), "docs");

    expect(opened).toEqual([codePageItem]);
    expect(revealed()).toBe("docs");
    expect(await answer).toBe("shown");
  });

  it("shows a broken file in Code's list column from its row's Show in Files", () => {
    const opened: ItemRef[] = [];
    const services = { find: () => undefined };
    const actions = brokenFileActions(
      { openItem: (item: ItemRef) => opened.push(item), services } as never,
      null,
    );

    actions.showInFiles?.(brokenWriter);

    expect(opened).toEqual([codePageItem]);
    expect(revealed()).toBe(brokenWriter.path);
  });
});
