import type { RemoteControl } from "@halonicjs/ports";
import type { UiOnlyMembers } from "@halonicjs/testing-headless-app";
import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { KeepAwakeHost, RemotePhones } from "./api.ts";

// The Remote feature's domain stores hold no UI-only state (HAL-21571). Each store's members are
// pinned, so a new one shows in this file's diff for review.
describe("the Remote feature's domain stores", () => {
  typeTest("RemoteControl holds the pairing and its settings, and nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<RemoteControl>>().toEqualTypeOf<never>();
    expectTypeOf<keyof RemoteControl>().toEqualTypeOf<
      "state" | "setRemote" | "startPairing" | "revoke" | "revokeAll" | "setAllowRiskyRemotely"
    >();
  });

  typeTest("the sleep lock and the phones hold nothing a page shows", () => {
    expectTypeOf<UiOnlyMembers<KeepAwakeHost>>().toEqualTypeOf<never>();
    expectTypeOf<keyof KeepAwakeHost>().toEqualTypeOf<"set">();
    expectTypeOf<UiOnlyMembers<RemotePhones>>().toEqualTypeOf<never>();
    expectTypeOf<keyof RemotePhones>().toEqualTypeOf<"start" | "page" | "subscribe" | "dispose">();
  });
});
