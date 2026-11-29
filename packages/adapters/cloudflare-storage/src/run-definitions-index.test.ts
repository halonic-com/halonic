import type { DefinitionSource } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import type { HubDefinitions, LoadedFile } from "@halonicjs/workspace";
import { describe, expect, it } from "vitest";
import { DefinitionSnapshotError } from "./definition-snapshot.ts";
import { writeDefinitionSnapshot } from "./definition-snapshot-writer.ts";
import { R2DefinitionSource } from "./r2-definition-source.ts";
import { readRunDefinitionsIndex, runDefinitionsIndexFormat } from "./run-definitions-index.ts";

/** A map-backed bucket, as `webhook-routines.test.ts` uses; the workerd suites prove the real binding. */
class MapBucket {
  readonly objects = new Map<string, string>();

  async put(key: string, value: string | Uint8Array): Promise<void> {
    this.objects.set(key, typeof value === "string" ? value : new TextDecoder().decode(value));
  }

  async get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> {
    const stored = this.objects.get(key);
    return stored === undefined
      ? null
      : { arrayBuffer: async () => new TextEncoder().encode(stored).buffer as ArrayBuffer };
  }
}

/** Hub `acme` with no files of its own: the index only carries it. */
const acme = {
  hubId: "acme",
  settings: null,
  hub: null,
  workflows: {},
  agents: {},
  models: {},
  providers: {},
  runtimes: {},
  skills: {},
  knowledge: {},
  collections: {},
  connectors: {},
} satisfies HubDefinitions;

const files = { "hubs/acme/notes.md": "Orders arrive by mail.\n" };

/** Loaded files as the deployer's loader gives them: the four kinds the index carries, and an agent. */
const providerFile = {
  path: "providers/claude.yaml",
  kind: "provider",
  hub: null,
  value: { id: "claude", type: "anthropic", secret: "anthropic-key", options: {} },
} as unknown as LoadedFile;
const loadedFiles = [
  providerFile,
  { path: "workspace.yaml", kind: "workspace", hub: null, value: { id: "acme" } },
  { path: "hubs/acme/hub.yaml", kind: "hub", hub: "acme", value: { id: "acme" } },
  { path: "hubs/acme/models.yaml", kind: "models", hub: "acme", value: { aliases: {} } },
  { path: "hubs/acme/agents/coder.yaml", kind: "agent", hub: "acme", value: { name: "coder" } },
] as unknown as readonly LoadedFile[];

/** An index in the current format holding the given files. */
function indexWith(indexed: readonly unknown[]): string {
  return JSON.stringify({ format: runDefinitionsIndexFormat, hubs: { acme }, files: indexed });
}

/** A source whose only file is the index; `null` is a snapshot without one. */
function holding(index: string | null): DefinitionSource {
  return { read: async () => index } as Pick<DefinitionSource, "read"> as DefinitionSource;
}

