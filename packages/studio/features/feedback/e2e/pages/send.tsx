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

/** The shell's answer to `plugin:feedback|crop`: the size first, then a grey RGBA still. */
function cropBytes(): ArrayBuffer {
  const bytes = new Uint8Array(8 + crop.width * crop.height * 4).fill(160);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, crop.width, true);
  header.setUint32(4, crop.height, true);
  return bytes.buffer;
}

const ipc = {
  invoke: async (command: string): Promise<unknown> =>
    command === "plugin:feedback|crop" ? cropBytes() : null,
};

const asked = new URLSearchParams(location.search).get("connection");
const connections: readonly FeedbackConnection[] = ["online", "offline", "not-connected"];
const connection = connections.find((each) => each === asked) ?? "online";

const root = document.getElementById("root");
if (root === null) throw new Error("The send page needs its #root element (send.html).");
createRoot(root).render(
  <StrictMode>
    <SendFeedback
      ipc={ipc}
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
