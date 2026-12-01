import {
  type ChatAgentSettings,
  type ChatMessage,
  type ChatParams,
  type ChatTurnRequest,
  isHalonicSecretName,
  isModelCallError,
  isPluginSecretName,
  isSecretName,
  type ModelCallErrorReason,
  type ToolDefinition,
} from "@halonicjs/ports";
import { errorKindOf, KindedError } from "@halonicjs/std";
import type { ModelSettingsGate, ServerErrorBody, ServerPorts } from "./api.ts";
import { streamChatTurn, wantsChatTurnStream } from "./chat-turn-stream.ts";
import { errorResponse, serverErrors } from "./errors.ts";
import { isJsonRequest } from "./run-routes.ts";
import { refuseUnlessTrusted } from "./trust-routes.ts";

/** `POST /api/chat-turn`: one model turn outside any run. */
export const chatTurnPath = "/api/chat-turn";

export interface ChatTurnRoutes {
  /**
   * Forwards the turn to the executor and answers its response, or, when the
   * caller accepts `application/x-ndjson`, streams the answer's text as it is
   * written and then the response. The request's own `signal` goes to the
   * executor, so a caller that closes the request stops the model call.
   */
  chatTurn(request: Request, body: Uint8Array): Promise<Response>;
}

type ChatTurnRoutePorts = Pick<ServerPorts, "runs" | "trust" | "modelSettings" | "errorLog">;

/** The longest id, alias or name the routes accept, in UTF-8 bytes. */
const maxTextBytes = 256;

type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isShortText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value !== "" &&
    new TextEncoder().encode(value).length <= maxTextBytes
  );
}

