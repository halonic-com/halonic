import { type PreferenceStore, preferenceStoreKey } from "@halonicjs/app";
import { Button, CloseIcon, InfoIcon, WarningIcon } from "@halonicjs/studio-kit";
import type { StripProps } from "@halonicjs/studio-shell";
import { useId, useState } from "react";
import {
  type AccountMenuFacts,
  type AccountMenuHost,
  AccountMenuHostService,
  type BillingState,
} from "../api.ts";
import { bannerBilling, TrialBannerMemory } from "../billing-banner-memory.ts";
import { billingBannerWords } from "./billing-banner-words.ts";
import { focusPageStart } from "./focus-page-start.ts";
import { resetDay } from "./usage-banner-words.ts";
import { useAccountFacts } from "./use-account-facts.tsx";

/** One button of a banner, opening one of the facts' addresses. */
interface BannerAction {
  readonly label: string;
  readonly address: string;
}

/** What one billing state's banner says, and whether it closes. */
interface BannerContent {
  readonly attention: boolean;
  readonly title: string;
  readonly line: string | undefined;
  readonly actions: readonly BannerAction[];
  readonly closable: boolean;
}

/**
 * The billing banner under the top bar (`account-menu.billing-banner`, S4-16, board 10's round 5):
 * one banner for the state Cloud picked. A failed payment is amber and stays while it lasts, with
 * **Update card**; a trial ending is quiet, with **Manage plan** and a close button remembered per
 * trial end; no plan offers **Choose a plan** and **Export my data**. Each button opens its address
 * from the facts, like the account menu's. The banner only reads the state; it never decides what
 * a run may do. Without a host, while loading, when the computer can't say or once signed out, it
 * draws nothing. A section named by its title, so the landmark list finds it; not a live one.
 */
export function BillingBanner({ context }: StripProps) {
  const host = context.services.find(AccountMenuHostService);
  const shown = useShownBilling(host, context.services.find(preferenceStoreKey));
  const titleId = useId();
  if (host === undefined || shown.billing === undefined || shown.facts === undefined) {
    return null;
  }
  const { billing, facts } = shown;
  const content = bannerContent(billing, facts);
  const close = () => {
    shown.close(billing.until);
    focusPageStart();
  };
  const look = content.attention ? "border-attention bg-attention-soft" : "bg-surface";
  return (
    <section aria-labelledby={titleId} className="px-4 pt-3">
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-4 py-2.5 text-body ${look}`}
      >
        <span
          aria-hidden="true"
          className={`inline-grid size-icon-sm shrink-0 *:size-full ${content.attention ? "text-attention" : "text-fg-muted"}`}
        >
          {content.attention ? <WarningIcon /> : <InfoIcon />}
        </span>
        <div className="min-w-0 flex-1 basis-60 text-fg">
          <p id={titleId} className="font-semibold">
            {content.title}
          </p>
          {content.line === undefined ? null : <p>{content.line}</p>}
        </div>
        <div className="ms-auto flex shrink-0 flex-wrap items-center gap-1">
          {content.actions.map((action) => (
            <Button
              key={action.label}
              size="sm"
              aria-describedby={titleId}
              onClick={() => host.open(action.address)}
            >
              {action.label}
            </Button>
          ))}
          {content.closable ? (
            <Button
              variant="ghost"
              size="sm"
              icon={<CloseIcon />}
              label={billingBannerWords.close}
              aria-describedby={titleId}
              onClick={close}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** The words, look and buttons for one billing state, its day in the reset day's style. */
function bannerContent(billing: BillingState, facts: AccountMenuFacts): BannerContent {
  const day = resetDay(billing.until);
  const words = billingBannerWords;
  if (billing.state === "payment_failed") {
    return {
      attention: true,
      title: words.paymentFailedTitle(facts.plan),
      line: words.paymentFailedLine(day),
      actions: [{ label: words.updateCard, address: facts.billingUrl }],
      closable: false,
    };
  }
  if (billing.state === "trial_ends") {
    return {
      attention: false,
      title: words.trialEndsTitle(day),
      line: undefined,
      actions: [{ label: words.managePlan, address: facts.planUrl }],
      closable: true,
    };
  }
  return {
    attention: false,
    title: words.noPlanTitle,
    line: words.noPlanLine(day),
    actions: [
      { label: words.choosePlan, address: facts.plansUrl },
      { label: words.exportData, address: facts.exportUrl },
    ],
    closable: false,
  };
}

/** The billing state to show, if any, with the facts, and how to close a trial's banner. */
function useShownBilling(
  host: AccountMenuHost | undefined,
  preferences: PreferenceStore | undefined,
) {
  const facts = useAccountFacts(host, "Couldn't read the billing state for the banner.");
  const [memory] = useState(() => new TrialBannerMemory(preferences ?? null));
  const [, setClosedCount] = useState(0);
  const billing =
    facts === undefined
      ? undefined
      : bannerBilling(facts.billing, (until) => memory.isClosed(until));
  const close = (until: string) => {
    memory.close(until);
    setClosedCount((count) => count + 1);
  };
  return { billing, facts, close };
}
