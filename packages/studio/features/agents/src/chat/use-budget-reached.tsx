import { useEffect, useState } from "react";
import type { AgentsHost } from "../api.ts";
import { watchBudgetReached } from "./budget-reached.ts";

/** The monthly budget's sentence while this month's spend has reached it; see {@link watchBudgetReached}. */
export function useBudgetReached(host: AgentsHost): string | undefined {
  const [reached, setReached] = useState<string | undefined>(undefined);
  useEffect(() => watchBudgetReached(host, setReached), [host]);
  return reached;
}
