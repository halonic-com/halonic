// The agent host's entry point: the single executable's main script. It
// imports only Node's own modules, so the build embeds it without a bundler.
// The files the host runs from are embedded next to it as assets (see
// build/payload.ts). On launch it unpacks them into a folder of the profile,
// checks each one against its digest, and loads the host from there.
//
// The executable has two uses:
//
//   halonic-agent-host --profile-folder <folder> [host arguments]
//     runs the host (host.ts);
//   halonic-agent-host <unpacked program> [arguments]
//     runs one of the payload's programs, as Node would. sandbox-srt starts
//     srt's command line this way, with `process.execPath`, which is this
//     executable.
//   halonic-agent-host <session temp folder>/.halonic-fence-probe-<id>.cjs [arguments]
//     runs sandbox-srt's fence probe, recognised by its digest: sandbox-srt
//     starts it with `process.execPath` too, before a session's first program.
//   halonic-agent-host --profile-folder <folder> coding-tools [arguments]
//     serves the coding tools server for a harness program, from the
//     payload a running host unpacked (coding-tools-mode.ts).
import { createHash, randomUUID } from "node:crypto";
import {
  type Dirent,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { getRawAsset, isSea } from "node:sea";
import { pathToFileURL } from "node:url";
import { runInThisContext } from "node:vm";
import type { PayloadManifest } from "./payload-manifest.ts";
import type { StartTimes } from "./start-timing.ts";

// Put in front of this file by the build. Missing when the file runs from source.
declare const HALONIC_AGENT_HOST_VERSION: string | undefined;
declare const HALONIC_AGENT_HOST_PAYLOAD: PayloadManifest | undefined;

/** What the host module (host.ts) offers the entry point. */
interface HostModule {
  runExecutable(
    args: readonly string[],
    version: string,
    seams: object,
    started: StartTimes,
  ): Promise<number>;
  serveCodingTools(args: readonly string[], payload: string): Promise<number>;
}

/** The folder the payload unpacks into: one per version and payload, under the profile folder. */
export function payloadFolder(
  profileFolder: string,
  version: string,
  manifest: PayloadManifest,
): string {
  return join(profileFolder, "agent-host", payloadFolderName(version, manifest));
}

function payloadFolderName(version: string, manifest: PayloadManifest): string {
  return `${version}-${manifest.digest.slice(0, 16)}`;
}

/**
 * Makes sure `folder` holds the payload. A folder an earlier launch unpacked
 * is checked file by file, and unpacked again when anything differs or it
 * holds a file the payload doesn't have. The
 * payload is unpacked into a temporary folder next to it and then renamed,
 * so a launch that stops halfway leaves nothing half-written, and of two
 * launches at once, the second uses the first one's folder.
 *
 * @param readAsset - the bytes of one payload file, by its path
 * @returns `digests` when an earlier launch's folder had every digest, `unpacked` when this launch
 *   unpacked it, or tried to and found another launch's folder, so the time includes an unpack
 * @throws when an asset doesn't match its digest (a damaged executable), or the folder can't be written
 */
export function unpackPayload(
  folder: string,
  manifest: PayloadManifest,
  readAsset: (path: string) => Uint8Array,
): "digests" | "unpacked" {
  if (existsSync(folder)) {
    if (holdsPayload(folder, manifest)) return "digests";
    rmSync(folder, { recursive: true, force: true });
  }
  const unpacking = `${folder}.unpacking-${randomUUID()}`;
  try {
    for (const file of manifest.files) {
      const bytes = readAsset(file.path);
      if (sha256(bytes) !== file.sha256) {
        throw new Error(`The agent host is damaged: ${file.path} doesn't match its digest.`);
      }
      const target = placeOf(unpacking, file.path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { mode: file.executable ? 0o755 : 0o644 });
    }
    renameSync(unpacking, folder);
  } catch (error) {
    rmSync(unpacking, { recursive: true, force: true });
    // Another launch may have unpacked the same payload first.
    if (!holdsPayload(folder, manifest)) throw error;
    return "unpacked";
  }
  return "unpacked";
}

/**
 * A folder `unpackPayload` makes under the profile's `agent-host` folder:
 * `<version>-<digest>`, or one of its temporary `.unpacking-<id>` folders.
 */
const payloadFolderPattern = /^[0-9A-Za-z.+-]+-[0-9a-f]{16}(\.unpacking-[0-9a-f-]{36})?$/;

/**
 * Where each running host names the payload folder it uses: one file per
 * host, named after its process id, holding the folder's name. More than
 * one host can run on a profile (Studio launched twice, or the CLI next to
 * it), so a launch removes only folders no running host has claimed.
 */
function claimsFolder(payloadFolderPath: string): string {
  return join(dirname(payloadFolderPath), "running");
}

/**
 * Claims `folder` for the host with process id `pid`, before it unpacks
 * there, so another launch's clean-up leaves the folder and its temporary
 * `.unpacking-*` folders alone.
 *
 * @returns a function that gives up the claim, for when the host exits. A
 *   claim left by a host that crashed is dropped by the next clean-up.
 */
export function claimPayload(folder: string, pid: number = process.pid): () => void {
  const claims = claimsFolder(folder);
  mkdirSync(claims, { recursive: true });
  const claim = join(claims, String(pid));
  // Written under another name, then renamed, so a clean-up running at the
  // same moment never reads the claim empty. It skips the temporary name,
  // which isn't a process id.
  const writing = `${claim}.writing`;
  writeFileSync(writing, basename(folder));
  renameSync(writing, claim);
  return () => rmSync(claim, { force: true });
}

/**
 * The payload folder names other running hosts have claimed. This host's own
 * claim doesn't count: its unpacking is done, so a temporary folder of its
 * version is a halfway launch's. Claims of hosts that no longer run are
 * removed on the way.
 */
function claimedPayloads(folder: string, isRunning: (pid: number) => boolean): Set<string> {
  const claims = claimsFolder(folder);
  const claimed = new Set<string>();
  const names = existsSync(claims) ? readdirSync(claims) : [];
  for (const name of names) {
    if (!/^[0-9]+$/.test(name) || Number(name) === process.pid) continue;
    const claim = join(claims, name);
    try {
      if (isRunning(Number(name))) claimed.add(readFileSync(claim, "utf8"));
      else rmSync(claim, { force: true });
    } catch {
      // Given up while being read; its host has gone.
    }
  }
  return claimed;
}

/** Whether process `pid` runs: signal 0 checks without sending anything. */
function processIsRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it runs, as another user's process.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Removes the payload folders other launches left next to `folder`: other
 * versions, and temporary folders of launches that stopped halfway. A folder
 * a running host has claimed (see `claimPayload`) is kept, and so are its
 * temporary folders, since that host may still be unpacking. A process id
 * the system has given to another program only keeps a folder longer. A
 * folder that can't be removed (on Windows, one whose files are still open)
 * is left for the next launch. Anything else in that folder is never touched.
 *
 * @param isRunning - whether a process id still runs; tests pass their own
 * @returns the names of the folders it removed
 */
export function removeOldPayloads(
  folder: string,
  isRunning: (pid: number) => boolean = processIsRunning,
): string[] {
  const parent = dirname(folder);
  const claimed = claimedPayloads(folder, isRunning);
  const removed: string[] = [];
  for (const name of readdirSync(parent)) {
    if (name === basename(folder) || !payloadFolderPattern.test(name)) continue;
    const unpacksInto = name.replace(/\.unpacking-[0-9a-f-]{36}$/, "");
    if (claimed.has(unpacksInto)) continue;
    try {
      rmSync(join(parent, name), { recursive: true, force: true });
      removed.push(name);
    } catch {
      // Still in use; the next launch tries again.
    }
  }
  return removed;
}

/**
 * True when `folder` holds the payload and nothing else: every payload file
 * with its digest, and no file or link the manifest doesn't name. Node
 * resolves modules by what a folder holds, so a file the build didn't make
 * could be loaded in place of one it did; a folder that holds one is
 * unpacked again.
 */
function holdsPayload(folder: string, manifest: PayloadManifest): boolean {
  return (
    holdsOnlyPayloadEntries(folder, manifest) &&
    manifest.files.every((file) => holdsFile(folder, file.path, file.sha256))
  );
}

/** True when every entry in `folder` is a payload file, or a folder on the way to one. */
function holdsOnlyPayloadEntries(folder: string, manifest: PayloadManifest): boolean {
  const files = new Set(manifest.files.map((file) => file.path));
  const folders = new Set(manifest.files.flatMap((file) => foldersAbove(file.path)));
  let entries: Dirent[];
  try {
    entries = readdirSync(folder, { recursive: true, withFileTypes: true });
  } catch {
    return false;
  }
  return entries.every((entry) => {
    const path = relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/");
    // A link is never a payload entry: the payload unpacks plain files and folders only.
    if (entry.isFile()) return files.has(path);
    return entry.isDirectory() && folders.has(path);
  });
}

/** The folders a payload path sits in, outermost first: `a`, `a/b` for `a/b/c.js`. */
function foldersAbove(path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_part, index) => parts.slice(0, index + 1).join("/"));
}

