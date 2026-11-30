import type { AccountMenuHost } from "@halonicjs/studio-feature-account-menu/api";
import { useEffect, useState } from "react";

/**
 * What a run at a plan limit reads of the signed-in customer's account, from the account menu's
 * facts: the plan they're on now, and the addresses the computer built from the `account` claim.
 */
export interface PlanAccount {
  /** The customer's plan now, such as "Pro", or `null` with no plan. */
  readonly plan: string | null;
  /** The account page's plan (AC-00 #plan), for **See usage**. */
  readonly planUrl: string;
  /** Choose a plan (AC-01), for **Upgrade**. */
  readonly plansUrl: string;
  /** Opens one of these addresses, in this tab. */
  readonly open: (address: string) => void;
}

/**
 * The customer's account for a run at a plan limit. `undefined`, so the card has no **See usage**
 * and no **Upgrade**, where there's no account menu (the desktop app, or many users without Cloud
 * sign-in), and while or when its facts don't load: the account menu says itself that it couldn't
 * load them. It reads them again when the window comes back, so a plan changed in Choose a plan
 * shows on return.
 */
export function usePlanAccount(host: AccountMenuHost | undefined): PlanAccount | undefined {
  const [account, setAccount] = useState<PlanAccount | undefined>(undefined);
  useEffect(() => {
    if (host === undefined) return;
    let current = true;
    const load = () =>
      host.load().then(
        (facts) => {
          if (!current) return;
          const open = (address: string) => host.open(address);
          setAccount(facts === null ? undefined : { ...pick(facts), open });
        },
        () => {
          if (current) setAccount(undefined);
        },
      );
    void load();
    window.addEventListener("focus", load);
    return () => {
      current = false;
      window.removeEventListener("focus", load);
    };
  }, [host]);
  return host === undefined ? undefined : account;
}

/** Only the facts a plan-limit card reads. */
function pick({ plan, planUrl, plansUrl }: Omit<PlanAccount, "open">): Omit<PlanAccount, "open"> {
  return { plan, planUrl, plansUrl };
}
