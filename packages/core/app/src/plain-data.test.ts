import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { CommandBus, type CommandSpec } from "./command-bus.ts";
import { EventBus } from "./event-bus.ts";
import { plainDataProblem } from "./plain-data.ts";

class Point {
  readonly x: number;
  constructor(x: number) {
    this.x = x;
  }
}

verifies("app.boundary", () => {
  it("accepts what survives structuredClone and JSON unchanged", () => {
    const value = {
      text: "a",
      count: 1,
      done: false,
      none: null,
      left: undefined,
      list: [{ id: "a" }, [1, 2]],
      bare: Object.create(null) as object,
    };
    expect(plainDataProblem(value)).toBeUndefined();
    expect(structuredClone(value)).toEqual(value);
  });

  it("accepts the same object twice when it doesn't contain itself", () => {
    const shared = { id: "a" };
    expect(plainDataProblem({ first: shared, second: [shared] })).toBeUndefined();
  });

  it.each([
    [{ at: new Date(0) }, "$.at is a Date, not a plain object."],
    [{ seen: new Map() }, "$.seen is a Map, not a plain object."],
    [{ point: new Point(1) }, "$.point is a Point, not a plain object."],
    [{ error: new Error("x") }, "$.error is a Error, not a plain object."],
    [{ list: [1, () => 2] }, "$.list[1] is a function, which is not plain data."],
    [{ big: 1n }, "$.big is a bigint, which is not plain data."],
    [{ key: Symbol("k") }, "$.key is a symbol, which is not plain data."],
    [{ ratio: Number.NaN }, "$.ratio is NaN, which JSON can't carry."],
    [{ list: [1, undefined] }, "$.list[1] is undefined, which JSON turns into null."],
    // biome-ignore lint/suspicious/noSparseArray: the hole is the case under test
    [{ list: [, 1] }, "$.list[0] is undefined, which JSON turns into null."],
    [{ ratio: Number.POSITIVE_INFINITY }, "$.ratio is Infinity, which JSON can't carry."],
  ])("names where %o stops being plain data", (value, problem) => {
    expect(plainDataProblem(value)).toBe(problem);
  });

  it("refuses a value that contains itself", () => {
    const loop: { self?: unknown } = {};
    loop.self = loop;
    expect(plainDataProblem(loop)).toBe("$.self refers back to itself, which JSON can't carry.");
  });

  it("fails a test whose command answers with something that isn't plain data", async () => {
    // The package's test setup checks every result; without it this would resolve.
    const bus = new CommandBus<{ "seen.list": CommandSpec<void, Map<string, number>> }>();
    bus.register("seen.list", () => new Map());
    await expect(bus.execute("seen.list")).rejects.toThrow(
      'The result of the command "seen.list" is not plain data: $ is a Map, not a plain object.',
    );
  });

  it("fails a test whose event payload isn't plain data", () => {
    const bus = new EventBus<{ "files.saved": { at: Date } }>(() => {});
    expect(() => bus.emit("files.saved", { at: new Date(0) })).toThrow(
      'The payload of the event "files.saved" is not plain data: $.at is a Date, not a plain object.',
    );
  });
});
