import {
  RunObject as AdapterRunObject,
  type RunListSink,
} from "@halonicjs/adapter-cloudflare-durable";
import { D1RunList } from "@halonicjs/adapter-cloudflare-storage";
import type { AssembledEngine, HarnessRunsOptions, LocalExecutor } from "@halonicjs/engine";
import type { SchedulerListener } from "@halonicjs/ports";
import type { ContainerSpendEnv } from "./container-spend.ts";
import type { RuntimeEnv } from "./env.ts";
import { cachedRunDefinitionsIndex } from "./indexed-run-definitions.ts";
import {
  bridgeSecretsOf,
  runIdOfObjectName,
  runObjectBridgeServer,
  runObjectBridgeServices,
  runObjectContainerSpend,
  runObjectHarnesses,
} from "./run-object-bridge.ts";
import {
  createRuntime,
  type Runtime,
  type RuntimeOptions,
  runtimeOptionsOfNamePrefix,
} from "./runtime.ts";
import type { WorkerBridgeServer } from "./worker-bridge-server.ts";
import type { WorkerBridgeServices } from "./worker-bridge-services.ts";
import { workerEngine } from "./worker-runs.ts";

/**
 * The Worker's run object. The adapter's `RunObject` has no run list of its own: its alarm sends
 * each run's summary to the one `runList()` gives, and without this override every send failed,
 * so the run list, and the admin export that reads it, never held a run (HAL-13864).
 *
 * Its alarm hands each due timer to the Worker's engine (`workerEngine`), the one the API starts
 * runs with, so a run moves on one step per timer (HAL-13210, part c).
 *
 * Where the deployment binds `RUN_CONTAINER`, that engine also runs the run's harness steps, in
 * the run's container, with the bridge this object serves (requirement `runtime.worker-executor`).
 *
 * Both work in the run's own scope: the object reads the name prefix it was first written under
 * (`namePrefix()`) and builds its run list and engine from that, never unscoped, so an alarm
 * can't publish a scope's run to another scope's list or write its timers' events elsewhere.
 * Each is built on first use and kept while the object lives.
 *
 * The Worker exports it as `RunObject`, the class name Cloudflare keys the objects' data by.
 */
export class RunObject extends AdapterRunObject {
  #executor: Promise<LocalExecutor> | undefined;
  #scopedRunList: Promise<D1RunList> | undefined;
  #bridgeServer: WorkerBridgeServer | undefined;
  #runtime: Promise<Runtime> | undefined;
  #bridgeServices: Promise<WorkerBridgeServices> | undefined;

  protected override runList(): RunListSink {
    return {
      publish: async (summary, seq) => {
        const runList = await this.#runListOfScope();
        await runList.publish(summary, seq);
      },
    };
  }

  protected override timerListener(): Pick<SchedulerListener, "onTimer"> {
    return {
      onTimer: async (timer) => {
        const executor = await this.#engineExecutor();
        await executor.onTimer(timer);
      },
    };
  }

  /**
   * Answers a request the run's container sent its bridge, from the Worker's `ContainerOutbound`
   * (requirement `runtime.run-container-object`). The run is the one this object is named after,
   * never one the request names. A run whose bridge isn't open here gets 401.
   */
  async bridge(request: Request): Promise<Response> {
    return this.#bridges().serve(request, {
      runId: await this.#runIdOfName(),
      waitUntil: (work) => this.ctx.waitUntil(work),
    });
  }

  /** Revokes the run's bridge credential: its container was stopped. Safe to call twice. */
  async revokeBridge(): Promise<void> {
    await this.#bridges().revoke(await this.#runIdOfName());
  }

  /**
   * The bridge server of the harness steps this object runs, built on first use. It reads only
   * the bridge's own secrets, those the deployed workspace's provider files name.
   */
  #bridges(): WorkerBridgeServer {
    this.#bridgeServer ??= runObjectBridgeServer(
      this.ctx.storage,
      bridgeSecretsOf(() => this.#bridgeServicesOfRun()),
    );
    return this.#bridgeServer;
  }

  /** The bridge services of this run's harness steps, built on first use. A failed build isn't kept. */
  #bridgeServicesOfRun(): Promise<WorkerBridgeServices> {
    this.#bridgeServices ??= this.#runtimeOfObject()
      .then((runtime) => runObjectBridgeServices(runtime, this.env))
      .catch((error: unknown) => {
        this.#bridgeServices = undefined;
        throw error;
      });
    return this.#bridgeServices;
  }

  /** The harness steps of this object's run: in its container, named as this object is. */
  async #harnessesOf(runtime: Runtime): Promise<HarnessRunsOptions | undefined> {
    const { scope } = await this.#runtimeOptions();
    return runObjectHarnesses({
      env: this.env as unknown as Pick<RuntimeEnv, "RUN_CONTAINER">,
      runContainers: runtime.runContainers,
      objectName: this.ctx.id.name,
      spend: await runObjectContainerSpend({
        env: this.env as unknown as ContainerSpendEnv,
        scope,
        objectName: this.ctx.id.name,
        namePrefix: await this.namePrefix(),
        ownership: runtime.ownership,
      }),
      bridgeServer: this.#bridges(),
      bridge: () => this.#bridgeServicesOfRun(),
      readIndex: cachedRunDefinitionsIndex(runtime.definitions),
      definitions: runtime.definitions,
      reportError: (error) =>
        console.error(
          "halonic: a harness bridge failure missed the run log:",
          error instanceof Error ? error.name : typeof error,
        ),
    });
  }

  /** The run id this object is named after: its name without the scope's prefix. */
  async #runIdOfName(): Promise<string> {
    return runIdOfObjectName(this.ctx.id.name, await this.namePrefix());
  }

  /** The engine the timers go to: the Worker's, with the run's harness steps. Only a test gives it another model. */
  protected engineOf(runtime: Runtime, harnesses?: HarnessRunsOptions): AssembledEngine {
    return workerEngine(runtime, harnesses);
  }

  /** The engine's executor, built on first use. A failed build isn't kept, so the timer's retry builds again. */
  #engineExecutor(): Promise<LocalExecutor> {
    this.#executor ??= this.#runtimeOfObject()
      .then(async (runtime) => this.engineOf(runtime, await this.#harnessesOf(runtime)).executor)
      .catch((error: unknown) => {
        this.#executor = undefined;
        throw error;
      });
    return this.#executor;
  }

  /** The runtime of the object's scope, built on first use. A failed build isn't kept. */
  #runtimeOfObject(): Promise<Runtime> {
    this.#runtime ??= this.#runtimeOptions()
      .then((options) => createRuntime(this.env as unknown as RuntimeEnv, options))
      .catch((error: unknown) => {
        this.#runtime = undefined;
        throw error;
      });
    return this.#runtime;
  }

  /** The D1 run list of the object's scope, built on first use. A failed read isn't kept. */
  #runListOfScope(): Promise<D1RunList> {
    const { DB } = this.env as unknown as Pick<RuntimeEnv, "DB">;
    this.#scopedRunList ??= this.#runtimeOptions()
      .then(({ scope }) => new D1RunList(DB, { scope: scope ?? "" }))
      .catch((error: unknown) => {
        this.#scopedRunList = undefined;
        throw error;
      });
    return this.#scopedRunList;
  }

  /** The runtime of the scope the object was first written under, with the deployment's definitions. */
  async #runtimeOptions(): Promise<RuntimeOptions> {
    return runtimeOptionsOfNamePrefix(await this.namePrefix());
  }
}
