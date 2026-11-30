import {
  type AccountMenuFacts,
  type AccountMenuHost,
  AccountMenuHostService,
  type BillingState,
  loadBillingBanner,
} from "@halonicjs/studio-feature-account-menu/api";
import { PresentationProvider } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

/*
 * The billing banner under the top bar of a made-up served Studio (S4-16, board 10's round 5,
 * HAL-22118): `?state=payment_failed`, `trial_ends` or `no_plan`, as Cloud would pick it. No button
 * opens anything: the host only answers its facts.
 */

const states: Record<string, BillingState> = {
  payment_failed: { state: "payment_failed", until: "2026-12-09T00:00:00.000Z" },
  trial_ends: { state: "trial_ends", until: "2026-12-16T00:00:00.000Z" },
  no_plan: { state: "no_plan", until: "2027-01-29T00:00:00.000Z" },
};

const billing = states[new URLSearchParams(window.location.search).get("state") ?? ""] ?? null;

const facts: AccountMenuFacts = {
  name: "Sofia Marin",
  productName: "Acme Agents",
  plan: billing?.state === "no_plan" ? null : "Pro",
  usedPercent: 40,
  warnings: [],
  billing,
  accountUrl: "https://account.example.com/acme",
  planUrl: "https://account.example.com/acme#plan",
  plansUrl: "https://account.example.com/acme/plans?from=app",
  billingUrl: "https://account.example.com/acme#billing",
  exportUrl: "https://account.example.com/acme/export",
};

const host: AccountMenuHost = {
  load: async () => facts,
  signOut: async () => undefined,
  signedOutOf: () => null,
  onSignedOut: () => () => undefined,
  open: () => undefined,
  signInAddress: "/api/sign-in",
};

// Only the host: without a preference store the trial's banner still closes, for this page.
const context = {
  services: { find: (key: unknown) => (key === AccountMenuHostService ? host : undefined) },
} as unknown as WorkspaceContext;

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The billing banner page needs its #root element (billing-banner.html).");
}
void loadBillingBanner().then(({ BillingBanner }) => {
  createRoot(root).render(
    <StrictMode>
      <PresentationProvider presentation="desktop">
        {/* The screenshot's frame: the window's width, the top bar's strip and a page under it. */}
        <div id="shot" className="w-full bg-canvas text-fg">
          <BillingBanner context={context} />
          <main className="px-4 py-6">
            <h1 className="text-title">Runs</h1>
          </main>
        </div>
      </PresentationProvider>
    </StrictMode>,
  );
});
