import { useEffect, useState } from "react";
import type { AccountMenuFacts, AccountMenuHost } from "../api.ts";

/**
 * The signed-in customer's facts for a banner under the top bar, or `undefined` without a host,
 * while they load, when the computer has no menu or can't answer, and once signed out. A failed
 * load is logged with `failure`; the account menu says why to the customer, the banner just stays
 * away.
 */
export function useAccountFacts(
  host: AccountMenuHost | undefined,
  failure: string,
): AccountMenuFacts | undefined {
  const [facts, setFacts] = useState<AccountMenuFacts>();
  useEffect(() => {
    if (host === undefined || host.signedOutOf() !== null) {
      return;
    }
    let live = true;
    host.load().then(
      (loaded) => {
        if (live && loaded !== null) setFacts(loaded);
      },
      (error: unknown) => console.error(failure, error),
    );
    const stopListening = host.onSignedOut(() => setFacts(undefined));
    return () => {
      live = false;
      stopListening();
    };
  }, [host, failure]);
  return facts;
}
