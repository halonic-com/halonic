import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { shippedDefinitions } from "@halonicjs/action-catalog";
import type { ToolScriptRisk } from "@halonicjs/ports";
import { toolscriptRisks } from "@halonicjs/toolscript";

/** The risk of every capability a check or dry run knows, by reference such as `github.set-variable@1`. */
export type RiskTable = ReadonlyMap<string, ToolScriptRisk>;

/** The shipped catalog's definitions by `<id>@<version>`. */
function shippedRisks(): Map<string, ToolScriptRisk> {
  const risks = new Map<string, ToolScriptRisk>();
  for (const { definition } of shippedDefinitions) {
    risks.set(`${definition.id}@${definition.version}`, definition.risk);
  }
  return risks;
}

function isRisk(value: unknown): value is ToolScriptRisk {
  return (toolscriptRisks as readonly unknown[]).includes(value);
}

/**
 * The risks of the shipped catalog plus those of a `--registry` file, a JSON
 * object such as `{"acme.set-variable@1": {"risk": "admin"}}`.
 *
 * @returns the table, or the file's name when it doesn't have that shape
 * @throws when the file can't be read, as any file read does
 */
export async function riskTable(
  cwd: string,
  registryFile: string | undefined,
): Promise<{ ok: true; risks: RiskTable } | { ok: false; file: string }> {
  const risks = shippedRisks();
  if (registryFile === undefined) return { ok: true, risks };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(resolve(cwd, registryFile), "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, file: registryFile };
    throw error;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, file: registryFile };
  }
  for (const [reference, entry] of Object.entries(parsed)) {
    const risk =
      typeof entry === "object" && entry !== null ? (entry as { risk?: unknown }).risk : undefined;
    if (!isRisk(risk)) return { ok: false, file: registryFile };
    risks.set(reference, risk);
  }
  return { ok: true, risks };
}
