import type { DefinitionSource } from "@halonicjs/ports";
import { parse, s } from "@halonicjs/schema-kit";
import type { HubDefinitions, LoadedFile, LoadedFileOf } from "@halonicjs/workspace";
import { DefinitionSnapshotError } from "./definition-snapshot.ts";

/**
 * Where the snapshot keeps its run-definitions index, among the workspace
 * files. It is written by `halonic deploy`, so the Worker finds what a run
 * starts with without reading YAML. A workspace file can't have this path.
 */
export const runDefinitionsIndexPath = "run-definitions.index.json";

/**
 * The format of the index this Halonic writes and reads. A change to its
 * shape raises it, so a Worker built before the change refuses the newer
 * index plainly instead of misreading it.
 */
export const runDefinitionsIndexFormat = 2;

/** Each hub's definitions by hub id: what `definitionsOf` of `@halonicjs/workspace` gives. */
export type IndexedHubs = Readonly<Record<string, HubDefinitions>>;

/**
 * The kinds of file the index carries parsed, for the Worker's bridge services: the providers,
 * the model aliases, and the hub and workspace files they sit under. Only these: a provider file
 * names its key's secret, and the loader leaves out a file it refuses for a pasted key, so no
 * parsed file here holds a key the loader checks for (a provider's `options`; its `baseUrl` and
 * an alias's `params` come with HAL-21373). The snapshot's raw files are kept out by the deploy,
 * which refuses a workspace with any error before it writes them (`deploy.workspace-errors`).
 */
export const indexedFileKinds = ["provider", "models", "hub", "workspace"] as const;

/** One kind the index carries parsed. */
export type IndexedFileKind = (typeof indexedFileKinds)[number];

/** One file the index carries: its path, kind, hub folder and parsed value, as the loader gave it. */
export type IndexedFile = { [Kind in IndexedFileKind]: LoadedFileOf<Kind> }[IndexedFileKind];

/** What the run-definitions index holds. */
export interface RunDefinitionsIndex {
  /** Each hub's definitions, which runs start from. */
  readonly hubs: IndexedHubs;
  /** The parsed provider, models, hub and workspace files, in the order the writer was handed them. */
  readonly files: readonly IndexedFile[];
}

/** What the index's writer is handed: the hubs, and the loaded files of every kind. */
export interface RunDefinitionsIndexInput {
  /** Each hub's definitions. */
  readonly hubs: IndexedHubs;
  /** Every file the loader parsed; the writer keeps only the {@link indexedFileKinds}. */
  readonly files: readonly LoadedFile[];
}

const formatField = s.object({ format: s.number().int() });

/**
 * The envelope and the part of each hub a run looks up by. The rest of a
 * hub is what the deployer's loader built from files that parsed, and the
 * manifest hash the definition source checks on every read keeps it as it
 * was written, so it isn't checked again against the YAML kinds here: the
 * Worker has no YAML parser, and their schemas would bring it in.
 */
const indexShape = s
  .object({
    format: s.literal(runDefinitionsIndexFormat),
    hubs: s.record(
      s.string(),
      s.object({
        hubId: s.string().min(1),
        workflows: s.record(s.string(), s.unknown()),
        agents: s.record(s.string(), s.unknown()),
      }),
    ),
    files: s.array(
      s
        .object({
          path: s.string().min(1),
          kind: s.enum(indexedFileKinds),
          hub: s.string().min(1).nullable(),
          value: s.unknown(),
        })
        .strict(),
    ),
  })
  .strict();

function isIndexedFile(file: LoadedFile): file is IndexedFile {
  return (indexedFileKinds as readonly string[]).includes(file.kind);
}

/**
 * The text of the run-definitions index, in the current format: each hub's definitions and the
 * files of the {@link indexedFileKinds}, each as path, kind, hub and value. Files of any other
 * kind are left out.
 */
export function formatRunDefinitionsIndex(index: RunDefinitionsIndexInput): string {
  const files = index.files
    .filter(isIndexedFile)
    .map(({ path, kind, hub, value }) => ({ path, kind, hub, value }));
  return JSON.stringify({ format: runDefinitionsIndexFormat, hubs: index.hubs, files });
}

/**
 * The deployed snapshot's run-definitions index: each hub's definitions (the
 * workflows and agents a run starts with, and the rest of what `definitionsOf`
 * gives for the hub) and the parsed files the bridge services read. An index
 * in a format this Halonic doesn't know, or holding a file of another kind, is
 * refused, never guessed at.
 *
 * @throws DefinitionSnapshotError when the snapshot has no index, the index
 *   isn't JSON, is in another format, or doesn't fit its shape
 *
 * @example
 * const { hubs, files } = await readRunDefinitionsIndex(runtime.definitions);
 * const workflow = hubs["acme"]?.workflows["handle-order"];
 */
export async function readRunDefinitionsIndex(
  source: DefinitionSource,
): Promise<RunDefinitionsIndex> {
  const text = await source.read(runDefinitionsIndexPath);
  if (text === null) {
    throw new DefinitionSnapshotError(
      "The snapshot has no run-definitions index. Run `halonic deploy` again.",
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DefinitionSnapshotError("The snapshot's run-definitions index isn't valid JSON.");
  }
  checkFormat(json);
  checkFileKinds(json);
  const parsed = parse(indexShape, json);
  if (!parsed.ok) {
    const [first] = parsed.error;
    throw new DefinitionSnapshotError(
      `The snapshot's run-definitions index isn't in the expected shape: ${first?.path.join(".") ?? ""} ${first?.message ?? ""}`.trim(),
    );
  }
  for (const [hubId, hub] of Object.entries(parsed.value.hubs)) {
    if (hub.hubId !== hubId) {
      throw new DefinitionSnapshotError(
        `The snapshot's run-definitions index files hub "${hub.hubId}" under "${hubId}".`,
      );
    }
  }
  // The shape above checked the envelope and each file's kind; the values are the deployer's own, as written.
  const { hubs, files } = json as RunDefinitionsIndex;
  return { hubs, files };
}

/**
 * Refuses an index holding a file of a kind it doesn't carry, naming the kind, before the
 * shape's own message, which would only list the kinds it expected.
 */
function checkFileKinds(json: unknown): void {
  const files = (json as { readonly files?: unknown }).files;
  if (!Array.isArray(files)) {
    return;
  }
  for (const file of files as readonly unknown[]) {
    const kind = (file as { readonly kind?: unknown } | null)?.kind;
    if (typeof kind === "string" && !(indexedFileKinds as readonly string[]).includes(kind)) {
      throw new DefinitionSnapshotError(
        `The snapshot's run-definitions index holds a ${kind} file, which it doesn't carry. Run \`halonic deploy\` again.`,
      );
    }
  }
}

/**
 * Refuses an index in a format other than {@link runDefinitionsIndexFormat}
 * before its shape is read, so a newer index says what to do about it.
 */
function checkFormat(json: unknown): void {
  const parsed = parse(formatField, json);
  if (!parsed.ok) {
    throw new DefinitionSnapshotError("The snapshot's run-definitions index has no format.");
  }
  const { format } = parsed.value;
  if (format > runDefinitionsIndexFormat) {
    throw new DefinitionSnapshotError(
      `The snapshot's run-definitions index is in format ${format}, newer than this Worker reads (${runDefinitionsIndexFormat}). Update Halonic and run \`halonic deploy\` again.`,
    );
  }
  if (format < runDefinitionsIndexFormat) {
    throw new DefinitionSnapshotError(
      `The snapshot's run-definitions index is in format ${format}, which this Worker no longer reads. Run \`halonic deploy\` again.`,
    );
  }
}
