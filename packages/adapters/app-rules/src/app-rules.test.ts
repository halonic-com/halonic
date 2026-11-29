import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { AppRulesError, callAppRule } from "./app-rules.ts";

verifies("app-rules.plain-answers", () => {
  it("answers a rule's value", () => {
    expect(callAppRule("check_workspace_name", { name: " Acme books " })).toEqual({
      ok: "Acme books",
    });
  });

  it("answers a refusal for an unknown rule and for args of the wrong shape", () => {
    for (const answer of [
      callAppRule("no_such_rule", {}),
      callAppRule("shown_path", { path: 7 }),
    ]) {
      expect(answer).toMatchObject({ refused: { kind: "bad_request" } });
    }
  });

  it("refuses a request longer than the input buffer without writing it", () => {
    const answer = callAppRule("shown_path", { path: "a".repeat(5 * 1024 * 1024) });
    expect(answer).toMatchObject({ refused: { kind: "bad_request" } });
    // The module still answers after it.
    expect(callAppRule("is_item_id", { text: "acme" })).toEqual({ ok: true });
  });

  it("refuses a record at its size limit", () => {
    const record = { location: "/w", padding: "a".repeat(1024 * 1024) };
    expect(callAppRule("record_location", { record })).toMatchObject({
      refused: { kind: "invalid_record" },
    });
  });

  it("throws when the module answers something that isn't an answer", () => {
    for (const text of ["not json", "[]", '{"ok":1,"refused":{}}', '{"refused":{"kind":"x"}}']) {
      expect(() => callAppRule("texts", {}, () => text)).toThrow(AppRulesError);
    }
  });
});