verifies("cloudflare-storage.run-definitions-index", () => {
  describe("the run-definitions index", () => {
    it("reads back the hubs the snapshot was written with, and lists it with no file", async () => {
      const bucket = new MapBucket();
      await writeDefinitionSnapshot(bucket, files, {
        routines: [],
        runDefinitions: { hubs: { acme }, files: [] },
      });
      const source = new R2DefinitionSource(bucket);
      expect(await readRunDefinitionsIndex(source)).toEqual({ hubs: { acme }, files: [] });
      expect(await source.list()).toEqual(Object.keys(files));
    });

    it("refuses a workspace file at the index's own path", async () => {
      const taken = { "run-definitions.index.json": "{}" };
      await expect(
        writeDefinitionSnapshot(new MapBucket(), taken, {
          routines: [],
          runDefinitions: { hubs: {}, files: [] },
        }),
      ).rejects.toThrow(RangeError);
    });

    it("tells a snapshot written without one to deploy again", async () => {
      const bucket = new MapBucket();
      await writeDefinitionSnapshot(bucket, files, { routines: [] });
      await expect(readRunDefinitionsIndex(new R2DefinitionSource(bucket))).rejects.toThrow(
        "Run `halonic deploy` again",
      );
    });

    it("refuses a newer format plainly, and an older one with a deploy again", async () => {
      const newer = JSON.stringify({ format: runDefinitionsIndexFormat + 1, hubs: {} });
      await expect(readRunDefinitionsIndex(holding(newer))).rejects.toThrow(
        `is in format ${runDefinitionsIndexFormat + 1}, newer than this Worker reads`,
      );
      await expect(readRunDefinitionsIndex(holding(newer))).rejects.toThrow("Update Halonic");
      const older = JSON.stringify({ format: 0, hubs: {} });
      await expect(readRunDefinitionsIndex(holding(older))).rejects.toThrow("halonic deploy");
    });

    it("fails for an index that isn't JSON, has no format or doesn't fit", async () => {
      const current = runDefinitionsIndexFormat;
      await expect(readRunDefinitionsIndex(holding("{"))).rejects.toThrow(DefinitionSnapshotError);
      await expect(readRunDefinitionsIndex(holding('{"hubs":{}}'))).rejects.toThrow("no format");
      await expect(
        readRunDefinitionsIndex(holding(JSON.stringify({ format: current, hubs: { acme: {} } }))),
      ).rejects.toThrow("expected shape");
      await expect(
        readRunDefinitionsIndex(
          holding(JSON.stringify({ format: current, hubs: { other: acme }, files: [] })),
        ),
      ).rejects.toThrow('files hub "acme" under "other"');
    });
  });
});

verifies("cloudflare-storage.run-definitions-index-files", () => {
  describe("the files the run-definitions index carries", () => {
    it("refuses an index in format 1, which carried no files, with a deploy again", async () => {
      const formatOne = JSON.stringify({ format: 1, hubs: { acme } });
      await expect(readRunDefinitionsIndex(holding(formatOne))).rejects.toThrow(
        "is in format 1, which this Worker no longer reads. Run `halonic deploy` again.",
      );
    });

    it("writes only the provider, models, hub and workspace files, as path, kind, hub and value", async () => {
      const bucket = new MapBucket();
      await writeDefinitionSnapshot(bucket, files, {
        routines: [],
        runDefinitions: { hubs: { acme }, files: loadedFiles },
      });
      const index = await readRunDefinitionsIndex(new R2DefinitionSource(bucket));
      expect(index.files.map((file) => file.kind)).toEqual([
        "provider",
        "workspace",
        "hub",
        "models",
      ]);
      expect(index.files[0]).toEqual(providerFile);
    });

    it("refuses an index holding a file of any other kind, plainly", async () => {
      const agent = { path: "hubs/acme/agents/coder.yaml", kind: "agent", hub: "acme", value: {} };
      await expect(readRunDefinitionsIndex(holding(indexWith([agent])))).rejects.toThrow(
        DefinitionSnapshotError,
      );
      await expect(readRunDefinitionsIndex(holding(indexWith([agent])))).rejects.toThrow(
        "holds a agent file, which it doesn't carry",
      );
    });

    it("keeps a provider's key reference, never a key value", async () => {
      const keyValue = "acme-anthropic-key-not-real-7d21";
      // The key sits where the writer must drop it: an agent file, and a field of a loaded
      // provider file other than path, kind, hub and value.
      const withKey = [
        { ...providerFile, key: keyValue },
        ...loadedFiles.slice(1),
        {
          path: "hubs/acme/agents/leaky.yaml",
          kind: "agent",
          hub: "acme",
          value: { key: keyValue },
        },
      ] as unknown as readonly LoadedFile[];
      const bucket = new MapBucket();
      await writeDefinitionSnapshot(bucket, files, {
        routines: [],
        runDefinitions: { hubs: { acme }, files: withKey },
      });
      const stored = [...bucket.objects.values()].join("\n");
      expect(stored).toContain('"secret":"anthropic-key"');
      expect(stored).not.toContain(keyValue);
    });
  });
});
