import type { OutsideRunCall, SendingSettings } from "@halonicjs/app";
import type {
  ClientSecretStore,
  ServiceResult,
  SetupRecords,
  SetupService,
  SetupValues,
} from "@halonicjs/google-setup";
import type {
  ChatAgentSettings,
  Clock,
  Coordination,
  IdGenerator,
  PasswordHasher,
  RunExecutor,
  RunStore,
  Secrets,
  TokenStore,
} from "@halonicjs/ports";
import type { PlacedRoutine } from "@halonicjs/routines";
import type { CloudInboxPorts } from "./cloud-inbox-api.ts";
import type { ManyUserPorts } from "./many-users-api.ts";
import type { MessagingPorts } from "./messaging-api.ts";
import type { ModelChoicePort } from "./model-choice-api.ts";
import type { NoticeFacts } from "./notice-runs.ts";
import type { PaperclipKeyPorts } from "./paperclip-key-api.ts";
import type { ProviderKeyStore } from "./provider-key-store.ts";
import type { RequestCountStore } from "./request-count-store-api.ts";
import type { RoutineSchedule } from "./routine-schedule-api.ts";
import type { WaitFacts } from "./wait-context.ts";

/**
 * The `Request → Response` handler behind `halonic serve` and a cloud Worker.
 * It uses only Web-standard types, so the same handler runs on Node and on a
 * Worker. Everything that touches the outside world comes in through
 * {@link ServerPorts}, and nothing is kept in module-level memory.
 */
export interface Server {
  /**
   * Answers one request. `context` is what the host knows about the
   * connection and can vouch for; the server never reads it from a header.
   * It never throws for a request it can't serve: a refused or failed
   * request gets a {@link ServerErrorBody} with the right status. A request
   * that goes over the daily ceiling is refused here, before routing, and
   * never starts a run.
   */
  handle(request: Request, context?: RequestContext): Promise<Response>;
}

/**
 * Facts about one connection that only the host can vouch for: the socket
 * address on Node, `CF-Connecting-IP` on Cloudflare. A host must never fill
 * these from a header the client sets, such as `X-Forwarded-For`.
 */
export interface RequestContext {
  /** The client's address. When absent, the login limit counts the whole server only. */
  readonly clientAddress?: string;
  /**
   * Whether the client reached the host over HTTPS, also when a proxy ended
   * TLS in front of it. When absent, the scheme of the request URL decides.
   */
  readonly secure?: boolean;
}

/** The body of every error the server sends: a code, a short message and sometimes a fix, never a stack, path or secret. */
export interface ServerErrorBody {
  /** A stable word a client can switch on, such as `host_not_allowed`. */
  readonly code: string;
  /** One short sentence for a person. */
  readonly message: string;
  /** What the person can do about it, when the error says. */
  readonly fix?: string;
}

/** What a host decides before it starts the server. None of it is a secret. */
export interface ServerConfig {
  /** The deployment's id in `deployments.yaml`, so each deployment has its own count. */
  readonly deploymentId: string;
  /** The server's version, as `GET /api/hello` reports it. */
  readonly version: string;
  /** The oldest Android app this server works with, as `GET /api/hello` reports it. */
  readonly minAppVersion: string;
  /**
   * The `Host` names the server answers to. Letter case doesn't matter: the
   * server compares them lowercased. A name has no port, unless the host
   * listens on a fixed port, and then it includes it. A request with any other
   * `Host` is refused. A server with no password accepts only loopback names,
   * whatever this holds.
   */
  readonly allowedHosts: readonly string[];
  /**
   * The `https` origin a proxy on the same computer serves the server under,
   * such as `https://engine.example.com`. When set, the server answers only to
   * that origin's host, never to a loopback name or `allowedHosts`, and treats
   * every request as `secure`. With no password it answers nothing.
   */
  readonly publicOrigin?: string;
  /** The deployment's `limits.dailyRequests`. No ceiling when absent. */
  readonly dailyRequests?: number;
  /** The most bytes a request body may have; the limit is enforced while the body streams. */
  readonly maxBodyBytes: number;
}

/** Whether the workspace may start programs on this computer, as a person last decided. */
export type TrustState = "trusted" | "new" | "changed" | "unreadable" | "refused";

/** What the trust check found about the workspace the server runs. */
export interface TrustDecision {
  readonly state: TrustState;
  /** One short sentence for a person, such as what changed since the workspace was trusted. */
  readonly message: string;
}

/**
 * The host's trust check for the workspace the server runs. It is read-only on
 * purpose: only a person at the computer grants trust, with `halonic trust`,
 * so the server has no call to grant it and no way to update a record.
 * It checks the workspace as it is now, every time, and never from memory.
 */
export interface TrustGate {
  check(): Promise<TrustDecision>;
}

