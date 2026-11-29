// The seeded agent's command on the throwaway Paperclip (HAL-19002). A message on its chat wakes
// it, and in that run it makes every post in CARDS_FILE as the agent: a card on the chat, a
// decision, a secret proposal, a tool call Paperclip holds for approval, or a request to connect an
// app (HAL-21370). Paperclip takes each only from one of the agent's runs, and the Messenger shows only the chat agent's own cards. The
// seed writes the file before each wake, and the run that reads it empties it. A post
// Paperclip refuses goes to the run log, and the step that waits for it says it never came; the
// run still ends well, since an agent whose run failed wakes no more, which would fail every later
// card step too.
import { readFile, writeFile } from "node:fs/promises";

const { CARDS_FILE, PAPERCLIP_API_URL, PAPERCLIP_API_KEY, PAPERCLIP_RUN_ID } = process.env;
// The run's own connection tools: where it asks to connect an app, and the token that lets it.
const {
  PAPERCLIP_RUNTIME_TOOLS_CONNECTION_REQUEST_URL: connectionRequestUrl,
  PAPERCLIP_RUNTIME_TOOLS_TOKEN: runtimeToolsToken,
} = process.env;
if (
  CARDS_FILE === undefined ||
  PAPERCLIP_API_URL === undefined ||
  PAPERCLIP_API_KEY === undefined ||
  PAPERCLIP_RUN_ID === undefined
) {
  throw new Error("card-agent runs only as the seeded agent, in a Paperclip run.");
}

const base = PAPERCLIP_API_URL.replace(/\/$/, "");
const asAgent = {
  "content-type": "application/json",
  authorization: `Bearer ${PAPERCLIP_API_KEY}`,
  "x-paperclip-run-id": PAPERCLIP_RUN_ID,
};

/**
 * What the seed asked for so far (`AgentPost` in `card-seed.ts`): each a POST of `body` to `path`,
 * a call of `tool` with `parameters`, or a request to `connect` an app, such as `github`.
 */
type Post =
  | { path: string; body: unknown }
  | { tool: string; parameters: unknown }
  | { connect: string };
const posts: Post[] = JSON.parse(await readFile(CARDS_FILE, "utf8"));
// Emptied at once, so one run makes each batch: a run woken by an earlier step's answer (an
// answered tool call wakes the chat's assignee, a resolved proposal comments on the chat) would
// otherwise post it again beside the seed's own, and tool calls and proposals carry no key.
await writeFile(CARDS_FILE, "[]");
/** The run's tool gateway session token, made at the first tool call. */
let gatewayToken: string | undefined;

for (const post of posts) {
  const answer = await make(post);
  // A tool call that needs approval is held, as asked: Paperclip answers 409 and posts the card.
  const held = answer.status === 409 && (await answer.clone().text()).includes("approval_required");
  if (!answer.ok && !held) console.error(`refused: HTTP ${answer.status} ${await answer.text()}`);
}

/** Makes one post the way its kind is made. */
function make(post: Post): Promise<Response> {
  if ("tool" in post) return callTool(post.tool, post.parameters);
  if ("connect" in post) return requestConnection(post.connect);
  return postAs(post);
}

/**
 * Asks to connect the app `service` through the run's connection tools. Paperclip posts a
 * "connect an app" card (`connection_intent`) on the run's task, the agent's chat. A run that got
 * no connection tools answers as refused, which goes to the run log like any other refusal.
 */
async function requestConnection(service: string): Promise<Response> {
  if (connectionRequestUrl === undefined || runtimeToolsToken === undefined) {
    return new Response("this run has no connection tools", { status: 501 });
  }
  return fetch(new URL(connectionRequestUrl, base), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${runtimeToolsToken}` },
    body: JSON.stringify({ service }),
  });
}

function postAs(post: { path: string; body: unknown }): Promise<Response> {
  return fetch(`${base}${post.path}`, {
    method: "POST",
    headers: asAgent,
    body: JSON.stringify(post.body),
  });
}

/** Calls `tool` through the tool gateway, in a session of this run. */
async function callTool(tool: string, parameters: unknown): Promise<Response> {
  if (gatewayToken === undefined) {
    const session = await postAs({ path: "/api/tool-gateway/sessions", body: {} });
    if (!session.ok) return session;
    const made: unknown = await session.json();
    gatewayToken = String(typeof made === "object" && made !== null && Reflect.get(made, "token"));
  }
  return fetch(`${base}/api/tool-gateway/tools/call`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-paperclip-tool-gateway-token": gatewayToken },
    body: JSON.stringify({ tool, parameters }),
  });
}
