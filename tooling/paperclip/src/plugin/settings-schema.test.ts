import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { manifest as seats } from "../seats/plugin/manifest.ts";
import { manifest as agentTools } from "./manifest.ts";
import released from "./settings-schema.released.json" with { type: "json" };
import { schemaBreaks, settingsShape, unrecordedSettings } from "./settings-schema.ts";

/** Settings that survive an upgrade (HAL-18132 item 9). */

const schema = {
  type: "object",
  properties: {
    repos: { type: "array", items: { type: "string" }, default: [] },
    dryRun: { type: "boolean", default: true },
    mode: { type: "string", enum: ["off", "shadow", "act"], default: "off" },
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
const command = "pnpm --filter @halonicjs/tooling-paperclip released-settings-schema";
const fix = `rename it back, or add a migration that copies the old value across and run \`${command}\``;
const record = `record the new or changed settings in the released copy: run \`${command}\``;

const plugins = [
  { name: "Agent tools", released: released.agentTools, schema: agentTools.instanceConfigSchema },
  { name: "seats", released: released.seats, schema: seats.instanceConfigSchema },
];

verifies("paperclip.settings-schema-compatible", () => {
  for (const plugin of plugins) {
    test(`the ${plugin.name} plugin's settings keep every released key`, () => {
      expect(schemaBreaks(plugin.released, settingsShape(plugin.schema)), fix).toEqual([]);
    });

    test(`the released copy holds every setting of the ${plugin.name} plugin`, () => {
      expect(unrecordedSettings(plugin.released, settingsShape(plugin.schema)), record).toEqual([]);
    });
  }

  test("a setting the released copy lacks is named", () => {
    const after = withProperties({ mergerLogin: { type: "string" } });
    expect(unrecordedSettings(before, settingsShape(after))).toEqual(["mergerLogin"]);
  });

  test("a key whose shape widens while the copy is unchanged is named", () => {
    const addedValue = withProperties({
      mode: { type: "string", enum: ["off", "shadow", "act", "dry"], default: "off" },
    });
    expect(unrecordedSettings(before, settingsShape(addedValue))).toEqual(["mode"]);
    const optionalId = withProperties({
      seats: { type: "array", items: { type: "object", properties: { id: { type: "string" } } } },
    });
    expect(unrecordedSettings(before, settingsShape(optionalId))).toEqual(["seats[].id"]);
    const withDefault = withProperties({
      chiefLine: { ...schema.properties.chiefLine, default: {} },
    });
    expect(unrecordedSettings(before, settingsShape(withDefault))).toEqual(["chiefLine"]);
  });

  test("a key whose item type alone changes is named while the copy is unchanged", () => {
    // Pins the item-type part of the shape compare (Julian's #7535 review).
    const otherItems = withProperties({
      repos: { type: "array", items: { type: "integer" }, default: [] },
    });
    expect(unrecordedSettings(before, settingsShape(otherItems))).toEqual(["repos"]);
    const noItems = withProperties({ repos: { type: "array", default: [] } });
    expect(unrecordedSettings(before, settingsShape(noItems))).toEqual(["repos"]);
  });

  test("an array that loses its item type passes and one that gains it fails", () => {
    const webhookHosts = (items?: object) => ({ type: "array", ...(items ? { items } : {}) });
    const chiefLine = (items?: object) => ({
      type: "object",
      properties: { enabled: { type: "boolean" }, webhookHosts: webhookHosts(items) },
    });
    const typed = settingsShape(withProperties({ chiefLine: chiefLine({ type: "string" }) }));
    expect(schemaBreaks(before, typed)).toEqual([
      "`chiefLine.webhookHosts` changed its item type from any to string",
    ]);
    expect(schemaBreaks(typed, before)).toEqual([]);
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

  test("a required key that loses its default fails", () => {
    const item = (extra: object) => ({
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string", ...extra } },
        required: ["id"],
      },
    });
    const withDefault = settingsShape(withProperties({ seats: item({ default: "acme" }) }));
    expect(schemaBreaks(withDefault, settingsShape(withProperties({ seats: item({}) })))).toEqual([
      "`seats[].id` is required and lost its default",
    ]);
  });

  test("a dropped enum value fails and an added one passes", () => {
    const mode = (values: string[]) => withProperties({ mode: { type: "string", enum: values } });
    expect(schemaBreaks(before, settingsShape(mode(["off", "act"])))).toEqual([
      "`mode` no longer allows shadow",
    ]);
    expect(schemaBreaks(before, settingsShape(mode(["off", "shadow", "act", "dry"])))).toEqual([]);
  });

  test("a new enum on a released key fails", () => {
    const after = withProperties({ dryRun: { type: "boolean", enum: [true], default: true } });
    expect(schemaBreaks(before, settingsShape(after))).toEqual(["`dryRun` now allows only true"]);
  });

  test("an array whose items change type fails", () => {
    const repos = { type: "array", items: { type: "object" }, default: [] };
    expect(schemaBreaks(before, settingsShape(withProperties({ repos })))).toEqual([
      "`repos` changed its item type from string to object",
    ]);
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
