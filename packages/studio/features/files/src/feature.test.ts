import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { filesFeature } from "./feature.ts";

/** Registers the feature on a stand-in `studio` and returns the points it added to, by name. */
function pointsAddedTo(): Set<string> {
  const added = new Set<string>();
  // Every point is a stand-in whose methods note the point's name, so none is left out.
  const studio = new Proxy(
    {},
    {
      get: (_target, point: string) => new Proxy({}, { get: () => () => void added.add(point) }),
    },
  );
  filesFeature.register(studio as never);
  return added;
}

describe("filesFeature", () => {
  it("is registered under its folder name and needs the files host", () => {
    expect(filesFeature.id).toBe("files");
    expect(filesFeature.needs).toHaveLength(1);
  });
});

verifies("files.code-page", () => {
  it("adds no sidebar view, so the sidebar shows no Studio | Files switch", () => {
    const points = pointsAddedTo();
    expect(points).toContain("rail");
    expect(points).not.toContain("sidebarViews");
  });
});
