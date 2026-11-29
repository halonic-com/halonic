import type { BridgeAgent } from "@halonicjs/host-harness-host";
import type { BridgeApprovalRequest, Secrets } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import {
  type LoadedFile,
  ManyUsersSubscriptionError,
  manyUsersSubscriptionCode,
} from "@halonicjs/workspace";
import { beforeEach, expect, it } from "vitest";
import { workerBridgeServices } from "./worker-bridge-services.ts";

/** Invented values: what the tests look for wherever the bridge could show them. */
const anthropicKey = "acme-anthropic-key-not-real-7d21";
const tokenKey = "acme-token-key-not-real-90fe";

/** The anthropic provider file's parsed value, as the run-definitions index carries it. */
const claudeProvider = {
  version: 1,
  id: "claude",
  type: "anthropic",
  secret: "anthropic-key",
  local: false,
  options: {},
};

/**
 * A deployed workspace's parsed files, as plain JSON, the way the Worker reads them from the
 * snapshot's run-definitions index: never parsed from YAML here.
 */
function indexedFiles(provider: object = claudeProvider): LoadedFile[] {
  const json = JSON.stringify([
    {
      path: "hubs/lab/hub.yaml",
      kind: "hub",
      hub: "lab",
      value: { version: 1, id: "lab", name: "Lab", defaults: {}, models: {} },
    },
    { path: "providers/claude.yaml", kind: "provider", hub: null, value: provider },
    {
      path: "workspace.yaml",
      kind: "workspace",
      hub: null,
      value: {
        version: 1,
        id: "acme",
        name: "Acme",
        privacy: { localOnly: false },
        defaults: { runtime: "inprocess", model: "default" },
      },
    },
  ]);
  return JSON.parse(json) as LoadedFile[];
}

/** The anthropic provider with no key named. */
const unkeyedProvider = { version: 1, id: "claude", type: "anthropic", local: false, options: {} };

const coder: BridgeAgent = {
  runId: "run_1",
  agentId: "coder",
  hubId: "lab",
  harness: "claude-code",
  runsOn: "sandbox",
};

/** The secret names the Workers secrets were asked for. */
let asked: string[];

/** The Workers secrets: the provider's key and the token key, recording each name asked. */
const workersSecrets: Secrets = {
  get: async (name) => {
    asked.push(name);
    const values: Record<string, string> = { "anthropic-key": anthropicKey, "token-key": tokenKey };
    return values[name] ?? null;
  },
};

beforeEach(() => {
  asked = [];
});

function servicesOf(files: LoadedFile[], secrets: Secrets = workersSecrets) {
  return workerBridgeServices({ workspace: { files }, secrets, deployment: "acme-cloud" });
}

verifies("runtime.worker-bridge-services", () => {
  it("gives the bridge only a secret a provider file names", async () => {
    const bridge = servicesOf(indexedFiles());

    expect(await bridge.bridgeSecrets.get("token-key")).toBeNull();
    expect(asked).toEqual([]);
    expect(await bridge.bridgeSecrets.get("anthropic-key")).toBe(anthropicKey);
  });

  it("never gives the bridge the Worker's own secrets, even when a provider file names one", async () => {
    const bridge = servicesOf(indexedFiles({ ...claudeProvider, secret: "token-key" }));

    expect(await bridge.bridgeSecrets.get("token-key")).toBeNull();
    expect(await bridge.bridgeSecrets.get("serve-password")).toBeNull();
    expect(asked).toEqual([]);
  });

  it.each(["token_key", "Token-Key", "admin-key-hash", "plugin__weather__acme-key"])(
    "never gives the bridge %s, in whatever spelling a provider file names it",
    async (secret) => {
      const bridge = servicesOf(indexedFiles({ ...claudeProvider, secret }));

      expect(await bridge.bridgeSecrets.get(secret)).toBeNull();
      expect(asked).toEqual([]);
    },
  );

  it("removes a value it gave out from a bridge failure", async () => {
    const bridge = servicesOf(indexedFiles());
    await bridge.services.servicesFor(coder);

    const scrubbed = bridge.scrub(`401 from the provider: bad key ${anthropicKey}`);

    expect(scrubbed).not.toContain(anthropicKey);
    expect(scrubbed).toContain("401 from the provider");
  });

  it("serves the keyed provider only, with no tools and refused approvals", async () => {
    const bridge = servicesOf(indexedFiles());

    const services = await bridge.services.servicesFor(coder);

    expect(services.providers).toEqual({
      anthropic: expect.objectContaining({ kind: "key", secret: "anthropic-key" }),
    });
    expect(await services.tools.list()).toEqual([]);
    const request = { tool: "Bash" } as BridgeApprovalRequest;
    await expect(
      services.approvals.request(request, { signal: new AbortController().signal }),
    ).rejects.toThrow(/can't ask for one yet/);
  });

  it("never falls back to the program's own sign-in when no provider has a key", async () => {
    const bridge = servicesOf(indexedFiles(unkeyedProvider));

    await expect(bridge.services.servicesFor(coder)).rejects.toThrow(/acme-cloud/);
  });

  it("refuses an agent whose provider's key isn't set, naming the secret", async () => {
    const bridge = servicesOf(indexedFiles(), { get: async () => null });

    await expect(bridge.services.servicesFor(coder)).rejects.toThrow(
      /"anthropic-key" .* isn't set on deployment "acme-cloud"/,
    );
  });
});

verifies("harness-host.many-users-subscription", () => {
  it("refuses a harness agent with no provider key when its run starts, reading no key", async () => {
    const bridge = servicesOf(indexedFiles(unkeyedProvider));

    const refused = bridge.services.servicesFor(coder);

    await expect(refused).rejects.toBeInstanceOf(ManyUsersSubscriptionError);
    await expect(refused).rejects.toMatchObject({
      code: manyUsersSubscriptionCode,
      message: expect.stringContaining('Deployment "acme-cloud" lets many people sign in'),
    });
    expect(asked).toEqual([]);
  });
});
