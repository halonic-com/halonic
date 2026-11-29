import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { type AppRulesExports, appRulesCaller } from "./app-rules-wasm.ts";

/** A stand-in instance whose `rules_call` traps until `trapping` is false. */
function fakeInstance(state: { trapping: boolean }): AppRulesExports {
  const memory = { buffer: new ArrayBuffer(64) };
  const answer = new TextEncoder().encode('{"ok":1}');
  return {
    memory,
    rules_input: () => 0,
    rules_input_bytes: () => 32,
    rules_call: () => {
      if (state.trapping) throw new Error("unreachable");
      new Uint8Array(memory.buffer, 32, answer.length).set(answer);
      return answer.length;
    },
    rules_output: () => 32,
  };
}

verifies("app-rules.plain-answers", () => {
  it("drops an instance that trapped and throws the trap on", () => {
    const state = { trapping: true };
    let made = 0;
    const call = appRulesCaller(() => {
      made += 1;
      return fakeInstance(state);
    });
    expect(() => call("{}")).toThrow("unreachable");
    state.trapping = false;
    expect(call("{}")).toBe('{"ok":1}');
    expect(call("{}")).toBe('{"ok":1}');
    expect(made).toBe(2);
  });
});
