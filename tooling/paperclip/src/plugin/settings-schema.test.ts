import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { manifest as seats } from "../seats/plugin/manifest.ts";
import { manifest as agentTools } from "./manifest.ts";
import released from "./settings-schema.released.json" with { type: "json" };
import { schemaBreaks, settingsShape } from "./settings-schema.ts";

/** Settings that survive an upgrade (HAL-18132 item 9). */

const schema = {
  type: "object",
  properties: {
    repos: { type: "array", items: { type: "string" }, default: [] },
    dryRun: { type: "boolean", default: true },
    chiefLine: {
      type: "object",
      properties: { enabled: { type: "boolean" }, webhookHosts: { type: "array" } },
    },
    seats: {
      type: "array",
      items: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
  },
};

function withProperties(properties: Record<string, unknown>) {
  return { ...schema, properties: { ...schema.properties, ...properties } };
}

const before = settingsShape(schema);
const fix =
  "rename it back, or add a migration that copies the old value across and run `pnpm --filter @halonicjs/tooling-paperclip released-settings-schema`";

verifies("paperclip.settings-schema-compatible", () => {
  test("the Agent tools plugin's settings keep every released key", () => {
    const breaks = schemaBreaks(
      released.agentTools,
      settingsShape(agentTools.instanceConfigSchema),
    );
    expect(breaks, fix).toEqual([]);
  });

  test("the seats plugin's settings keep every released key", () => {
    const breaks = schemaBreaks(released.seats, settingsShape(seats.instanceConfigSchema));
    expect(breaks, fix).toEqual([]);
  });

  test("the released copy holds the chief line's settings", () => {
    expect(Object.keys(released.agentTools)).toEqual(
      expect.arrayContaining(["chiefLine.enabled", "chiefLine.webhookHosts"]),
    );
  });

  test("(n) dropping a released key fails", () => {
    const { dryRun: _dropped, ...rest } = schema.properties;
    expect(schemaBreaks(before, settingsShape({ ...schema, properties: rest }))).toEqual([
      "`dryRun` is gone or renamed",
    ]);
  });

  test("(n) adding an optional key passes", () => {
    const after = withProperties({ mergerLogin: { type: "string" } });
    expect(schemaBreaks(before, settingsShape(after))).toEqual([]);
  });

  test("a renamed nested key fails", () => {
    const chiefLine = { type: "object", properties: { on: { type: "boolean" } } };
    const breaks = schemaBreaks(before, settingsShape(withProperties({ chiefLine })));
    expect(breaks).toContain("`chiefLine.enabled` is gone or renamed");
  });

  test("a key of another type fails", () => {
    const after = withProperties({ dryRun: { type: "string", default: "yes" } });
    expect(schemaBreaks(before, settingsShape(after))).toEqual([
      "`dryRun` changed type from boolean to string",
    ]);
  });

  test("a new required key fails without a default and passes with one", () => {
    const item = (extra: object) => ({
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, role: { type: "string", ...extra } },
        required: ["id", "role"],
      },
    });
    expect(schemaBreaks(before, settingsShape(withProperties({ seats: item({}) })))).toEqual([
      "`seats[].role` is a new required setting with no default",
    ]);
    const withDefault = withProperties({ seats: item({ default: "worker" }) });
    expect(schemaBreaks(before, settingsShape(withDefault))).toEqual([]);
  });

  test("a required key inside a new optional object passes", () => {
    const after = withProperties({
      chiefSecret: {
        type: "object",
        properties: { path: { type: "string" } },
        required: ["path"],
      },
    });
    expect(schemaBreaks(before, settingsShape(after))).toEqual([]);
  });
});
