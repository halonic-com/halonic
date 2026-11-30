/**
 * The highest count shown as a number; above it a badge shows "99+", as the Messenger's rows do.
 */
export const maxShownCount = 99;

/**
 * A count's text on a badge: the number, or "99+" above 99 (`kit.rail-button-count-cap`,
 * `kit.phone-tab-bar-count-cap`). The badge's name keeps the whole number.
 */
export function shownCount(value: number): string {
  return value > maxShownCount ? `${maxShownCount}+` : String(value);
}
