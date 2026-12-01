/** Version of the {@link ActionSender} port. A breaking change bumps it and comes with an ADR. */
export const actionSenderVersion = 1;

/** A service a stepper talks to, as the catalog names it, such as `github` or `cloudflare`. */
export type ActionService = string;

/** The HTTP methods a reviewed step may use. */
export type ActionMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** A plain value: what a body field holds and what a sender hands back from an answer. */
export type ActionValue = string | number | boolean | null;

/** A value a `find` picks a list item by: a constant the route holds, never `null` or a placeholder. */
export type ActionFindValue = string | number | boolean;

/**
 * How risky a step is. `admin` and `irreversible` steps are confirmed in the
 * sender's own native dialog, which the page can't draw or click.
 */
export type ActionRisk = "routine" | "admin" | "irreversible";

/**
 * What a body field holds. `constant`: the route's own value, such as a
 * GraphQL query's text, which the sender adds itself. `secret-input`: a value
 * the user types into the sender's native dialog during the send, so it never
 * passes through the page. The page sends neither.
 */
export type ActionBodyFieldKind =
  | "string"
  | "integer"
  | "boolean"
  | "integer-list"
  | "constant"
  | "secret-input";

/** One top-level field of a step's body, as the route list declares it. */
export interface ActionBodyField {
  name: string;
  kind: ActionBodyFieldKind;
  /** For `string`: the pattern the whole value must match. */
  pattern?: string;
  /** For `constant`: the value the sender sends. */
  value?: ActionValue;
}

/** What every route in the list has: the step it belongs to and its placeholders. */
interface ActionRouteBase {
  /** The definition's id, such as `github.approve-run`. */
  definition: string;
  /** The definition's major version. */
  version: number;
  /** The step's number in the definition, from 1. */
  step: number;
  service: ActionService;
  risk: ActionRisk;
  /** Each placeholder's name and the pattern its whole value must match. */
  placeholders: Readonly<Record<string, string>>;
}

/** A field one earlier step of the same run kept, such as step 1's `owner.id`. */
export interface ActionKeptRef {
  /** The earlier step's number, from 1. */
  step: number;
  /** One of that step's `keep` fields. */
  field: string;
}

/**
 * A value the sender fills from an answer it received itself, earlier in the same run, and never
 * from the page (HAL-21193). The sender refuses the
 * send with `kept-missing` when that step hasn't answered in this run, and with `kept-mismatch`
 * when the value's text doesn't match `pattern` or the same answer breaks `equals` or `equalsKept`.
 * A kept id is held as the answer's own JSON text, never as a floating-point number.
 */
export interface ActionKeptPlaceholder extends ActionKeptRef {
  /** The pattern the whole value, as text, must match, such as `^[0-9]{1,15}$`. */
  pattern: string;
  /** Other fields of the same answer and the values they must have, such as the GitHub App's `app_id`. */
  equals?: Readonly<Record<string, ActionValue>>;
  /** Other fields of the same answer and the field of another earlier step each must equal. */
  equalsKept?: Readonly<Record<string, ActionKeptRef>>;
}

/**
 * For a `GET` whose answer is a list: the one item the sender keeps fields from, the item whose
 * `field` equals the placeholder's value. Only the answer's first page is read; when no item
 * matches, the sender keeps nothing, so the check that needs it stops.
 */
export interface ActionListPick {
  /** The answer's top-level field that holds the list, such as `installations`. */
  list: string;
  /** The item's field compared, such as `id`. */
  field: string;
  /** The route's placeholder it must equal, such as `installation_id`; the path needn't name it. */
  placeholder: string;
}

/** A step that calls the service's API on its fixed origin. */
export interface ActionCallRoute extends ActionRouteBase {
  kind: "call";
  method: ActionMethod;
  /** The path with `{name}` placeholders, such as `/repos/{owner}/{repo}/actions/runs/{runId}/approve`. */
  path: string;
  body: readonly ActionBodyField[];
  /** The fields of a successful answer the sender hands back, named one by one; a dotted name (at most 3 keys) reads inside objects. */
  keep: readonly string[];
  /**
   * For a `GET` only: when the answer is a list, the sender keeps from its first item whose
   * top-level fields equal all of these values, such as `{ name: "main", target: "branch" }` among
   * a repository's rulesets. When the answer isn't a list or no item matches, it keeps nothing.
   */
  find?: Readonly<Record<string, ActionFindValue>>;
  /**
   * For an `irreversible` call only, and required there: the name the user types in the native dialog before it is
   * sent, as a template over the route's own placeholders, such as `{owner}/{repo} run {runId}`.
   */
  target?: string;
  /**
   * Names in the path or the target the sender fills from what an earlier step of the same run kept,
   * never from the page; none of them is in `placeholders`.
   */
  keptPlaceholders?: Readonly<Record<string, ActionKeptPlaceholder>>;
  /** For a `GET` only: the list item its `keep` fields are read from. */
  pick?: ActionListPick;
}

