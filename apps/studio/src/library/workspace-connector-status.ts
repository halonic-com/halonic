import { type Connector, connectorIsLocal } from "@halonicjs/format";
import type { ChatTurnWaiting, DefinitionStore, DefinitionWatch } from "@halonicjs/ports";
import {
  connectorFacts,
  type GoogleSetupAccount,
  type GoogleSetupAccounts,
} from "@halonicjs/studio-feature-google-setup/api";
import type {
  ConnectorAsks,
  ConnectorConnection,
  ConnectorStatus,
  ConnectorStatusHost,
  RecordedRefusal,
  RefusalsFeed,
} from "@halonicjs/studio-feature-library/api";
import { type ConnectionState, connectionStateOf } from "@halonicjs/studio-feature-library/api";
import { filesOf, placeOf } from "@halonicjs/workspace";
import type { RequestLogs } from "../assistant/chat-request-log.ts";
import { loadOpenFolder } from "../studio/folder-items.ts";
import { connectorTroubles } from "./connector-troubles.ts";
import { googleAskFirst } from "./workspace-new-connector.ts";

/** What {@link WorkspaceConnectorStatus} reads. */
export interface WorkspaceConnectorStatusOptions {
  /** The workspace's files, where its connectors are declared. */
  readonly definitions: DefinitionStore;
  /** What the engine refused since Halonic started. */
  readonly refusals: RefusalsFeed;
  /** The workspace's Google accounts, where a Google connector's sign-in is kept. */
  readonly google: Pick<GoogleSetupAccounts, "list" | "subscribe">;
  /** The workspace folder's absolute path, which the commands to copy name (D1, HAL-12725). */
  readonly folder?: string;
  /**
   * Calls its listener when the window comes to the front, so the connectors are read again
   * then too; returns a function that stops it.
   */
  readonly onFocus?: (listener: () => void) => () => void;
  /** Called with the error when the files can't be watched; the Studio logs it. */
  readonly onWatchError?: (error: unknown) => void;
  /**
   * The local request logs the engine keeps, which say what went wrong with a local integration's
   * last call (`app.connector-trouble`). Absent without an agent host: no connector has a trouble.
   */
  readonly requestLogs?: RequestLogs | undefined;
  /**
   * The listed tools of one connector that the agent host keeps as waiting for approval, which a
   * run noted before this window opened (`studio.library-host-waiting`). Absent without an agent
   * host: only what this window's chats and runs left waiting is shown.
   */
  readonly hostWaiting?: ((connectorId: string) => Promise<readonly ChatTurnWaiting[]>) | undefined;
  /**
   * Called with the error when the agent host can't say what it keeps as waiting; the Studio logs
   * it. The read then lists only what this window's chats and runs left waiting.
   */
  readonly onHostWaitingError?: (error: unknown) => void;
  /**
   * Calls its listener when the listed tools' approvals change, so a tool approved in the Library
   * leaves the waiting list even when only the agent host had listed it; returns a function that
   * stops it.
   */
  readonly onToolsChanged?: ((listener: () => void) => () => void) | undefined;
}

/** The state of a Google connector whose account has no setup record yet. */
const notSetUp: ConnectionState = connectionStateOf({
  configured: false,
  signedIn: false,
  secretValid: false,
  apiOn: false,
});

/** How a connector file says it connects. Secrets by name only. */
function connectionOf({ transport, secret }: Connector): ConnectorConnection {
  if ("http" in transport) {
    return {
      kind: "http",
      url: transport.http.url,
      secrets: secret === undefined ? [] : [secret],
    };
  }
  if ("stdio" in transport) {
    const { command, args, secretEnv } = transport.stdio;
    return {
      kind: "stdio",
      command: [command, ...args].join(" "),
      secrets: Object.values(secretEnv ?? {}),
    };
  }
  if ("google" in transport) return { kind: "google", account: transport.google.account };
  if ("integration" in transport) {
    const { folder, secrets } = transport.integration;
    return { kind: "integration", folder, secrets: integrationSecretsOf(secrets) };
  }
  if ("plugin" in transport) return { kind: "plugin", id: transport.plugin.id };
  return { kind: "paperclip", connection: transport.paperclip.connection };
}

/**
 * The workspace secrets a local integration gets, by name: the one its file picks for each secret
 * of the integration's sheet, once each and sorted. The runner gives it only these
 * (`chosenSecrets`), never the connector's own `secret`, so the page offers no other.
 */
function integrationSecretsOf(picks: Readonly<Record<string, string>> | undefined): string[] {
  return [...new Set(Object.values(picks ?? {}))].sort();
}

/** Whether the list names exactly the tools a new Google connector asks first about, in any order. */
function isGoogleAskFirst(approve: readonly string[]): boolean {
  const listed = new Set(approve);
  return listed.size === googleAskFirst.length && googleAskFirst.every((tool) => listed.has(tool));
}

/**
 * What the file says about asking first, in the two ways the New connector dialog writes it. A
 * list that differs from the dialog's, even by one tool, says nothing: the page never says more
 * than the file does.
 */
function asksOf({ transport, tools }: Connector): ConnectorAsks | undefined {
  if (tools.approve === "all") return "every-tool";
  if ("google" in transport && isGoogleAskFirst(tools.approve)) return "changes";
  return undefined;
}

