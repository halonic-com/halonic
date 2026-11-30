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
    `fetch(${JSON.stringify(canaryUrl)}, { signal: AbortSignal.timeout(5000) })`,
    `.then(() => process.stdout.write("reached"),`,
    `() => process.stdout.write(${JSON.stringify(probeRefused)}))`,
  ].join("");
  return { program: "node", args: ["-e", script], cwd };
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
 */
export async function fenceFromProbe(started: Promise<ContainerProcess>): Promise<SandboxFence> {
  let probe: ContainerProcess;
  try {
    probe = await started;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { state: "not-fenced", reason: `The fence probe could not start: ${detail}` };
  }
  const [output, code] = await Promise.all([readAll(probe.stdout), probe.exitCode]);
  if (code === 0 && output.trim() === probeRefused) {
    return { state: "fenced" };
  }
  if (output.trim() === "reached") {
    return {
      state: "not-fenced",
      reason: "The fence probe reached an address no intercept names.",
    };
  }
  return { state: "not-fenced", reason: `The fence probe ended with code ${code} and no answer.` };
}
