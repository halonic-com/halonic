import { ConnectorFailedError } from "@halonicjs/adapter-agent-host-client";
import {
  allowedToolsCheck,
  approveNamedTool,
  checkConnectorTools,
  connectorConfigOf,
  type ListedToolApprovalCheck,
  type NamedToolApproval,
  reviewListedTools,
  revokeNamedTool,
} from "@halonicjs/app";
import { asksBeforeEachUse, type Connector } from "@halonicjs/format";
import type {
  Clock,
  ConnectorConfig,
  DefinitionSource,
  Digest,
  FolderReader,
  HttpClient,
  ListedToolFingerprint,
  Secrets,
  TokenStore,
  ToolApprovalStore,
  ToolRisk,
} from "@halonicjs/ports";
import { KindedError } from "@halonicjs/std";
import {
  ConnectorCouldntList,
  type ListedToolsHost,
  type ListedToolsSnapshot,
  type ListingFailure,
  listedToolsSnapshot,
  WorkspaceNotTrusted,
} from "@halonicjs/studio-feature-library/api";
import { filesOf, harnessWorkingFolders, type LoadedWorkspace } from "@halonicjs/workspace";
import type { ToolLister } from "../connect/agent-host-tool-lister.ts";
import { type HostLocationOf, hostRootOf, hostWorkspace } from "../connect/host-workspace.ts";
import { loadOpenFolder } from "../studio/folder-items.ts";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { connectorProgramCommand } from "./connector-program-command.ts";

type ListedToolPick = Parameters<ListedToolsHost["approve"]>[1][number];
type ListedToolsApproval = Awaited<ReturnType<ListedToolsHost["approve"]>>;

/** What {@link WorkspaceListedTools} reads and writes. */
export interface WorkspaceListedToolsOptions {
  /** The workspace's files, where its connectors are declared. */
  readonly definitions: DefinitionSource;
  /** The whole folder, for its real location and its agents' real working folders. */
  readonly folder: FolderReader;
  /** Where the agent host sees the folder, which the listing names to it (HAL-22663). */
  readonly hostLocationOf: HostLocationOf;
  /** The folder's trust, checked on the files a start reads, before every start. */
  readonly trust: Pick<WorkspaceTrust, "checkLoaded">;
  /** Where approvals are kept: the profile's `tool-approvals`, which the CLI reads too. */
  readonly approvals: ToolApprovalStore;
  readonly digest: Digest;
  readonly clock: Clock;
  readonly secrets: Secrets;
  readonly tokens: TokenStore;
  readonly http: HttpClient;
  /** Starts a connector and reads its tools. */
  readonly listTools: ToolLister;
  /** Hears the tools an approval saved, so what a run left waiting comes off the Library's list. */
  readonly onApproved?: (connectorId: string, names: readonly string[]) => void;
  /** Opens the window's trust check over the page; see {@link ListedToolsHost.askTrust}. */
  readonly askTrust?: () => Promise<"trusted" | "declined">;
}

/** One connector of the workspace, from the single read that trust is checked on and that starts it. */
interface OpenedSource {
  readonly workspace: LoadedWorkspace;
  readonly connector: Connector;
  /** The path in the workspace of the file that holds the connector. */
  readonly file: string;
  readonly location: string;
}

/**
 * The listed tools of one open workspace's connectors (requirement `studio.workspace-listed-tools`),
 * read the way `halonic tools review` reads them: the workspace must be trusted as it is now, or
 * nothing starts. Each call reads the files once, and trust is checked on that read, so what
 * starts is what was found trusted. The server is read again for every review and every approval, so a person
 * approves the version it lists now, never a remembered one. A rejected call says why, and the
 * review dialog shows it.
 *
 * @example
 * services.provide(ListedToolsHostService, new WorkspaceListedTools(options));
 */
export class WorkspaceListedTools implements ListedToolsHost {
  readonly #options: WorkspaceListedToolsOptions;
  readonly #listeners = new Set<() => void>();

