import { formatPath, parse, type Schema, s } from "@halonicjs/schema-kit";

/**
 * The agent host's routes that answer once with JSON
 * (`apps/agent-host/README.md`). The shell lets a page call these names and
 * no others, never a URL.
 */
export const agentHostRequestRoutes = [
  "GET /v1/health",
  "GET /v1/sandbox/check",
  "GET /v1/sandbox/capabilities",
  "POST /v1/sandbox/sessions/open",
  "POST /v1/sandbox/sessions/close",
  "GET /v1/sandbox/this-computer",
  "POST /v1/sandbox/this-computer/open",
  "GET /v1/sandbox/choice",
  "POST /v1/sandbox/choice/settings-changed",
  "GET /v1/sandbox/setup",
  "POST /v1/sandbox/setup",
  "POST /v1/sandbox/setup/elevated",
  "POST /v1/sandbox/remove",
  "POST /v1/sandbox/remove/before",
  "POST /v1/sandbox/remove/elevated",
  "POST /v1/sandbox/remove-wsl",
  "POST /v1/bridge/answer",
  "POST /v1/bridge/close",
  "GET /v1/harnesses",
  "POST /v1/harnesses/detect",
  "POST /v1/harnesses/sign-in",
  "POST /v1/harnesses/settings-folder",
  "POST /v1/harnesses/profile",
  "POST /v1/harnesses/instructions",
  "POST /v1/harnesses/instructions/release",
  "POST /v1/proposals/open",
  "POST /v1/proposals/folder-of",
  "POST /v1/proposals/end",
  "POST /v1/proposals/start",
  "POST /v1/proposals/list",
  "POST /v1/proposals/accept",
  "POST /v1/proposals/reject",
  "POST /v1/proposals/restore",
  "POST /v1/proposals/settle",
  "POST /v1/proposals/remove",
  "POST /v1/proposals/done",
  "POST /v1/proposals/compare",
  "POST /v1/proposals/choose",
  "POST /v1/program-copies/start",
  "POST /v1/program-copies/open",
  "POST /v1/program-copies/release",
  "POST /v1/placements/get",
  "POST /v1/placements/save",
  "POST /v1/placements/remove",
  "POST /v1/tool-approvals/get",
  "POST /v1/tool-approvals/list",
  "POST /v1/tool-approvals/approve",
  "POST /v1/tool-approvals/revoke",
  "POST /v1/tool-approvals/note-waiting",
  "POST /v1/tool-approvals/forget-waiting",
  "POST /v1/tool-approvals/waiting",
  "POST /v1/integration-logs/read",
  "POST /v1/harnesses/runs/send",
  "POST /v1/harnesses/runs/cancel",
  "POST /v1/connectors/open",
  "POST /v1/connectors/tools",
  "POST /v1/connectors/call",
  "POST /v1/connectors/close",
  "POST /v1/models/chat",
  "POST /v1/doctor",
  "POST /v1/google/disconnect",
  "POST /v1/google/setups",
  "POST /v1/google/setups/edit",
  "POST /v1/google/start-over",
  "POST /v1/google/secret",
  "POST /v1/google/secret/replace",
  "POST /v1/google/sign-in",
  "POST /v1/google/sign-in/cancel",
  "POST /v1/integrations/sign-in/status",
  "POST /v1/integrations/sign-in/start",
  "POST /v1/integrations/sign-in/cancel",
  "POST /v1/integrations/sign-in/sign-out",
  "POST /v1/integrations/sign-in/sign-out-all",
  "POST /v1/plugins/call",
  "POST /v1/plugins/secrets",
  "POST /v1/paperclip/disconnect",
  "POST /v1/paperclip/connections",
  "POST /v1/paperclip/feedback",
  "POST /v1/paperclip/sign-in/start",
  "POST /v1/paperclip/sign-in/poll",
  "POST /v1/paperclip/sign-in/cancel",
  "POST /v1/paperclip/sign-in/revoke",
  "POST /v1/messaging/read",
  "POST /v1/messaging/answer",
  "POST /v1/messaging/send",
  "POST /v1/messaging/attachment",
  "POST /v1/messaging/changes",
  "POST /v1/messaging/focus",
  "GET /v1/sync/diagnostics",
  "POST /v1/messaging/runs",
  "POST /v1/messaging/pull-requests",
  "POST /v1/messaging/run-steps",
  "POST /v1/messaging/reactions",
  "POST /v1/messaging/react",
  "POST /v1/messaging/server-engine/state",
  "POST /v1/messaging/server-engine/pair",
  "POST /v1/messaging/server-engine/access",
  "POST /v1/messaging/server-engine/pair-status",
  "POST /v1/messaging/server-engine/pair-cancel",
  "POST /v1/messaging/server-engine/use-this-computer",
  "POST /v1/plugins/run-state",
  "POST /v1/plugins/run-state/check-again",
  "GET /v1/plugins/list",
  "GET /v1/plugins/tools",
  "GET /v1/unfenced-runs",
  "POST /v1/unfenced-runs/allow",
  "POST /v1/unfenced-runs/take-back",
  "POST /v1/remote/on",
  "POST /v1/remote/allow-risky",
  "POST /v1/remote/revoke",
  "POST /v1/remote/revoke-all",
  "POST /v1/remote/pairing/answer",
  "POST /v1/remote/pairing/new-code",
  "POST /v1/remote/pairing/close",
] as const;

