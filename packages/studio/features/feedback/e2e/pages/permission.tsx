import type { FeedbackCapture } from "@halonicjs/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CapturePermission } from "../../src/unavailable/capture-permission.tsx";

/**
 * The real Screen Recording explainer, so the end-to-end test can check that it fits its window
 * (HAL-22349). `?asked=1` shows the state after Continue, with the restart line and "Open System
 * Settings"; `?shortcut=` sets the shortcut the text names, ⌘⌥F by default.
 */
const capture: FeedbackCapture = {
  start: async () => ({ width: 0, height: 0 }),
  still: async () => ({ width: 0, height: 0, rgba: new Uint8ClampedArray() }),
  select: async () => undefined,
  crop: async () => ({ width: 0, height: 0, rgba: new Uint8ClampedArray() }),
  end: async () => undefined,
  requestScreenAccess: async () => "not_granted",
  openScreenSettings: async () => undefined,
  sendWithoutScreenshot: async () => undefined,
  onWithoutScreenshot: () => () => undefined,
};

const search = new URLSearchParams(location.search);
const asked = search.get("asked") === "1";
const shortcut = search.get("shortcut") ?? "⌘⌥F";

const root = document.getElementById("root");
if (root === null) throw new Error("The permission page needs its #root element.");
createRoot(root).render(
  <StrictMode>
    <CapturePermission capture={capture} asked={asked} shortcut={shortcut} />
  </StrictMode>,
);
