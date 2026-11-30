import type { BillingState } from "./api.ts";
import type { BannerStorage } from "./usage-banner-memory.ts";

/** The prefix of each closed trial banner's key; the rest is the trial's `until`. */
const keyPrefix = "halonic.account-menu.trial-banner-closed.";

/**
 * Which trial banners were closed on this device: one key per trial end, so a closed banner stays
 * closed for that trial, and a new `until` brings it back. Only the trial's banner closes; a
 * failed payment and no plan stay while they last. Without storage it remembers nothing past this
 * page.
 */
export class TrialBannerMemory {
  readonly #storage: BannerStorage | null;
  /** The trial ends closed on this page, for storage that refused to keep them. */
  readonly #closedHere = new Set<string>();

  constructor(storage: BannerStorage | null) {
    this.#storage = storage;
  }

  /** Whether the banner for the trial ending at `until` was closed. */
  isClosed(until: string): boolean {
    if (this.#closedHere.has(until)) return true;
    return (this.#storage?.getItem(keyPrefix + until) ?? null) !== null;
  }

  /** Remembers the trial's banner as closed. Storage that throws (full, or turned off) is logged. */
  close(until: string): void {
    this.#closedHere.add(until);
    try {
      this.#storage?.setItem(keyPrefix + until, "closed");
    } catch (error) {
      console.error("Couldn't remember the closed trial banner.", error);
    }
  }
}

/**
 * The billing state the banner shows, or `undefined` for none: none without a state, with an
 * `until` that isn't a time (so a bad answer shows no half-known date), or for a closed trial.
 * Cloud already picked the one state to show, in its order: payment failed, trial ends, no plan.
 */
export function bannerBilling(
  billing: BillingState | null,
  isTrialClosed: (until: string) => boolean,
): BillingState | undefined {
  if (billing === null || Number.isNaN(Date.parse(billing.until))) {
    return undefined;
  }
  if (billing.state === "trial_ends" && isTrialClosed(billing.until)) {
    return undefined;
  }
  return billing;
}
