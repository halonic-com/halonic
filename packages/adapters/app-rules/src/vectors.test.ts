import { readFileSync } from "node:fs";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { callAppRule } from "./app-rules.ts";
import { callAppRulesWasm } from "./app-rules-wasm.ts";

const crate = "../../../../apps/studio/src-tauri/crates/app-rules/tests/";

/** The crate's test cases as requests, with the answers its native test checks. */
interface Vector {
  readonly source: string;
  readonly request: unknown;
  readonly answer: unknown;
}

const vectors: readonly Vector[] = JSON.parse(
  readFileSync(new URL(`${crate}vectors.json`, import.meta.url), "utf8"),
).vectors;

/** Each location (as JSON) and its record file's name, which `fs-node` checks too. */
const fileNames = readFileSync(new URL(`${crate}fixtures/file-names.tsv`, import.meta.url), "utf8")
  .split("\n")
  .filter((line) => line !== "" && !line.startsWith("#"))
  .map((line) => line.split("\t"));

verifies("app-rules.same-as-native", () => {
  it("has the crate's cases", () => {
    expect(vectors.length).toBeGreaterThan(150);
  });

  it.each(vectors.map((vector, index) => [index, vector.source, vector] as const))(
    "answers vector %i (%s) as the native build",
    (_index, _source, vector) => {
      expect(JSON.parse(callAppRulesWasm(JSON.stringify(vector.request)))).toEqual(vector.answer);
    },
  );

  it("names every record file as the fixture names it", () => {
    expect(fileNames.length).toBeGreaterThan(20);
    for (const [location, name] of fileNames) {
      expect(callAppRule("record_file_name", { location: JSON.parse(location ?? "") })).toEqual({
        ok: name,
      });
    }
  });
});
