import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { buildCss } from "../test/build-css.spec.ts";

verifies("kit.list-column-header", () => {
  it("builds text-list-title as 22px on a 28px line, regular weight", async () => {
    const css = await buildCss(["text-list-title"]);
    expect(css).toMatch(/--text-list-title:\s*22px/);
    expect(css).toMatch(/--text-list-title--line-height:\s*28px/);
    expect(css).toMatch(/--text-list-title--font-weight:\s*400/);
    expect(css).toContain(".text-list-title");
  });
});
