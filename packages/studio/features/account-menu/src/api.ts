/**
 * The services and types other features may use. Features import each other only through this
 * file.
 */
import { type ServiceKey, serviceKey } from "@halonicjs/app";

/** The name a customer reads for a unit, for every screen that names one (the inbox's plan-limit card too). */
export { unitName } from "./unit-words.ts";

/**
 * What the account menu shows of the signed-in customer, from the computer's
 * `GET /api/account-menu` (S2-25). The words come from Halonic Cloud's signed session and are
 * shown as text only; no address is ever built from them.
 */
export interface AccountMenuFacts {
  /** The customer's display name, else their email: "Sofia Marin". */
  readonly name: string;
  /** The product's name, for "You've signed out of {Product}": "Acme Agents". */
  readonly productName: string;
  /** The customer's plan, such as "Pro", or `null` with no plan. */
  readonly plan: string | null;
  /** Spent cost over the cost limit, rounded down and at most 100, or `null` with no cost limit. */
  readonly usedPercent: number | null;
  /** The units at 80% or more of their limit and under 100%, highest first (flow C3). */
  readonly warnings: readonly UsageWarning[];
  /** The account page (AC-00), as Cloud gave it: an `https:` address. */
  readonly accountUrl: string;
  /** The account page's plan section (AC-00 #plan), as the computer gave it. */
  readonly planUrl: string;
  /** Choose a plan (AC-01), `<account>/plans?from=app`, as the computer built it from the `account` claim. */
  readonly plansUrl: string;
  /** The customer's billing state, as Cloud picked it, or `null` with nothing to say (S4-16). */
  readonly billing: BillingState | null;
  /** The account page's billing section (AC-00 #billing), as the computer gave it. */
  readonly billingUrl: string;
  /** Export my data (`<account>/export`), as the computer gave it. */
  readonly exportUrl: string;
}

/**
 * One billing state, the one Cloud's account page shows first: a failed payment, then a trial
 * ending, then no plan. The banners only read it; it never decides what a run may do.
 */
export interface BillingState {
  /** `payment_failed`, `trial_ends` or `no_plan`. */
  readonly state: "payment_failed" | "trial_ends" | "no_plan";
  /** The card's update-by day, the trial's last day, or the day runs and files are deleted. */
  readonly until: string;
}

/** One unit nearly used up this period, as the computer gave it. */
export interface UsageWarning {
  /** The usage account's unit, such as `harnessMs` for agent time or `cost` for usage. */
  readonly unit: string;
  /** What was used of the unit's limit, a whole percent. */
  readonly percent: number;
  /** When the unit starts again from 0, as an ISO 8601 time. */
  readonly resetsAt: string;
}

/** What the account menu asks the computer that serves the Studio. The app provides it. */
export interface AccountMenuHost {
  /**
   * The signed-in customer's facts, or `null` when this Studio has no account menu: a single-user
   * Studio, or many users without Cloud sign-in. Rejects when the computer can't answer.
   */
  load(): Promise<AccountMenuFacts | null>;
  /** Ends the session here and at Cloud. Rejects when the computer didn't end it. */
  signOut(): Promise<void>;
  /**
   * The product's name once this page has signed out, else `null`. The host outlives the menu,
   * which a phone draws only at the top of a place, so the signed-out page stays.
   */
  signedOutOf(): string | null;
  /**
   * Calls `listener` once this page has signed out, so the signed-out page shows in every layout,
   * even where the window draws no menu. Returns a function that stops it.
   */
  onSignedOut(listener: () => void): () => void;
  /** Opens an address from the facts, in this tab. */
  open(address: string): void;
  /** Where **Sign in again** goes: the computer's sign-in route. */
  readonly signInAddress: string;
}

/**
 * The served Studio's account menu host. Only a served Studio provides it, so the desktop app
 * shows no account menu.
 */
export const AccountMenuHostService: ServiceKey<AccountMenuHost> =
  serviceKey<AccountMenuHost>("account-menu.host");

/**
 * Load the billing banner, for the CI screenshots, which draw it over a made-up host. The app never
 * calls it: the feature registers the banner itself.
 */
export const loadBillingBanner = () => import("./ui/billing-banner.tsx");
