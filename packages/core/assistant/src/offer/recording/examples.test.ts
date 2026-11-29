/*
 * The recorder has no tests of its own for these two; these pin what
 * `tooling/record/src/scrub/fakes.ts` at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe does.
 */
import { describe, expect, it } from "vitest";
import { isExampleEmail, isExamplePhone } from "./examples.ts";
import { FAKE } from "./test-fakes.test-helper.ts";

describe("isExampleEmail", () => {
  it.each(["person1@example.com", "one@mail.example.org", "one@EXAMPLE.NET", "one@example"])(
    "keeps %s",
    (address) => {
      expect(isExampleEmail(address)).toBe(true);
    },
  );

  it.each([FAKE.email, "one@example.com.mail.test", "one@notexample.com"])(
    "doesn't keep %s",
    (address) => {
      expect(isExampleEmail(address)).toBe(false);
    },
  );
});

describe("isExamplePhone", () => {
  it("keeps the drama range, however it is written", () => {
    expect(isExamplePhone("+447700900123")).toBe(true);
    expect(isExamplePhone("+44 7700 900123")).toBe(true);
  });

  it("doesn't keep other numbers", () => {
    expect(isExamplePhone("+1 555 010 0199")).toBe(false);
    expect(isExamplePhone("+447700901123")).toBe(false);
  });
});
