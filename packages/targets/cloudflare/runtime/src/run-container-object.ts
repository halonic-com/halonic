import {
  RunContainerObject as AdapterRunContainerObject,
  type ContainerOutboundProps,
  type UsagePrincipal,
  type UsageRefusal,
} from "@halonicjs/adapter-cloudflare-durable";
import type { RunContainerSetup } from "@halonicjs/adapter-sandbox-cloudflare-container";
import { systemClock } from "@halonicjs/std";
import { type ContainerSpendEnv, ContainerSpendGuard } from "./container-spend.ts";
import type { RuntimeEnv } from "./env.ts";
import { runBridgeObject } from "./run-bridge-stub.ts";
import type { UsageObjectCalls } from "./usage-meter.ts";

/** What the Worker's own exports give a Durable Object: the entrypoint the intercepts go to. */
interface WorkerExports {
  ContainerOutbound(options: { props: ContainerOutboundProps }): Fetcher;
}

/**
 * The Worker's run container object (requirement `runtime.run-container-object`): the adapter's
 * class, with its container's intercepts pointed at the Worker's `ContainerOutbound` and the run's
 * bridge credential revoked in the run's own run object, which has the same name.
 *
 * Where the deployment binds `USAGE`, its container starts only through `beginWithinPlan`, and
 * its end or deadline settles the time it ran (requirement `runtime.run-container-spend`).
 *
 * The Worker exports it as `RunContainerObject`, the class name Cloudflare keys the objects' data by.
 */
export class RunContainerObject extends AdapterRunContainerObject {
  readonly #spend = new ContainerSpendGuard({
    env: this.env as unknown as ContainerSpendEnv,
    usageOf: (scope) => {
      const { USAGE } = this.env as unknown as Pick<RuntimeEnv, "USAGE">;
      if (USAGE === undefined) throw new Error("This deployment binds no USAGE.");
      return USAGE.get(USAGE.idFromName(scope)) as unknown as UsageObjectCalls;
    },
    storage: {
      get: (key) => this.ctx.storage.get(key),
      put: (key, value) => this.ctx.storage.put(key, value),
    },
    clock: systemClock,
  });

  /**
   * Starts the run's container once the plan of `principal`'s scope has reserved its time for
   * that member, or answers the plan's refusal and starts nothing.
   */
  beginWithinPlan(
    principal: UsagePrincipal,
    setup: RunContainerSetup,
  ): Promise<UsageRefusal | null> {
    // Checked before the guard writes its claim and reserves: another run's setup must leave
    // this object's claim free and the plan untouched.
    if (setup.runId !== this.ctx.id.name) {
      return Promise.reject(
        new Error(`This container belongs to another run than ${setup.runId}.`),
      );
    }
    return this.#spend.beginWithinPlan(principal, setup, () => super.begin(setup));
  }

  /** @throws Error where the deployment binds `USAGE`: a container starts there only within the plan */
  override begin(setup: RunContainerSetup): Promise<void> {
    if (this.#spend.guarded()) {
      return Promise.reject(new Error("This deployment starts run containers only within a plan."));
    }
    return super.begin(setup);
  }

  /** Stops the container, then settles its time. A refused end settles nothing: it may still run. */
  override async end(runId: string): Promise<void> {
    await super.end(runId);
    await this.#spend.settle();
  }

  /**
   * The container's deadline: it is stopped, then its time is settled. An alarm that throws
   * settles nothing, as the container may still run; Cloudflare retries it.
   */
  override async alarm(): Promise<void> {
    await super.alarm();
    await this.#spend.settle();
  }

  protected override outboundHandler(props: ContainerOutboundProps): Fetcher {
    return (this.ctx.exports as unknown as WorkerExports).ContainerOutbound({ props });
  }

  protected override revokeBridge(runObjectName: string): Promise<void> {
    return runBridgeObject(this.env as unknown as RuntimeEnv, runObjectName).revokeBridge();
  }
}
