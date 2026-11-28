import { parse, type Schema, s } from "@halonicjs/schema-kit";
import { type TauriCallbacks, TauriChannel, type TauriIpc } from "@halonicjs/studio-services";

/**
 * How the shell's WSL setup ended (`sandbox_wsl_setup`, HAL-16765): done, with the host started in
 * the new distro; Windows must restart; the administrator prompt turned down; failed, with a reason
 * code of the sandbox port's list, the setup's own code when it gave one, and what it said for the
 * log; the 5-minute limit reached (the setup is left to finish); an earlier setup still running; no
 * image and no image pin beside the app; a sandbox part that couldn't be downloaded, offline among
 * others (HAL-20593); the host beside the app didn't start; or it ended without saying how.
 */
export type ShellWslSetup =
  | { readonly outcome: "done" }
  | { readonly outcome: "restart_needed" }
  | { readonly outcome: "cancelled" }
  | {
      readonly outcome: "failed";
      readonly reason: string;
      readonly code?: string;
      readonly details: string;
    }
  | { readonly outcome: "timed_out" }
  | { readonly outcome: "still_running" }
  | { readonly outcome: "image_missing" }
  | {
      readonly outcome: "download_failed";
      readonly part: "image" | "runtime";
      readonly details: string;
    }
  | { readonly outcome: "not_started"; readonly details: string }
  | { readonly outcome: "unanswered"; readonly exitCode?: number };

/** One step of a sandbox part's download before the setup: `received` of `size` bytes. */
export interface ShellPartDownload {
  readonly part: "image" | "runtime";
  readonly received: number;
  readonly size: number;
}

/**
 * Runs the WSL setup through the shell, telling `onProgress` how the parts' download goes. The page
 * names nothing: the shell picks every argument.
 */
export type WslSetupHelper = (
  onProgress?: (download: ShellPartDownload) => void,
) => Promise<ShellWslSetup>;

const partSchema = s.enum(["image", "runtime"]);

const downloadSchema = s
  .object({
    part: partSchema,
    received: s.number().int().min(0),
    size: s.number().int().min(0),
  })
  .strict() as Schema<ShellPartDownload>;

const wslSetupSchema = s.discriminatedUnion("outcome", [
  s.object({ outcome: s.literal("done") }).strict(),
  s.object({ outcome: s.literal("restart_needed") }).strict(),
  s.object({ outcome: s.literal("cancelled") }).strict(),
  s
    .object({
      outcome: s.literal("failed"),
      reason: s.string(),
      code: s.string().optional(),
      details: s.string(),
    })
    .strict(),
  s.object({ outcome: s.literal("timed_out") }).strict(),
  s.object({ outcome: s.literal("still_running") }).strict(),
  s.object({ outcome: s.literal("image_missing") }).strict(),
  s
    .object({ outcome: s.literal("download_failed"), part: partSchema, details: s.string() })
    .strict(),
  s.object({ outcome: s.literal("not_started"), details: s.string() }).strict(),
  s.object({ outcome: s.literal("unanswered"), exitCode: s.number().int().optional() }).strict(),
]) as Schema<ShellWslSetup>; // `as`: an optional key reads as `| undefined` to the compiler.

/**
 * The shell's WSL setup, where the shell offers it: on Windows, with the agent host in Halonic's
 * WSL distro, as with no saved choice or `srt-wsl`. The shell answers `sandbox_wsl_setup_offered`
 * for exactly that. `undefined` otherwise, also where the shell doesn't grant the command.
 * `callbacks` open the channel the download's progress comes on; without them the setup runs
 * without progress.
 */
export async function wslSetupOf(
  ipc: TauriIpc,
  callbacks?: TauriCallbacks,
): Promise<WslSetupHelper | undefined> {
  const offered = await ipc.invoke("sandbox_wsl_setup_offered").catch(() => false);
  if (offered !== true) return undefined;
  return async (onProgress) => {
    const channel =
      callbacks === undefined || onProgress === undefined
        ? undefined
        : new TauriChannel(callbacks, (message) => {
            const download = parse(downloadSchema, message);
            // A step Studio can't read only leaves the progress where it was.
            if (download.ok) onProgress(download.value);
            else console.error("The shell sent a download step Studio can't read.", message);
          });
    try {
      const raw = await ipc.invoke(
        "sandbox_wsl_setup",
        channel === undefined ? undefined : { progress: channel.argument },
      );
      const answer = parse(wslSetupSchema, raw);
      if (!answer.ok) throw new Error("The shell gave an answer Studio can't read.");
      return answer.value;
    } finally {
      channel?.close();
    }
  };
}
