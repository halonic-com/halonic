import type { UiOnlyMembers } from "@halonicjs/testing-headless-app";
import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { Inbox } from "./inbox.ts";
import type { InboxReader } from "./inbox-reader.ts";

// The Inbox's domain stores hold no UI-only state: that is `InboxViewState`'s (HAL-21571). Each
// store's members are pinned, so a new one shows in this file's diff for review.
describe("the Inbox's domain stores", () => {
  typeTest("Inbox holds its items and answers, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<Inbox>>().toEqualTypeOf<never>();
    expectTypeOf<keyof Inbox>().toEqualTypeOf<
      | "decisions"
      | "extraNotices"
      | "readMarks"
      | "state"
      | "signal"
      | "addSetupSource"
      | "addAnsweredView"
      | "answeredView"
      | "answeredSource"
      | "refresh"
      | "answerOf"
      | "proposalsElsewhere"
      | "waitContext"
      | "releaseSetup"
      | "setupSource"
      | "subscribe"
      | "dispose"
    >();
  });

  typeTest("InboxReader holds its rows and answers, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<InboxReader>>().toEqualTypeOf<never>();
    expectTypeOf<keyof InboxReader>().toEqualTypeOf<"page" | "subscribe" | "approve" | "reject">();
  });
});
