import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { repeatedShapes, shapesReport, shapeTaskTitle, stepperShape } from "./shape.ts";

const format = "halonic.stepper-request/1";

function request(blocks: unknown[]): unknown {
  return { format, title: "Acme", reason: "Acme", blocks };
}

const setVariable = { kind: "step", ref: "github.set-variable@1", parameters: { value: "x" } };

verifies("paperclip.stepper-shapes", () => {
  describe("stepperShape", () => {
    test("names each block by kind and type, and a browser block by its host only", () => {
      const shape = stepperShape(
        request([
          { kind: "use", ref: "github.approve-deployment@1", parameters: { runId: 1 } },
          setVariable,
          {
            kind: "browser",
            url: "https://Dash.Cloudflare.com/acme/dns?zone=acme.example#top",
            instructions: ["Copy the zone id."],
            check: { ref: "cloudflare.zone-exists@1", parameters: { zone: "acme.example" } },
          },
          { kind: "browser", url: "https://www.npmjs.com/settings/acme", instructions: ["Look."] },
        ]),
      );
      expect(shape).toBe(
        "use github.approve-deployment@1 → step github.set-variable@1 → " +
          "browser dash.cloudflare.com (check cloudflare.zone-exists@1) → browser www.npmjs.com",
      );
    });

    test("holds no parameter value, path or query", () => {
      const shape = stepperShape(
        request([
          { kind: "step", ref: "github.set-variable@1", parameters: { value: "acme-secret-name" } },
          {
            kind: "browser",
            url: "https://github.com/acme/app/settings/variables/",
            instructions: ["x"],
          },
        ]),
      );
      expect(shape).toBe("step github.set-variable@1 → browser github.com");
      expect(shape).not.toMatch(/acme/);
    });

    test("a server-session block is named by its kind", () => {
      expect(stepperShape(request([{ kind: "server-session", task: "ACME-1" }]))).toBe(
        "server-session",
      );
    });

    test("anything that isn't a readable request has no shape", () => {
      expect(stepperShape(undefined)).toBeUndefined();
      expect(
        stepperShape({ format: "halonic.stepper-request/0", blocks: [setVariable] }),
      ).toBeUndefined();
      expect(stepperShape(request([]))).toBeUndefined();
      expect(stepperShape({ format, blocks: "none" })).toBeUndefined();
      expect(stepperShape(request([setVariable, "step"]))).toBeUndefined();
      expect(stepperShape(request([{ kind: "step", ref: "Not A Ref" }]))).toBeUndefined();
      expect(stepperShape(request([{ kind: "teleport" }]))).toBeUndefined();
      expect(
        stepperShape(request([{ kind: "browser", url: "http://github.com/" }])),
      ).toBeUndefined();
      expect(stepperShape(request([{ kind: "browser", url: "not an address" }]))).toBeUndefined();
      expect(
        stepperShape(request([{ kind: "browser", url: "https://github.com/", check: { ref: 1 } }])),
      ).toBeUndefined();
    });

    test.each([
      "https://acme`.example/",
      "https://acme%60.example/",
      "https://acme_x.example/",
      "https://acme'x.example/",
      "https://localhost/",
    ])("a browser host that isn't a plain DNS name (%s) has no shape", (url) => {
      expect(
        stepperShape(request([{ kind: "browser", url, instructions: ["x"] }])),
      ).toBeUndefined();
    });
  });

  describe("repeatedShapes", () => {
    const shaped = (task: string) => ({ task, request: request([setVariable]) });
    const other = (task: string) => ({
      task,
      request: request([{ kind: "use", ref: "github.approve-deployment@1" }]),
    });

    test("keeps shapes seen on 3 or more tasks, most often first", () => {
      const found = repeatedShapes([
        other("ACME-1"),
        other("ACME-2"),
        other("ACME-3"),
        shaped("ACME-4"),
        other("ACME-5"),
        shaped("ACME-6"),
        shaped("ACME-7"),
        shaped("ACME-8"),
      ]);
      expect(found).toEqual([
        { shape: "step github.set-variable@1", tasks: ["ACME-4", "ACME-6", "ACME-7", "ACME-8"] },
        {
          shape: "use github.approve-deployment@1",
          tasks: ["ACME-1", "ACME-2", "ACME-3", "ACME-5"],
        },
      ]);
    });

    test("a task counts once, and equal counts sort by shape", () => {
      const found = repeatedShapes([
        shaped("ACME-1"),
        shaped("ACME-1"),
        shaped("ACME-2"),
        other("ACME-3"),
        other("ACME-4"),
        other("ACME-5"),
        shaped("ACME-6"),
        { task: "ACME-7", request: "not a request" },
      ]);
      expect(found.map(({ shape }) => shape)).toEqual([
        "step github.set-variable@1",
        "use github.approve-deployment@1",
      ]);
      expect(repeatedShapes([shaped("ACME-1"), shaped("ACME-1"), shaped("ACME-2")])).toEqual([]);
    });
  });

  describe("shapesReport and shapeTaskTitle", () => {
    test("one line per shape with its count and tasks", () => {
      expect(
        shapesReport([{ shape: "server-session", tasks: ["ACME-1", "ACME-2", "ACME-3"] }]),
      ).toBe("3× server-session (ACME-1, ACME-2, ACME-3)");
    });

    test("says so when no shape repeats", () => {
      expect(shapesReport([])).toBe("No stepper shape was seen 3 or more times.");
    });

    test("the task title names the shape", () => {
      expect(shapeTaskTitle("server-session")).toBe(
        "[approvals] Library action for a repeated stepper: server-session",
      );
    });
  });
});
