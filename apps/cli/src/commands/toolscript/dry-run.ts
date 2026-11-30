import {
  type ToolScriptArtifact,
  type ToolScriptData,
  type ToolScriptRegistry,
  type ToolScriptRisk,
} from "@halonicjs/ports";
import { createToolScriptHost, type ToolScriptHostCapability } from "@halonicjs/toolscript-host";
import { createQuickJsToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs";
import { isToolScriptSecretHandle } from "@halonicjs/ports";
import type { Artifact } from "@halonicjs/toolscript";
import { webCryptoDigest } from "../../workspace-runs.ts";
import type { RiskTable } from "./registry.ts";

/** One call a script made in a dry run. */
export interface RecordedCall {
  readonly capability: string;
  readonly arguments: ToolScriptData;
}

/** What one header example's dry run did. */
export type ExampleRun =
  | { readonly ok: true; readonly calls: readonly RecordedCall[] }
  | { readonly ok: false; readonly reason: string };

/** A secret handle is shown as this, never with anything that could stand for its value. */
export const secretShown = "<secret>";

function shown(value: ToolScriptData): ToolScriptData {
  if (isToolScriptSecretHandle(value)) return secretShown;
  if (Array.isArray(value)) return value.map(shown);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shown(entry)]));
  }
  return value;
}

/**
 * Capabilities that record their frozen arguments and answer `null`. They
 * hold no client, key or address, so nothing can be sent: a dry run is the
 * script's own logic against a registry that only writes things down.
 */
function recordingRegistry(
  artifact: Artifact,
  risks: RiskTable,
  secretFields: readonly string[],
  calls: RecordedCall[],
): ToolScriptRegistry {
  const capabilities = new Map<string, ToolScriptHostCapability>();
  for (const reference of artifact.header.uses) {
    capabilities.set(reference, {
      id: reference,
      audience: artifact.header.audience,
      kind: "write",
      risk: risks.get(reference) ?? ("routine" satisfies ToolScriptRisk),
      secretFields,
      call: async (args) => {
        calls.push({ capability: reference, arguments: shown(args) });
        return null;
      },
    });
  }
  return { audience: artifact.header.audience, capabilities };
}

/**
 * The built artifact as the host wants it: the checker writes its hashes as
 * `sha256:<hex>`, while the host compares bare lowercase hex.
 */
function forHost(artifact: Artifact): ToolScriptArtifact {
  const bare = (hash: string): string => hash.replace(/^sha256:/, "");
  return {
    ...artifact,
    sourceHash: bare(artifact.sourceHash),
    codeHash: bare(artifact.codeHash),
  } as ToolScriptArtifact;
}

/**
 * Runs one header example's input through the built script in the QuickJS
 * isolate and returns the calls it made, in order. Every write is confirmed
 * and recorded, never sent.
 *
 * @example
 * const run = await dryRun(artifact, risks, example.input); // { ok: true, calls: [...] }
 */
export async function dryRun(
  artifact: Artifact,
  risks: RiskTable,
  input: ToolScriptData,
  runId: string,
): Promise<ExampleRun> {
  const calls: RecordedCall[] = [];
  const secretFields = Object.entries(artifact.header.inputs)
    .filter(([, field]) => "secret" in field && field.secret === true)
    .map(([name]) => name);
  const host = createToolScriptHost({
    audience: artifact.header.audience,
    isolate: createQuickJsToolScriptIsolate(),
    digest: webCryptoDigest,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  });
  const result = await host.run({
    runId,
    artifact: forHost(artifact),
    registry: recordingRegistry(artifact, risks, secretFields, calls),
    input,
    confirm: async () => true,
  });
  return result.ok ? { ok: true, calls } : { ok: false, reason: result.reason };
}
