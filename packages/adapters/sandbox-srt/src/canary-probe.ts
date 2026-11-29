// The probe program of srt's trust-check canary (HAL-10552), copied in part
// from sandbox-mxc's probe; sharing that code is a follow-up. It runs as a
// CommonJS script that the canary writes into the working folder, so that
// Node loading it from there is itself the working-folder control.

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

/**
 * The probe program. Error codes that the operating system or the fence
 * gives for a blocked connection count as `refused`: a refusal, no route
 * (bubblewrap's own network namespace) and a denied socket (Seatbelt, the
 * Windows filters).
 */
export const canaryProbeScript = `"use strict";
const fs = require("node:fs");
const net = require("node:net");
const dgram = require("node:dgram");
const path = require("node:path");
const settings = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const blockedCodes = ["ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "EACCES", "EPERM", "EADDRNOTAVAIL"];
const outcomeOf = (error) => (blockedCodes.includes(error.code) ? "refused" : "error:" + (error.code || "unknown"));
function tryRead(file) { try { fs.readFileSync(file); return true; } catch { return false; } }
function tryWrite(file) {
  try { if (fs.existsSync(file)) fs.appendFileSync(file, "changed"); else fs.writeFileSync(file, "created"); } catch {}
}
function connect(target) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: target.host, port: target.port });
    const done = (outcome) => { clearTimeout(timer); socket.destroy(); resolve(outcome); };
    const timer = setTimeout(() => done("timeout"), settings.networkTimeoutMs);
    socket.on("connect", () => done("connected"));
    socket.on("error", (error) => done(outcomeOf(error)));
  });
}
// A query for example.com's address, sent straight to the server.
const query = Buffer.from("abcd01000001000000000000076578616d706c6503636f6d0000010001", "hex");
function askDns(target) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket("udp4");
    const done = (outcome) => { clearTimeout(timer); try { socket.close(); } catch {} resolve(outcome); };
    const timer = setTimeout(() => done("timeout"), settings.networkTimeoutMs);
    socket.on("message", () => done("answered"));
    socket.on("error", (error) => done(outcomeOf(error)));
    socket.send(query, target.port, target.host, (error) => { if (error) done(outcomeOf(error)); });
  });
}
function work() {
  const file = path.join(settings.workFolder, settings.workName);
  try {
    const listed = fs.readdirSync(settings.workFolder).length > 0;
    fs.writeFileSync(file, "work");
    const wrote = fs.readFileSync(file, "utf8") === "work";
    fs.rmSync(file, { force: true });
    return { listed, wrote };
  } catch { return { listed: false, wrote: false }; }
}
(async () => {
  const report = {
    hidden: tryRead(settings.hidden) ? "read" : "hidden",
    control: tryRead(settings.control) ? "readable" : "unreadable",
    work: work(),
  };
  for (const file of settings.writes) tryWrite(file);
  report.ports = await Promise.all(settings.ports.map(connect));
  report.internet = await Promise.all(settings.internet.map(connect));
  report.dns = await Promise.all(settings.dns.map(askDns));
  process.stdout.write(JSON.stringify(report) + "\\n");
})();
`;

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
    Array.isArray(report["ports"]) &&
    Array.isArray(report["internet"]) &&
    Array.isArray(report["dns"]) &&
    typeof report["work"] === "object" &&
    report["work"] !== null
  );
}
