// Bringing Halonic's distro up from an image older than Studio works with
// (HAL-22304). Images 1 and 2 lack `libatomic1`, so the agent host never
// started in them and nothing the person made is kept there; the backup is
// for anything else. The sandbox choice stays on Windows, and Studio's shell
// copies it in again each time it starts the host.
import { firstLine } from "./detect.ts";
import type { WslHost } from "./host.ts";

/**
 * Where the backup of a distro on `image` goes: beside the distro's folder,
 * never in it, as the unregister empties that folder.
 *
 * @example
 * imageBackupFile("%LOCALAPPDATA%\\Halonic\\wsl\\halonic", 2); // "%LOCALAPPDATA%\\Halonic\\wsl\\halonic-image-2.tar"
 */
export function imageBackupFile(location: string, image: number): string {
  return `${location}-image-${image}.tar`;
}

/**
 * Takes away the distro on an old image so the setup can import the pinned
 * one again: `wsl --export` to {@link imageBackupFile} first, then
 * `wsl --unregister`. `null` once the distro is gone; otherwise why it is
 * still there, and then nothing was unregistered or the unregister failed.
 */
export async function removeOldImage(
  host: WslHost,
  distro: string,
  location: string,
  image: number,
): Promise<string | null> {
  const file = imageBackupFile(location, image);
  const exported = await host.exportDistro(distro, file);
  if (exported.code !== 0) {
    return `wsl --export to ${file} ended with ${exported.code ?? "no start"}: ${firstLine(exported.output)}`;
  }
  // An exit code alone isn't proof of a backup: the unregister below can't be undone.
  if (!((await host.exportedSize(file)) ?? 0)) return `wsl --export left no backup at ${file}`;
  const gone = await host.unregisterDistro(distro);
  if (gone.code !== 0) {
    return `wsl --unregister ended with ${gone.code ?? "no start"}: ${firstLine(gone.output)}`;
  }
  return null;
}
