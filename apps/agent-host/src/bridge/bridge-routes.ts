import { randomUUID } from "node:crypto";
import { ApprovalDesk } from "@halonicjs/app";
import type { Placement } from "@halonicjs/engine";
import {
  type SandboxedAsksAgent,
  type SandboxedAsksPaths,
  sandboxedAsks,
} from "@halonicjs/host-harness-host";
import {
  type BridgeProvider,
  bridgeKeyProviders,
  type HarnessBridgeServer,
  type OpenHarnessBridge,
  type SandboxSession,
  type Secrets,
} from "@halonicjs/ports";
import { SecretScrubber } from "@halonicjs/std";
import { CallChannel } from "../server/call-channel.ts";
import { type HostRoute, sendError, sendJson } from "../server/host-server.ts";
import { readCheckedBody } from "../server/json-body.ts";
import { type NdjsonStream, startNdjsonStream } from "../server/ndjson-stream.ts";
import { OpenLimit } from "../server/open-limit.ts";
import { gatedApprovals } from "./approval-gate.ts";
import { approvalRoutes } from "./approval-routes.ts";
import {
  answerBody,
  bridgeBody,
  type OpenBridgeBody,
  openBridgeBody,
  priceIn,
} from "./bridge-schemas.ts";
import { failureNoteOf } from "./failure-note.ts";
import {
  type ApprovalObserver,
  studioFailureReport,
  studioSecrets,
  studioServices,
} from "./studio-services.ts";

/**
 * Makes the bridge server of one run, which reads its provider keys from
 * `secrets` and serves where a program that runs `runsOn` reaches it.
 */
export type BridgeServerFactory = (secrets: Secrets, runsOn: Placement) => HarnessBridgeServer;

/** Who hears the approvals the bridge of this run and agent asks for (see {@link ApprovalObserver}). */
export type ApprovalObserverFor = (runId: string, agentId: string) => ApprovalObserver;

/** How many bridges the host keeps open at once, opening ones included. */
export const defaultMaxBridges = 64;

const unknownBridgeMessage = "The agent host has no open bridge with this id.";
const tooManyBridgesMessage =
  "The agent host already has the most bridges it allows. Close one first.";

interface OpenBridge {
  bridge: OpenHarnessBridge;
  /** The providers the bridge serves with a key Halonic keeps, as the harness's environment reads them. */
  keyProviders: readonly BridgeProvider[];
  channel: CallChannel;
  stream: NdjsonStream;
  /**
   * Binds the bridge to the host's own session a run starts in, whose fence its
   * approvals read. The first session binds it for good.
   *
   * @returns false when the bridge is already bound to another session
   */
  bindSession: (sessionId: string, session: SandboxSession) => boolean;
}

/**
 * The bridges the host has open, by an id it made. A bridge lives as long as
 * the stream Studio opened it with: closing it ends the stream, and the
 * stream ending (Studio went away) closes it.
 *
 * Each bridge listens on a port or socket of its own, so the table keeps at most
 * `maxBridges`, counting those still opening and those still closing
 * (see {@link BridgeTable.reserve}).
 */
export class BridgeTable {
  /** Every bridge's approvals wait here, for any client to see and answer (`agent-host.approval-desk`). */
  readonly approvals = new ApprovalDesk((error) => {
    process.stderr.write(`An approval client failed: ${String(error)}\n`);
  });
  /** How long an approval waits for an answer before it is "no"; the gate's default when unset. */
  readonly approvalWaitMs: number | undefined;
  private readonly bridges = new Map<string, OpenBridge>();
  private readonly closing = new Map<string, Promise<void>>();
  private readonly openLimit: OpenLimit;

  constructor(options: { maxBridges?: number; approvalWaitMs?: number } = {}) {
    this.approvalWaitMs = options.approvalWaitMs;
    const maxBridges = options.maxBridges ?? defaultMaxBridges;
    this.openLimit = new OpenLimit(maxBridges, () => this.bridges.size);
  }

  /**
   * Takes a place for a bridge about to open, so that bridges opening at the
   * same time can't go past the limit together. Call the returned function
   * once the bridge is added, or failed to open; calling it twice frees one
   * place only.
   *
   * @returns undefined when the table is full
   */
  reserve(): (() => void) | undefined {
    return this.openLimit.reserve();
  }

  add(open: OpenBridge): string {
    const id = randomUUID();
    this.bridges.set(id, open);
    return id;
  }

