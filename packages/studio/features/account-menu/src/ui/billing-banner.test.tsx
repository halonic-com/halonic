// @vitest-environment jsdom
import { preferenceStoreKey } from "@halonicjs/app";
import { PresentationProvider } from "@halonicjs/studio-kit";
import { PagePreferences } from "@halonicjs/studio-services";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AccountMenuFacts,
  type AccountMenuHost,
  AccountMenuHostService,
  type BillingState,
} from "../api.ts";
import { BillingBanner } from "./billing-banner.tsx";
import { billingBannerWords } from "./billing-banner-words.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  localStorage.clear();
});

const ninthOfDecember = "2026-12-09T00:00:00.000Z";
const sixteenthOfDecember = "2026-12-16T00:00:00.000Z";

function facts(billing: BillingState | null, plan: string | null = "Pro"): AccountMenuFacts {
  return {
    name: "Sofia Marin",
    productName: "Acme Agents",
    plan,
    usedPercent: 40,
    warnings: [],
    billing,
    accountUrl: "https://account.example.com/acme",
    planUrl: "https://account.example.com/acme#plan",
    plansUrl: "https://account.example.com/acme/plans?from=app",
    billingUrl: "https://account.example.com/acme#billing",
    exportUrl: "https://account.example.com/acme/export",
  };
}

function fakeHost(answer: Promise<AccountMenuFacts | null>) {
  let signedOutOf: string | null = null;
  const listeners = new Set<() => void>();
  return {
    load: vi.fn(() => answer),
    signOut: async () => {
      signedOutOf = "Acme Agents";
      for (const listener of listeners) listener();
    },
    signedOutOf: () => signedOutOf,
    onSignedOut: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open: vi.fn<(address: string) => void>(),
    signInAddress: "/api/sign-in",
  } satisfies AccountMenuHost;
}

function hostWith(billing: BillingState | null, plan?: string | null) {
  return fakeHost(Promise.resolve(facts(billing, plan)));
}

async function renderBanner(host: AccountMenuHost | undefined): Promise<HTMLElement> {
  // jsdom's storage, as the app's page gives it.
  const preferences = new PagePreferences(localStorage, window);
  const find = (key: unknown) => {
    if (key === preferenceStoreKey) return preferences;
    return key === AccountMenuHostService ? host : undefined;
  };
  const context = { services: { find } } as unknown as WorkspaceContext;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <PresentationProvider presentation="desktop">
        <main>
          <h1>Runs</h1>
        </main>
        <BillingBanner context={context} />
      </PresentationProvider>,
    );
  });
  return container;
}

/** The banner's title and line, one string each. */
function bannerLines(container: HTMLElement): string[] {
  return [...container.querySelectorAll("section p")].map((line) => line.textContent ?? "");
}

function button(container: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find(
    (one) => one.textContent === name || one.getAttribute("aria-label") === name,
  );
}

