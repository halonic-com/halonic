// The setup's `installing-runtime` step (HAL-14644): puts the runtime Studio
// ships in `/opt/halonic/<version>` with the image's runtime updater, unless
// that version is already current. The image ships the slot empty.
import { firstLine } from "./detect.ts";
import type { WslHost } from "./host.ts";

/** The image's runtime updater (`infra/wsl-image/files/halonic-runtime`). Any user may run its `status`. */
export const RUNTIME_UPDATER = "/usr/local/sbin/halonic-runtime";

/**
 * The runtime Studio ships for its distro: the archive
 * `infra/wsl-image/runtime-archive.sh` packs, and the version and SHA-256
 * from its `halonic-runtime.json`.
 */
export interface WslRuntime {
  version: string;
  /** The archive's SHA-256, as lowercase hex. */
  sha256: string;
  /** The archive's path on Windows. */
  archive: string;
}

/**
 * Why the runtime isn't in place.
 *
 * - `runtime-busy`: a sandbox session runs in the distro, or another install, rollback or security update holds the updater's lock, so the updater changes nothing; run the setup again once it ends.
 * - `runtime-install-failed`: the updater refused the archive or failed. The same archive won't do better, so Studio needs reinstalling.
 */
export interface WslRuntimeFailure {
  code: "runtime-busy" | "runtime-install-failed";
  /** The runtime the distro still has as current, or `null` when it has none (HAL-15132). */
  kept: string | null;
  detail: string;
}

/**
 * The lowest image version (`infra/wsl-image/image-version`) this Studio
 * works with (HAL-15161). The setup imports the pinned image again over an
 * older distro (HAL-22304), so the pinned image must be at least this one.
 * 3 brings `libatomic1`, which the agent host's Node needs (HAL-22188).
 */
export const WSL_IMAGE_MIN = 3;

/** The updater's exit codes the step tells apart (see `infra/wsl-image/README.md`). */
const EXIT_WRONG_USE = 2;
const EXIT_BUSY = 3;
const EXIT_LOCKED = 8;

/**
 * The `current` version in `halonic-runtime status`'s output, or `null` when
 * there is none. Output that isn't the updater's JSON counts as none: the
 * step then installs, and the updater checks everything again as root.
 */
export function currentRuntime(output: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.trim());
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || !("current" in parsed)) return null;
  const { current } = parsed;
  return typeof current === "string" && current !== "" ? current : null;
}

/**
 * The `image` version in `halonic-runtime status`'s output: `0` for the
 * updater's JSON without one (an image from before HAL-15161), `null` when no
 * line is the updater's JSON. Other lines, such as a warning `wsl.exe` prints
 * itself, are skipped, so they never make a current image look old (HAL-22304).
 */
export function imageVersion(output: string): number | null {
  const status = statusLine(output);
  if (status === null) return null;
  if (!("image" in status)) return 0;
  const { image } = status;
  return typeof image === "string" && /^[0-9]{1,9}$/.test(image) ? Number(image) : 0;
}

function statusLine(output: string): object | null {
  for (const line of output.split(/\r?\n/)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line.trim());
    } catch {
      continue;
    }
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) return parsed;
  }
  return null;
}

/** The distro's image version, `0` when `status` doesn't say. */
export async function installedImage(host: WslHost, distro: string): Promise<number> {
  return (await readImage(host, distro)) ?? 0;
}

/**
 * The distro's image version as `status` reports it, or `null` when `status`
 * fails or prints no JSON: an image that can't be read is never taken for an old one.
 */
export async function readImage(host: WslHost, distro: string): Promise<number | null> {
  const status = await host.runInDistro(distro, [RUNTIME_UPDATER, "status"]);
  return status.code === 0 ? imageVersion(status.output) : null;
}

async function installedVersion(host: WslHost, distro: string): Promise<string | null> {
  const status = await host.runInDistro(distro, [RUNTIME_UPDATER, "status"]);
  return status.code === 0 ? currentRuntime(status.output) : null;
}

/**
 * Puts `runtime` in the distro unless its version is already current, so
 * running it again changes nothing. `null` when the runtime is in place.
 */
export async function ensureWslRuntime(
  host: WslHost,
  distro: string,
  runtime: WslRuntime,
): Promise<WslRuntimeFailure | null> {
  const before = await installedVersion(host, distro);
  if (before === runtime.version) return null;
  const installed = await host.installRuntime(distro, runtime);
  if (installed.code === 0) return null;
  const detail = `exit ${installed.code}: ${firstLine(installed.output)}`;
  // Exit 2 is also "already current": another start of the setup got there first.
  if (
    installed.code === EXIT_WRONG_USE &&
    (await installedVersion(host, distro)) === runtime.version
  ) {
    return null;
  }
  // The updater switches `current` only once the new runtime is in place, so a failure keeps `before`.
  if (installed.code === EXIT_BUSY || installed.code === EXIT_LOCKED) {
    return { code: "runtime-busy", kept: before, detail };
  }
  return { code: "runtime-install-failed", kept: before, detail };
}