function holdsFile(folder: string, path: string, digest: string): boolean {
  try {
    return sha256(readFileSync(placeOf(folder, path))) === digest;
  } catch {
    return false;
  }
}

/**
 * Where a payload path goes in `folder`.
 *
 * @throws when the path could leave the folder or isn't plain, so a damaged manifest can't write elsewhere
 */
function placeOf(folder: string, path: string): string {
  const parts = path.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".." || /[\\:]/.test(part))) {
    throw new Error(`The agent host is damaged: ${JSON.stringify(path)} isn't a plain path.`);
  }
  return join(folder, ...parts);
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Resolves `@halonicjs/...` to the workspace package in the unpacked payload,
 * by the package's `exports`. Other specifiers resolve as Node resolves them.
 *
 * @returns the module's file URL, or `undefined` for a specifier that isn't a workspace package
 * @throws when the package doesn't export that subpath
 */
export function resolveWorkspace(
  folder: string,
  packages: Readonly<Record<string, string>>,
  specifier: string,
): string | undefined {
  const parts = specifier.split("/");
  const nameLength = specifier.startsWith("@") ? 2 : 1;
  const name = parts.slice(0, nameLength).join("/");
  const at = packages[name];
  if (at === undefined) return undefined;
  const subpath = ["."].concat(parts.slice(nameLength)).join("/");
  const packageJson = JSON.parse(readFileSync(placeOf(folder, `${at}/package.json`), "utf8")) as {
    exports?: unknown;
  };
  if (!isPlainObject(packageJson.exports) || !Object.hasOwn(packageJson.exports, subpath)) {
    throw new Error(`${name} doesn't export ${JSON.stringify(subpath)}.`);
  }
  const entry = packageJson.exports[subpath];
  const target = exportTarget(entry);
  if (target === undefined) {
    throw new Error(
      `${name} exports ${JSON.stringify(subpath)} as ${JSON.stringify(entry)}, which the agent host can't read. ` +
        `Use a path, or conditions "node", "import" or "default" that each name a path.`,
    );
  }
  return pathToFileURL(placeOf(folder, `${at}/${target.replace(/^\.\//, "")}`)).href;
}