verifies("account-menu.billing-banner", () => {
  describe("the billing banner", () => {
    it("says a payment failed, opens the billing section with Update card, and has no close", async () => {
      const host = hostWith({ state: "payment_failed", until: ninthOfDecember });
      const container = await renderBanner(host);
      expect(bannerLines(container)).toEqual([
        "Your payment for Pro didn't go through",
        "Update your card by 9 Dec 2026 to keep your full plan. Until then you have less usage.",
      ]);
      expect(button(container, billingBannerWords.close)).toBeUndefined();
      await act(async () => button(container, billingBannerWords.updateCard)?.click());
      expect(host.open).toHaveBeenCalledWith("https://account.example.com/acme#billing");
    });

    it("is amber for a failed payment and names the plan generically without one", async () => {
      const container = await renderBanner(
        hostWith({ state: "payment_failed", until: ninthOfDecember }, null),
      );
      expect(bannerLines(container)[0]).toBe("Your payment for your plan didn't go through");
      expect(container.querySelector(".bg-attention-soft")).not.toBeNull();
    });

    it("is a region named by its title, and not a live one", async () => {
      const container = await renderBanner(
        hostWith({ state: "payment_failed", until: ninthOfDecember }),
      );
      const region = container.querySelector("section[aria-labelledby]");
      const name = document.getElementById(region?.getAttribute("aria-labelledby") ?? "");
      expect(name?.textContent).toBe("Your payment for Pro didn't go through");
      expect(container.querySelector("[aria-live]")).toBeNull();
    });

    it("says the trial ends, opens the plan with Manage plan, and is quiet", async () => {
      const host = hostWith({ state: "trial_ends", until: ninthOfDecember });
      const container = await renderBanner(host);
      expect(bannerLines(container)).toEqual(["Your trial ends on 9 Dec 2026"]);
      expect(container.querySelector(".bg-attention-soft")).toBeNull();
      await act(async () => button(container, billingBannerWords.managePlan)?.click());
      expect(host.open).toHaveBeenCalledWith("https://account.example.com/acme#plan");
    });

    it("closes the trial's banner for that trial end; a new until brings it back", async () => {
      const trial = { state: "trial_ends", until: ninthOfDecember } as const;
      const container = await renderBanner(hostWith(trial));
      await act(async () => button(container, billingBannerWords.close)?.click());
      expect(bannerLines(container)).toEqual([]);
      expect(document.activeElement?.textContent).toBe("Runs");

      const again = await renderBanner(hostWith(trial));
      expect(bannerLines(again)).toEqual([]);
      const extended = await renderBanner(hostWith({ ...trial, until: sixteenthOfDecember }));
      expect(bannerLines(extended)).toEqual(["Your trial ends on 16 Dec 2026"]);
    });

    it("offers Choose a plan and Export my data without a plan, and no close", async () => {
      const host = hostWith({ state: "no_plan", until: ninthOfDecember }, null);
      const container = await renderBanner(host);
      expect(bannerLines(container)).toEqual([
        "You don't have a plan right now",
        "Choose a plan to start runs. Your runs and files stay until 9 Dec 2026.",
      ]);
      expect(button(container, billingBannerWords.close)).toBeUndefined();
      await act(async () => button(container, billingBannerWords.choosePlan)?.click());
      await act(async () => button(container, billingBannerWords.exportData)?.click());
      expect(host.open.mock.calls).toEqual([
        ["https://account.example.com/acme/plans?from=app"],
        ["https://account.example.com/acme/export"],
      ]);
    });

    it("shows nothing without a state, or with an until that isn't a time", async () => {
      for (const billing of [null, { state: "payment_failed", until: "soon" } as const]) {
        expect(bannerLines(await renderBanner(hostWith(billing)))).toEqual([]);
      }
    });

    it("shows nothing without a host, without a menu, when it can't load, or once signed out", async () => {
      const report = vi.spyOn(console, "error").mockImplementation(() => {});
      const failure = new Error("503");
      // Each host is made just before it's drawn, so the rejection is never left unhandled.
      const hosts = [
        () => undefined,
        () => fakeHost(Promise.resolve(null)),
        () => fakeHost(Promise.reject(failure)),
      ];
      for (const host of hosts) {
        expect(bannerLines(await renderBanner(host()))).toEqual([]);
      }
      expect(report).toHaveBeenCalledWith(
        "Couldn't read the billing state for the banner.",
        failure,
      );
      report.mockRestore();

      const host = hostWith({ state: "payment_failed", until: ninthOfDecember });
      const container = await renderBanner(host);
      await act(async () => host.signOut());
      expect(bannerLines(container)).toEqual([]);
    });

    it("still closes the trial's banner for this page when the device can't remember it", async () => {
      const report = vi.spyOn(console, "error").mockImplementation(() => {});
      const full = new Error("QuotaExceededError");
      const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw full;
      });
      const container = await renderBanner(
        hostWith({ state: "trial_ends", until: ninthOfDecember }),
      );
      await act(async () => button(container, billingBannerWords.close)?.click());
      expect(bannerLines(container)).toEqual([]);
      expect(report).toHaveBeenCalledWith("Couldn't remember the closed trial banner.", full);
      setItem.mockRestore();
      report.mockRestore();
    });
  });
});
