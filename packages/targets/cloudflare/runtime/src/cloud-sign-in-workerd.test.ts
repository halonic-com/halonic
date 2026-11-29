import { runSuitesInWorkerd } from "@halonicjs/target-cloudflare-testing";
import { verifies } from "@halonicjs/testing-spec";

// The wired ports inside workerd: its `Request` takes their options, and a sign-in gets a session.
await runSuitesInWorkerd([new URL("./test/cloud-sign-in.spec.ts", import.meta.url)], {
  wrap: (register) => verifies("runtime.cloud-sign-in-config", register),
});
