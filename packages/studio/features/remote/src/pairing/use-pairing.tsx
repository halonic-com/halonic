import type { RemoteControl } from "@halonicjs/ports";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { PairingFlow, type PairingView } from "./pairing-flow.ts";

/** What {@link usePairing} gives the dialog. */
export interface Pairing {
  readonly view: PairingView;
  /** Ends this code and makes a new one. */
  readonly newCode: () => Promise<void>;
  /** Pairs the phone on Check the code; rejects when the host does. */
  readonly allow: () => Promise<void>;
  /** Refuses the phone on Check the code; rejects when the host does. */
  readonly deny: () => Promise<void>;
  /** Ends the pairing, as closing the dialog does. */
  readonly close: () => Promise<void>;
}

/**
 * A {@link PairingFlow} on `remote` while the dialog is open: mounting opens the pairing and
 * unmounting closes it.
 */
export function usePairing(remote: RemoteControl): Pairing {
  const flow = useMemo(() => new PairingFlow(remote), [remote]);
  useEffect(() => {
    flow.start();
    return () => void flow.close();
  }, [flow]);
  const view = useSyncExternalStore(flow.subscribe, () => flow.view);
  return { view, newCode: flow.newCode, allow: flow.allow, deny: flow.deny, close: flow.close };
}
