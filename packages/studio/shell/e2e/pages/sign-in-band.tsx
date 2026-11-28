import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { defineFeature } from "../../src/feature.ts";
import { createShell } from "../../src/shell.ts";
import { MapTarget } from "../../src/test-support/map-target.ts";
import { StudioWindow } from "../../src/window/studio-window.tsx";
import { StudioWorkspace } from "../../src/window/studio-workspace.ts";

/**
 * The real Studio window with one sign-in needed, so its band lies under the window tabs and the
 * fill just under the active tab can be measured (HAL-21279). jsdom draws nothing, so a real
 * browser reads the colours.
 */
const signInFeature = defineFeature({
  id: "acme-sign-in",
  title: "Acme sign-in",
  register(studio) {
    studio.signIns.add({
      id: "acme.paperclip",
      provider: "Paperclip",
      purpose: "your agents",
      blockingFor: [],
      watch: (_context, listener) => {
        listener({ kind: "read", needs: [{ id: "acme-team", name: "Paperclip · Acme team" }] });
        return () => undefined;
      },
      start: async () => ({
        phrase: undefined,
        approvalUrl: undefined,
        finished: new Promise(() => undefined),
      }),
    });
  },
});

const shell = createShell({ features: [signInFeature] });
const services = new MapTarget();
shell.services.instantiate(services);
const workspace = new StudioWorkspace({ toasts: shell.toasts, services, name: "Acme" });

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page needs its #root element (sign-in-band.html).");
}
createRoot(root).render(
  <StrictMode>
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
    />
  </StrictMode>,
);
