import { typeTest, verifies } from "@halonicjs/testing-spec";
import { expectTypeOf } from "vitest";
import type { TeamRunStep, TeamRunSteps, TeamRunStepsQuery, TeamStatus } from "./index.ts";

// Type tests: `tsc -p tsconfig.test.json` checks them. Each `@ts-expect-error`
// fails the typecheck if the line it marks ever starts to compile.

const tool: TeamRunStep = {
  kind: "tool",
  at: "2026-11-25T09:00:00.000Z",
  state: "done",
  label: "read-file",
  count: 4,
};

verifies("ports.team-run-steps", () => {
  typeTest("a tool step carries only its label and count, never arguments or output", () => {
    // @ts-expect-error a tool step has no arguments
    const withArguments: TeamRunStep = { ...tool, arguments: "{}" };
    // @ts-expect-error a tool step has no output
    const withOutput: TeamRunStep = { ...tool, output: "…" };
    expectTypeOf(withArguments).toEqualTypeOf<TeamRunStep>();
    expectTypeOf(withOutput).toEqualTypeOf<TeamRunStep>();
  });

  typeTest("a command's hidden part carries no text", () => {
    const command: TeamRunStep = {
      kind: "command",
      at: "2026-11-25T09:00:00.000Z",
      state: "running",
      command: [{ text: "curl -H 'Authorization: " }, { hidden: true }, { text: "'" }],
    };
    // @ts-expect-error a hidden part has no text
    const leaky: TeamRunStep = { ...command, command: [{ hidden: true, text: "abc" }] };
    expectTypeOf(leaky).toMatchTypeOf<TeamRunStep>();
  });

  typeTest("is an optional read on TeamStatus", () => {
    expectTypeOf<TeamStatus["runSteps"]>().toEqualTypeOf<
      ((query: TeamRunStepsQuery) => Promise<TeamRunSteps | undefined>) | undefined
    >();
    const withoutSteps: Omit<TeamStatus, "runSteps"> = {} as TeamStatus;
    expectTypeOf(withoutSteps).toMatchTypeOf<TeamStatus>();
  });
});