/** A guided step: a page on the service's own web origin that the sender opens in the user's browser. */
export interface ActionGuidedRoute extends ActionRouteBase {
  kind: "guided";
  /** The address with `{name}` placeholders, such as `https://github.com/{owner}/{repo}/settings/secrets/actions/new`. */
  address: string;
}

/**
 * The operations a sender runs itself, each with the one service it belongs to. An operation is
 * for a service whose API needs more than one fixed call for a step: its calls are written in the
 * sender's own code, not in the route list. `paperclip.set-secret` creates or rotates one named
 * secret in Paperclip Secrets (architecture note on HAL-17491, row C1; HAL-20275).
 */
export const actionOperations = { "paperclip.set-secret": "paperclip" } as const;

/** An operation's name, such as `paperclip.set-secret`. */
export type ActionOperation = keyof typeof actionOperations;

/** The fields one operation takes, in the sender's order. */
export interface ActionOperationFields {
  /** Its placeholders, each a value the sender checks against the route's pattern. */
  placeholders: readonly string[];
  /** Its `secret-input` body fields, each typed into the sender's native dialog. */
  secrets: readonly string[];
}

/**
 * What each of {@link actionOperations} takes: an operation's route holds exactly these
 * placeholders and these `secret-input` body fields, and nothing else, and a sender refuses one
 * that doesn't (requirement `ports.action-operation-route`). For `paperclip.set-secret`, the
 * Paperclip's host and company prefix the preview shows, the secret's name, and its value.
 */
export const actionOperationFields = {
  "paperclip.set-secret": { placeholders: ["company", "host", "name"], secrets: ["value"] },
} as const satisfies Record<ActionOperation, ActionOperationFields>;

/**
 * A step the sender runs as one of its own {@link actionOperations}, never as a method and a path
 * (requirement `ports.action-operation-route`). Its `service` must be the one the operation belongs
 * to: a route that names another doesn't compile, and a sender refuses one that reaches it anyway.
 */
export type ActionOperationRoute = {
  [Operation in ActionOperation]: ActionRouteBase & {
    kind: "operation";
    operation: Operation;
    service: (typeof actionOperations)[Operation];
    body: readonly ActionBodyField[];
    /** The fields of the operation's result the sender hands back, named one by one. */
    keep: readonly string[];
  };
}[ActionOperation];

/**
 * One reviewed step, as the sender's route list holds it. The list is
 * generated from the action catalog at build time and compiled into the
 * sender; nothing at run time adds to it, and no call of the port reads it.
 */
export type ActionRoute = ActionCallRoute | ActionGuidedRoute | ActionOperationRoute;

/** Which reviewed step: never an address, a method or a header. */
export interface ActionStepRef {
  definition: string;
  version: number;
  step: number;
  /**
   * A value for each of the step's placeholders, and nothing else. For a call or a guided step, each
   * fills exactly one path segment; for an operation, the sender's own code says where each goes.
   */
  placeholders: Readonly<Record<string, string>>;
}

/**
 * Which run of an approved request a step belongs to (HAL-21193). The sender makes the run's `id`
 * on the first step sent without one and ties it to `approval` and the step's `definition@version`;
 * it keeps the run's answers in memory only, for 15 minutes at most, so a later step's
 * {@link ActionKeptPlaceholder} comes from them.
 */
export interface ActionSendRun {
  /** The approval the steps run under, such as the inbox item's id. */
  approval: string;
  /** The id the sender handed back for an earlier step of this approval; absent on the run's first step. */
  id?: string;
}

/** A request to send one reviewed call or operation step. */
export interface ActionSendRequest extends ActionStepRef {
  /** The step's body fields, except its `constant` and `secret-input` fields, which the sender fills. */
  body?: Readonly<Record<string, ActionValue | readonly number[]>>;
  /** The run it belongs to; required when the step's route has `keptPlaceholders`. */
  run?: ActionSendRun;
}

