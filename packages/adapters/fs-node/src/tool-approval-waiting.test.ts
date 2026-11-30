import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ToolApprovalKey } from "@halonicjs/ports";
import { toolApproval, waitingVersion } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterAll, expect, it } from "vitest";
import { removeTempFolders, tempFolder } from "./temp-folder.test-helper.ts";
import { folderFor } from "./tool-approval-files.test-helper.ts";
import { FileToolApprovalStore } from "./tool-approval-store.ts";

afterAll(removeTempFolders);

const lookup: ToolApprovalKey = { location: "/workspaces/acme", source: "notes", name: "lookup" };
const append: ToolApprovalKey = { ...lookup, name: "append" };

verifies("fs-node.tool-approval-waiting", () => {
  it("a new store lists every waiting tool, by name", async () => {
    const root = await tempFolder();
    const writer = new FileToolApprovalStore(root);
    await writer.noteWaiting(lookup, waitingVersion(1));
    await writer.noteWaiting(lookup, waitingVersion(2, 1));
    await writer.noteWaiting(append, waitingVersion(3));

    const waiting = await new FileToolApprovalStore(root).waiting(lookup.location, lookup.source);

    expect(waiting).toEqual([
      { name: "append", versions: [waitingVersion(3)] },
      { name: "lookup", versions: [waitingVersion(1), waitingVersion(2, 1)] },
    ]);
  });

  it("an approved tool waits no more", async () => {
    const store = new FileToolApprovalStore(await tempFolder());
    await store.noteWaiting(lookup, waitingVersion(1));
    await store.approve(toolApproval());

    expect(await store.waiting(lookup.location, lookup.source)).toEqual([]);
  });

  it("a source with no folder lists none and makes none", async () => {
    const root = await tempFolder();

    expect(await new FileToolApprovalStore(root).waiting(lookup.location, "notes")).toEqual([]);
    expect(await readdir(root)).toEqual([]);
  });

  it("a damaged waiting file lists none", async () => {
    const root = await tempFolder();
    const store = new FileToolApprovalStore(root);
    await store.noteWaiting(lookup, waitingVersion(1));
    await writeFile(join(folderFor(root, lookup), "waiting.json"), "{", "utf8");

    expect(await store.waiting(lookup.location, lookup.source)).toEqual([]);
  });

  it("a newer Halonic's waiting file throws, unchanged", async () => {
    const root = await tempFolder();
    const store = new FileToolApprovalStore(root);
    await store.noteWaiting(lookup, waitingVersion(1));
    const file = join(folderFor(root, lookup), "waiting.json");
    const newer = (await readFile(file, "utf8")).replace('"format": 1', '"format": 2');
    await writeFile(file, newer, "utf8");

    await expect(store.waiting(lookup.location, lookup.source)).rejects.toThrow(/newer Halonic/u);
    expect(await readFile(file, "utf8")).toBe(newer);
  });

  it("a store folder inside the workspace is refused", async () => {
    const workspace = await tempFolder();
    const store = new FileToolApprovalStore(join(workspace, ".halonic", "tool-approvals"));

    await expect(store.waiting(workspace, "notes")).rejects.toThrow(/inside the workspace/u);
  });
});
