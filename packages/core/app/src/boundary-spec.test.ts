import { readFileSync } from "node:fs";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { expectSpecFile } from "@halonicjs/testing-spec/node";
import { expect, it } from "vitest";
import { appBoundarySpec, appBoundaryVersion } from "./boundary-spec.ts";

const specPath = join(import.meta.dirname, "..", "spec", "app.schema.json");

verifies("app.boundary", () => {
  it("matches the committed spec file, so the types and the spec can't drift", () => {
    expectSpecFile(specPath, appBoundarySpec());
  });

  it("names the boundary version in the spec's $id", () => {
    const file = JSON.parse(readFileSync(specPath, "utf8")) as Record<string, unknown>;
    expect(file["$id"]).toBe(`https://halonic.com/spec/app/v${appBoundaryVersion}.schema.json`);
  });

  it("has a released v1 copy, so pnpm check api-specs compares the spec with it", () => {
    const released = join(
      import.meta.dirname,
      "..",
      "spec",
      "released",
      "0.1.1",
      "app.schema.json",
    );
    const file = JSON.parse(readFileSync(released, "utf8")) as Record<string, unknown>;
    expect(file["$id"]).toBe("https://halonic.com/spec/app/v1.schema.json");
  });

  it("describes every message under $defs", () => {
    expect(Object.keys(appBoundarySpec()["$defs"] ?? {})).toEqual([
      "jsonValue",
      "commandMessage",
      "commandReply",
      "eventEnvelope",
      "listRange",
      "listPage",
      "listChange",
      "route",
      "navigationView",
    ]);
  });

  it("points every $ref at a definition of the document itself", () => {
    const spec = appBoundarySpec();
    const refs = [...JSON.stringify(spec).matchAll(/"\$ref":"([^"]+)"/g)].map((match) => match[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of new Set(refs)) {
      expect(ref).toMatch(/^#\/\$defs\/[A-Za-z]+$/);
      expect(Object.keys(spec["$defs"] ?? {})).toContain(ref?.slice("#/$defs/".length));
    }
  });
});