/**
 * The routines a webhook may start. The host loads them from the workspace
 * the server runs, at every request, so an edited or disabled routine counts
 * at once.
 */
export interface WebhookRoutines {
  /**
   * The routine at a webhook address, or `null` when there is none.
   *
   * @param key The routine's key as `routineKey` writes it: `<hubId>/<routineId>` or `@workspace/<routineId>`.
   */
  find(key: string): Promise<PlacedRoutine | null>;
}

/** Records the cause of an unexpected failure, so an operator can find it. It must not throw. */
export interface ErrorLog {
  record(error: unknown): void;
}

/** One finished request, as the request log sees it. It never holds a query string, a header or a body. */
export interface RequestLogEntry {
  readonly method: string;
  /** The path only, never the query. */
  readonly path: string;
  readonly status: number;
}

/**
 * Where finished requests are logged, by method, path and status. The server
 * leaves out the routes that carry a secret, so a host may log every entry
 * it gets. It must not throw.
 */
export interface RequestLog {
  record(entry: RequestLogEntry): void;
}

/** The account a Google setup is for and the services it was ticked for. Neither holds a secret. */
export interface GoogleSetupSubject {
  /** The Google account's address, which the steps use as the default support and contact e-mail. */
  readonly account: string;
  /** The ticked services, with the Google fields of their sheets. */
  readonly services: readonly SetupService[];
}

/**
 * What the host knows about a setup that the setup record doesn't keep: the
 * account's address and the ticked services come from the connector settings.
 */
export interface GoogleSetupSource {
  /** The subject of a setup, or `null` when no connector uses the account any more. */
  describe(accountRef: string): Promise<GoogleSetupSubject | null>;
}

/** How a test of a staged client secret ended. No kind holds a secret. */
export type StagedSecretOutcome =
  | { readonly kind: "accepted" }
  | { readonly kind: "refused" }
  | { readonly kind: "signInRefused" }
  | {
      readonly kind:
        | "nothingStaged"
        | "notSignedIn"
        | "unreachable"
        | "googleError"
        | "unexpectedAnswer";
    };

/** How Check again ended. No kind holds a secret or a token. */
export type GoogleCheckOutcome =
  | {
      readonly kind: "checked";
      readonly services: readonly ServiceResult[];
    }
  | { readonly kind: "signInRefused" }
  | { readonly kind: "clientRefused" }
  | {
      readonly kind:
        | "refreshBlocked"
        | "notSignedIn"
        | "noClientSecret"
        | "unreachable"
        | "googleError"
        | "unexpectedAnswer";
    };

/** What Check again starts from: the account's record and its ticked services. Nothing here is a secret. */
export interface GoogleCheckRequest {
  readonly accountRef: string;
  readonly clientId: string;
  readonly clientRef: string;
  readonly services: readonly SetupService[];
  readonly projectId?: string;
  readonly refreshRefused: SetupValues["refreshRefused"];
}

/** What a sign-in starts from. Nothing here is a secret. */
export interface GoogleSignInStart {
  readonly accountRef: string;
  readonly clientId: string;
  readonly clientRef: string;
  /** The server's own port and the callback path Google sends the browser back to. */
  readonly redirect: { readonly port: number; readonly path: string };
  /** The connector's address, the login hint. Personal data: never logged. */
  readonly account: string;
  readonly services: readonly SetupService[];
  readonly projectId?: string;
}

/**
 * How a sign-in ended. No kind holds a code, a token or a secret. `wrongAccount`
 * holds the address Google confirmed, which is personal data: it goes only to
 * the open setup item, never to a log or a page.
 */
export type GoogleSignInOutcome =
  | {
      readonly kind: "signedIn";
      readonly accountRef: string;
      readonly services: readonly ServiceResult[];
    }
  | { readonly kind: "wrongAccount"; readonly accountRef: string; readonly signedInAs: string }
  | {
      readonly kind:
        | "cancelled"
        | "adminBlocked"
        | "outsideOrganisation"
        | "googleError"
        | "incompleteCallback"
        | "wrongClientSecret"
        | "codeRefused"
        | "noRefreshToken"
        | "noClientSecret"
        | "unreachable"
        | "idTokenRefused"
        | "unexpectedAnswer";
      readonly accountRef: string;
    }
  | { readonly kind: "linkNoLongerValid" };

/** Where the open setup item hears how a sign-in ended: the desktop app pushes it, a served page reads it. */
export interface GoogleSignInEvents {
  /** Hands over an outcome. It must not throw. */
  publish(outcome: GoogleSignInOutcome): void;
}

/**
 * The calls to Google that the routes make. A host package may not use an
 * adapter, so the target passes in the sign-in package's functions, with the
 * HTTP client, the token store, the clock and the secret reader already bound.
 */
