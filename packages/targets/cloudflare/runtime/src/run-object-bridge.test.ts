import { runDefinitionsIndexFormat } from "@halonicjs/adapter-cloudflare-storage";
import { type DefinitionSource, harnessBridgeTokenHeader } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import type { LoadedFile } from "@halonicjs/workspace";
import { expect, it } from "vitest";
import type { RuntimeEnv } from "./env.ts";
import type { CredentialStorage } from "./run-credential-storage.ts";
import {
  bridgeSecretsOf,
  runContainerOfObject,
  runIdOfObjectName,
  runObjectBridgeServer,
  runObjectBridgeServices,
} from "./run-object-bridge.ts";

/** A run object's storage in memory. */
function memoryStorage() {
  const values = new Map<string, unknown>();
  const storage = {
    get: async <Value>(key: string) => values.get(key) as Value | undefined,
    put: async <Value>(key: string, value: Value) => {
      values.set(key, value);
    },
    transaction: <Result>(work: (transaction: CredentialStorage) => Promise<Result>) =>
      work(storage),
  };
  return storage;
}

verifies("runtime.run-container-object", () => {
  it("serves the bridge of the run the object is named after, without its scope's prefix", () => {
    expect(runIdOfObjectName("u/acme/run_1", "u/acme/")).toBe("run_1");
    expect(runIdOfObjectName("run_1", null)).toBe("run_1");
  });

  it("serves no bridge for an object without a run name", () => {
    expect(() => runIdOfObjectName(undefined, null)).toThrow(/no run name/);
    expect(() => runIdOfObjectName("o/other/run_1", "u/acme/")).toThrow(/no run name/);
    expect(() => runIdOfObjectName("u/acme/", "u/acme/")).toThrow(/no run name/);
  });

  it("picks the run container named exactly as the run object, and none without a binding", () => {
    const RUN_CONTAINER = {
      idFromName: (name: string) => `id:${name}`,
      get: (id: string) => ({ id }),
    };
    const env = { RUN_CONTAINER } as unknown as Pick<RuntimeEnv, "RUN_CONTAINER">;

    expect(runContainerOfObject(env, true, "u/acme/run_1")).toEqual({ id: "id:u/acme/run_1" });
    expect(runContainerOfObject(env, false, "u/acme/run_1")).toBeUndefined();
    expect(runContainerOfObject(env, true, undefined)).toBeUndefined();
    expect(runContainerOfObject({}, true, "u/acme/run_1")).toBeUndefined();
  });

  it("gives the bridge server only the bridge's scoped secrets, never the Workers secrets", async () => {
    const workersSecrets = { "token-key": "acme-token-not-real", "anthropic-key": "acme-key" };
    const scoped = {
      get: async (name: string) => (name === "anthropic-key" ? workersSecrets[name] : null),
    };
    const secrets = bridgeSecretsOf(async () => ({ bridgeSecrets: scoped }) as never);

    expect(await secrets.get("anthropic-key")).toBe("acme-key");
    expect(await secrets.get("token-key")).toBeNull();
  });

  it("answers 401 while no harness step has the run's bridge open", async () => {
    const server = runObjectBridgeServer(memoryStorage(), { get: async () => null });

    const answer = await server.serve(
      new Request("http://bridge.halonic.invalid/v1/messages", {
        method: "POST",
        headers: { [harnessBridgeTokenHeader]: "made-up-credential" },
      }),
      { runId: "run_1", waitUntil: () => undefined },
    );

    expect(answer.status).toBe(401);
  });
});

verifies("runtime.worker-bridge-services", () => {
  it("reads the providers from the deployed snapshot's index alone, and names the deployment", async () => {
    // The index's parsed files as plain JSON: the Worker reads them, never the YAML beside them.
    const parsed = JSON.parse(
      JSON.stringify([
        {
          path: "providers/claude.yaml",
          kind: "provider",
          hub: null,
          value: {
            version: 1,
            id: "claude",
            type: "anthropic",
            secret: "anthropic-key",
            local: false,
            options: {},
          },
        },
        {
          path: "hubs/lab/hub.yaml",
          kind: "hub",
          hub: "lab",
          value: { version: 1, id: "lab", name: "Lab", defaults: {}, models: {} },
        },
      ]),
    ) as LoadedFile[];
    const files: Record<string, string> = {
      "run-definitions.index.json": JSON.stringify({
        format: runDefinitionsIndexFormat,
        hubs: {},
        files: parsed,
      }),
    };
    const snapshot: DefinitionSource = {
      location: "r2:acme",
      list: async () => Object.keys(files).sort(),
      read: async (path) => files[path] ?? null,
      version: async () => "v1",
    };
    const asked: string[] = [];
    const secrets = {
      get: async (name: string) => {
        asked.push(name);
        return null;
      },
    };

    const bridge = await runObjectBridgeServices(
      { definitions: snapshot, secrets },
      { HALONIC_DEPLOYMENT_ID: "acme-cloud" },
    );

    expect(await bridge.bridgeSecrets.get("other-key")).toBeNull();
    expect(asked).toEqual([]);
    await expect(
      bridge.services.servicesFor({
        runId: "run_1",
        agentId: "coder",
        hubId: "lab",
        harness: "claude-code",
        runsOn: "sandbox",
      }),
    ).rejects.toThrow(/"anthropic-key" .* isn't set on deployment "acme-cloud"/);
  });
});
