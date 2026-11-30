import { useEffect, useState } from "react";
import type { NearbyComputers } from "./nearby-computers.ts";
import { askingView, followNearby, type NearbyView, unavailableView } from "./nearby-view.ts";

/**
 * Browses for computers on this Wi-Fi while the calling screen shows, and stops when it leaves.
 * Without the port (not the Android app) the answer is `unavailable` at once.
 */
export function useNearby(nearby: NearbyComputers | undefined): NearbyView {
  const [view, setView] = useState(nearby === undefined ? unavailableView : askingView);
  useEffect(() => {
    if (nearby === undefined) return;
    return followNearby(nearby, setView);
  }, [nearby]);
  return view;
}