/** Whether `value` has no key outside `allowed`: an unknown key is a mistake or an attempt, never ignored. */
function hasOnly(value: Fields, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isOptional<T>(value: unknown, check: (value: unknown) => value is T): boolean {
  return value === undefined || check(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isToolCall(value: unknown): boolean {
  return (
    isFields(value) &&
    hasOnly(value, ["id", "name", "arguments", "signature"]) &&
    isShortText(value["id"]) &&
    isShortText(value["name"]) &&
    isFields(value["arguments"]) &&
    isOptional(value["signature"], isText)
  );
}

function isReplay(value: unknown): boolean {
  return isFields(value) && hasOnly(value, ["type", "data"]) && isShortText(value["type"]);
}

function isMessage(value: unknown): value is ChatMessage {
  if (!isFields(value) || !isText(value["content"])) return false;
  switch (value["role"]) {
    case "system":
    case "user":
      return hasOnly(value, ["role", "content"]);
    case "assistant":
      return (
        hasOnly(value, ["role", "content", "toolCalls", "replay"]) &&
        (value["toolCalls"] === undefined ||
          (Array.isArray(value["toolCalls"]) && value["toolCalls"].every(isToolCall))) &&
        (value["replay"] === undefined || isReplay(value["replay"]))
      );
    case "tool":
      return (
        hasOnly(value, ["role", "content", "toolCallId", "name"]) &&
        isShortText(value["toolCallId"]) &&
        isShortText(value["name"])
      );
    default:
      return false;
  }
}

function isTool(value: unknown): value is ToolDefinition {
  return (
    isFields(value) &&
    hasOnly(value, ["name", "description", "parameters"]) &&
    isShortText(value["name"]) &&
    isText(value["description"]) &&
    isFields(value["parameters"])
  );
}

function isParams(value: unknown): value is ChatParams {
  return (
    isFields(value) &&
    hasOnly(value, ["temperature", "topP", "maxTokens", "stop", "reasoningEffort", "extra"]) &&
    isOptional(value["temperature"], isNumber) &&
    isOptional(value["topP"], isNumber) &&
    isOptional(value["maxTokens"], isNumber) &&
    (value["stop"] === undefined ||
      (Array.isArray(value["stop"]) && value["stop"].every(isText))) &&
    (value["reasoningEffort"] === undefined ||
      ["low", "medium", "high"].includes(value["reasoningEffort"] as string)) &&
    (value["extra"] === undefined || isFields(value["extra"]))
  );
}

/**
 * Unsaved model settings. They name the secret that holds the API key and
 * never carry the key: a field that isn't listed, such as `apiKey`, refuses
 * the whole request, so a key typed into the wrong place never reaches a log.
 */
function isAgentSettings(value: unknown): value is ChatAgentSettings {
  return (
    isFields(value) &&
    hasOnly(value, ["type", "model", "baseUrl", "secret", "local"]) &&
    isShortText(value["type"]) &&
    isShortText(value["model"]) &&
    typeof value["local"] === "boolean" &&
    isOptional(value["baseUrl"], isText) &&
    isOptional(value["secret"], isText)
  );
}

/**
 * Whether a model setting may use this secret name. The host looks the name
 * up and sends its value to `baseUrl`, so a name of Halonic's own (the
 * sign-in password's hash) or a plugin's would send it to a server of the
 * caller's choice.
 */
function mayUseSecret(name: string | undefined): boolean {
  return (
    name === undefined ||
    (isSecretName(name) && !isHalonicSecretName(name) && !isPluginSecretName(name))
  );
}

/** Whether the workspace allows the turn's settings: only settings that name a secret are asked. */
async function mayUseAddress(
  modelSettings: ModelSettingsGate,
  turn: ChatTurnRequest,
): Promise<boolean> {
  return turn.agent?.secret === undefined || (await modelSettings.allows(turn.hubId, turn.agent));
}

/**
 * The body of a failed turn: `model_call_failed` with its fixed message and,
 * for a `ModelCallError`, its `reason`, so the caller can say what to fix,
 * such as a missing key.
 */
interface ModelCallFailedBody extends ServerErrorBody {
  readonly reason?: ModelCallErrorReason;
}

/**
 * The body of `model_call_failed` for a turn that failed. Only the reason
 * travels: the error's message and host stay in the log, because they may
 * name a host or quote the provider.
 */
function modelCallFailedBody(error: unknown): ModelCallFailedBody {
  const { code, message } = serverErrors.modelCallFailed;
  return isModelCallError(error) ? { code, message, reason: error.reason } : { code, message };
}

/**
 * The answer to a turn the executor refused or that failed. A `conflict`, such
 * as the engine's refusal once Local only changed since it started
 * (`server.chat-turn-refusal`), keeps its own sentence and fix, as at the start
 * routes: it is written to be shown and says what to do. Anything else is
 * `model_call_failed`.
 */
function failedTurn(error: unknown): { readonly status: number; readonly body: ServerErrorBody } {
  if (error instanceof KindedError && errorKindOf(error) === "conflict") {
    const body: ServerErrorBody =
      error.fix === undefined
        ? { code: "conflict", message: error.message }
        : { code: "conflict", message: error.message, fix: error.fix };
    return { status: 409, body };
  }
  return { status: serverErrors.modelCallFailed.status, body: modelCallFailedBody(error) };
}

/** The request the body asks for, built from the listed fields only, or `null` when the body isn't one. */
function parseChatTurn(body: Uint8Array): ChatTurnRequest | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
  if (
    !isFields(parsed) ||
    !hasOnly(parsed, ["hubId", "alias", "messages", "tools", "agentId", "params", "agent"])
  ) {
    return null;
  }
  const { hubId, alias, messages, tools, agentId, params, agent } = parsed;
  if (
    !isShortText(hubId) ||
    !isOptional(alias, isShortText) ||
    !isOptional(agentId, isShortText) ||
    !Array.isArray(messages) ||
    !messages.every(isMessage) ||
    !Array.isArray(tools) ||
    !tools.every(isTool) ||
    !(params === undefined || isParams(params)) ||
    !(agent === undefined || isAgentSettings(agent))
  ) {
    return null;
  }
  const request: ChatTurnRequest = { hubId, messages, tools };
  if (alias !== undefined) request.alias = alias as string;
  if (agentId !== undefined) request.agentId = agentId as string;
  if (params !== undefined) request.params = params as ChatParams;
  if (agent !== undefined) request.agent = agent as ChatAgentSettings;
  return request;
}

/** Runs a turn that passed every check: as one JSON answer, or streamed when the caller accepts that. */
async function answerTurn(
  { runs, errorLog }: Pick<ServerPorts, "runs" | "errorLog">,
  turn: ChatTurnRequest,
  request: Request,
): Promise<Response> {
  const failed = (error: unknown) => {
    errorLog.record(error);
    return failedTurn(error);
  };
  if (wantsChatTurnStream(request)) {
    const failure = (error: unknown) => failed(error).body;
    return streamChatTurn((streamed) => runs.chatTurn(streamed), turn, request, failure);
  }
  try {
    return Response.json(await runs.chatTurn({ ...turn, signal: request.signal }));
  } catch (error) {
    // A caller that closed the request gets no answer, and the abort isn't a fault to log.
    if (request.signal.aborted) {
      return errorResponse(serverErrors.requestAborted);
    }
    const { status, body } = failed(error);
    return Response.json(body, { status });
  }
}

export function createChatTurnRoutes({
  runs,
  trust,
  modelSettings,
  errorLog,
}: ChatTurnRoutePorts): ChatTurnRoutes {
  return {
    async chatTurn(request, body) {
      if (!isJsonRequest(request)) {
        return errorResponse(serverErrors.unsupportedMediaType);
      }
      const turn = parseChatTurn(body);
      if (turn === null) {
        return errorResponse(serverErrors.badRequest);
      }
      if (!mayUseSecret(turn.agent?.secret)) {
        return errorResponse(serverErrors.secretNameNotAllowed);
      }
      // The executor runs the tools a turn calls, so a chat turn needs trust just like a start.
      // It comes before the address check: an untrusted version names no provider the host may
      // use, and the caller should hear that the workspace needs trust, not that a provider is missing.
      const refusal = await refuseUnlessTrusted(trust);
      if (refusal !== null) {
        return refusal;
      }
      // The host sends the secret to the address, so a pair its workspace didn't set up goes nowhere.
      if (!(await mayUseAddress(modelSettings, turn))) {
        return errorResponse(serverErrors.modelAddressNotAllowed);
      }
      return answerTurn({ runs, errorLog }, turn, request);
    },
  };
}