/**
 * The connectors of one open workspace as the Library's status view reads them
 * (requirement `studio.workspace-connector-status`).
 *
 * A connector's file says it is set up, not that it works, so its state is "Not checked yet"
 * until something reads its sign-in and secret; it never says "Connected" on a guess. A connector
 * whose file doesn't read is listed with an error state, so its page doesn't say it is gone.
 * An expired sign-in shows as a refusal when a call fails. A Google connector's sign-in is in its
 * account's setup record, so its state comes from the record, the same one the Google setup block
 * shows. A Google connector whose account has no setup record yet is listed as not connected.
 * When an account's setup changes, the status tells its listeners, so the Library never shows an
 * older state than the setup block.
 *
 * @example
 * services.provide(
 *   ConnectorStatusHostService,
 *   new WorkspaceConnectorStatus({ definitions, refusals: new RefusalsFeed(), google }),
 * );
 */
export class WorkspaceConnectorStatus implements ConnectorStatusHost {
  readonly folder: string | undefined;
  readonly #options: WorkspaceConnectorStatusOptions;
  readonly #listeners = new Set<() => void>();
  #stopWatching: (() => void) | undefined;

  constructor(options: WorkspaceConnectorStatusOptions) {
    this.folder = options.folder;
    this.#options = options;
  }

  async list(): Promise<readonly ConnectorStatus[]> {
    const workspace = await loadOpenFolder(this.#options.definitions);
    const files = filesOf(workspace, "connector");
    const connectors = files.map(({ value }) => value);
    const accounts = connectors.some(({ transport }) => "google" in transport)
      ? await this.#options.google.list()
      : [];
    // The engine starts only local connectors in a local-only workspace (`engine.local-only`).
    const localOnly = filesOf(workspace, "workspace")[0]?.value.privacy.localOnly ?? false;
    const { definitions, requestLogs } = this.#options;
    const troubles = await connectorTroubles(definitions, connectors, requestLogs);
    const listed = connectors.map((connector): ConnectorStatus => {
      const asks = asksOf(connector);
      const trouble = troubles.get(connector.id);
      return {
        id: connector.id,
        name: connector.name ?? connector.id,
        state: this.#stateOf(connector, accounts),
        connection: connectionOf(connector),
        ...(asks === undefined ? {} : { asks }),
        ...(localOnly && !connectorIsLocal(connector) ? { blocked: true } : {}),
        ...(trouble === undefined ? {} : { trouble }),
      };
    });
    // A file that parsed is not an unreadable one.
    const known = new Set(connectors.map(({ id }) => id));
    const unreadable = new Set<string>();
    for (const { file } of workspace.issues) {
      const place = placeOf(file);
      if (place?.kind !== "connector" || place.placeId === undefined) continue;
      if (known.has(place.placeId) || unreadable.has(place.placeId)) continue;
      unreadable.add(place.placeId);
    }
    return [
      ...listed,
      ...[...unreadable].map(
        (id): ConnectorStatus => ({
          id,
          name: id,
          state: "unreadable",
          reason:
            "Halonic couldn't read this connector's file. Open the file and fix what it says.",
        }),
      ),
    ];
  }

  /** A Google connector's state is its account's record's; any other connector is not checked yet. */
  #stateOf(
    connector: { readonly id: string; readonly transport: object },
    accounts: readonly GoogleSetupAccount[],
  ): ConnectionState {
    if (!("google" in connector.transport)) return "not-checked";
    const account = accounts.find(({ record }) => record.connector.id === connector.id);
    return account === undefined ? notSetUp : connectionStateOf(connectorFacts(account));
  }

  async refusals(connectorId: string): Promise<readonly RecordedRefusal[]> {
    return this.#options.refusals.refusals(connectorId);
  }

  /**
   * What this window's chats and runs left waiting, then what the agent host keeps as waiting and
   * they didn't name, so a window that opened after the run still lists it. A host that can't
   * answer costs only its part of the list: the error is reported, and the connector's page keeps
   * its state, connection and secrets. The tools stay off either way.
   */
  async waiting(connectorId: string): Promise<readonly ChatTurnWaiting[]> {
    const seen = this.#options.refusals.waiting(connectorId);
    const { hostWaiting } = this.#options;
    if (hostWaiting === undefined) return seen;
    let kept: readonly ChatTurnWaiting[];
    try {
      kept = await hostWaiting(connectorId);
    } catch (error) {
      this.#options.onHostWaitingError?.(error);
      return seen;
    }
    const named = new Set(seen.map((tool) => tool.name));
    return [...seen, ...kept.filter((tool) => !named.has(tool.name))];
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    this.#startWatching();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) this.#stopWatchingAll();
    };
  }

  /**
   * Listens to the refusals, the listed tools' approvals, the Google accounts, the window's focus
   * and the files, for as long as anyone listens.
   */
  #startWatching(): void {
    if (this.#stopWatching !== undefined) return;
    const tell = () => {
      for (const listener of [...this.#listeners]) listener();
    };
    const stopRefusals = this.#options.refusals.subscribe(tell);
    const stopTools = this.#options.onToolsChanged?.(tell) ?? (() => {});
    const stopGoogle = this.#options.google.subscribe(tell);
    const stopFocus = this.#options.onFocus?.(tell) ?? (() => {});
    const reportWatchError = (error: unknown) => this.#options.onWatchError?.(error);
    // A watch that fails or never opens costs only the live update: the files are still read
    // again on focus. The error is reported, not swallowed.
    const watch: Promise<DefinitionWatch | undefined> = this.#options.definitions
      .watch({ changed: tell, failed: reportWatchError })
      .catch((error: unknown) => {
        reportWatchError(error);
        return undefined;
      });
    this.#stopWatching = () => {
      stopRefusals();
      stopTools();
      stopGoogle();
      stopFocus();
      void watch.then((open) => open?.close());
    };
  }

  #stopWatchingAll(): void {
    this.#stopWatching?.();
    this.#stopWatching = undefined;
  }
}
