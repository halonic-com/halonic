import type { AgentsHost } from "../api.ts";

/**
 * Hands `show` the monthly budget's sentence while this month's spend has reached it (states H21),
 * or `undefined` while there is room or where the host can't tell. Reads when called and after each
 * change of the workspace's files, since a changed budget is one, until the returned function is
 * called.
 */
export function watchBudgetReached(
  host: AgentsHost,
  show: (reached: string | undefined) => void,
): () => void {
  if (host.budgetReached === undefined) return () => undefined;
  // Only the newest answer counts, so a slow one can't bring back a line a newer one took away.
  let asked = 0;
  const read = async () => {
    asked += 1;
    const turn = asked;
    const found = await host.budgetReached?.().catch(() => undefined);
    if (turn === asked) show(found);
  };
  void read();
  const stop = host.subscribe(() => void read());
  return () => {
    // A read still on its way when the chat goes changes nothing.
    asked += 1;
    stop();
  };
}
