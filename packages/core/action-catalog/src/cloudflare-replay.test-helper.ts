import type { GithubRecording } from "./github-replay.test-helper.ts";

// Shared by the Cloudflare definitions' tests, like `github-replay.test-helper.ts`
// for GitHub's. It imports no testing package, since only `*.test.ts` files
// may (the layers check). It reads Cloudflare's envelope the way the shell's
// `answer.rs` does, so a fixture replays as the shell would hand it back.

const apiBase = "https://api.cloudflare.com/client/v4";

type Envelope = Readonly<Record<string, unknown>>;

/** One answer for the fake sender, with a list's size as `matches`, or `unreachable` once the recording runs out. */
export type CloudflareAnswer =
  | { status: number; fields: Record<string, unknown>; error?: string; matches?: number }
  | "unreachable";

/** The recorded requests, as the fake sender's `sent` lists them: the path under `/client/v4`. Tests only. */
export function recordedCloudflareCalls(recording: GithubRecording): Record<string, unknown>[] {
  return recording.exchanges.map(({ request }) => {
    const call: Record<string, unknown> = {
      service: "cloudflare",
      method: request.method,
      path: request.url.slice(apiBase.length),
    };
    if (request.body.kind === "json") call["body"] = request.body.value;
    return call;
  });
}

/**
 * Answers each call with the recording's next response, as the shell reads
 * an envelope: the fields of `result`, or of a list's one item plus
 * `total_count`, with the list's size as `matches`; a failure's text is each
 * of `errors` as `message (code N)`, joined with `; `. Tests only.
 */
export function recordedCloudflareAnswers(recording: GithubRecording): () => CloudflareAnswer {
  let next = 0;
  return () => {
    const exchange = recording.exchanges[next++];
    if (exchange === undefined) return "unreachable";
    const status = exchange.response.status;
    const body = exchange.response.body;
    const envelope = body.kind === "json" ? (body.value as Envelope) : {};
    const error = errorsOf(envelope);
    if (status < 200 || status > 299) {
      return error === undefined ? { status, fields: {} } : { status, fields: {}, error };
    }
    return { status, ...resultOf(envelope) };
  };
}

function resultOf(envelope: Envelope): { fields: Record<string, unknown>; matches?: number } {
  const result = envelope["result"];
  if (!Array.isArray(result)) {
    return { fields: typeof result === "object" && result !== null ? { ...result } : {} };
  }
  const info = envelope["result_info"] as Envelope | undefined;
  const total = typeof info?.["total_count"] === "number" ? info["total_count"] : result.length;
  const item = typeof result[0] === "object" && result[0] !== null ? result[0] : {};
  return { fields: { ...item, total_count: total }, matches: Math.max(result.length, total) };
}

function errorsOf(envelope: Envelope): string | undefined {
  const errors = envelope["errors"];
  if (!Array.isArray(errors) || errors.length === 0) return undefined;
  return errors
    .map((error: { code?: unknown; message?: unknown }) =>
      typeof error.code === "number" ? `${error.message} (code ${error.code})` : `${error.message}`,
    )
    .join("; ");
}