  /** The loopback ports the open bridges listen on; a bridge on a Unix socket has none. */
  ports(): number[] {
    return [...this.bridges.values()]
      .filter((open) => open.bridge.socketPath === undefined)
      .map((open) => Number(new URL(open.bridge.url).port));
  }

  get(id: string): OpenBridge | undefined {
    return this.bridges.get(id);
  }

  /**
   * Closes the bridge and forgets it. The bridge closes first, while its last
   * events can still reach Studio; then its waiting calls fail and the stream ends.
   *
   * @returns false when there is no bridge with this id
   */
  async close(id: string): Promise<boolean> {
    const open = this.bridges.get(id);
    if (open === undefined) return false;
    let closing = this.closing.get(id);
    if (closing === undefined) {
      closing = this.closeOpen(id, open);
      this.closing.set(id, closing);
    }
    await closing;
    return true;
  }

  /** Keeps the bridge findable while it closes, so Studio can still answer its last calls. */
  private async closeOpen(id: string, open: OpenBridge): Promise<void> {
    try {
      await open.bridge.close();
    } finally {
      open.channel.close();
      open.stream.end();
      this.bridges.delete(id);
      this.closing.delete(id);
    }
  }

  /** Closes every bridge, when the host stops. One that fails to close doesn't stop the others. */
  async closeAll(): Promise<void> {
    await Promise.allSettled([...this.bridges.keys()].map((id) => this.close(id)));
  }
}

/**
 * The `HarnessBridgeServer` port over loopback. The bridge runs here, next to
 * the sandbox whose program calls it; the engine's recorder, tools, approvals
 * and provider keys stay in Studio, and the bridge reaches them through a
 * {@link CallChannel}:
 *
 * - `POST /v1/bridge/open` with `{ runId, agentId, providers, prices }`,
 *   and `runsOn` for where the run's program runs (`sandbox` when left out),
 *   answers with an NDJSON stream. Its first line is
 *   `{ type: "opened", bridge, url, token }`, with `socketPath` for a bridge on
 *   a Unix socket (or `{ type: "failed", message }`, with the error's `kind`
 *   and `failureCause` when it has them; see {@link failureNoteOf}),
 *   then come the channel's `call` and `cancel` lines, until the bridge closes.
 *   It answers 429 `too_many_bridges` instead when the bridge table is full.
 * - `POST /v1/bridge/answer` with `{ bridge, call, result }` or
 *   `{ bridge, call, error }` answers one call.
 * - `POST /v1/bridge/close` with `{ bridge }` closes the bridge and ends its stream.
 *
 * With `asks: in-sandbox` and `harness: claude-code` in the open body, the
 * bridge's approvals let the program's own calls in its working folder
 * through while its session is fenced, and record each one (requirement
 * `agent-host.sandboxed-asks`). The session is the host's own, which the run
 * starts in, so Studio can't vouch for a fence.
 *
 * @param paths - how this computer resolves a program's paths; without it, nothing is let through
 */
export function bridgeRoutes(
  serverFor: BridgeServerFactory,
  bridges: BridgeTable,
  observerFor?: ApprovalObserverFor,
  paths?: SandboxedAsksPaths,
): HostRoute[] {
  return [
    {
      method: "POST",
      path: "/v1/bridge/open",
      handle: openBridgeHandler({ serverFor, bridges, observerFor, paths }),
    },
    {
      method: "POST",
      path: "/v1/bridge/answer",
      handle: async (request, response) => {
        const body = await readCheckedBody(request, response, answerBody);
        if (body === undefined) return;
        const open = bridges.get(body.bridge);
        if (open === undefined) {
          sendError(response, 404, "unknown_bridge", unknownBridgeMessage);
        } else if (open.channel.answer(body.call, body)) {
          sendJson(response, 200, { answered: true });
        } else {
          sendError(response, 404, "unknown_call", "The bridge isn't waiting for this call.");
        }
      },
    },
    {
      method: "POST",
      path: "/v1/bridge/close",
      handle: async (request, response) => {
        const body = await readCheckedBody(request, response, bridgeBody);
        if (body === undefined) return;
        if (await bridges.close(body.bridge)) sendJson(response, 200, { closed: true });
        else sendError(response, 404, "unknown_bridge", unknownBridgeMessage);
      },
    },
    ...approvalRoutes(bridges.approvals),
  ];
}

/** What opening a bridge reaches: its server, the table, who hears its approvals, and the paths. */
interface OpenBridgeDeps {
  serverFor: BridgeServerFactory;
  bridges: BridgeTable;
  observerFor: ApprovalObserverFor | undefined;
  paths: SandboxedAsksPaths | undefined;
}

