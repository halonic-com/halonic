import {
  type ChildProcessByStdio,
  type SpawnOptionsWithStdioTuple,
  spawn,
} from "node:child_process";
import type { Readable } from "node:stream";

/** What a PowerShell script left: its exit code (null when a signal ended it) and its output. */
export interface PowershellResult {
  code: number | null;
  output: string;
}

/** Runs a PowerShell script with `values` in its environment, as `runPowershell` does. */
export type RunPowershell = (
  script: string,
  values?: Record<string, string>,
) => Promise<PowershellResult>;

/** Starts a child process with piped stdout and stderr, as `spawn` from `node:child_process` does. */
export type SpawnChild = (
  command: string,
  args: string[],
  options: SpawnOptionsWithStdioPipes,
) => ChildProcessByStdio<null, Readable, Readable>;

type SpawnOptionsWithStdioPipes = SpawnOptionsWithStdioTuple<"ignore", "pipe", "pipe">;

/**
 * Makes a PowerShell runner on `spawnChild`, so a test can hand it a fake child process. The values
 * a script needs go in the environment, not the command line. Resolves to its exit code and its
 * stdout and stderr together.
 */
export function powershellRunner(spawnChild: SpawnChild): RunPowershell {
  return (script, values = {}) =>
    new Promise((resolve, reject) => {
      const child = spawnChild("powershell.exe", ["-NoProfile", "-Command", script], {
        env: { ...process.env, ...values },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
      let output = "";
      child.stdout.on("data", (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.on("error", reject);
      // `close`, not `exit`: Node can emit `exit` while the pipes still hold output, and a failure
      // note would lose the dialog dump. `close` comes after the streams end, with the same code.
      child.on("close", (code) => resolve({ code, output }));
    });
}

/** Runs a PowerShell script on the real `powershell.exe`; see `powershellRunner`. */
export const runPowershell: RunPowershell = powershellRunner(spawn);

/** Runs one PowerShell command and throws, with its output, unless it exits 0. */
export async function powershell(
  command: string,
  values: Record<string, string> = {},
  run: RunPowershell = runPowershell,
): Promise<void> {
  const { code, output } = await run(command, values);
  if (code === 0) return;
  const said = output.trim() === "" ? "" : `: ${output.trim()}`;
  throw new Error(`${command} exited ${code}${said}`);
}
