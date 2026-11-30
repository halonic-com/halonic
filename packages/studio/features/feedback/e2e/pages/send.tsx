import type { FeedbackCapture } from "@halonicjs/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SendFeedback } from "../../src/send/send-feedback.tsx";
import type { FeedbackConnection } from "../../src/send/send-notice.tsx";

/**
 * The real Send feedback dialog over a shell whose crop is a wide 1600 × 900 still, so the
 * end-to-end test can check the crop box in a short window. `?connection=offline` or
 * `?connection=not-connected` shows the dialog's notice; it is online by default.
 */
const crop = { width: 1600, height: 900 };

/** The capture, whose crop is a grey RGBA still of that size. */
const capture: FeedbackCapture = {
  start: async () => crop,
  still: async () => greyCrop(),
  select: async () => undefined,
  crop: async () => greyCrop(),
  end: async () => undefined,
  requestScreenAccess: async () => "granted",
  openScreenSettings: async () => undefined,
  sendWithoutScreenshot: async () => undefined,
  onWithoutScreenshot: () => () => undefined,
};

function greyCrop() {
  return { ...crop, rgba: new Uint8ClampedArray(crop.width * crop.height * 4).fill(160) };
}

const asked = new URLSearchParams(location.search).get("connection");
const connections: readonly FeedbackConnection[] = ["online", "offline", "not-connected"];
const connection = connections.find((each) => each === asked) ?? "online";

const root = document.getElementById("root");
if (root === null) throw new Error("The send page needs its #root element (send.html).");
createRoot(root).render(
  <StrictMode>
    <SendFeedback
      capture={capture}
      send={async () => ({ kind: "taken" })}
      details={{
        project: "Acme apps",
        assignee: "Robin",
        studioVersion: "0.2.0",
        mac: false,
        now: () => new Date("2026-11-25T17:04:05Z"),
      }}
      pressed={{ app: "Halonic Studio", window: "Runs" }}
      connection={connection}
      onClose={() => undefined}
    />
  </StrictMode>,
);
