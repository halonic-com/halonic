import {
  listedToolFingerprintPattern,
  type ToolApproval,
  type ToolApprovalKey,
  type ToolApprovalStore,
  UnreadableToolApprovalError,
  type WaitingVersion,
} from "@halonicjs/ports";
import { parse, type Schema, s } from "@halonicjs/schema-kit";
import {
  type AgentHostAnswer,
  type AgentHostRequestRoute,
  type AgentHostTransport,
  readAnswer,
} from "./transport.ts";

/** One listed tool that waits for a person's approval, with the versions that waited, oldest first. */
export interface WaitingTool {
  /** The tool's name as the server listed it, without the source's id in front. */
  readonly name: string;
  readonly versions: readonly WaitingVersion[];
}

const fingerprint = s.string().regex(listedToolFingerprintPattern);
const version = s.object({ fingerprint, firstSeenAt: s.string() }).strict();

const approvalAnswer = s.object({ approval: s.unknown() }).strict();
const approvalsAnswer = s.object({ approvals: s.array(s.unknown()) }).strict();
const versionsAnswer = s.object({ versions: s.array(version) }).strict();
const waitingAnswer = s
  .object({ tools: s.array(s.object({ name: s.string(), versions: s.array(version) }).strict()) })
  .strict();
const nothing = s.object({}).strict();

const unreadableBody = s.object({
  error: s.object({
    kind: s.literal("approval_unreadable"),
    source: s.string(),
    toolName: s.string().nullable(),
  }),
});

/**
 * The `ToolApprovalStore` port as a stand-in for the approvals the agent
 * host keeps in the person's profile, in the CLI's own files: the desktop
 * page, and any other client, reads and changes them only through the host
 * that runs the agents. The host serves only a workspace it was told to, by
 * its real path.
 *
 * An approval the host can't read makes `get` and `list` throw an
 * `UnreadableToolApprovalError` naming it, as the file store does, so the
 * engine offers none of that source's listed tools. `waiting` lists the
 * tools that wait for a person's approval, so a client that connects after
 * a run noted them still shows them.
 *
 * @example
 * const approvals = new AgentHostToolApprovalStore(transport);
 * await approvals.list("/work/acme", "notes");
 */
export class AgentHostToolApprovalStore implements ToolApprovalStore {
  readonly #transport: AgentHostTransport;

  /** @param transport - how the host is reached; in Studio, through the shell */
  constructor(transport: AgentHostTransport) {
    this.#transport = transport;
  }

  /** @throws UnreadableToolApprovalError when the approval can't be read */
  async get(key: ToolApprovalKey): Promise<ToolApproval | null> {
    const body = keyOf(key);
    const route = "POST /v1/tool-approvals/get";
    const { approval } = await this.#call(route, body, key, approvalAnswer);
    if (approval === null) return null;
    return approvalFor(route, key, approval);
  }

  async approve(approval: ToolApproval): Promise<void> {
    await this.#call("POST /v1/tool-approvals/approve", { approval }, approval, nothing);
  }

  async revoke(key: ToolApprovalKey): Promise<void> {
    await this.#call("POST /v1/tool-approvals/revoke", keyOf(key), key, nothing);
  }

  /** @throws UnreadableToolApprovalError when any of them can't be read */
  async list(location: string, source: string): Promise<ToolApproval[]> {
    const where = { location, source };
    const route = "POST /v1/tool-approvals/list";
    const { approvals } = await this.#call(route, where, where, approvalsAnswer);
    return approvals.map((approval) => approvalFor(route, where, approval));
  }

  async noteWaiting(key: ToolApprovalKey, waiting: WaitingVersion): Promise<WaitingVersion[]> {
    const body = { ...keyOf(key), version: waiting };
    const answer = await this.#call(
      "POST /v1/tool-approvals/note-waiting",
      body,
      key,
      versionsAnswer,
    );
    return answer.versions as WaitingVersion[];
  }

  async forgetWaitingExcept(
    location: string,
    source: string,
    listedNames: readonly string[],
  ): Promise<void> {
    const where = { location, source };
    const body = { ...where, listedNames };
    await this.#call("POST /v1/tool-approvals/forget-waiting", body, where, nothing);
  }

  /** The tools of one source that wait for a person's approval, sorted by name. */
  async waiting(location: string, source: string): Promise<WaitingTool[]> {
    const where = { location, source };
    const answer = await this.#call("POST /v1/tool-approvals/waiting", where, where, waitingAnswer);
    return answer.tools as WaitingTool[];
  }

  /**
   * Calls `route` and reads its answer with `schema`.
   *
   * @throws UnreadableToolApprovalError for the host's `approval_unreadable`
   * @throws AgentHostError for any other refusal
   */
  async #call<T>(
    route: AgentHostRequestRoute,
    body: unknown,
    where: { location: string; source: string },
    schema: Schema<T>,
  ): Promise<T> {
    const answer = await this.#transport.request(route, body);
    const unreadable = unreadableOf(answer, where);
    if (unreadable !== undefined) throw unreadable;
    return readAnswer(route, answer, schema);
  }
}

/**
 * `value` as an approval of the source asked about, and of the tool when one
 * was named: a host that answers another source's approval is refused.
 */
function approvalFor(
  route: string,
  asked: { source: string; name?: string },
  value: unknown,
): ToolApproval {
  const found = value as Partial<ToolApproval> | null;
  const named = asked.name === undefined || found?.name === asked.name;
  if (typeof found?.name !== "string" || found.source !== asked.source || !named) {
    throw new Error(`${route} answered with an approval that isn't for this source and tool.`);
  }
  return found as ToolApproval;
}

/** Only the key's three fields go to the host, even when the caller passes a whole approval. */
function keyOf(key: ToolApprovalKey): ToolApprovalKey {
  return { location: key.location, source: key.source, name: key.name };
}

/** The port's error for the host's `approval_unreadable`, naming the tool when the host could. */
function unreadableOf(
  answer: AgentHostAnswer,
  where: { location: string; source: string },
): UnreadableToolApprovalError | undefined {
  if (answer.status !== 409) return undefined;
  const parsed = parse(unreadableBody, answer.body);
  if (!parsed.ok) return undefined;
  const { toolName } = parsed.value.error;
  const which =
    toolName === null ? "An approval" : `The approval for tool ${JSON.stringify(toolName)}`;
  return new UnreadableToolApprovalError(
    { location: where.location, source: where.source },
    toolName,
    `${which} of ${JSON.stringify(where.source)} in ${JSON.stringify(where.location)} can't be read; the agent host's log has the detail.`,
  );
}
