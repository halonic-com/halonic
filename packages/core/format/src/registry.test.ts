import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import {
  fileKinds,
  isKindName,
  isReservedPath,
  kindNames,
  OWN_DATA_FOLDERS,
  RESERVED_FOLDER,
} from "./index.ts";

verifies("format.kind-registry", () => {
  it("lists the 14 kinds the old schema and loader read, the workspace tool, template, signal and routing, workspace-level first, then the integration sheet, the plugin manifest and the workspace template", () => {
    expect(kindNames()).toEqual([
      "workspace",
      "deployments",
      "models",
      "provider",
      "runtime",
      "knowledge",
      "collection",
      "connector",
      "skill",
      "tool",
      "template",
      "signal",
      "routing",
      "hub",
      "agent",
      "workflow",
      "workflowTest",
      "routine",
      "integration",
      "plugin",
      "workspaceTemplate",
    ]);
  });

  it("registers each kind under its own name, with a schema and a place unless it sits outside workspaces", () => {
    for (const name of kindNames()) {
      const kind = fileKinds[name];
      expect(kind.name).toBe(name);
      expect(kind.about).not.toBe("");
      expect(kind.places.length > 0).toBe(
        !["integration", "plugin", "workspaceTemplate"].includes(name),
      );
    }
  });

  it("places every kind in the one layout", () => {
    const places = kindNames().flatMap((name) =>
      fileKinds[name].places.map(
        (place) => `${name}: ${place.scope} ${place.folder}/${place.name}`,
      ),
    );
    expect(places).toEqual([
      "workspace: workspace /workspace.yaml",
      "deployments: workspace /deployments.yaml",
      "models: workspace /models.yaml",
      "provider: workspace providers/<id>.yaml",
      "runtime: workspace runtimes/<id>.yaml",
      "knowledge: workspace-and-hub library/knowledge/<id>.yaml",
      "collection: workspace library/collections/<id>.collection.yaml",
      "connector: workspace-and-hub library/connectors/<id>.connector.yaml",
      "skill: workspace-and-hub library/skills/<id>/SKILL.md",
      "tool: workspace library/tools/<id>.tool.yaml",
      "template: workspace library/templates/<id>.md",
      "signal: workspace library/signals/<id>.signal.yaml",
      "routing: workspace /routing.yaml",
      "hub: hub /hub.yaml",
      "agent: workspace-and-hub agents/<id>.agent.yaml",
      "workflow: workspace-and-hub workflows/<id>.workflow.yaml",
      "workflowTest: workspace-and-hub workflows/<id>.test.yaml",
      "routine: workspace-and-hub workflows/routines/<id>.routine.yaml",
    ]);
  });

  it("knows its kind names and nothing else", () => {
    expect(isKindName("workflowTest")).toBe(true);
    expect(isKindName("flow")).toBe(false);
    expect(isKindName("toString")).toBe(false);
  });
});

verifies("format.reserved-folder", () => {
  it("is called .halonic", () => {
    expect(RESERVED_FOLDER).toBe(".halonic");
  });

  it("lists Halonic's own-data folders, which stay reserved in a code folder's .halonic/", () => {
    expect(OWN_DATA_FOLDERS).toEqual(["review", "proposals", "briefs", "staging"]);
  });

  it.each([
    ".halonic",
    ".halonic/staging/abc/hub.yaml",
    "hubs/billing/.halonic",
    "hubs/billing/.halonic/source.json",
    "hubs/billing/.halonic/agents/clerk.agent.yaml",
  ])("reserves %s", (path) => {
    expect(isReservedPath(path)).toBe(true);
  });

  it.each([
    ".Halonic",
    ".HALONIC/staging/abc/hub.yaml",
    ".halonic./x",
    ".halonic. ./x",
    ".hal\u200Conic/x",
    "Hubs/billing/.halonic/source.json",
    "hubs/billing/.Halonic./source.json",
    "HUBS./billing/.HALONIC /source.json",
  ])("reserves %s, which opens the same folder on Windows or macOS", (path) => {
    expect(isReservedPath(path)).toBe(true);
  });

  it.each([
    "hubs/billing/agents/clerk.agent.yaml",
    "hubs/billing/library/.halonic/x.yaml",
    ".halonic-notes.md",
    "hubs/.halonic/hub.yaml",
    "docs/.halonic/x",
    "hubs/billing/library/.Halonic./x.yaml",
    "hubs//.halonic/x",
    ".halonic-notes./x",
  ])("leaves %s to the loader", (path) => {
    expect(isReservedPath(path)).toBe(false);
  });
});
