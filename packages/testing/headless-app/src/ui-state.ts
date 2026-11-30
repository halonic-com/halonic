/**
 * The words that name state only a screen holds: what it shows, where focus or the scroll is, an
 * open menu or panel, and an ask for the page to open something (HAL-21571). A domain store holds
 * none of it; the feature keeps it in its view state, apart from the store.
 */
type UiWord =
  | "shown"
  | "focus"
  | "scroll"
  | "menu"
  | "expanded"
  | "collapsed"
  | "aside"
  | "openRequest"
  | "requestOpen"
  | "newRequest";

/** A member name that starts with a {@link UiWord} or holds one, capitalised, inside it. */
type UiName = `${UiWord}${string}` | `${string}${Capitalize<UiWord>}${string}`;

/**
 * The public members of `T` whose names say they hold UI-only state, such as `shownItem`,
 * `takeOpenFocus` or `scrollTop`; `never` when there is none. A feature's test pins it to `never`
 * for each domain store it offers, and pins `keyof T` to its list, so a new member shows in the
 * test's diff even when its name passes.
 *
 * @example
 * expectTypeOf<UiOnlyMembers<Inbox>>().toEqualTypeOf<never>();
 */
export type UiOnlyMembers<T> = Extract<keyof T, UiName>;
