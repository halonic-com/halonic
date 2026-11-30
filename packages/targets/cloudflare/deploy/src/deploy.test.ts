import { createHash } from "node:crypto";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { type DeployOptions, type DeployProgress, deploy } from "./deploy.ts";
import type { DeployError } from "./errors.ts";
import { fakeCloudflareApi } from "./fake-api.ts";
import { parseVersionNote, startsLike } from "./version-note.ts";

const script = "export default {};";
const commit = "c0ffee0123456789abcdef0123456789abcdef01";
const hash = createHash("sha256").update(script).digest("hex");
const passing = JSON.stringify({ ok: true, checks: [] });
const live = [{ id: "old", percentage: 100 }];
const ours = { marked: true };
const owned = {
  "database w-data": ours,
  "bucket w-blobs": ours,
  "bucket w-defs": ours,
  "worker w": ours,
};

function setup(
  state: Parameters<typeof fakeCloudflareApi>[0],
  changed = 0,
  extra: Partial<DeployOptions> = {},
) {
  const api = fakeCloudflareApi(state);
  const events: DeployProgress[] = [];
  const log: string[] = [];
  const options: DeployOptions = {
    accountId: "a1",
    worker: "w",
    environment: "production",
    source: {
      commit: async () => commit,
      changedFileCount: async () => changed,
      files: async () => ({ "workspace.yaml": "id: acme\nname: Acme\n" }),
    },
    validate: async () => {
      log.push("validate");
    },
    test: async () => {
      log.push("test");
    },
    prepare: async () => {
      log.push("prepare");
      return {
        bundle: { script, hash },
        bindings: [],
        secrets: { HALONIC_SECRET_SERVE_PASSWORD: "x" },
      };
    },
    migrations: [{ id: "0001", statements: ["CREATE TABLE a (x TEXT)"] }],
    compatibilityDate: "2026-07-30",
    label: "mateo on test",
    onProgress: (event) => events.push(event),
    upload: {
      sleep: async () => {},
      attempts: 1,
      fetch: (async () => new Response(passing)) as unknown as typeof fetch,
    },
    ...extra,
  };
  return { api, events, log, options };
}

