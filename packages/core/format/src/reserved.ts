import { segmentAsOpened } from "@halonicjs/ports";

/**
 * The folder Halonic keeps for its own data inside a workspace and inside
 * each hub: install records, staging and change sets. In a workspace project
 * it holds no workspace files, so the loader skips it without a warning
 * (format.reserved-folder). A code folder keeps its items in its own
 * `.halonic/`, beside the {@link OWN_DATA_FOLDERS}.
 */
export const RESERVED_FOLDER = ".halonic";

/**
 * The folders Halonic writes its own data in, inside a code folder's
 * `.halonic/`: reviews, run proposals, briefs and staging. The rest of a code
 * folder's `.halonic/` holds its items, laid out as a project's root, so the
 * loader leaves these out without a warning (format.reserved-folder,
 * workspace.code-folder-items). A new own-data folder must be added here.
 */
export const OWN_DATA_FOLDERS: readonly string[] = ["review", "proposals", "briefs", "staging"];

/**
 * Whether a workspace-relative path (with `/` separators) sits in the
 * reserved `.halonic/` folder of the workspace root or of a hub. Names
 * compare the way Windows and macOS open them, as `segmentAsOpened` gives
 * them: case folded, without trailing dots and spaces and without the code
 * points HFS+ ignores. So `.Halonic./x` and `HUBS/billing/.HALONIC/x` are
 * reserved too, since they open the same folder.
 *
 * @example
 * isReservedPath("hubs/billing/.halonic/source.json"); // true
 * isReservedPath(".Halonic./staging/abc/hub.yaml"); // true
 * isReservedPath("hubs/billing/agents/clerk.agent.yaml"); // false
 */
export function isReservedPath(path: string): boolean {
  const [first = "", hub = "", inHub = ""] = path.split("/");
  if (opensAsReservedFolder(first)) {
    return true;
  }
  return segmentAsOpened(first) === "hubs" && hub !== "" && opensAsReservedFolder(inHub);
}

function opensAsReservedFolder(segment: string): boolean {
  return segmentAsOpened(segment) === RESERVED_FOLDER;
}