/** The agent host's routes that answer with an NDJSON stream. */
export const agentHostStreamRoutes = [
  "POST /v1/sandbox/sessions/blocked",
  "POST /v1/bridge/open",
  "POST /v1/harnesses/runs/start",
  "GET /v1/remote/state",
  "POST /v1/remote/pairing",
] as const;

export type AgentHostRequestRoute = (typeof agentHostRequestRoutes)[number];
export type AgentHostStreamRoute = (typeof agentHostStreamRoutes)[number];

/** The host's answer: its status and its JSON body. */
export interface AgentHostAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** A stream route's answer: its lines, each parsed from JSON, or the error the host answered instead. */
export type AgentHostStreamAnswer =
  | { readonly ok: true; readonly lines: AsyncIterable<unknown> }
  | { readonly ok: false; readonly answer: AgentHostAnswer };

/**
 * How the stand-ins reach the agent host. In Studio, the shell makes the
 * calls, so the launch token never reaches the page; in tests, an in-memory
 * host answers.
 */
export interface AgentHostTransport {
  /**
   * Calls a JSON route: a `GET` without a body, a `POST` with one. The body
   * goes to the host as compact JSON, the text `JSON.stringify(body)` makes,
   * with nothing added: the bridge measures its answers against the host's
   * 1 MiB limit that way.
   *
   * @throws when the host can't be reached, or `signal` aborts the call
   */
  request(
    route: AgentHostRequestRoute,
    body?: unknown,
    options?: { readonly signal?: AbortSignal },
  ): Promise<AgentHostAnswer>;
  /**
   * Calls a stream route. Its lines end when the host ends the stream, and
   * the call stops when `signal` aborts, which the host takes as the caller
   * going away.
   *
   * @throws when the host can't be reached
   */
  stream(
    route: AgentHostStreamRoute,
    body: unknown,
    options: { readonly signal: AbortSignal },
  ): Promise<AgentHostStreamAnswer>;
}

/** What the host refused, with its status and `kind` (`unknown_session`, `send_failed`, ...). */
export class AgentHostError extends Error {
  override readonly name = "AgentHostError";
  /**
   * The HTTP status the host answered with; `200` for a problem inside a good
   * answer, `0` when the call never reached the host (the transport refused it).
   */
  readonly status: number;
  readonly kind: string;
  /**
   * Why the shell couldn't start the host, when it says: a sandbox reason such as
   * `distro-missing`, from the shell's refusal. Not checked here against the list.
   */
  readonly reason: string | undefined;

  constructor(status: number, kind: string, message: string, reason?: string) {
    super(message);
    this.status = status;
    this.kind = kind;
    this.reason = reason;
  }
}

const errorBody = s.object({
  error: s.object({ kind: s.string(), message: s.string().optional() }),
});

/** The error an answer that isn't `200` stands for, from the host's `{ error: { kind, message } }`. */
export function answerError(route: string, answer: AgentHostAnswer): AgentHostError {
  const parsed = parse(errorBody, answer.body);
  const kind = parsed.ok ? parsed.value.error.kind : "unknown";
  const message = parsed.ok ? parsed.value.error.message : undefined;
  return new AgentHostError(
    answer.status,
    kind,
    message ?? `The agent host answered ${route} with ${answer.status} (${kind}).`,
  );
}

/**
 * The body of a `200` answer, checked against `schema`.
 *
 * @throws {@link AgentHostError} for any other status, or a body of another shape
 */
export function readAnswer<T>(route: string, answer: AgentHostAnswer, schema: Schema<T>): T {
  if (answer.status !== 200) throw answerError(route, answer);
  return checked(route, answer.body, schema);
}

/**
 * `value` checked against `schema`, for a body or a stream line from the host.
 *
 * @throws {@link AgentHostError} with kind `answer_invalid` naming each problem
 */
export function checked<T>(route: string, value: unknown, schema: Schema<T>): T {
  const parsed = parse(schema, value);
  if (parsed.ok) return parsed.value as T;
  const problems = parsed.error.map((issue) => `${formatPath(issue.path)}: ${issue.message}`);
  throw new AgentHostError(
    200,
    "answer_invalid",
    `The agent host's answer to ${route} isn't what Halonic expects: ${problems.join("; ")}.`,
  );
}