/** Opens a bridge and keeps its stream open, carrying the bridge's calls, until it closes. */
function openBridgeHandler(deps: OpenBridgeDeps): HostRoute["handle"] {
  const { bridges } = deps;
  return async (request, response) => {
    const body = await readCheckedBody(request, response, openBridgeBody);
    if (body === undefined) return;
    const release = bridges.reserve();
    if (release === undefined) {
      sendError(response, 429, "too_many_bridges", tooManyBridgesMessage);
      return;
    }
    const stream = startNdjsonStream(response);
    let opened: { id: string; channel: CallChannel } | undefined;
    try {
      opened = await openBridge(deps, body, stream);
    } finally {
      release();
    }
    if (opened === undefined) return;
    await stream.ended;
    // Studio went away, or the bridge was closed: no call can be answered any more.
    opened.channel.close();
    await bridges.close(opened.id);
  };
}

/**
 * Opens a bridge in a place the caller reserved in `bridges`, and sends its
 * first line on `stream`.
 *
 * @returns the bridge's id and channel, or undefined when it failed to open
 *   (the stream has then ended)
 */
async function openBridge(
  { serverFor, bridges, observerFor, paths }: OpenBridgeDeps,
  body: OpenBridgeBody,
  stream: NdjsonStream,
): Promise<{ id: string; channel: CallChannel } | undefined> {
  const channel = new CallChannel(stream);
  // The keys Studio hands this bridge, so its failures are scrubbed of them.
  const keys = new SecretScrubber();
  const reportError = studioFailureReport(
    channel,
    body.agentId,
    (text) => process.stderr.write(text),
    keys,
  );
  const services = studioServices(channel, observerFor?.(body.runId, body.agentId));
  const decided = gatedApprovals(bridges.approvals, {
    runId: body.runId,
    agentId: body.agentId,
    studio: services.approvals,
    // Other clients can still answer; without one, the wait runs out and the answer is "no".
    studioFailed: (error) =>
      process.stderr.write(`Studio's approval dialog failed: ${keys.scrub(String(error))}\n`),
    ...(bridges.approvalWaitMs === undefined ? {} : { waitMs: bridges.approvalWaitMs }),
  });
  const asks = sandboxedAsks(asksAgentOf(body), {
    inner: decided,
    recorder: services.recorder,
    paths,
    failed: reportError,
    scrub: (text) => keys.scrub(text),
  });
  let bridge: OpenHarnessBridge;
  try {
    const secrets = studioSecrets(channel, body.providers, keys);
    bridge = await serverFor(secrets, body.runsOn ?? "sandbox").open({
      runId: body.runId,
      agentId: body.agentId,
      providers: body.providers,
      price: (provider, model) => priceIn(body.prices, provider, model),
      ...services,
      approvals: asks.approvals,
      reportError,
    });
  } catch (error) {
    stream.send({
      type: "failed",
      message: error instanceof Error ? error.message : String(error),
      ...failureNoteOf(error),
    });
    stream.end();
    return undefined;
  }
  const id = bridges.add({
    bridge,
    keyProviders: bridgeKeyProviders(body.providers),
    channel,
    stream,
    bindSession: sessionBinder(asks),
  });
  const { url, token, socketPath } = bridge;
  stream.send({
    type: "opened",
    bridge: id,
    url,
    token,
    ...(socketPath === undefined ? {} : { socketPath }),
  });
  return { id, channel };
}

/**
 * Binds a bridge to the first session a run starts it in. `sandboxedAsks`
 * keeps only the latest session it is given, so a second session would swap
 * the fence the first run's calls are judged by: Studio can name any bridge
 * id, and a run in an unfenced session would then get its calls let through
 * under another session's fence.
 */
function sessionBinder(asks: {
  sessionOpened: (session: SandboxSession) => void;
}): OpenBridge["bindSession"] {
  let boundTo: string | undefined;
  return (sessionId, session) => {
    if (boundTo !== undefined) return boundTo === sessionId;
    boundTo = sessionId;
    asks.sessionOpened(session);
    return true;
  };
}

/** The agent as {@link sandboxedAsks} reads it: without a harness, its `asks` lets nothing through. */
function asksAgentOf(body: OpenBridgeBody): SandboxedAsksAgent {
  return {
    agentId: body.agentId,
    harness: body.harness,
    file: body.asks === undefined ? {} : { asks: body.asks },
  };
}
