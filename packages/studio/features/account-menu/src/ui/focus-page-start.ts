import { pageHeading } from "@halonicjs/studio-shell";

/**
 * Moves focus to the shown page's heading, else its `main`, for a banner's close button: the
 * button goes with the banner, so its focus would fall to the body.
 */
export function focusPageStart(): void {
  const start = pageHeading() ?? document.querySelector<HTMLElement>("main");
  if (start === null) return;
  if (!start.hasAttribute("tabindex")) start.tabIndex = -1;
  start.focus({ preventScroll: true });
}