  /** Present only when the app can show the trust check; see {@link ListedToolsHost.askTrust}. */
  askTrust?: NonNullable<ListedToolsHost["askTrust"]>;

  constructor(options: WorkspaceListedToolsOptions) {
    this.#options = options;
    if (options.askTrust !== undefined) {
      this.askTrust = options.askTrust;
    }
  }

  async review(connectorId: string): Promise<ListedToolsSnapshot> {
    const source = await this.#open(connectorId);
    const sourceName = source.connector.name ?? source.connector.id;
    // None of these has tools Studio can list: Google's and Paperclip's are built in, and an http
    // server's can't be read here yet. The connector's page gives `halonic tools review` for those.
    const { transport } = source.connector;
    if ("google" in transport || "paperclip" in transport || "http" in transport) {
      return nothingToReview(sourceName);
    }
    // A tool the connector's `tools.allow` leaves out is never offered to agents, so it isn't shown (HAL-12340).
    const check = allowedToolsCheck(await this.#check(source), source.connector);
    const risks = listedRisksOf(check);
    return listedToolsSnapshot(sourceName, reviewListedTools(check), {
      workspaceName:
        filesOf(source.workspace, "workspace")[0]?.value.name ?? folderNameOf(source.location),
      // The engine's rule, so the screen says what a run does (HAL-12545).
      asksBeforeUse: (toolName) =>
        asksBeforeEachUse(source.connector.tools, toolName, risks.get(toolName)),
    });
  }

  async approve(
    connectorId: string,
    picks: readonly ListedToolPick[],
  ): Promise<ListedToolsApproval> {
    const source = await this.#open(connectorId);
    if ("google" in source.connector.transport || "paperclip" in source.connector.transport) {
      throw new Error("this connector's tools are built in, so there is nothing to approve");
    }
    const check = await this.#check(source);
    const approved: string[] = [];
    const changed: string[] = [];
    try {
      await this.#approveAll(check, picks, approved, changed);
    } finally {
      // Picks saved before a refusal still changed what is approved.
      if (approved.length > 0) {
        this.#options.onApproved?.(connectorId, approved);
        this.#changed();
      }
    }
    return { approved, changed };
  }

  async #approveAll(
    check: ListedToolApprovalCheck,
    picks: readonly ListedToolPick[],
    approved: string[],
    changed: string[],
  ): Promise<void> {
    for (const pick of picks) {
      const result = await approveNamedTool(
        check,
        pick.name,
        this.#options.approvals,
        this.#options.clock,
        pick.fingerprint as ListedToolFingerprint,
      );
      if (result.outcome === "changed") {
        changed.push(pick.name);
        continue;
      }
      if (result.outcome !== "approved" && result.outcome !== "already_approved") {
        const saved = approved.length > 0 ? ` (${approved.join(", ")} were approved first)` : "";
        throw new Error(refusalOf(pick.name, result) + saved);
      }
      approved.push(pick.name);
    }
  }

