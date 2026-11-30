import { useEffect, useState } from "react";
import type { PluginCount, PluginCountHost } from "../plugin-count-host.ts";

/** The plugin count, read while the phone's list of kinds shows; `undefined` until read, or when it can't be read (P9). */
export function usePluginCount(
  host: PluginCountHost | undefined,
  active: boolean,
): PluginCount | undefined {
  const [count, setCount] = useState<PluginCount | undefined>(undefined);
  useEffect(() => {
    if (host === undefined || !active) return undefined;
    let current = true;
    host
      .count()
      .then((read) => {
        if (current) setCount(read);
      })
      // A count that can't be read shows no line, as a kind without a count.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [host, active]);
  return count;
}