export interface GoogleAccountActions {
  /** Tests the client's staged secret with one refresh of the account's saved token. */
  checkStagedSecret(input: {
    readonly accountRef: string;
    readonly clientId: string;
    readonly clientRef: string;
  }): Promise<StagedSecretOutcome>;
  /** Makes the account's pending sign-in and gives the address to open in the browser. It holds no secret, and no verifier. */
  startSignIn(input: GoogleSignInStart): Promise<string>;
  /** Drops the account's pending sign-in, so a callback that still arrives matches nothing. Does nothing when there is none. */
  dropSignIn(accountRef: string): Promise<void>;
  /** Finishes a sign-in from the query parameters Google sent back to the callback. */
  finishSignIn(query: { get(name: string): string | null }): Promise<GoogleSignInOutcome>;
  /** Refreshes the token and checks each ticked service. */
  checkAgain(input: GoogleCheckRequest): Promise<GoogleCheckOutcome>;
  /** Asks Google to revoke the account's refresh token and removes it from the token store, whether Google answers or not. */
  revoke(
    accountRef: string,
  ): Promise<
    | { readonly kind: "nothingToRevoke" }
    | { readonly kind: "disconnected"; readonly googleConfirmed: boolean }
  >;
}

/** What the read-only Google setup routes need: the saved progress and what the connectors say about it. */
export interface GoogleSetupReadPorts {
  /** The saved setup progress, one record per Google account. */
  readonly setups: Pick<SetupRecords, "read" | "list">;
  readonly source: GoogleSetupSource;
}

/**
 * What the Google setup routes need. A host that has no Google setup leaves
 * the whole group out, and the routes then answer 404.
 */
export interface GoogleSetupPorts extends GoogleSetupReadPorts {
  /** The saved setup progress, one record per Google account. */
  readonly setups: SetupRecords;
  /** Where client secrets are kept. The routes write to it and never read a secret back. */
  readonly clientSecrets: ClientSecretStore;
  /** Where the refresh tokens are kept. Disconnect removes the account's token from it. */
  readonly tokens: TokenStore;
  /** What talks to Google, wired by the target from the sign-in package. */
  readonly actions: GoogleAccountActions;
  /** Where a finished sign-in is announced to the open setup item. */
  readonly signInEvents: GoogleSignInEvents;
  /**
   * The link the callback page ends with. Without it the page has no link:
   * a host that serves no page of its own has nowhere to send the person.
   * The host sets both fields, so they are fixed text and never from a request.
   */
  readonly callbackPageLink?: { readonly href: string; readonly label: string };
}

/**
 * What the connector-call route needs. A host that offers no connector calls
 * leaves the whole group out, and the route then answers 404. The route runs
 * the outside-a-run gate between `find` and `call`, so a host can't skip it.
 */
export interface ConnectorCallPorts {
  /**
   * The tool as the host offers it from the workspace's connector, with the
   * connector's `tools` lists, or `null` when there is no such connector or
   * tool. `tool` is the name the model sees.
   */
  find(connector: string, tool: string): Promise<Omit<OutsideRunCall, "args"> | null>;
  /** Runs a call the gate let through and gives the tool's result as text. It may throw. */
  call(target: Omit<OutsideRunCall, "args">, args: unknown, signal: AbortSignal): Promise<string>;
  /** The read side of the connector settings, so the route can't switch sending on. */
  readonly settings: SendingSettings;
}

/**
 * Which unsaved model settings a chat turn may carry. The host sends the
 * secret a setting names to the setting's address, so the host decides whether
 * that pair is one its workspace has set up.
 */
export interface ModelSettingsGate {
  /**
   * Whether `settings` may be used in a turn for `hubId`. A pair of address
   * and secret the workspace's providers don't name, and a hub the workspace
   * doesn't have, are refused.
   */
  allows(hubId: string, settings: ChatAgentSettings): Promise<boolean>;
}

/** What the host knows about the workspace the server shows. It holds absolute paths, so it never goes to a caller as it is. */
export interface WorkspaceFacts {
  /** The workspace's name, from `workspace.yaml`, or the folder's own name when it has none. */
  readonly name: string;
  /** Whether this is the sample workspace. */
  readonly sample: boolean;
  /** The workspace's folder, as an absolute path. */
  readonly folder: string;
  /** The home folder of the account the server runs as, or `null` when the host has none. */
  readonly home: string | null;
}

/** Which workspace the server shows. Read-only. */
export interface WorkspaceInfo {
  describe(): Promise<WorkspaceFacts>;
  /**
   * By id, each agent's name as its file says, for `GET /api/waiting-runs`. Read at every request
   * that lists a waiting run. Without it, or when it fails, the list names no agent and a caller shows the ids.
   */
  agentNames?(): Promise<ReadonlyMap<string, string>>;
  /** The workflows and test models for the waiting list's `context`; without it there is none. */
  waitFacts?(): Promise<WaitFacts>;
  /** The names and budget for `GET /api/notice-runs`; without it that list names nothing. */
  noticeFacts?(): Promise<NoticeFacts>;
}

