// @vitest-environment jsdom

import { pendingSignInLifetimeMs, type SetupRecord } from "@halonicjs/google-setup";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { account, record } from "../accounts.test-helper.ts";
import {
  address,
  button,
  driveClock,
  open,
  press,
  ready,
  upToSignIn,
} from "../sign-in-view.test-helper.tsx";
import { unmountAll } from "../test-support/render.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  driveClock((ms) => vi.advanceTimersByTimeAsync(ms));
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

const at = "2026-11-12T02:10:00.000Z";

/** A personal app in *Testing*, at its sign-in: six steps, so the client is 4 and its credentials 5. */
function inTesting(extra: Partial<SetupRecord> = {}) {
  return account(
    record(
      upToSignIn.filter((id) => id !== "scopes"),
      {
        ...ready,
        inProductionTickedAt: null,
        personalApp: { publishing: "testing", testUserTickedAt: at, sharedApp: false },
        ...extra,
      },
    ),
  );
}

function row(container: HTMLElement, code: string): HTMLLIElement {
  const found = [...container.querySelectorAll("details li")].find((li) =>
    li.textContent?.includes(code),
  );
  if (found === undefined) throw new Error(`No row "${code}"`);
  return found as HTMLLIElement;
}

function buttons(element: HTMLElement): string[] {
  return [...element.querySelectorAll("button")].map((b) => b.textContent ?? "");
}

async function typeSecret(container: HTMLElement, text: string): Promise<void> {
  const field = container.querySelector<HTMLInputElement>('input[type="password"]');
  if (field === null) throw new Error("No secret field");
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Replaces a saved secret before the first sign-in, and returns what the field said on the way. */
async function replaceBeforeSignIn(setup: Parameters<typeof open>[0]) {
  const { container } = await open(setup, { replaceSecret: async () => ({ kind: "replaced" }) });
  await press(button(container, "Replace secret"));
  const hint = container.textContent ?? "";
  await typeSecret(container, "fake-new-secret");
  await press(button(container, "Save new secret"));
  return { container, hint };
}

const secretSaved = { clientSecret: { clientRef: "gclient_1", savedAt: at } };

verifies("google-setup.personal-testing-step", () => {
  it("names steps 5 and 4 in the error list, the numbers the progress shows", async () => {
    const { container } = await open(inTesting(), { startSignIn: async () => address });
    expect(container.textContent).toContain("Step 6 of 6");
    await press(button(container, "Sign in with Google"));
    const invalidClient = row(container, "Error 401: invalid_client");
    expect(invalidClient.textContent).toContain("into step 5, then sign in again.");
    expect(buttons(invalidClient)).toEqual(["Open step 5"]);
    const mismatch = row(container, "Error 400: redirect_uri_mismatch");
    expect(mismatch.textContent).toContain("Desktop app (step 4)");
    expect(buttons(mismatch)).toEqual(["Open step 4"]);
    await press(button(container, "Open step 5"));
    expect(container.textContent).toContain("Client secret");
  });

  it("names step 5 when the sign-in didn't come back", async () => {
    const { container } = await open(inTesting(), { startSignIn: async () => address });
    await press(button(container, "Sign in with Google"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(pendingSignInLifetimeMs);
    });
    expect(container.textContent).toContain("check the client ID in step 5. Then sign in again.");
    expect(() => button(container, "Open step 6")).toThrow();
    await press(button(container, "Open step 5"));
    expect(document.activeElement?.textContent).toContain("Client ID and secret");
  });

  it("opens step 5 when Google refused the client secret", async () => {
    const { container } = await open(
      inTesting({
        clientSecret: { clientRef: "gclient_1", savedAt: at },
        lastSignInEnded: { kind: "secretRefused", at },
      }),
    );
    expect(() => button(container, "Open step 6")).toThrow();
    await press(button(container, "Open step 5"));
    expect(container.textContent).toContain("Save new secret");
  });

  it("sends a refused client to step 5 after Check again", async () => {
    const { container } = await open(
      inTesting({
        lastSignInAt: at,
        services: {
          ledger: {
            result: {
              kind: "apiOff",
              api: "ledger.googleapis.com",
              apiName: "Ledger API",
              project: "halonic-x1",
              enableUrl: "https://console.example.com/enable",
            },
            checkedAt: at,
          },
        },
      }),
      { checkAgain: async () => ({ kind: "client-refused" }) },
    );
    await press(button(container, "Check again"));
    expect(container.textContent).toContain("Check them in step 5, then sign in again.");
  });
});

verifies("google-setup.secret-replace", () => {
  it("says step 6 checks a secret replaced before the first sign-in", async () => {
    const setup = account(
      record(["project", "apis", "consent", "client"], {
        ...ready,
        ...secretSaved,
        inProductionTickedAt: null,
        personalApp: { publishing: "testing", testUserTickedAt: at, sharedApp: false },
      }),
    );
    const { container, hint } = await replaceBeforeSignIn(setup);
    expect(container.textContent).toContain("Step 5 of 6");
    expect(hint).toContain(
      "Not signed in yet, so the new secret replaces the old one now. Step 6 checks it.",
    );
    expect(container.textContent).toContain("Saved the new secret. Step 6 checks it.");
    expect(container.textContent).not.toContain("Step 7");
  });

  it("still says step 7 with seven steps", async () => {
    const setup = account(
      record(["project", "apis", "consent", "scopes", "client"], { ...ready, ...secretSaved }),
    );
    const { container, hint } = await replaceBeforeSignIn(setup);
    expect(container.textContent).toContain("Step 6 of 7");
    expect(hint).toContain("Step 7 checks it.");
    expect(container.textContent).toContain("Saved the new secret. Step 7 checks it.");
  });
});