  async removeApproval(connectorId: string, toolName: string): Promise<void> {
    const { connector, location } = await this.#open(connectorId);
    await revokeNamedTool(this.#options.approvals, {
      location: await hostRootOf(this.#options.hostLocationOf, location),
      source: connector.id,
      name: toolName,
    });
    this.#changed();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #changed(): void {
    for (const listener of this.#listeners) listener();
  }

  async #open(connectorId: string): Promise<OpenedSource> {
    const workspace = await loadOpenFolder(this.#options.definitions);
    const file = filesOf(workspace, "connector").find(
      (candidate) => candidate.value.id === connectorId,
    );
    if (file === undefined) {
      throw new Error(`this workspace has no connector "${connectorId}"`);
    }
    const location = await this.#options.folder.locationOf();
    if (location === null) throw new Error("the workspace folder has no location");
    return { workspace, connector: file.value, file: file.path, location };
  }

  /** Starts the connector and checks what it lists against the approvals, as a run would. */
  async #check(source: OpenedSource): Promise<ListedToolApprovalCheck> {
    const { workspace, connector } = source;
    if ("http" in connector.transport) {
      throw new KindedError("unavailable", "Studio can't list this server's tools yet");
    }
    const trusted = await this.#options.trust.checkLoaded(workspace);
    if (trusted.status !== "trusted") {
      throw new WorkspaceNotTrusted();
    }
    const grant = trusted.grant;
    const config = connectorConfigOf(connector);
    // The host gets its own path of the folder, and keeps the approvals under it: its approvals
    // routes answer only for a folder it serves.
    const host = await hostWorkspace(this.#options.folder, this.#options.hostLocationOf);
    const listed = await this.#options
      .listTools(config, {
        secrets: this.#options.secrets,
        tokens: this.#options.tokens,
        http: this.#options.http,
        workspaceRoot: host.root,
        workingFolders: await host.workingFolders(harnessWorkingFolders(workspace)),
        trust: host.grantOf(grant),
      })
      .catch((error: unknown) => {
        if (!(error instanceof ConnectorFailedError)) throw error;
        throw new ConnectorCouldntList(listingFailureOf(error, config, source), { cause: error });
      });
    const check = await checkConnectorTools({
      location: host.root,
      connector,
      listed,
      trust: host.grantOf(grant),
      store: this.#options.approvals,
      digest: this.#options.digest,
      clock: this.#options.clock,
    });
    if (!check.ok) throw new Error(check.error);
    return check.value;
  }
}

/**
 * The cause the agent host named, for the connector page's words (UX check C2). The server doesn't
 * say which secret it refused, so a refused secret carries all the connector's secrets. A program
 * that stopped right after it started carries its file and the line that starts it, so the page
 * says where to look and what to run (C634 #5).
 */
function listingFailureOf(
  { failure }: ConnectorFailedError,
  config: ConnectorConfig,
  { connector, file, location }: OpenedSource,
): ListingFailure {
  if (failure.reason === "program-stopped" && "stdio" in connector.transport) {
    const command = connectorProgramCommand(location, connector.transport.stdio);
    return { ...failure, file, ...(command === undefined ? {} : { command }) };
  }
  if (failure.reason !== "secret-refused") return failure;
  const secrets = new Set([
    ...(config.secret === undefined ? [] : [config.secret]),
    ...Object.values(config.secretEnv),
  ]);
  return { reason: failure.reason, secrets: [...secrets] };
}

/** The folder's own name, as the CLI names an unnamed workspace: the last part of its path. */
function folderNameOf(location: string): string {
  return (
    location
      .split(/[\\/]/)
      .filter((part) => part !== "")
      .at(-1) ?? location
  );
}

/**
 * Each listed tool's risk as the check read its listing, by the name its
 * server lists it under: the tools that are on and the waiting ones.
 */
function listedRisksOf(check: ListedToolApprovalCheck): ReadonlyMap<string, ToolRisk> {
  const on = check.tools.flatMap((tool) =>
    tool.kind === "listed" ? [[tool.listedName, tool.risk] as const] : [],
  );
  const waiting = check.waiting.map((tool) => [tool.listedName, tool.risk] as const);
  return new Map([...on, ...waiting]);
}

/** A connector whose tools are built in lists none, so there is nothing to approve. */
function nothingToReview(sourceName: string): ListedToolsSnapshot {
  return {
    sourceName,
    workspaceName: sourceName,
    toReview: [],
    keepsChanging: [],
    refused: [],
    approved: [],
    approvedWithoutAsking: [],
    listingRefused: null,
    unreadable: null,
    hasApprovals: false,
  };
}

/** Why a pick couldn't be approved, for the dialog's "Couldn't approve the tools: …". */
function refusalOf(name: string, result: NamedToolApproval): string {
  switch (result.outcome) {
    case "refused":
      return `Halonic refused "${name}": ${result.reason}`;
    case "not_listed":
      return `the server doesn't list "${name}" any more`;
    case "unreadable":
      return "an approval of this server can't be read";
    default:
      return `"${name}" couldn't be approved`;
  }
}
