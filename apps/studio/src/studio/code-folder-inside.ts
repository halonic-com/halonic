import { TauriDefinitionStore, type TauriFileShell } from "@halonicjs/adapter-fs-tauri";
import type { WorkspaceScope } from "@halonicjs/app";
import { fileKinds, foldName, kindNames } from "@halonicjs/format";
import { PAPERCLIP_CONNECTIONS_FOLDER } from "@halonicjs/workspace";

/** The folder that holds the hubs; every hub-scoped place sits under it. */
const hubsFolder = "hubs";

/** A folder name that is never a code folder, at the top or below: installed packages. */
const leftOutNames: readonly string[] = ["node_modules"];

/**
 * The top-level folder of the workspace's connections, `connections`. The format places its files
 * (`connections/paperclip/<name>.yaml`) though no registered kind does: the workspace reads them on
 * its own. Connecting Paperclip must not put Code on the rail (HAL-22460).
 */
const connectionsFolder = PAPERCLIP_CONNECTIONS_FOLDER.split("/")[0];

/**
 * The top-level folders the workspace format places files in: a registered kind's, such as
 * `library` or `hubs`, as the kinds' places name them, and the connections'. Root files, such as
 * `workspace.yaml`, aren't folders.
 */
function kindFolderNames(): readonly string[] {
  const names = new Set<string>();
  if (connectionsFolder !== undefined && connectionsFolder !== "") names.add(connectionsFolder);
  for (const kind of kindNames()) {
    for (const place of fileKinds[kind].places) {
      if (place.scope !== "workspace") names.add(hubsFolder);
      const top = place.folder.split("/")[0];
      if (top !== undefined && top !== "") names.add(top);
    }
  }
  return [...names];
}

const kindFolders = kindFolderNames();
const leftOutTops: ReadonlySet<string> = new Set(
  [...kindFolders, ...leftOutNames].map((name) => foldName(name)),
);

/**
 * Whether a file's path from a workspace project lies in a code folder inside it (HAL-20673 rail
 * flows, section 0): a top-level folder, such as `src/` or `repo/`, that no registered kind places
 * and that isn't left out. Left out: a name starting with `.`, `node_modules`, and the workspace's
 * connections, `connections`.
 *
 * @example
 * inCodeFolder("src/index.ts"); // true
 * inCodeFolder("library/tools/my-prs.tool.yaml"); // false
 * inCodeFolder("connections/paperclip/acme.yaml"); // false
 */
export function inCodeFolder(path: string): boolean {
  const slash = path.indexOf("/");
  if (slash <= 0) return false;
  const top = path.slice(0, slash);
  return !top.startsWith(".") && !leftOutTops.has(foldName(top));
}

/** The paths of an open folder's files, and when they may have changed. */
export interface FolderPaths {
  /**
   * Every file's path from the folder, such as `src/index.ts`; the kinds' folders may be left out.
   */
  list(): Promise<readonly string[]>;
  /**
   * Calls `listener` whenever a file may have been made, moved or deleted; returns a function that
   * stops it.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * The open folder's paths for spotting a code folder inside. The shell's walk leaves out the
 * kinds' folders, the connections' and `node_modules`, where a code folder can't be, and the
 * listing checks no file, so it costs a fraction of the Files tree's listing. Without the shell's files or the folder's
 * events, as in a browser, there are none.
 */
export function folderPathsOf(
  files: TauriFileShell | undefined,
  location: string,
  events: WorkspaceScope["events"] | undefined,
): FolderPaths | undefined {
  if (files === undefined || events === undefined) return undefined;
  const store = new TauriDefinitionStore(files, location);
  const leaveOut = { folders: kindFolders, names: leftOutNames };
  return {
    list: () => store.list(undefined, { leaveOut }),
    subscribe: (listener) => {
      const stops = [events.on("files.changed", listener), events.on("files.saved", listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}
