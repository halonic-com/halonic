import { typeTest } from "@halonicjs/testing-spec";
import { describe, expectTypeOf } from "vitest";
import type { UiOnlyMembers } from "./ui-state.ts";

/** A made-up store with one member of each UI-only kind and plain domain members. */
interface AcmeStore {
  readonly shownItem: string;
  takeOpenFocus(): void;
  readonly scrollTop: number;
  readonly menuOpen: boolean;
  readonly expanded: boolean;
  readonly isCollapsed: boolean;
  setAside(note: string): void;
  takeOpenRequest(): void;
  requestOpen(key: string): void;
  requestNewRequest(): void;
  readonly items: readonly string[];
  refresh(): Promise<void>;
  answerOf(key: string): string;
}

describe("UiOnlyMembers", () => {
  typeTest("names each member that holds UI-only state, and no domain member", () => {
    expectTypeOf<UiOnlyMembers<AcmeStore>>().toEqualTypeOf<
      | "shownItem"
      | "takeOpenFocus"
      | "scrollTop"
      | "menuOpen"
      | "expanded"
      | "isCollapsed"
      | "setAside"
      | "takeOpenRequest"
      | "requestOpen"
      | "requestNewRequest"
    >();
  });

  typeTest("is never for a store with only domain members", () => {
    expectTypeOf<UiOnlyMembers<Pick<AcmeStore, "items" | "refresh">>>().toEqualTypeOf<never>();
  });
});
