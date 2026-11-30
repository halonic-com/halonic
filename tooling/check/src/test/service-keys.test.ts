import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { exceptionsPath } from "../rules/renderer-free.ts";
import { feature, runChecks } from "./fixture-repo.ts";

const keysFile = "packages/studio/features/acme/src/service-keys.ts";

/** The renderer-free errors for the feature `acme` with these files, as "file:line: message". */
function problems(files: Record<string, string>): string[] {
  const acme = feature(
    "acme",
    {
      exports: {
        ".": "./src/index.ts",
        "./api": "./src/api.ts",
        "./service-keys": "./src/service-keys.ts",
      },
    },
    {
      "src/index.ts": "export {};\n",
      "src/api.ts": 'export { AcmeScreen } from "./screen.tsx";\n',
      "src/screen.tsx": "export const AcmeScreen = () => null;\n",
      ...files,
    },
  );
  return runChecks([acme], {
    rules: ["renderer-free"],
    extraFiles: { [exceptionsPath]: JSON.stringify({ exceptions: {} }) },
  }).map((problem) => `${problem.file}:${problem.line ?? 0}: ${problem.message}`);
}

const keys = 'import { serviceKey } from "@halonicjs/app";\n';

verifies("check.service-keys-react-free", () => {
  describe("tooling/check: renderer-free on a feature's service-keys.ts", () => {
    it("fails a service-keys.ts that imports a .tsx file, with the fix and the guide", () => {
      const found = problems({
        "src/service-keys.ts": `${keys}import { AcmeScreen } from "./screen.tsx";\nexport const k = [serviceKey, AcmeScreen];\n`,
      });

      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`${keysFile}:2: service-keys.ts must stay React-free`);
      expect(found[0]).toContain("packages/studio/features/acme/src/screen.tsx");
      expect(found[0]).toContain("into a plain .ts file both can import");
      expect(found[0]).toContain("docs/guides/checks.md (renderer-free)");
    });

    it("fails a service-keys.ts that reaches api.ts through a chain of relative imports", () => {
      const found = problems({
        "src/service-keys.ts": `${keys}import { shape } from "./keys/shape.ts";\nexport const k = [serviceKey, shape];\n`,
        "src/keys/shape.ts":
          'import { AcmeScreen } from "../api.ts";\nexport const shape = AcmeScreen;\n',
      });

      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`${keysFile}:2: `);
      expect(found[0]).toContain("the feature's api.ts");
      expect(found[0]).toContain("through packages/studio/features/acme/src/keys/shape.ts");
      expect(found[0]).toContain("(in packages/studio/features/acme/src/keys/shape.ts:1)");
    });

    it("fails a service-keys.ts that loads React through a plain .ts file", () => {
      const found = problems({
        "src/service-keys.ts": `${keys}import { shape } from "./shape.ts";\nexport const k = [serviceKey, shape];\n`,
        "src/shape.ts":
          'import { createContext } from "react";\nexport const shape = createContext(0);\n',
      });

      expect(found.filter((problem) => problem.startsWith(keysFile))).toEqual([
        expect.stringContaining('loads React ("react") through'),
      ]);
    });

    it("passes a service-keys.ts with only plain imports, type imports and lazy import()", () => {
      const found = problems({
        "src/service-keys.ts": `${keys}import type { AcmeScreen } from "./api.ts";\nimport { load } from "./load.ts";\nexport const k = [serviceKey, load];\nexport type S = typeof AcmeScreen;\n`,
        "src/load.ts": 'export const load = () => import("./screen.tsx");\n',
      });

      expect(found).toEqual([]);
    });
  });
});