/**
 * Why a send or an open was refused before anything left the computer.
 * `not-in-catalog`: no route of that kind matches the step.
 * `bad-value`: a placeholder or body field is missing, extra, of the wrong kind or doesn't match its pattern, or a
 * placeholder is `.` or `..` or holds `/`, `\`, `?`, `#` or `%`. A value the page sends for one of the route's
 * `keptPlaceholders` is extra.
 * `signed-out`: the user isn't signed in to the step's service.
 * `too-often`: the sender opens a guided page once per step per click.
 * `unknown-run`: the request's run id isn't one the sender made, is tied to another approval or definition, or
 * has expired; or the route has `keptPlaceholders` and the request names no run.
 * `kept-missing`: the step a kept placeholder comes from hasn't answered in this run.
 * `kept-mismatch`: a kept value doesn't match its pattern, or its answer breaks the placeholder's `equals` or `equalsKept`.
 */
export type ActionRefusal =
  | "not-in-catalog"
  | "bad-value"
  | "signed-out"
  | "too-often"
  | "unknown-run"
  | "kept-missing"
  | "kept-mismatch";

/**
 * Why a `GET` step's successful answer, or an operation's lookup before it writes, can't be used. `more-than-one`: the
 * answer listed more than one match, and a step works on exactly one. `unreadable`: the answer's body couldn't be read,
 * so nothing could be kept from it. The sender sends no text with either, so the caller words it itself.
 */
export type ActionUnusable = "more-than-one" | "unreadable";

/** What sending a step did. `cancelled`: the user closed the sender's native dialog, and nothing was sent. */
export type ActionSendResult =
  | {
      outcome: "answered";
      status: number;
      /** Only the route's `keep` fields that the answer had as plain values; empty for a failed status. */
      kept: Readonly<Record<string, ActionValue>>;
      /**
       * For a failed status, the service's own message, cut to `maxActionErrorLength` of `@halonicjs/events` and with
       * anything that looks like a token dropped: untrusted text, shown quoted. Never set on a successful status.
       */
      error?: string;
      /** The run's id, when the request named a run: the one the sender made on its first step. */
      run?: string;
      /**
       * Set only on a successful status of a `GET` step, or of an operation's lookup before it writes, whose answer
       * can't be used; `kept` is then empty.
       */
      unusable?: ActionUnusable;
    }
  | { outcome: "refused"; reason: ActionRefusal }
  | { outcome: "cancelled" }
  | { outcome: "unreachable" };

/** What opening a guided step's page did. */
export type ActionOpenResult =
  | { outcome: "opened" }
  | { outcome: "refused"; reason: ActionRefusal };

/** The account the user is signed in to a service with. Its name only: never a token. */
export interface ActionAccount {
  service: ActionService;
  /** What the service calls the account, such as a GitHub login. */
  name: string;
}

/** What a sign-in did. */
export type ActionSignInResult =
  | { outcome: "signed-in"; account: ActionAccount }
  | { outcome: "cancelled" }
  | { outcome: "not-available" };

/**
 * How Studio runs the steps of a stepper the user runs, with the user's own
 * sign-in to the service (requirement `ports.action-sender`, ADR
 * 2026-11-24, action sender). Only the user runs steps: agents, the engine,
 * the agent host and the harness bridge never get an `ActionSender`; an
 * agent can only file a request.
 *
 * A call names a reviewed step, never an address. For a call step, the
 * sender takes the method, the path, the body's fields and the fields to keep
 * from its route list, checks every placeholder and body field against it,
 * fills each placeholder with one percent-encoded path segment, sends to the
 * service's own origin with the user's token, follows no redirect, and hands
 * back only the route's kept fields. For an operation step, the route list
 * names one of the sender's own {@link actionOperations} instead of a method
 * and a path: the sender checks the placeholders and body fields the same
 * way, refuses the route when its service isn't the operation's, runs the
 * operation's calls from its own code, and hands back only the route's kept
 * fields. It asks for confirmation of `admin` and
 * `irreversible` steps, and for `secret-input` values, in its own native
 * dialog. The token and secret values stay inside the sender: no call takes
 * or gives one.
 *
 * @example
 * const result = await sender.send({
 *   definition: "github.approve-run",
 *   version: 1,
 *   step: 2,
 *   placeholders: { owner: "acme", repo: "app", runId: "123456" },
 * });
 */
export interface ActionSender {
  /** The account signed in to the service, or `undefined` when nobody is. */
  account(service: ActionService): Promise<ActionAccount | undefined>;
  /** Starts the service's sign-in. Called only from a user's click, never from a request. */
  signIn(service: ActionService): Promise<ActionSignInResult>;
  /** Forgets the service's token. Does nothing when nobody is signed in. */
  signOut(service: ActionService): Promise<void>;
  /** Sends one reviewed call or operation step, or refuses it before sending. */
  send(request: ActionSendRequest): Promise<ActionSendResult>;
  /** Opens one reviewed guided step's page in the user's browser, or refuses it. */
  openGuided(request: ActionStepRef): Promise<ActionOpenResult>;
}
