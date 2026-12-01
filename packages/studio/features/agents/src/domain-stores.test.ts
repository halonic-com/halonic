import type { UiOnlyMembers } from "@halonicjs/testing-headless-app";
import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { AgentsHost } from "./api.ts";
import type { AgentReviewHost } from "./review-api.ts";

// The Agents feature's domain stores hold no UI-only state (HAL-21571). Each store's members are
// pinned, so a new one shows in this file's diff for review.
describe("the Agents feature's domain stores", () => {
  typeTest("AgentsHost holds the agents and their settings, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<AgentsHost>>().toEqualTypeOf<never>();
    expectTypeOf<keyof AgentsHost>().toEqualTypeOf<
      | "connectorKeys"
      | "hubs"
      | "list"
      | "listRange"
      | "read"
      | "settings"
      | "update"
      | "modelAliases"
      | "defaultModel"
      | "aliasSummary"
      | "toolOptions"
      | "addAgentStep"
      | "team"
      | "harnessReadiness"
      | "openHarnessSignIn"
      | "liveState"
      | "answer"
      | "missingModelKey"
      | "budgetReached"
      | "makeLive"
      | "mayStart"
      | "askTrust"
      | "watchTryItChanges"
      | "workspaceName"
      | "savedChats"
      | "placement"
      | "chooseThisComputer"
      | "chooseSandbox"
      | "filePath"
      | "trash"
      | "nameOf"
      | "referencesTo"
      | "routinesOf"
      | "subscribe"
      | "create"
    >();
  });

  typeTest("AgentReviewHost holds the changes to review, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<AgentReviewHost>>().toEqualTypeOf<never>();
    expectTypeOf<keyof AgentReviewHost>().toEqualTypeOf<
      "changesIn" | "accept" | "reject" | "subscribe"
    >();
  });
});