verifies("deploy.orchestrate", () => {
  it("runs the steps in the ADR order and names the commit and version", async () => {
    const { api, events, log, options } = setup({
      accounts: [],
      resources: owned,
      deployment: live,
    });
    const done = await deploy(api, options);
    expect(done).toEqual({ mode: "deployed", commit: commit, versionId: "v1" });
    expect(log).toEqual(["validate", "test", "prepare"]);
    expect(events.map((e) => e.step)).toEqual([
      "validated",
      "tested",
      "snapshot",
      "provisioned",
      "migrated",
      "definitions-written",
      "bundle-checked",
      "uploaded",
      "smoke-test",
      "switched",
    ]);
    const calls = api.calls;
    const at = (call: string) => calls.findIndex((c) => c.startsWith(call));
    expect(at("takeDeployLock")).toBeLessThan(at("applyMigration"));
    expect(at("applyMigration")).toBeLessThan(at("uploadVersion"));
    expect(calls.at(-1)).toMatch(/^releaseDeployLock/);
    // `status` reads the commit and bundle back from this note.
    expect(api.messages).toEqual([`halonic ${commit.slice(0, 12)} ${hash.slice(0, 12)}`]);
    const note = parseVersionNote(api.messages[0]);
    expect(note).toBeDefined();
    expect(startsLike(commit, note?.commit ?? "")).toBe(true);
    expect(startsLike(hash, note?.bundleHash ?? "")).toBe(true);
  });

  it("asks for secrets before it creates anything", async () => {
    const { api, options } = setup({ accounts: [] });
    const asked: string[] = [];
    await deploy(api, {
      ...options,
      prepare: async () => {
        asked.push(...api.calls.filter((c) => c.startsWith("create")));
        return { bundle: { script, hash }, bindings: [], secrets: {} };
      },
    });
    expect(asked).toEqual([]);
    expect(api.calls).toContain("createResource database w-data");
  });

  it("refuses a production deploy with uncommitted changes before anything is created", async () => {
    const { api, log, options } = setup({ accounts: [] }, 3);
    const error = (await deploy(api, options).catch((e: unknown) => e)) as DeployError;
    expect(error.code).toBe("uncommitted-changes");
    expect(error.message).toContain("3 changed files aren't committed");
    expect(log).not.toContain("prepare");
    expect(api.calls.filter((c) => c.startsWith("create"))).toEqual([]);
  });

  it("allows uncommitted changes in production only with allowDirty", async () => {
    const { api, events, options } = setup(
      { accounts: [], resources: owned, deployment: live },
      1,
      {
        allowDirty: true,
      },
    );
    await deploy(api, options);
    expect(events).toContainEqual({ step: "uncommitted-files", count: 1 });
  });

  it("reports the changed files of a development deploy and skips the tests", async () => {
    const { api, events, log, options } = setup(
      { accounts: [], resources: owned, deployment: live },
      2,
      { environment: "development" },
    );
    await deploy(api, options);
    expect(events).toContainEqual({ step: "uncommitted-files", count: 2 });
    expect(log).not.toContain("test");
  });

  it("plan changes nothing, takes no lock, runs no tests and asks for no secrets", async () => {
    const { api, log, options } = setup({ accounts: [], failOnWrite: true, noDatabase: true }, 1);
    const result = await deploy(api, { ...options, plan: true });
    expect(result.mode).toBe("plan");
    if (result.mode === "plan") {
      expect(result.migrations).toEqual(["0001"]);
      expect(result.resources.map((r) => r.action)).toEqual([
        "create",
        "create",
        "create",
        "create",
      ]);
    }
    expect(log).toEqual(["validate"]);
    expect(api.calls.some((c) => c.includes("DeployLock"))).toBe(false);
  });

  it("warns before a live migration on a Worker that has traffic", async () => {
    const { api, events, options } = setup({ accounts: [], resources: owned, deployment: live });
    await deploy(api, {
      ...options,
      durableObjectMigrations: [{ tag: "v2", new_sqlite_classes: ["Run"] }],
    });
    const steps = events.map((e) => e.step);
    expect(steps.indexOf("live-migration-ahead")).toBeLessThan(steps.indexOf("uploaded"));
  });

  it("does not warn on a first deploy", async () => {
    const { api, events, options } = setup({ accounts: [] });
    await deploy(api, {
      ...options,
      durableObjectMigrations: [{ tag: "v1", new_sqlite_classes: ["Run"] }],
    });
    expect(events.some((e) => e.step === "live-migration-ahead")).toBe(false);
  });

  it("frees the lock when the self-test fails", async () => {
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const failing = JSON.stringify({ ok: false, checks: [{ name: "d1", ok: false }] });
    const error = (await deploy(api, {
      ...options,
      upload: { ...options.upload, fetch: (async () => new Response(failing)) as typeof fetch },
    }).catch((e: unknown) => e)) as DeployError;
    expect(error.code).toBe("smoke-test-failed");
    expect(api.calls.at(-1)).toMatch(/^releaseDeployLock/);
  });

  it("stops with deploy-aborted when interrupted and takes no lock", async () => {
    const controller = new AbortController();
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const error = (await deploy(api, {
      ...options,
      signal: controller.signal,
      prepare: async () => {
        controller.abort();
        return { bundle: { script, hash }, bindings: [], secrets: {} };
      },
    }).catch((e: unknown) => e)) as DeployError;
    expect(error.code).toBe("deploy-aborted");
    expect(api.calls.some((c) => c.startsWith("takeDeployLock"))).toBe(false);
  });

  it("stops before traffic changes when the lock is lost by then", async () => {
    const clock = { t: 0 };
    const { api, options } = setup({
      accounts: [],
      resources: owned,
      deployment: live,
      now: () => clock.t,
    });
    const error = (await deploy(api, {
      ...options,
      upload: {
        ...options.upload,
        fetch: (async () => {
          clock.t += 11 * 60_000;
          await api.takeDeployLock("a1", "w-data", { id: "other", label: "ana", leaseMs: 60_000 });
          return new Response(passing);
        }) as unknown as typeof fetch,
      },
    }).catch((e: unknown) => e)) as DeployError;
    expect(error.code).toBe("deploy-lock-lost");
    expect(api.calls.some((c) => c.includes("v1:100"))).toBe(false);
  });

  it("reports a live deploy with a warning when the lock is lost after the switch", async () => {
    let takenOver = false;
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const renewDeployLock = api.renewDeployLock.bind(api);
    const done = await deploy(
      {
        ...api,
        renewDeployLock: async (...args) => (takenOver ? undefined : renewDeployLock(...args)),
      },
      {
        ...options,
        onProgress: (event) => {
          if (event.step === "switched") takenOver = true;
        },
      },
    );
    expect(done).toMatchObject({ mode: "deployed", versionId: "v1" });
    const warning = (done as { warnings?: string[] }).warnings?.[0];
    expect(warning).toMatch(/^The deploy is live, but its lock was lost after traffic switched/);
    expect(warning).not.toMatch(/stopped/);
  });
});

