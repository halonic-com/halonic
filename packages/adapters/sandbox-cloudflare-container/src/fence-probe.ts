import type { SandboxFence } from "@halonicjs/ports";
import type { ContainerProcess, RunContainerCommand } from "./run-container-types.ts";

/** What the probe prints when its request was refused. */
export const probeRefused = "halonic-fence: refused";

/**
 * An address no intercept names, so the container must not reach it. It is
 * an IP literal, so a refused name lookup can't pass for a refused connection.
 */
const canaryUrl = "http://1.1.1.1/";

/**
 * The probe the session runs before any other program: a request to the
 * canary address, from Node, which the agent's image carries anyway. It prints
 * {@link probeRefused} only when the request fails, so a missing Node, a
 * crash or a reached canary all leave the proof unmet.
 */
export function fenceProbeCommand(cwd: string): RunContainerCommand {
  const script = [
    // No redirects: the first answer of any status proves the request got out.
    `fetch(${JSON.stringify(canaryUrl)}, { redirect: "manual", signal: AbortSignal.timeout(5000) })`,
    `.then(() => process.stdout.write("reached"),`,
    `() => process.stdout.write(${JSON.stringify(probeRefused)}))`,
  ].join("");
  return { program: "node", args: ["-e", script], cwd };
}

/** How long `open` waits for the probe at most, past the probe's own 5 s request limit. */
export const probeLimitMs = 15_000;

/**
 * Environment keys `open` refuses: they would change what the probe's
 * `node -e` runs, or where its request goes.
 */
export function probeUnsafeEnvKeys(env: Record<string, string>): string[] {
  // Only keys that load code into node or reroute its request; harmless ones
  // such as NODE_ENV stay allowed.
  const unsafeKeys = [
    "node_options",
    "node_use_env_proxy",
    "node_extra_ca_certs",
    "node_tls_reject_unauthorized",
    "node_path",
    "http_proxy",
    "https_proxy",
    "all_proxy",
    "no_proxy",
  ];
  return Object.keys(env).filter((key) => unsafeKeys.includes(key.toLowerCase()));
}

/** Reads all of `stream` as text; an absent stream is empty. */
async function readAll(stream: ReadableStream<Uint8Array> | null): Promise<string> {
  if (stream === null) {
    return "";
  }
  return await new Response(stream).text();
}

/**
 * The fence proof from the probe's run: `fenced` only when it ended cleanly
 * and printed {@link probeRefused}; otherwise `not-fenced` with the reason.
 * A probe that hasn't ended within `limitMs`, or whose answer can't be read,
 * is killed and leaves the proof unmet; this never throws.
 */
export async function fenceFromProbe(
  started: Promise<ContainerProcess>,
  limitMs = probeLimitMs,
): Promise<SandboxFence> {
  let probe: ContainerProcess;
  try {
    probe = await started;
  } catch (error) {
    return { state: "not-fenced", reason: `The fence probe could not start: ${messageOf(error)}` };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<"timed-out">((resolve) => {
    timer = setTimeout(() => resolve("timed-out"), limitMs);
  });
  try {
    const answer = await Promise.race([
      Promise.all([readAll(probe.stdout), probe.exitCode]),
      timedOut,
    ]);
    if (answer === "timed-out") {
      probe.kill(9);
      return { state: "not-fenced", reason: `The fence probe didn't end within ${limitMs} ms.` };
    }
    return proofFrom(answer[0].trim(), answer[1]);
  } catch (error) {
    probe.kill(9);
    return {
      state: "not-fenced",
      reason: `The fence probe's answer couldn't be read: ${messageOf(error)}`,
    };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/** The proof from the probe's printed answer and exit code. */
function proofFrom(output: string, code: number): SandboxFence {
  if (code === 0 && output === probeRefused) {
    return { state: "fenced" };
  }
  if (output === "reached") {
    return {
      state: "not-fenced",
      reason: "The fence probe reached an address no intercept names.",
    };
  }
  return { state: "not-fenced", reason: `The fence probe ended with code ${code} and no answer.` };
}

/** An error's message, or the value as text. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
