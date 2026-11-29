// The harness steps of a run on the Worker (requirement `runtime.worker-executor`): each runs in
// its run's container, from its run object's alarm, with the bridge that object serves. Only a
// deployment that binds `RUN_CONTAINER` gets them; elsewhere a harness step fails as before.

import {
  ContainerSandbox,
  type RunContainer,
} from "@halonicjs/adapter-sandbox-cloudflare-container";
import type { HarnessRunsOptions } from "@halonicjs/engine";
import { LocalBridgeHost } from "@halonicjs/host-harness-host";
import type { HarnessBridgeServer, Sandbox, SandboxCheck } from "@halonicjs/ports";
import { containerFolders, containerProfiles } from "./container-profiles.ts";
import type { RuntimeEnv } from "./env.ts";
import type { RunDefinitionsIndexReader } from "./indexed-run-definitions.ts";
import { runContainerOfObject } from "./run-object-bridge.ts";
import type { WorkerBridgeServices } from "./worker-bridge-services.ts";
import { WorkerInstructionFiles, workerClaudeCode } from "./worker-claude-code.ts";
import { WorkerInstructions } from "./worker-instructions.ts";
import { notOfferedSandbox, workerPlacement } from "./worker-placement.ts";

/** The run container object of a run, as far as a step goes. */
export interface RunContainerStub extends RunContainer {
  /** Whether the deployment gives the class a container. */
  available(): boolean | Promise<boolean>;
}

/** What {@link workerHarnesses} builds a run object's harness steps on. */
export interface WorkerHarnessesInput {
  /**
   * The run object's full name, the scope's prefix and the run id, such as `u/acme/run_1`. The
   * container object has the same name and refuses a `begin` for any other (HAL-21409).
   */
  readonly containerName: string;
  /** The run's container object, named as the run object is. */
  readonly container: RunContainerStub;
  /** The run object's bridge server, the one its `bridge` route answers with. */
  readonly bridgeServer: HarnessBridgeServer;
  readonly bridge: WorkerBridgeServices;
  /** The snapshot's index, which the instruction files come from. */
  readonly readIndex: RunDefinitionsIndexReader;
  /** Hears of a bridge failure the run log couldn't take; it must not throw. */
  reportError(error: unknown): void;
}

/** The check of a deployment whose configuration gives the run container class none. */
const noContainer: SandboxCheck = {
  ok: false,
  reason: "not-offered",
  missing: ["This deployment's configuration gives the run container no container."],
};

/**
 * The run's container as the `sandbox` placement: the `ContainerSandbox`, whose check asks the
 * container object whether the deployment gives it a container, so a step fails before its
 * container is ever started when none is configured.
 */
export function runContainerSandbox(containerName: string, container: RunContainerStub): Sandbox {
  const sandbox = new ContainerSandbox({ runId: containerName, containerFor: () => container });
  return {
    check: async () => ((await container.available()) ? sandbox.check() : noContainer),
    capabilities: () => sandbox.capabilities(),
    open: (profile, options) => sandbox.open(profile, options),
  };
}

/**
 * The executor's `harnesses` in a run object: Claude Code in the run's container, the
 * Worker's placement, bridge services and container profiles, and the agent's instruction
 * files from the deployed snapshot.
 *
 * @example
 * harnesses: workerHarnesses({
 *   containerName, container, bridgeServer, bridge, readIndex, reportError,
 * }),
 */
export function workerHarnesses(input: WorkerHarnessesInput): HarnessRunsOptions {
  const { bridgeServer, bridge } = input;
  const instructions = new WorkerInstructionFiles(new WorkerInstructions(input.readIndex));
  return {
    placement: workerPlacement,
    sandboxes: {
      sandbox: runContainerSandbox(input.containerName, input.container),
      "this-computer": notOfferedSandbox,
    },
    harnesses: { "claude-code": workerClaudeCode(instructions) },
    bridges: new LocalBridgeHost({
      // `this-computer` never opens, so its steps never reach a server.
      servers: { sandbox: bridgeServer, "this-computer": bridgeServer },
      services: bridge.services,
      scrub: bridge.scrub,
      reportError: input.reportError,
    }),
    profiles: containerProfiles,
    instructions,
    home: containerFolders.home,
    models: bridge.models,
  };
}

/** What {@link runObjectHarnesses} builds a run object's harness steps from. */
export interface RunObjectHarnessesInput
  extends Omit<WorkerHarnessesInput, "containerName" | "container" | "bridge"> {
  readonly env: Pick<RuntimeEnv, "RUN_CONTAINER">;
  /** Whether the deployment gives run containers. */
  readonly runContainers: boolean;
  /** The run object's full name, the scope's prefix and the run id, such as `u/acme/run_1`. */
  readonly objectName: string | undefined;
  /** The run's bridge services, built only when the run has a container. */
  bridge(): Promise<WorkerBridgeServices>;
}

/**
 * The harness steps of a run object: in the container named exactly as the object is, which
 * refuses any other name, so a scoped run's container starts under its full name (HAL-21409).
 * None when the run has no container; its harness steps then fail.
 */
export async function runObjectHarnesses(
  input: RunObjectHarnessesInput,
): Promise<HarnessRunsOptions | undefined> {
  const { env, runContainers, objectName, bridge, ...parts } = input;
  const container = runContainerOfObject<RunContainerStub>(env, runContainers, objectName);
  if (container === undefined || objectName === undefined) {
    return undefined;
  }
  return workerHarnesses({
    ...parts,
    containerName: objectName,
    container,
    bridge: await bridge(),
  });
}

/** A sandbox that refuses: a harness step runs only in its run object, never where a run starts. */
const onlyInRunObject: Sandbox = {
  check: async () => ({
    ok: false,
    reason: "not-offered",
    missing: ["A harness step runs only from its run object on the Cloudflare Worker."],
  }),
  capabilities: () => ({ files: "copied", strength: "remote" }),
  open: async () => {
    throw new Error("A harness step runs only from its run object on the Cloudflare Worker.");
  },
};

/**
 * The executor's `harnesses` where a run starts or is sent to, outside its run object, such as
 * the API's engine. A harness step only waits for its timer there, which the run object's alarm
 * carries out with {@link workerHarnesses}; anything that would run one here is refused.
 */
export const harnessesInRunObjectOnly: HarnessRunsOptions = {
  placement: workerPlacement,
  sandboxes: { sandbox: onlyInRunObject, "this-computer": notOfferedSandbox },
  harnesses: {},
  bridges: {
    open: async () => {
      throw new Error("A harness step's bridge opens only in its run object.");
    },
  },
  profiles: containerProfiles,
  home: null,
};
