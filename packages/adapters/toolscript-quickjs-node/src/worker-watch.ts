// The parent's watch over a run's worker process (HAL-19678, plan point 6).
// The worker's V8 heap and its QuickJS memory have their own caps; this
// one bounds the whole process, native buffers included, and its open
// files. The parent reads the numbers itself, never from the worker: on
// Linux from /proc, on macOS with ps and lsof, so the worker starts nothing.

import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";

/** The most memory a worker process may hold (its RSS): 256 MiB. */
export const workerRssLimitBytes = 256 * 1024 * 1024;

/** The most files a worker process may hold open. */
export const workerFdLimit = 256;

/** What the watch read of one process; `undefined` fields weren't read this time. */
export interface ProcessUsage {
  readonly rssBytes: number | undefined;
  readonly fds: number | undefined;
}

/**
 * Reads one process's usage. `undefined` when the process is gone, or when
 * its pid now belongs to another process: never measure or blame that one.
 */
export type ReadUsage = () => Promise<ProcessUsage | undefined>;

/** How often the parent reads a worker's usage, in ms. */
export function watchIntervalMs(platform: NodeJS.Platform = process.platform): number {
  // Starting ps and lsof costs more than reading /proc, so macOS reads less often (Liam).
  return platform === "linux" ? 100 : 1_000;
}

/**
 * Calls `over` once, when the usage `read` gives goes over the limits, and
 * reads every `intervalMs` until the returned stop is called. A read that
 * is still under way when the next is due is not doubled.
 */
export function watchUsage(
  read: ReadUsage,
  over: () => void,
  intervalMs: number,
  limits: { readonly rssBytes: number; readonly fds: number } = {
    rssBytes: workerRssLimitBytes,
    fds: workerFdLimit,
  },
): () => void {
  let reading = false;
  let stopped = false;
  const timer = setInterval(() => {
    if (reading) return;
    reading = true;
    void read()
      .then((usage) => {
        if (stopped || usage === undefined) return;
        if ((usage.rssBytes ?? 0) > limits.rssBytes || (usage.fds ?? 0) > limits.fds) {
          stop();
          over();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        reading = false;
      });
  }, intervalMs);
  timer.unref();
  const stop = () => {
    stopped = true;
    clearInterval(timer);
  };
  return stop;
}

/** How the parent reads `pid`'s usage on this computer; no reader where it can't. */
export function usageReader(
  pid: number,
  platform: NodeJS.Platform = process.platform,
): ReadUsage | undefined {
  if (platform === "linux") return linuxUsage(pid);
  if (platform === "darwin") return macUsage(pid);
  return undefined;
}

/**
 * Reads /proc/<pid>. The start time read first is kept, and a later read
 * that finds another start time has found another process (HAL-19678,
 * Julian's condition 12).
 */
function linuxUsage(pid: number): ReadUsage {
  let startTime: string | undefined;
  return async () => {
    const now = await procStartTime(pid);
    if (now === undefined) return undefined;
    startTime ??= now;
    if (now !== startTime) return undefined;
    const [status, fds] = await Promise.all([
      readFile(`/proc/${pid}/status`, "utf8"),
      readdir(`/proc/${pid}/fd`),
    ]);
    const rssKb = /^VmRSS:\s+(\d+) kB$/mu.exec(status)?.[1];
    return { rssBytes: rssKb === undefined ? undefined : Number(rssKb) * 1024, fds: fds.length };
  };
}

/** Field 22 of /proc/<pid>/stat, counted after the command name, which may hold spaces. */
async function procStartTime(pid: number): Promise<string | undefined> {
  try {
    const stat = await readFile(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
  } catch {
    return undefined;
  }
}

/** Reads with /bin/ps and /usr/sbin/lsof, fixed programs with no shell. */
function macUsage(pid: number): ReadUsage {
  return async () => {
    const [rss, files] = await Promise.all([
      output("/bin/ps", ["-o", "rss=", "-p", String(pid)]),
      output("/usr/sbin/lsof", ["-n", "-P", "-F", "f", "-p", String(pid)]),
    ]);
    if (rss === undefined || rss.trim() === "") return undefined;
    const fds = files?.split("\n").filter((line) => /^f\d+$/u.test(line)).length;
    return { rssBytes: Number(rss.trim()) * 1024, fds };
  };
}

function output(program: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(program, args, { env: {}, timeout: 2_000, windowsHide: true }, (error, stdout) =>
      resolve(error === null ? stdout : undefined),
    );
  });
}
