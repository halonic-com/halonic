import { describe, expect, it } from "vitest";
import { setup } from "./workspace-workflows.test-helper.ts";

const reply = { hubId: "acme", id: "reply" } as const;

/** Acme's `reply` with two steps, and a test file with a case that passes and one that fails. */
function withTests() {
  const made = setup();
  made.store["hubs/acme/workflows/reply.workflow.yaml"] =
    "id: reply\nname: Reply\ninitial: first\nstates:\n  first:\n    type: final\n  other:\n    type: final\n";
  made.store["hubs/acme/workflows/reply.test.yaml"] =
    "version: 1\nworkflow: reply\ncases:\n  - name: ends\n    expect: { final: first }\n  - name: wrong\n    expect: { final: other }\n";
  return made;
}

describe("WorkspaceWorkflows.runTests", () => {
  it("runs the cases, and tests() then gives their results", async () => {
    const { host } = withTests();
    const heard: [number, boolean][] = [];

    const ran = await host.runTests(reply, (index, passed) => heard.push([index, passed]));
    const tests = await host.tests(reply);

    expect(heard).toEqual([
      [0, true],
      [1, false],
    ]);
    expect(tests).toEqual(ran);
    expect(tests.cases.map((one) => one.result)).toEqual([
      { passed: true, failure: undefined, expectedPath: undefined, actualPath: undefined },
      {
        passed: false,
        failure: 'Expected to end in "other", ended in "first".',
        expectedPath: undefined,
        actualPath: undefined,
      },
    ]);
    expect(tests.ranAt).toEqual(expect.any(String));
  });

  it("gives no results before the tests ran", async () => {
    const tests = await withTests().host.tests(reply);

    expect(tests.cases.map((one) => one.result)).toEqual([undefined, undefined]);
    expect(tests.ranAt).toBeUndefined();
  });

  it("rejects a workflow that isn't there", async () => {
    await expect(
      setup().host.runTests({ hubId: "acme", id: "gone" }, () => undefined),
    ).rejects.toThrow("This workflow isn't in this workspace any more.");
  });
});