/** The Acme workspace with a Claude Code agent `writer`, plus `files`. */
function acmeWithWriter(files: Readonly<Record<string, string>>): Record<string, string> {
  return {
    "workspace.yaml": "id: acme\nname: Acme\n",
    "hubs/support/hub.yaml": "id: support\nname: Support\n",
    "hubs/support/agents/writer.agent.yaml": "name: Writer\nharness: claude-code\n",
    ...files,
  };
}

verifies("deploy.work-files-check", () => {
  it("refuses a working folder over the caps before anything is created", async () => {
    const { api, log, options } = setup({ accounts: [], resources: {}, deployment: [] });
    const files = acmeWithWriter({ "files/agents/writer/big.md": "x".repeat(1_048_577) });
    const error = (await deploy(api, {
      ...options,
      source: { ...options.source, files: async () => files },
    }).catch((e: unknown) => e)) as DeployError;

    expect(error.code).toBe("work-files-over-cap");
    expect(log).toEqual(["validate", "test"]);
    expect(api.calls).toEqual([]);
  });

  it("gives the deployer the files left out among the deploy's warnings", async () => {
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const files = acmeWithWriter({ "files/agents/writer/.drafts.md": "draft" });
    const done = await deploy(api, {
      ...options,
      source: { ...options.source, files: async () => files },
    });

    expect(done).toMatchObject({
      mode: "deployed",
      warnings: [
        "files/agents/writer: cloud runs don't copy these files into /work: files/agents/writer/.drafts.md.",
      ],
    });
  });
});

verifies("deploy.workspace-errors", () => {
  // A fake key, built while the test runs so the file holds no key-shaped text for gitleaks.
  const key = ["q7Xv2mN9pL4r", "T8sW1yZ3bC6d", "F0gH5jKe"].join("");
  const gateway = `id: gateway\ntype: openai-compatible\nbaseUrl: https://models.example.com/v1\noptions:\n  apiKey: ${key}\n`;

  it("refuses a file with a pasted key before anything is created or uploaded", async () => {
    const { api, log, options } = setup({ accounts: [], resources: owned, deployment: live });
    const files = acmeWithWriter({ "providers/gateway.yaml": gateway });
    const error = (await deploy(api, {
      ...options,
      source: { ...options.source, files: async () => files },
    }).catch((e: unknown) => e)) as DeployError;

    expect(error.code).toBe("workspace-has-errors");
    expect(error.message).toContain("providers/gateway.yaml:5 (value-looks-like-key)");
    expect(`${error.message} ${error.fix}`).not.toContain(key);
    expect(error.fix).toBe("Fix it (halonic validate shows where), commit, then deploy again.");
    expect(log).toEqual(["validate", "test"]);
    expect(api.calls).toEqual([]);
  });

  it("asks to fix each one when the workspace has two errors", async () => {
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const files = acmeWithWriter({
      "providers/gateway.yaml": gateway,
      "providers/backup.yaml": gateway.replace("id: gateway", "id: backup"),
    });
    const error = (await deploy(api, {
      ...options,
      source: { ...options.source, files: async () => files },
    }).catch((e: unknown) => e)) as DeployError;

    expect(error.code).toBe("workspace-has-errors");
    expect(error.message).toContain("has 2 errors");
    expect(error.fix).toBe(
      "Fix each one (halonic validate names them), commit, then deploy again.",
    );
  });

  it("goes on when the workspace has only warnings or nothing wrong", async () => {
    const { api, options } = setup({ accounts: [], resources: owned, deployment: live });
    const files = acmeWithWriter({});
    await expect(
      deploy(api, { ...options, source: { ...options.source, files: async () => files } }),
    ).resolves.toMatchObject({ mode: "deployed" });
  });
});