/**
 * The files of the built Studio page, which `GET /` serves. Read-only. The
 * host hands over bytes only: the server decides which paths are served and
 * what type each file has.
 */
export interface StudioPage {
  /**
   * One file of the build.
   *
   * @param path The file's path inside the build, with `/` between plain names, such as `assets/studio-1a2b3c.js`.
   * @returns the file's bytes, or `null` when the build has none there
   */
  read(path: string): Promise<Uint8Array | null>;
}

/** What the server needs from its host. Every port is replaceable, so a test runs the handler with fakes. */
export interface ServerPorts {
  /** Runs workflows; the server only forwards start, send, cancel and subscribe calls to it. */
  readonly runs: RunExecutor;
  /**
   * The run list and run summaries. A webhook start asks whether the routine
   * is already running, and the run routes look a run up by id. Read-only.
   * With `events`, the waiting list also reads each run's start and models.
   */
  readonly runStore: Pick<RunStore, "list" | "get"> & Partial<Pick<RunStore, "events">>;
  /** Configured secrets, such as the sign-in password hash and webhook secrets. Read-only. */
  readonly secrets: Secrets;
  /**
   * Where provider keys are kept, for the write-only `/api/secrets/<name>`
   * routes. Without it those routes answer 404 `keys_not_supported`.
   */
  readonly providerKeys?: ProviderKeyStore;
  /** The first run's model choice, for `/api/model-choice/…`. Without it those routes answer 404. */
  readonly modelChoice?: ModelChoicePort;
  /** Hashes and checks the sign-in password. The target picks the format. */
  readonly passwordHasher: PasswordHasher;
  /** Shared login limits and session records, so every instance of a deployment agrees. */
  readonly coordination: Coordination;
  /** The trust check: every route that starts a run asks it first. */
  readonly trust: TrustGate;
  /** The check on a chat turn's unsaved model settings, made before the executor is asked. */
  readonly modelSettings: ModelSettingsGate;
  /** The routines with a webhook trigger; `POST /api/webhooks/<hub>/<routine>` starts one. */
  readonly webhooks: WebhookRoutines;
  /** The routines on a clock, for `/api/routines/health` and `/pause`. Without it those answer 404. */
  readonly routineSchedule?: RoutineSchedule;
  /** The daily request counter. */
  readonly requestCounts: RequestCountStore;
  /** Where the cause of an unexpected failure goes. The reply to the caller never carries it. */
  readonly errorLog: ErrorLog;
  /** The messaging routes' ports, for one owner only. Without them `/api/messaging/…` answers 404. */
  readonly messaging?: MessagingPorts;
  /** Paperclip sign-in and Disconnect, for one owner only. Without them `/api/paperclip-keys/…` answers 404. */
  readonly paperclipKeys?: PaperclipKeyPorts;
  /** The connector-call route's ports. Without them `/api/connector-calls` answers 404. */
  readonly connectors?: ConnectorCallPorts;
  /** Which workspace this is, for `GET /api/workspace`. Without it that route answers 404. */
  readonly workspace?: WorkspaceInfo;
  /** The built Studio page for `GET /`. Without it the server answers only the API, and `/` answers 404. */
  readonly studioPage?: StudioPage;
  /** The Google setup routes' ports. Without them `/api/google/…` answers 404. */
  readonly google?: GoogleSetupPorts;
  /**
   * The read-only Google setup routes' ports, for a host that can show setups but not change them.
   * Ignored when `google` is given. Without either, `/api/google/…` answers 404.
   */
  readonly googleRead?: GoogleSetupReadPorts;
  /** Halonic Cloud's commands and the product state they set. Without them `/api/cloud/…` answers 404. */
  readonly cloudInbox?: CloudInboxPorts;
  /** Where finished requests are logged by path. Without it nothing is logged. */
  readonly requestLog?: RequestLog;
  /** The time; replaced in tests to cross a UTC day. */
  readonly clock: Clock;
  /**
   * Request ids only. They are not secret and tests make them predictable, so
   * session tokens must not come from here: they use `crypto.getRandomValues`.
   */
  readonly ids: IdGenerator;
}

/** Everything {@link createServer} needs. */
export interface ServerOptions {
  readonly config: ServerConfig;
  readonly ports: ServerPorts;
  /** Set for `users.mode: many`, where each person signs in for their own scope; absent for one owner. */
  readonly manyUsers?: ManyUserPorts;
}

/**
 * Builds the server from its config and ports.
 *
 * @throws RangeError when the config is unusable, such as an empty
 *   `allowedHosts` or a `dailyRequests` that isn't a whole number above zero, or when a
 *   many-user server is given a session verifier made for tests
 */
export type CreateServer = (options: ServerOptions) => Server;
