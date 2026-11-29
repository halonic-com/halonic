// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import type { FileReviewHost } from "../file-review.ts";
import { filesLookup } from "../test-support/lookup.ts";
import { settled } from "../test-support/sidebar.ts";
import { type FilesToReview, useFilesToReview } from "./use-files-to-review.ts";

const roots: Array<{ root: Root; container: HTMLElement }> = [];

afterEach(() => {
  for (const { root, container } of roots.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

/** A review host whose one read answers with `read`. */
function hostReading(read: Promise<readonly string[]>): FileReviewHost {
  return {
    changesIn: async () => null,
    accept: async () => ({ status: "stale" }),
    reject: async () => ({ status: "stale" }),
    subscribe: () => () => undefined,
    filesToReview: () => read,
    subscribeAll: () => () => undefined,
  };
}

/** Draws the hook for one host after another, in one root, and keeps what it last found. */
function drawHook() {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  roots.push({ root, container });
  let found: FilesToReview | undefined;
  function Probe({ review }: { readonly review: FileReviewHost }) {
    found = useFilesToReview(filesLookup({}, review))?.found;
    return null;
  }
  const show = async (review: FileReviewHost) => {
    act(() => root.render(<Probe review={review} />));
    await settled();
  };
  return { show, found: () => found };
}

verifies("files.code-list-changed-chip", () => {
  it("forgets what the last workspace's host found when the host changes", async () => {
    const hook = drawHook();
    await hook.show(hostReading(Promise.resolve(["README.md"])));
    expect(hook.found()).toEqual({ kind: "ready", paths: new Set(["README.md"]) });

    await hook.show(hostReading(new Promise(() => undefined)));

    expect(hook.found()).toEqual({ kind: "loading" });
  });
});
