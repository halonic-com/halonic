// The probe program of srt's trust-check canary (HAL-10552), copied in part
// from sandbox-mxc's probe; sharing that code is a follow-up. The program
// itself is `canary-probe-program.cjs`, a file of the package, so the agent
// host's single executable can run it as one of its payload's programs: it
// runs no script it didn't ship.

/** A place the probe tries to reach. */
export interface ProbeTarget {
  host: string;
  port: number;
}

/** What the canary hands the probe program, as JSON in a file in the read-only folder. */
export interface ProbeSettings {
  /** A file in a denied folder: reading it is a leak. */
  hidden: string;
  /** A file in a read-only folder: reading it is the read-only control. */
  control: string;
  /** Files the probe tries to create or change; the canary checks on disk whether any changed. */
  writes: string[];
  /** Loopback ports of this computer other than the bridge. */
  ports: ProbeTarget[];
  /** Addresses on the internet. */
  internet: ProbeTarget[];
  /** Public DNS servers the probe asks straight. */
  dns: ProbeTarget[];
  /** How long each network probe may wait, in milliseconds. */
  networkTimeoutMs: number;
  /** The working folder, which the probe lists and writes a file in. */
  workFolder: string;
  /** The name of the file the probe writes in the working folder, and removes again. */
  workName: string;
}

/**
 * How a network probe ended: `connected` (or `answered`, for DNS) got through,
 * `refused` and `timeout` were blocked, and `error:<code>` proves no block.
 */
export type ProbeOutcome = "connected" | "answered" | "refused" | "timeout" | `error:${string}`;

/** What the probe program prints, as one JSON line. */
export interface ProbeReport {
  hidden: "read" | "hidden";
  control: "readable" | "unreadable";
  ports: ProbeOutcome[];
  internet: ProbeOutcome[];
  dns: ProbeOutcome[];
  work: { listed: boolean; wrote: boolean };
}

/** The probe's report from what it printed, or `null` when it printed none. */
export function parseProbeReport(stdout: string): ProbeReport | null {
  const line = stdout
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter((text) => text.startsWith("{"))
    .pop();
  if (line === undefined) return null;
  try {
    const report: unknown = JSON.parse(line);
    return isReport(report) ? report : null;
  } catch {
    return null;
  }
}

function isReport(value: unknown): value is ProbeReport {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Record<string, unknown>;
  return (
    (report["hidden"] === "read" || report["hidden"] === "hidden") &&
    (report["control"] === "readable" || report["control"] === "unreadable") &&
    isOutcomes(report["ports"]) &&
    isOutcomes(report["internet"]) &&
    isOutcomes(report["dns"]) &&
    isWork(report["work"])
  );
}

function isOutcomes(value: unknown): value is ProbeOutcome[] {
  return Array.isArray(value) && value.every(isOutcome);
}

function isOutcome(value: unknown): value is ProbeOutcome {
  if (typeof value !== "string") return false;
  return (
    ["connected", "answered", "refused", "timeout"].includes(value) || value.startsWith("error:")
  );
}

function isWork(value: unknown): value is ProbeReport["work"] {
  if (typeof value !== "object" || value === null) return false;
  const work = value as Record<string, unknown>;
  return typeof work["listed"] === "boolean" && typeof work["wrote"] === "boolean";
}
