import type { UiOnlyMembers } from "@halonicjs/testing-headless-app";
import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { WorkflowsHost } from "./api.ts";
import type { WorkflowGuide } from "./guide-api.ts";
import type { WorkflowReviewHost } from "./review-api.ts";

// The Workflows feature's domain stores hold no UI-only state (HAL-21571). Each store's members
// are pinned, so a new one shows in this file's diff for review.
describe("the Workflows feature's domain stores", () => {
  typeTest("WorkflowsHost holds the workflows and their runs, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<WorkflowsHost>>().toEqualTypeOf<never>();
    expectTypeOf<keyof WorkflowsHost>().toEqualTypeOf<
      | "folder"
      | "hubs"
      | "list"
      | "read"
      | "configuration"
      | "tests"
      | "runTests"
      | "startRun"
      | "askTrust"
      | "onTrusted"
      | "startRefusal"
      | "watchTryItChanges"
      | "saveRunAsTest"
      | "nameOf"
      | "subscribe"
      | "addStep"
      | "resetLayout"
      | "rename"
      | "changeStep"
      | "trash"
      | "referencesTo"
      | "changeArrows"
      | "removeStep"
      | "removeArrow"
      | "create"
    >();
  });

  typeTest("the guide and the review host hold nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<WorkflowGuide>>().toEqualTypeOf<never>();
    expectTypeOf<keyof WorkflowGuide>().toEqualTypeOf<"card" | "screen" | "run" | "subscribe">();
    expectTypeOf<UiOnlyMembers<WorkflowReviewHost>>().toEqualTypeOf<never>();
    expectTypeOf<keyof WorkflowReviewHost>().toEqualTypeOf<
      "changesIn" | "accept" | "reject" | "subscribe"
    >();
  });
});
