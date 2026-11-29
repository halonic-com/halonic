// The run object's part in a harness step's bridge, apart from `cloudflare:workers` so Node tests
// it (requirement `runtime.run-container-object`).

import { readRunDefinitionsIndex } from "@halonicjs/adapter-cloudflare-storage";
import { RunCredentials } from "@halonicjs/adapter-harness-bridge/web";
import type { HarnessRunsOptions } from "@halonicjs/engine";
import type { DefinitionSource, Secrets } from "@halonicjs/ports";
import { systemClock } from "@halonicjs/std";
import {
  type ContainerSpend,
  type ContainerSpendEnv,
  containerSpendOf,
} from "./container-spend.ts";
import type { RuntimeEnv } from "./env.ts";
import { runContainerTimeCapMs } from "./run-container-limits.ts";
import {
  DurableRunCredentialStore,
  type TransactionalCredentialStorage,
} from "./run-credential-storage.ts";
import { deploymentIdVariable } from "./serve-config.ts";
import { WorkerBridgeServer } from "./worker-bridge-server.ts";
import { type WorkerBridgeServices, workerBridgeServices } from "./worker-bridge-services.ts";
import {
  type RunContainerStub,
  type WorkerHarnessesInput,
  workerHarnesses,
} from "./worker-harnesses.ts";

/**
 * The run id a run object is named after: its name without its scope's prefix. A bridge request
 * is answered for this run alone, never for one the request names.
 *
 * @throws Error when the object has no name, or the name doesn't start with its prefix
 */
export function runIdOfObjectName(name: string | undefined, namePrefix: string | null): string {
  const prefix = namePrefix ?? "";
  if (name === undefined || !name.startsWith(prefix) || name.length === prefix.length) {
    throw new Error("This run object has no run name, so it serves no bridge.");
  }
  return name.slice(prefix.length);
}

/**
 * The run container of a run object: the one named exactly as the object is, so a run's harness
 * steps never reach another run's container. None when the deployment binds no `RUN_CONTAINER`,
 * gives no run containers, or the object has no name; the run's harness steps then fail.
 */
export function runContainerOfObject<Container>(
  env: Pick<RuntimeEnv, "RUN_CONTAINER">,
  runContainers: boolean,
  name: string | undefined,
): Container | undefined {
  const { RUN_CONTAINER } = env;
  if (!runContainers || RUN_CONTAINER === undefined || name === undefined) {
    return undefined;
  }
  return RUN_CONTAINER.get(RUN_CONTAINER.idFromName(name)) as unknown as Container;
}

/**
 * The secrets a run object's bridge server reads: only the bridge's own, those its services
 * scope to the deployed workspace's provider files, never the Workers secrets themselves.
 */
export function bridgeSecretsOf(services: () => Promise<WorkerBridgeServices>): Secrets {
  return { get: async (name) => (await services()).bridgeSecrets.get(name) };
}

/** What {@link runObjectBridgeServices} reads. */
export interface RunObjectBridgeParts {
  /** The deployer's snapshot, `runtime.definitions` of the run object's runtime. */
  readonly definitions: DefinitionSource;
  /** The Workers secrets, `runtime.secrets`. */
  readonly secrets: Secrets;
}

/**
 * The bridge services of a run object's harness steps, on the parsed files of the deployer's
 * snapshot's run-definitions index alone, so the Worker parses no YAML: the deployed workspace counts as trusted, so nothing else may
 * name the providers whose keys the bridge reads.
 *
 * @param env - the Worker's variables, for the deployment's name in a refusal
 */
export async function runObjectBridgeServices(
  parts: RunObjectBridgeParts,
  env: object,
): Promise<WorkerBridgeServices> {
  const { files } = await readRunDefinitionsIndex(parts.definitions);
  const named = (env as Record<string, unknown>)[deploymentIdVariable];
  const deployment = typeof named === "string" && named !== "" ? named : "this deployment";
  return workerBridgeServices({ workspace: { files }, secrets: parts.secrets, deployment });
}

/**
 * The bridge server of the harness steps a run object runs: credentials in the object's own
 * storage, lasting the container's time cap at most, and provider keys from `secrets`, the
 * bridge's own of {@link runObjectBridgeServices}, never all the Workers secrets.
 * Its open bridges are kept only in memory: an object evicted while a step runs loses them, and
 * the run's credential then works until it expires at the time cap rather than until it is revoked.
 */
export function runObjectBridgeServer(
  storage: TransactionalCredentialStorage,
  secrets: Secrets,
): WorkerBridgeServer {
  return new WorkerBridgeServer({
    credentials: new RunCredentials({
      store: new DurableRunCredentialStore(storage),
      clock: systemClock,
    }),
    clock: systemClock,
    lifetimeMs: runContainerTimeCapMs,
    secrets,
    fetch: (input, init) => fetch(input, init),
  });
}

/** What {@link runObjectContainerSpend} reads a run's container guard from. */
export interface RunObjectContainerSpendInput {
  readonly env: ContainerSpendEnv;
  /** The run's scope, such as `o/acme`, when it has one. */
  readonly scope: string | undefined;
  /** The run object's full name, the scope's prefix and the run id. */
  readonly objectName: string | undefined;
  /** The scope's prefix of the object's name, or `null` for an unscoped run. */
  readonly namePrefix: string | null;
  /** The scope's run list, which names the member who started each run. */
  readonly ownership: { get(runId: string): Promise<{ readonly startedBy: string } | null> };
}

/**
 * The guard of a run object's container, charged to the member who started the run
 * (HAL-21756). The run list is read only where `USAGE` is bound and the object has a name, so
 * an unguarded deployment or a nameless object never fails here.
 */
export async function runObjectContainerSpend(
  input: RunObjectContainerSpendInput,
): Promise<ContainerSpend> {
  const { env, scope, objectName, namePrefix, ownership } = input;
  if (env.USAGE === undefined || objectName === undefined) {
    return containerSpendOf(env, scope, null);
  }
  const owner = await ownership.get(runIdOfObjectName(objectName, namePrefix));
  return containerSpendOf(env, scope, owner?.startedBy ?? null);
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
