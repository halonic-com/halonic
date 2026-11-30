import { describe, expect, it } from "vitest";
import { FakeFileShell, notText } from "./fake-file-shell.test-helper.ts";

const acme = "/workspaces/acme";

// The fake answers `fs_remove` as the shell does, `"not-text"` included,
// though no adapter here sends it since the tool approvals left (HAL-21569).
describe("FakeFileShell", () => {
  it("removes a file that isn't text only when told it isn't", async () => {
    const shell = new FakeFileShell({ opened: [acme] });
    shell.files.set("logo.png", notText);

    const kept = await shell.invoke("fs_remove", {
      workspace: acme,
      path: "logo.png",
      expected: "absent",
    });
    expect(kept).toMatchObject({ status: "changed-on-disk" });
    expect(shell.files.has("logo.png")).toBe(true);

    const removed = await shell.invoke("fs_remove", {
      workspace: acme,
      path: "logo.png",
      expected: "not-text",
    });
    expect(removed).toEqual({ status: "removed" });
    expect(shell.files.has("logo.png")).toBe(false);
  });
});
