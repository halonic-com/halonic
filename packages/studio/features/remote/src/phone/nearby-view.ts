import type { NearbyComputer, NearbyComputers, NearbyStart } from "./nearby-computers.ts";

/** How long "Looking for computers…" shows before "No computers found yet" (G10). */
export const LOOKING_MS = 5000;

/**
 * The picker's view of the computers on this Wi-Fi: `asking` until the browse answers (Android
 * may be asking about Nearby devices meanwhile), then how it started, the list, and whether it
 * has looked for {@link LOOKING_MS} yet.
 */
export interface NearbyView {
  readonly start: NearbyStart | { readonly kind: "asking" };
  readonly computers: readonly NearbyComputer[];
  readonly searched: boolean;
}

/** The view before the browse answers. */
export const askingView: NearbyView = { start: { kind: "asking" }, computers: [], searched: false };

/** The view without the port (not the Android app). */
export const unavailableView: NearbyView = {
  start: { kind: "unavailable" },
  computers: [],
  searched: false,
};

/**
 * Browses for computers on this Wi-Fi, giving each new view to `onView`, starting with
 * {@link askingView}, until the function it gives back is called, which stops the browse.
 */
export function followNearby(
  nearby: NearbyComputers,
  onView: (view: NearbyView) => void,
): () => void {
  let showing = true;
  let start: NearbyView["start"] = { kind: "asking" };
  let computers: readonly NearbyComputer[] = [];
  let searched = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tell = () =>
    onView({ start, computers: start.kind === "browsing" ? computers : [], searched });
  tell();
  nearby
    .browse((listed) => {
      if (!showing) return;
      computers = listed;
      tell();
    })
    // A browse the shell refused finds nothing, as one that couldn't start.
    .catch((): NearbyStart => ({ kind: "unavailable" }))
    .then((answer) => {
      if (!showing) return;
      start = answer;
      tell();
      if (answer.kind !== "browsing") return;
      timer = setTimeout(() => {
        searched = true;
        tell();
      }, LOOKING_MS);
    });
  return () => {
    showing = false;
    clearTimeout(timer);
    // Leaving has no screen to show a failure on; the shell stops browsing when the page goes.
    nearby.stop().catch(() => undefined);
  };
}
