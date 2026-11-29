import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { exceptionsPath, findLocalStorage } from "../rules/renderer-free.ts";
import { type FixturePackage, feature, manifestFor, runChecks } from "./fixture-repo.ts";

const importsReact = 'import { useState } from "react";\nexport const use = useState;\n';
const readsStorage = 'export const read = () => window.localStorage.getItem("k");\n';

/** A Studio package other than a feature, at `directory`, named `name`, with these files. */
function studioPackage(
  directory: string,
  name: string,
  files: Record<string, string>,
): FixturePackage {
  return {
    directory,
    manifest: manifestFor(name, "studio"),
    files: { "src/index.ts": "export const x = 1;\n", ...files },
  };
}

/** The feature `acme` with these files next to its index and api. */
function acme(files: Record<string, string>): FixturePackage {
  return feature(
    "acme",
    {},
    { "src/index.ts": "export {};\n", "src/api.ts": "export {};\n", ...files },
  );
}

/** The renderer-free errors for these packages and this exceptions list, as "file:line: message". */
function problems(packages: FixturePackage[], exceptions: Record<string, unknown> = {}): string[] {
  return runChecks(packages, {
    rules: ["renderer-free"],
    extraFiles: { [exceptionsPath]: JSON.stringify({ exceptions }) },
  }).map((problem) => `${problem.file}:${problem.line ?? 0}: ${problem.message}`);
}

const acmeState = "packages/studio/features/acme/src/state.ts";

verifies("check.renderer-free", () => {
  describe("tooling/check: renderer-free", () => {
    it("fails a new React import in a feature's .ts file, with the line, the fix and the guide", () => {
      const found = problems([acme({ "src/state.ts": `\n${importsReact}` })]);

      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`${acmeState}:2: imports React in a Studio feature's .ts file`);
      expect(found[0]).toContain("into a .tsx file next to it");
      expect(found[0]).toContain("that list only shrinks");
      expect(found[0]).toContain("docs/guides/checks.md (renderer-free)");
    });

    it("catches react-dom and React subpaths too", () => {
      const found = problems([
        acme({
          "src/portal.ts":
            'import { createPortal } from "react-dom";\nexport const p = createPortal;\n',
          "src/jsx.ts":
            'import type { JSX } from "react/jsx-runtime";\nexport type J = JSX.Element;\n',
        }),
      ]);

      expect(found).toHaveLength(2);
    });

    it("lets React into .tsx files, tests, test support and Studio packages that aren't features", () => {
      const found = problems([
        acme({
          "src/view.tsx": importsReact,
          "src/state.test.ts": importsReact,
          "src/state.test-helper.ts": importsReact,
          "src/test-support/render.ts": importsReact,
        }),
        studioPackage("packages/studio/kit", "@halonicjs/studio-kit", {
          "src/hook.ts": importsReact,
        }),
      ]);

      expect(found).toEqual([]);
    });

    it("finds a feature by its layer and name, wherever its folder is", () => {
      const moved: FixturePackage = {
        ...acme({ "src/state.ts": importsReact }),
        directory: "packages/studio/acme",
      };

      expect(problems([moved])).toHaveLength(1);
    });

    it("fails a localStorage use outside studio-services, in a .tsx file and outside features too", () => {
      const found = problems([
        acme({ "src/ui/prefs.tsx": readsStorage }),
        studioPackage("packages/studio/shell", "@halonicjs/studio-shell", {
          "src/remember.ts": "export const { localStorage: store } = globalThis;\n",
        }),
      ]);

      expect(found).toHaveLength(2);
      expect(found[0]).toContain(
        "packages/studio/features/acme/src/ui/prefs.tsx:1: uses localStorage outside @halonicjs/studio-services",
      );
      expect(found[0]).toContain("behind a service in @halonicjs/studio-services");
    });

    it("fails a Tauri import outside studio-services and lets studio-services use both", () => {
      const tauri = 'import { invoke } from "@tauri-apps/api/core";\nexport const i = invoke;\n';
      const found = problems([
        studioPackage("packages/studio/shell", "@halonicjs/studio-shell", { "src/ipc.ts": tauri }),
        studioPackage("packages/studio/services", "@halonicjs/studio-services", {
          "src/ipc.ts": tauri,
          "src/store.ts": readsStorage,
        }),
      ]);

      expect(found).toHaveLength(1);
      expect(found[0]).toContain(
        'packages/studio/shell/src/ipc.ts:1: imports @tauri-apps outside @halonicjs/studio-services ("@tauri-apps/api/core")',
      );
    });

    it("passes a listed use", () => {
      const listed = { [acmeState]: { uses: ["react"], reason: "Moves in the renderer prep." } };

      expect(problems([acme({ "src/state.ts": importsReact })], listed)).toEqual([]);
    });

    it("fails an entry whose file no longer has the use, so the list only shrinks", () => {
      const stale = {
        [acmeState]: { uses: ["react", "local-storage"], reason: "Moves in the renderer prep." },
        "packages/studio/features/acme/src/gone.ts": { uses: ["react"], reason: "Deleted since." },
      };
      const found = problems([acme({ "src/state.ts": importsReact })], stale);

      expect(found).toHaveLength(2);
      expect(found[0]).toContain(
        `${exceptionsPath}:0: exceptions["${acmeState}"]: the file no longer uses localStorage`,
      );
      expect(found[0]).toContain('Remove "local-storage" from its "uses"');
      expect(found[1]).toContain('gone.ts"]: the file no longer imports React');
    });

    it("reads the list strictly", () => {
      const noReason = problems([], { [acmeState]: { uses: ["react"], reason: " " } });
      const badUse = problems([], { [acmeState]: { uses: ["vue"], reason: "x" } });
      const extraKey = problems([], { [acmeState]: { uses: [], reason: "x", until: "later" } });

      expect(noReason.some((line) => line.includes("needs a reason"))).toBe(true);
      expect(badUse[0]).toContain('"vue" is not a use');
      expect(extraKey[0]).toContain('"until" is not a known key');
    });
  });

  describe("findLocalStorage", () => {
    it("finds reads of the global, not comments, strings, keys or other objects' properties", () => {
      const text = [
        "// localStorage in a comment",
        'const label = "localStorage";',
        "const settings = { localStorage: true };",
        "const own = settings.localStorage;",
        'globalThis["localStorage"].clear();',
        "localStorage.setItem(label, String(own));",
        "type S = typeof window.localStorage;",
      ].join("\n");

      expect(findLocalStorage("a.ts", text)).toEqual([5, 6, 7]);
    });
  });
});
