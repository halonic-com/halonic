import { randomUUID } from "node:crypto";
import type { ConnectorClient } from "@halonicjs/ports";
import { OpenLimit } from "../server/open-limit.ts";
import { withoutValues } from "./connector-routes.ts";

/** How many connectors the host keeps open at once. Each may run a sandboxed program. */
export const defaultMaxConnectors = 64;

/**
 * The workspace connectors the host has open, by an id it made. Studio names
 * a connector by that id in later requests; an id the host didn't make finds
 * nothing. A connector starts its program (and its sandbox session) on its
 * first call and stops both when it closes, so closing every connector when
 * the host stops leaves no program running.
 *
 * Once {@link ConnectorTable.closeAll} has started, the host is stopping and
 * the table takes no new connector.
 */
export class ConnectorTable {
  private readonly connectors = new Map<string, ConnectorClient>();
  /** Each connector's secret values, which a failure's log line leaves out. Already in memory for its start. */
  private readonly secretValues = new Map<string, readonly string[]>();
  /** Each connector's workspace, as a real path: the one its trust was checked on, also for a program copy of it. */
  private readonly workspaces = new Map<string, string>();
  private readonly openLimit: OpenLimit;
  private stopping = false;

  constructor(options: { maxConnectors?: number } = {}) {
    const max = options.maxConnectors ?? defaultMaxConnectors;
    this.openLimit = new OpenLimit(max, () => this.connectors.size);
  }

  /** True once {@link ConnectorTable.closeAll} has started. */
  get isStopping(): boolean {
    return this.stopping;
  }

  /** Takes a place for a connector about to be added; see `OpenLimit.reserve`. @returns undefined when the table is full */
  reserve(): (() => void) | undefined {
    return this.openLimit.reserve();
  }

  /**
   * Keeps `client` and returns its new id.
   *
   * @param secretValues - the values of the connector's own secrets, kept until it closes
   * @param workspace - the workspace it runs for, which {@link ConnectorTable.closeWorkspace} closes it with
   * @returns undefined when the host has started stopping: the caller still owns `client` and closes it
   */
  add(
    client: ConnectorClient,
    secretValues: readonly string[] = [],
    workspace?: string,
  ): string | undefined {
    if (this.stopping) return undefined;
    const id = randomUUID();
    this.connectors.set(id, client);
    this.secretValues.set(id, secretValues);
    if (workspace !== undefined) this.workspaces.set(id, workspace);
    return id;
  }

  get(id: string): ConnectorClient | undefined {
    return this.connectors.get(id);
  }

  /** The secret values the connector was opened with; none for an id the table doesn't have. */
  secretValuesOf(id: string): readonly string[] {
    return this.secretValues.get(id) ?? [];
  }

  /**
   * Forgets the connector, then closes it. It is forgotten even when it fails to close.
   *
   * @returns false when there is no connector with this id
   * @throws what the connector's own `close` throws
   */
  async close(id: string): Promise<boolean> {
    const client = this.connectors.get(id);
    if (client === undefined) return false;
    this.connectors.delete(id);
    this.secretValues.delete(id);
    this.workspaces.delete(id);
    await client.close();
    return true;
  }

  /**
   * Closes every connector of `workspace` (a real path), as the program
   * copies' `start` does before it sweeps them. One that fails to close
   * doesn't stop the others; each is forgotten all the same.
   *
   * @returns why each one that failed to close failed, without its secret values
   */
  async closeWorkspace(workspace: string): Promise<string[]> {
    const ids = [...this.workspaces].filter(([, of]) => of === workspace).map(([id]) => id);
    // Read before the closes: a close forgets the connector's values before it can fail.
    const secretValues = ids.map((id) => this.secretValuesOf(id));
    const results = await Promise.allSettled(ids.map((id) => this.close(id)));
    return results.flatMap((result, index) => {
      if (result.status === "fulfilled") return [];
      const reason: unknown = result.reason;
      const message = reason instanceof Error ? reason.message : String(reason);
      return [withoutValues(message, secretValues[index] ?? [])];
    });
  }

  /** Closes every connector, when the host stops. One that fails to close doesn't stop the others. */
  async closeAll(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled([...this.connectors.keys()].map((id) => this.close(id)));
  }
}
