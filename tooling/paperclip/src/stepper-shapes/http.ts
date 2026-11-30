import type { PaperclipGet, PaperclipPost } from "./board.ts";

/** The Paperclip API calls the command makes, with the key in a header only. */
export interface PaperclipHttp {
  readonly get: PaperclipGet;
  readonly post: PaperclipPost;
}

// A stalled Paperclip would otherwise hang the command.
const callTimeLimitMs = 30_000;

function timeLimit(): AbortSignal {
  return AbortSignal.timeout(callTimeLimitMs);
}

async function answerOf(response: Response, what: string): Promise<unknown> {
  if (!response.ok) {
    throw new Error(`Paperclip answered ${response.status} to ${what}`);
  }
  return await response.json();
}

/**
 * GET and POST on the Paperclip API at `apiUrl` (with or without its `/api`
 * ending). The key goes only into the `Authorization` header; a GET that
 * finds nothing answers `undefined`, and any other failure throws with the
 * method, path and status, never the key.
 */
export function paperclipHttp(apiUrl: string, key: string, fetcher: typeof fetch): PaperclipHttp {
  const base = apiUrl.replace(/\/+$/, "").replace(/\/api$/, "");
  const headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
  return {
    async get(path) {
      const response = await fetcher(`${base}${path}`, { headers, signal: timeLimit() });
      if (response.status === 404) return undefined;
      return await answerOf(response, `GET ${path}`);
    },
    async post(path, body) {
      const response = await fetcher(`${base}${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: timeLimit(),
      });
      return await answerOf(response, `POST ${path}`);
    },
  };
}
