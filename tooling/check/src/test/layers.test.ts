import { describe, expect, it } from "vitest";
import type { Layer } from "../lib/layout.ts";
import {
  coreOrder,
  type FixturePackage,
  feature,
  format,
  manifestFor,
  rulesHit,
  runChecks,
  std,
  studioApp,
} from "./fixture-repo.ts";

describe("tooling/check: layers", () => {
  it("stops core from using Node APIs and third-party code", () => {
    const leaky: FixturePackage = {
      ...std,
      manifest: manifestFor("@halonicjs/std", "core", { dependencies: { lodash: "catalog:" } }),
      files: {
        "src/index.ts":
          'import { readFileSync } from "node:fs";\nimport _ from "lodash";\nexport const x = [readFileSync, _];\n',
      },
    };
    const problems = runChecks([leaky], { coreOrder: ["@halonicjs/std"] });
    expect(problems.some((problem) => problem.message.includes("Node APIs"))).toBe(true);
    expect(problems.some((problem) => problem.message.includes("third-party"))).toBe(true);
    expect(problems.some((problem) => problem.rule === "dependencies")).toBe(true);
  });

  it("lets a core exception into its named core packages only", () => {
    const usesZod = (directory: string, name: string): FixturePackage => ({
      directory,
      manifest: manifestFor(name, "core", { dependencies: { zod: "catalog:" } }),
      files: { "src/index.ts": 'import { z } from "zod";\nexport const s = z.string();\n' },
    });
    const schemaKit = usesZod("packages/core/schema-kit", "@halonicjs/schema-kit");
    const workflow = usesZod("packages/core/workflow", "@halonicjs/workflow");
    const order = { coreOrder: ["@halonicjs/schema-kit", "@halonicjs/workflow"] };

    expect(runChecks([schemaKit], { coreOrder: ["@halonicjs/schema-kit"] })).toEqual([]);

    const expected =
      '@halonicjs/workflow uses "zod". "zod" is allowed only in @halonicjs/schema-kit and @halonicjs/format. Use @halonicjs/schema-kit for validation, or move this code into an adapter. See docs/guides/dependencies.md.';
    const found = runChecks([schemaKit, workflow], order).map((problem) => [
      problem.rule,
      problem.file,
      problem.message,
    ]);
    expect(found).toEqual([
      ["layers", "packages/core/workflow/src/index.ts", expected],
      ["dependencies", "packages/core/workflow/package.json", expected],
    ]);
  });

  it("keeps an outside-world library out of core and names its package", () => {
    const hashing: FixturePackage = {
      directory: "packages/core/std",
      manifest: manifestFor("@halonicjs/std", "core", {
        dependencies: { "@noble/hashes": "catalog:" },
      }),
      files: {
        "src/index.ts":
          'import { scrypt } from "@noble/hashes/scrypt";\nexport const s = scrypt;\n',
      },
    };
    const messages = runChecks([hashing], { coreOrder: ["@halonicjs/std"] }).map(
      (problem) => problem.message,
    );
    expect(messages.some((message) => message.includes("third-party"))).toBe(true);
    expect(messages.some((message) => message.includes("@halonicjs/adapter-password-scrypt"))).toBe(
      true,
    );
  });

  it.each([
    ["a dynamic import", 'export const load = () => import("node:fs");\n'],
    ["require", 'export const fs = require("node:fs");\n'],
    ["export from", 'export { readFileSync } from "node:fs";\n'],
    ["a type-only import", 'import type { Stats } from "node:fs";\nexport type S = Stats;\n'],
    ["an import type", 'export type S = import("node:fs").Stats;\n'],
  ])("sees a Node API reached through %s", (_form, text) => {
    const leaky: FixturePackage = { ...std, files: { "src/index.ts": text } };
    const problems = runChecks([leaky], { coreOrder: ["@halonicjs/std"] });
    expect(problems.map((problem) => [problem.rule, problem.line])).toEqual([["layers", 1]]);
    expect(problems[0]?.message).toContain("Node APIs");
  });

  it("enforces the declared core order", () => {
    expect(rulesHit([std, format], { coreOrder: ["@halonicjs/format", "@halonicjs/std"] })).toEqual(
      ["layers"],
    );
  });

  it("lets features use each other only through ./api", () => {
    const deep = feature(
      "runs",
      { dependencies: { "@halonicjs/studio-feature-agents": "workspace:*" } },
      {
        "src/index.ts":
          'import { f } from "@halonicjs/studio-feature-agents";\nexport const g = f;\n',
        "src/api.ts": "export {};\n",
      },
    );
    const viaApi = feature(
      "runs",
      { dependencies: { "@halonicjs/studio-feature-agents": "workspace:*" } },
      {
        "src/index.ts": 'export type { } from "@halonicjs/studio-feature-agents/api";\n',
        "src/api.ts": "export {};\n",
      },
    );
    const app = studioApp(["agents", "runs"]);
    expect(rulesHit([feature("agents"), deep, app])).toEqual(["layers"]);
    expect(rulesHit([feature("agents"), viaApi, app])).toEqual([]);
  });

  it("lets a feature read another's React-free ./service-keys too", () => {
    const agents = feature(
      "agents",
      {
        exports: {
          ".": "./src/index.ts",
          "./api": "./src/api.ts",
          "./service-keys": "./src/service-keys.ts",
        },
      },
      {
        "src/index.ts": "export const f = 1;\n",
        "src/api.ts": "export {};\n",
        "src/service-keys.ts": "export const k = 1;\n",
      },
    );
    const viaKeys = feature(
      "runs",
      { dependencies: { "@halonicjs/studio-feature-agents": "workspace:*" } },
      {
        "src/index.ts": 'export { k } from "@halonicjs/studio-feature-agents/service-keys";\n',
        "src/api.ts": "export {};\n",
      },
    );
    expect(rulesHit([agents, viaKeys, studioApp(["agents", "runs"])])).toEqual([]);
  });

  it("lets a feature read another's shared components from ./ui", () => {
    const agents = feature(
      "agents",
      { exports: { ".": "./src/index.ts", "./api": "./src/api.ts", "./ui": "./src/ui.ts" } },
      {
        "src/index.ts": "export const f = 1;\n",
        "src/api.ts": "export {};\n",
        "src/ui.ts": "export const Line = 1;\n",
      },
    );
    const viaUi = feature(
      "runs",
      { dependencies: { "@halonicjs/studio-feature-agents": "workspace:*" } },
      {
        "src/index.ts": 'export { Line } from "@halonicjs/studio-feature-agents/ui";\n',
        "src/api.ts": "export {};\n",
      },
    );
    // The fixture policy has no "extraExports" entry for ./ui, so only the layers rule is asked here.
    expect(rulesHit([agents, viaUi, studioApp(["agents", "runs"])])).not.toContain("layers");
  });

  it("keeps Studio packages away from adapters and testing out of runtime", () => {
    const adapter: FixturePackage = {
      directory: "packages/adapters/git",
      manifest: manifestFor("@halonicjs/adapter-git", "adapters"),
    };
    const spec: FixturePackage = {
      directory: "packages/testing/spec",
      manifest: manifestFor("@halonicjs/testing-spec", "testing"),
    };
    const shell: FixturePackage = {
      directory: "packages/studio/shell",
      manifest: manifestFor("@halonicjs/studio-shell", "studio", {
        dependencies: {
          "@halonicjs/adapter-git": "workspace:*",
          "@halonicjs/testing-spec": "workspace:*",
        },
      }),
    };
    const messages = runChecks([adapter, spec, shell]).map((problem) => problem.message);
    expect(messages.some((message) => message.includes("only through studio/services"))).toBe(true);
    expect(messages.some((message) => message.includes("never a runtime dependency"))).toBe(true);
  });

  it("lets testing packages use dev tooling such as Vitest outside test files", () => {
    const usesVitest = (directory: string, name: string, layer: Layer): FixturePackage => ({
      directory,
      manifest: manifestFor(name, layer, { devDependencies: { vitest: "catalog:" } }),
      files: { "src/index.ts": 'import { describe } from "vitest";\nexport const d = describe;\n' },
    });
    const spec = usesVitest("packages/testing/spec", "@halonicjs/testing-spec", "testing");
    const adapter = usesVitest("packages/adapters/git", "@halonicjs/adapter-git", "adapters");
    expect(runChecks([spec]).map((problem) => problem.message)).toEqual([]);
    const messages = runChecks([adapter]).map((problem) => problem.message);
    expect(messages.some((message) => message.includes("is dev tooling"))).toBe(true);
  });

  it("lets only the leak guard reach the shared secret rules by path", () => {
    const rules = "../../../../packages/core/std/src/secret-rules.ts";
    const check: FixturePackage = {
      directory: "tooling/check",
      manifest: manifestFor("@halonicjs/tooling-check", "tooling"),
      files: {
        "src/leaks/scan.ts": `import "${rules}";\n`,
        "src/leaks/other.ts": 'import "../../../../packages/core/std/src/index.ts";\n',
        // The same file from another folder of the check, so only the folder check refuses it.
        "src/rules/x.ts": `import "${rules}";\n`,
      },
    };
    const outside = runChecks([std, check], { coreOrder })
      .filter((problem) => problem.message.includes("reaches outside"))
      .map((problem) => problem.file);
    expect(outside).toEqual(["tooling/check/src/leaks/other.ts", "tooling/check/src/rules/x.ts"]);
  });

  it("catches relative imports that leave the package and deep imports past exports", () => {
    const sneaky = {
      ...format,
      files: {
        "src/index.ts": 'import "../../std/src/index.ts";\nimport "@halonicjs/std/src/index.ts";\n',
      },
    };
    const messages = runChecks([std, sneaky], { coreOrder }).map((problem) => problem.message);
    expect(messages.some((message) => message.includes("reaches outside"))).toBe(true);
    expect(messages.some((message) => message.includes("not a public entry point"))).toBe(true);
  });

  it("lets the host use core only: no adapters, no Node APIs and no third-party code", () => {
    const adapter: FixturePackage = {
      directory: "packages/adapters/git",
      manifest: manifestFor("@halonicjs/adapter-git", "adapters"),
    };
    const host = (files: Record<string, string>, dependencies = {}): FixturePackage => ({
      directory: "packages/host/server",
      manifest: manifestFor("@halonicjs/host-server", "host", { dependencies }),
      files,
    });
    const usesAdapter = host(
      { "src/index.ts": 'import { x } from "@halonicjs/adapter-git";\nexport const y = x;\n' },
      { "@halonicjs/adapter-git": "workspace:*" },
    );
    const usesNode = host({
      "src/index.ts": 'import { readFileSync } from "node:fs";\nexport const y = readFileSync;\n',
    });
    const usesBareBuiltin = host({
      "src/index.ts": 'import { join } from "path";\nexport const y = join;\n',
    });
    const usesThirdParty = host(
      { "src/index.ts": 'import { z } from "zod";\nexport const y = z;\n' },
      { zod: "catalog:" },
    );
    const messages = (packages: FixturePackage[]): string[] =>
      runChecks(packages).map((problem) => problem.message);
    expect(messages([usesThirdParty]).some((m) => m.includes('third-party code ("zod")'))).toBe(
      true,
    );
    expect(messages([adapter, usesAdapter]).some((m) => m.includes("core packages only"))).toBe(
      true,
    );
    expect(messages([usesNode]).some((m) => m.includes('Node APIs ("node:fs")'))).toBe(true);
    expect(messages([usesBareBuiltin]).some((m) => m.includes('Node APIs ("path")'))).toBe(true);
    expect(
      rulesHit(
        [
          std,
          host(
            { "src/index.ts": 'export * from "@halonicjs/std";\n' },
            { "@halonicjs/std": "workspace:*" },
          ),
        ],
        { coreOrder: ["@halonicjs/std"] },
      ),
    ).toEqual([]);
  });
});
