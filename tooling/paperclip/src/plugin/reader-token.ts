import { amsterdamTime } from "../amsterdam-time.ts";
import { type Fetch, gitHubApi } from "../pr-watcher/github.ts";

/**
 * The reader token's own check (HAL-18132 item 8). The host mints the
 * read-only App's token every 10 minutes with a 1 hour lifetime, and a key
 * rotation can leave it stale or invalid. The plugin never mints and never
 * reads the App key: it asks GitHub what the configured `githubToken` can
 * reach (`GET /installation/repositories`, read-only), and turns the answer
 * into findings. No finding, alert or log line holds the token or a
 * message GitHub or Node sent back, so the token can't leak through one.
 */

/** What a token may do on a repository, as GitHub lists it; any of these but `pull` writes. */
const writePermissions = ["admin", "maintain", "push", "triage"] as const;

/** How many pages of 100 repositories the check reads at most. */
const maxPages = 10;

/** GitHub's answer about the token. */
export type TokenAnswer =
  | {
      readonly kind: "read";
      /** The repositories the token reaches, `owner/name`, lowercase. */
      readonly repos: readonly string[];
      /** Each write permission the token has, with the repositories it has it on. */
      readonly writes: Readonly<Record<string, readonly string[]>>;
    }
  /** GitHub refused the token itself (401). */
  | { readonly kind: "invalid" }
  /** No answer to go by: a network failure, a timeout, another status or an odd body. */
  | { readonly kind: "unknown"; readonly reason: string };

type RepositoryPage = {
  readonly total_count?: unknown;
  readonly repositories?: readonly {
    readonly full_name?: unknown;
    readonly permissions?: Readonly<Record<string, unknown>>;
  }[];
};

/** The reason for a failed request: the error's name or its cause's code, never its message. */
function failureReason(error: unknown): string {
  const cause = (error as { cause?: { code?: unknown } }).cause;
  if (typeof cause?.code === "string") {
    return cause.code;
  }
  return error instanceof Error ? error.name : "fetch failed";
}

async function readPage(
  fetch: Fetch,
  token: string,
  page: number,
): Promise<RepositoryPage | TokenAnswer> {
  const url = `${gitHubApi}/installation/repositories?per_page=100&page=${page}`;
  let response: Awaited<ReturnType<Fetch>>;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "halonic-agent-tools",
        authorization: `Bearer ${token}`,
      },
    });
  } catch (error) {
    return { kind: "unknown", reason: failureReason(error) };
  }
  if (response.status === 401) {
    return { kind: "invalid" };
  }
  if (!response.ok) {
    return { kind: "unknown", reason: `GitHub answered ${response.status}` };
  }
  try {
    return (await response.json()) as RepositoryPage;
  } catch {
    return { kind: "unknown", reason: "GitHub's answer isn't JSON" };
  }
}

const isAnswer = (value: RepositoryPage | TokenAnswer): value is TokenAnswer => "kind" in value;

/** Adds a page's repositories to `repos`, and each one's write permissions to `writes`. */
function addPage(
  page: NonNullable<RepositoryPage["repositories"]>,
  repos: string[],
  writes: Record<string, string[]>,
): void {
  for (const repository of page) {
    if (typeof repository.full_name !== "string") {
      continue;
    }
    const repo = repository.full_name.toLowerCase();
    repos.push(repo);
    for (const permission of writePermissions) {
      if (repository.permissions?.[permission] === true) {
        writes[permission] = [...(writes[permission] ?? []), repo];
      }
    }
  }
}

/** Asks GitHub which repositories `token` reaches and what it may do there. */
export async function inspectToken(fetch: Fetch, token: string): Promise<TokenAnswer> {
  const repos: string[] = [];
  const writes: Record<string, string[]> = {};
  for (let page = 1; page <= maxPages; page += 1) {
    const answer = await readPage(fetch, token, page);
    if (isAnswer(answer)) {
      return answer;
    }
    if (!Array.isArray(answer.repositories) || typeof answer.total_count !== "number") {
      return { kind: "unknown", reason: "GitHub's answer has no repository list" };
    }
    addPage(answer.repositories, repos, writes);
    if (answer.repositories.length < 100 || repos.length >= answer.total_count) {
      return { kind: "read", repos, writes };
    }
  }
  return { kind: "read", repos, writes };
}

/**
 * The findings from an answer, each an alert key: `missing:<repo>` for a
 * required repository the token doesn't reach, `write:<permission>` for a
 * write permission it has, `invalid` for a refused token.
 */
export function tokenFindings(answer: TokenAnswer, required: readonly string[]): string[] {
  if (answer.kind === "invalid") {
    return ["invalid"];
  }
  if (answer.kind === "unknown") {
    return [];
  }
  const reached = new Set(answer.repos);
  return [
    ...required.filter((repo) => !reached.has(repo.toLowerCase())).map((repo) => `missing:${repo}`),
    ...Object.keys(answer.writes).map((permission) => `write:${permission}`),
  ];
}

/** Whether the token mustn't be used for reads: GitHub refused it, or it may write. */
export function tokenUnusable(findings: readonly string[]): boolean {
  return findings.some((finding) => finding === "invalid" || finding.startsWith("write:"));
}

/** The alert's comment for one finding, for the reader alert task (HAL-16007). */
export function tokenAlertText(
  finding: string,
  writes: Readonly<Record<string, readonly string[]>> = {},
): string {
  const [kind = "", ...rest] = finding.split(":");
  const detail = rest.join(":");
  if (kind === "missing") {
    return `PR watcher: reader token doesn't reach ${detail}, a repository of the configured projects. The board adds it to the reader App's installation.`;
  }
  if (kind === "write") {
    const on = writes[detail] ?? [];
    return `PR watcher: reader token has the write permission \`${detail}\`${on.length > 0 ? ` on ${on.join(", ")}` : ""}. It must be read-only: the watcher doesn't use it for reads until it is.`;
  }
  if (kind === "invalid") {
    return "PR watcher: reader token invalid: mint failed or old key deleted before the new token was minted. The watcher runs no pass until a valid token is set.";
  }
  return `PR watcher: reader token not rotated: the setting hasn't changed since ${amsterdamTime(detail)} (the host mints a new token every 10 minutes, each valid for 1 hour).`;
}
