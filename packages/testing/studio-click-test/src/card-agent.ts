// The seeded agent's command on the throwaway Paperclip (HAL-19002). A message on its chat wakes
// it, and in that run it makes every post in CARDS_FILE as the agent: a card on the chat, a
// decision, a secret proposal, a tool call Paperclip holds for approval, or a request to connect an
// app (HAL-21370). Paperclip takes each only from one of the agent's runs, and the Messenger shows only the chat agent's own cards. The
// seed writes the file before each wake, and the run that reads it empties it. A post
// Paperclip refuses goes to the run log and to REFUSALS_FILE, which the artifact keeps and the
// step that waits for it quotes when it never came (HAL-22588); the run still ends well, since an
// agent whose run failed wakes no more, which would fail every later card step too.
import { appendFile, readFile, writeFile } from "node:fs/promises";

const { CARDS_FILE, PAPERCLIP_API_URL, PAPERCLIP_API_KEY, PAPERCLIP_RUN_ID } = process.env;
const { REFUSALS_FILE } = process.env;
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
 * a call of `tool` with `parameters` on the task `issueId`, or a request to `connect` an app, such
 * as `github`.
 */
type Post =
  | { path: string; body: unknown }
  | { tool: string; parameters: unknown; issueId: string }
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
  if (!answer.ok && !held) await logRefusal(post, answer);
}

/** Writes a refused post and Paperclip's answer, with this run's id, to the run log and file. */
async function logRefusal(post: Post, answer: Response): Promise<void> {
  const line = `refused ${describe(post)} (run ${PAPERCLIP_RUN_ID}): HTTP ${answer.status} ${await answer.text()}`;
  console.error(line);
  if (REFUSALS_FILE === undefined) return;
  // A file that can't be written goes to the run log too, and the run still ends well (see above).
  await appendFile(REFUSALS_FILE, `${line}\n`).catch((error: unknown) => {
    console.error(`could not write ${REFUSALS_FILE}: ${String(error)}`);
  });
}

/** A post in a few words, for its refusal line. */
function describe(post: Post): string {
  if ("tool" in post) return `tool ${post.tool}`;
  if ("connect" in post) return `connect ${post.connect}`;
  return post.path;
}

/** Makes one post the way its kind is made. */
function make(post: Post): Promise<Response> {
  if ("tool" in post) return callTool(post.tool, post.parameters, post.issueId);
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

/**
 * Calls `tool` through the tool gateway, in a session of this run on the task `issueId`. The
 * session takes its task from the run when it has one; a run with none, such as the one approving
 * step 28's strategy approval in the Messenger wakes, would have nowhere to post an ask-first
 * call's card (HAL-22588).
 */
async function callTool(tool: string, parameters: unknown, issueId: string): Promise<Response> {
  if (gatewayToken === undefined) {
    const session = await postAs({ path: "/api/tool-gateway/sessions", body: { issueId } });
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