/**
 * The file of one `exports` entry: a path, or the path of the first condition
 * Node uses here. The resolve hook reads only these two forms; a list, `null`
 * or nested conditions give `undefined`, so the caller can say so.
 */
function exportTarget(entry: unknown): string | undefined {
  if (typeof entry === "string") return entry;
  if (!isPlainObject(entry)) return undefined;
  const condition = ["node", "import", "default"].find((each) => Object.hasOwn(entry, each));
  const target = condition === undefined ? undefined : entry[condition];
  return typeof target === "string" ? target : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The payload program `argument` names, when it is one of the manifest's
 * programs in a folder this version of the host unpacked, and every file of
 * the payload in that folder still has its digest. Anything else isn't run.
 */
export function payloadProgram(
  argument: string | undefined,
  version: string,
  manifest: PayloadManifest,
): string | undefined {
  if (argument === undefined || !isAbsolute(argument)) return undefined;
  for (const program of manifest.programs) {
    const suffix = sep + program.split("/").join(sep);
    if (!argument.endsWith(suffix)) continue;
    const folder = argument.slice(0, -suffix.length);
    // The folder sits where payloadFolder puts it, and holds every payload file, not
    // only the program: it loads the files next to it.
    const unpacked =
      basename(folder) === payloadFolderName(version, manifest) &&
      basename(dirname(folder)) === "agent-host";
    if (unpacked && holdsPayload(folder, manifest)) return argument;
  }
  return undefined;
}

/** The SHA-256 of sandbox-srt's `fenceProbeScript`, the only script run as the probe; a test checks it. */
export const fenceProbeSha256 = "8f209ace4cf955bd0a16c6e8f5b8c72f8575406192640733e5a2c9f801f51aaa";

// sandbox-srt's `probeFilePrefix`, 8 hex digits and `.cjs`.
const fenceProbeName = /^\.halonic-fence-probe-[0-9a-f]{8}\.cjs$/;

/** The fence probe's source, when `argument` is an absolute path to a probe file holding exactly its script. */
export function fenceProbeSource(argument: string | undefined): string | undefined {
  if (argument === undefined || !isAbsolute(argument)) return undefined;
  if (!fenceProbeName.test(basename(argument))) return undefined;
  // A file that can't be read isn't the probe: the host's own arguments are checked next.
  const bytes = existsSync(argument) ? readFileSync(argument) : undefined;
  if (bytes === undefined || sha256(bytes) !== fenceProbeSha256) return undefined;
  return new TextDecoder().decode(bytes);
}

/** The value of `--profile-folder`, and the arguments left for the host. */
export function hostArguments(args: readonly string[]): {
  profileFolder: string | undefined;
  rest: string[];
} {
  const at = args.indexOf("--profile-folder");
  if (at === -1) return { profileFolder: undefined, rest: [...args] };
  return { profileFolder: args[at + 1], rest: [...args.slice(0, at), ...args.slice(at + 2)] };
}

/** Runs the executable: a payload program, or the host. Returns the exit code. */
async function start(version: string, manifest: PayloadManifest): Promise<number> {
  const args = process.argv.slice(2);
  const program = payloadProgram(args[0], version, manifest);
  if (program !== undefined) {
    // The program reads its arguments from process.argv, as it would under Node.
    process.argv = [process.execPath, program, ...args.slice(1)];
    createRequire(program)(program);
    return 0;
  }
  const probe = fenceProbeSource(args[0]);
  if (probe !== undefined && args[0] !== undefined) {
    process.argv = [process.execPath, args[0], ...args.slice(1)];
    // The bytes whose digest was checked run, not the file read again.
    const probeMain = runInThisContext(`(function (require) {${probe}\n})`) as (
      require: NodeJS.Require,
    ) => void;
    probeMain(createRequire(args[0]));
    return 0;
  }
  const { profileFolder, rest } = hostArguments(args);
  if (profileFolder === undefined || !isAbsolute(profileFolder)) {
    process.stderr.write("The agent host needs --profile-folder with an absolute folder.\n");
    return 2;
  }
  const folder = payloadFolder(profileFolder, version, manifest);
  if (rest[0] === "coding-tools") return await serveCodingTools(folder, manifest, rest.slice(1));
  process.once("exit", claimPayload(folder));
  const began = performance.now();
  const held = unpackPayload(folder, manifest, (path) => new Uint8Array(getRawAsset(path)));
  removeOldPayloads(folder);
  const checked = performance.now();
  const host = loadHost(folder, manifest);
  // The host gets --profile-folder too: --sandbox-cleanup reads it, the host
  // takes the profile's host lock there before it sweeps kept grants, and
  // HALONIC_HOME can put the profile anywhere (HAL-6214, HAL-6256).
  // The host writes the times only when it serves, never for a command's answer.
  const started = {
    payloadCheckMs: checked - began,
    held,
    moduleLoadMs: performance.now() - checked,
  };
  return host.runExecutable(args, version, {}, started);
}

/**
 * Why the coding tools server can't run from the payload in `folder`, or
 * `undefined` when it can. The mode only reads: inside the fence nothing
 * may be unpacked, claimed or removed, so a payload a running host hasn't
 * unpacked, or one whose files changed, isn't run.
 */
export function codingToolsPayloadRefusal(
  folder: string,
  manifest: PayloadManifest,
): string | undefined {
  if (holdsPayload(folder, manifest)) return undefined;
  return "The coding tools server needs the payload a running agent host unpacked, unchanged.";
}

/** Serves the coding tools server from the payload in `folder`, once it is checked. */
async function serveCodingTools(
  folder: string,
  manifest: PayloadManifest,
  args: readonly string[],
): Promise<number> {
  const refusal = codingToolsPayloadRefusal(folder, manifest);
  if (refusal !== undefined) {
    process.stderr.write(`${refusal}\n`);
    process.exit(1);
  }
  const code = await loadHost(folder, manifest).serveCodingTools(args, folder);
  // A server that couldn't start reads nothing more, so an open input mustn't keep it running.
  if (code !== 0) process.exit(code);
  return code;
}

/** Loads the host module from the payload in `folder`, its workspace packages resolved there too. */
function loadHost(folder: string, manifest: PayloadManifest): HostModule {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const url = resolveWorkspace(folder, manifest.packages, specifier);
      return url === undefined ? nextResolve(specifier, context) : { url, shortCircuit: true };
    },
  });
  const entry = placeOf(folder, manifest.entry);
  return createRequire(entry)(entry) as HostModule;
}

if (isSea() && typeof HALONIC_AGENT_HOST_PAYLOAD === "object") {
  const version =
    typeof HALONIC_AGENT_HOST_VERSION === "string" ? HALONIC_AGENT_HOST_VERSION : "0.0.0";
  try {
    const code = await start(version, HALONIC_AGENT_HOST_PAYLOAD);
    // A program keeps running on its own; only the host's answer sets the code.
    if (code !== 0) process.exitCode = code;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
