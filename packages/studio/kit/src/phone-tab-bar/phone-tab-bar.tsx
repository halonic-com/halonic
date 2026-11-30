import type { MouseEvent, ReactNode } from "react";
import { WarningIcon } from "../icons/warning-icon.tsx";
import { StatusChip } from "../status-chip/status-chip.tsx";

/** The counter at a tab's icon: how many things wait in its view. */
export interface PhoneTabCount {
  readonly value: number;
  /** What the number means, read after the tab's name: "3 waiting" makes "Inbox, 3 waiting". */
  readonly name: string;
  /** `attention` counts problems: the number after a warning mark, in amber. `accent` by default. */
  readonly tone?: "accent" | "attention";
}

/** One view of the phone tab bar. */
export interface PhoneTab<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  /** The tab's 20px icon, filled while the tab is picked, as the place icons draw it. */
  readonly icon: (picked: boolean) => ReactNode;
  /** Shown only while its value is above 0. */
  readonly count?: PhoneTabCount;
  /**
   * The still running dot at the icon, while something in the view runs; its words are read after
   * the tab's name, such as "1 running". A count shows instead when the tab has one.
   */
  readonly running?: { readonly name: string };
  /**
   * Makes the tab a link to this address, so a screen reader lists it with the page's links, as
   * the shell's places are. The bar never follows it: a tap still calls `onSelect`.
   */
  readonly href?: string;
}

/** The props of `PhoneTabBar`. */
export interface PhoneTabBarProps<Id extends string = string> {
  /** The bar's name for a screen reader, such as the computer the views belong to. */
  readonly label: string;
  readonly tabs: readonly PhoneTab<Id>[];
  readonly selected: Id;
  readonly onSelect: (id: Id) => void;
  /** The id of the element that shows the picked view, which each tab controls. */
  readonly controls?: string;
}

/**
 * A phone screen's own views in a bar at the bottom (HAL-17514 p02a): a `nav` with a `border` line
 * on top, at least 56px plus the home bar's inset, each tab a 20px icon over its label, and the
 * whole tab the target. A tab is as wide as its 56px pill, or its name when that is longer, and the
 * tabs share the room that's left equally: names that fit the pill give equal tabs, and five names
 * with "Messenger" among them show whole at 320px (HAL-21386). In a narrower window the tabs give
 * way together and the longest name is cut first. The picked tab is `aria-current="page"`: the
 * filled icon in `accent` on a 56×28px halo pill and the label in `fg`, as the shell's bottom
 * navigation. A count follows the icon inside the pill, "99+" above 99, and the pill grows for it; the running dot at the icon's corner,
 * and a screen reader hears its words after the name.
 *
 * Use it for the views of one thing on a phone, such as a paired computer's Inbox and Agents; the
 * kit's `Tabs` is the row of a page's own views at the top.
 *
 * @example
 * <PhoneTabBar label="Tim's laptop" tabs={tabs} selected="inbox" onSelect={setTab} />
 */
export function PhoneTabBar<Id extends string>({
  label,
  tabs,
  selected,
  onSelect,
  controls,
}: PhoneTabBarProps<Id>) {
  return (
    <nav
      aria-label={label}
      className="relative z-(--layer-sticky) flex min-h-phone-bar shrink-0 border-t border-border bg-surface pb-safe-inset"
    >
      {tabs.map((tab) => {
        const picked = tab.id === selected;
        const signal = signalOf(tab);
        const select = (event: MouseEvent) => {
          event.preventDefault();
          onSelect(tab.id);
        };
        const content = (
          <>
            <TabPill picked={picked} signal={signal}>
              {tab.icon(picked)}
            </TabPill>
            <span
              className={`max-w-full truncate text-caption ${picked ? "text-fg" : "text-fg-muted"}`}
            >
              {tab.label}
            </span>
          </>
        );
        const target = {
          "aria-current": picked ? ("page" as const) : undefined,
          "aria-controls": controls,
          // The signal is drawn as a mark, so the name says it: "Inbox, 3 waiting".
          "aria-label": signal === undefined ? tab.label : `${tab.label}, ${signal.name}`,
          // `flex-auto`, not `flex-1`: the tab starts from its content's width, the pill or a
          // longer name, before the free room is shared.
          className:
            "group flex min-w-0 flex-auto flex-col items-center justify-center gap-1 py-1 focus-ring-inset",
          onClick: select,
        };
        return tab.href === undefined ? (
          <button key={tab.id} type="button" {...target}>
            {content}
          </button>
        ) : (
          // A middle-click picks the tab too, rather than opening the address in a new window.
          <a
            key={tab.id}
            href={tab.href}
            {...target}
            onAuxClick={(event) => {
              if (event.button === middleButton) select(event);
            }}
          >
            {content}
          </a>
        );
      })}
    </nav>
  );
}

const middleButton = 1;

/** What shows at a tab's icon: its count above 0, else its running dot, else nothing. */
type TabSignal =
  | (PhoneTabCount & { readonly kind: "count" })
  | { readonly kind: "running"; readonly name: string };

function signalOf(tab: PhoneTab): TabSignal | undefined {
  if (tab.count !== undefined && tab.count.value > 0) return { kind: "count", ...tab.count };
  return tab.running === undefined ? undefined : { kind: "running", name: tab.running.name };
}

/**
 * The 56×28px pill round the icon: the halo tint on the picked tab, `surface-muted` while another
 * is pressed. It's never wider than its tab, so at 195px (400 % zoom of a 780px window) four tabs'
 * 49px still hold it inside the window (HAL-13895). In forced colours the tint is gone, so every
 * pill gets a 1px edge and the picked one a 2px `Highlight` edge (VK T2-F14).
 */
function TabPill({
  picked,
  signal,
  children,
}: {
  readonly picked: boolean;
  readonly signal: TabSignal | undefined;
  readonly children: ReactNode;
}) {
  const fill = picked
    ? "bg-halo-tint text-accent forced-colors:border-2 forced-colors:border-[Highlight] forced-colors:text-[CanvasText]"
    : "text-fg-muted group-active:bg-surface-muted forced-colors:border forced-colors:border-[CanvasText]";
  // A count follows the icon in the pill, so it grows away from the icon and the pill grows with
  // it, for this tab only: 6px, icon 20px, ring 2px, count 20px or wider, ring 2px, 6px
  // (HAL-19399 G13, Noah's check HAL-20644; HAL-20667). Two digits keep the pill at 56px.
  const counted = signal?.kind === "count";
  const shape = counted ? "min-w-14 gap-0.5 ps-1.5 pe-2" : "w-14";
  return (
    <span
      className={`flex h-7 max-w-full shrink-0 items-center justify-center rounded-full ${shape} ${fill}`}
    >
      <span className="relative size-icon-md shrink-0">
        {/* Only the drawing takes the icon's 20px. The signal beside it has its own size: sized
            here too, the 6px running dot grew to 20px and hid the icon (HAL-21386). */}
        <span className="block size-full *:size-full">{children}</span>
        {signal?.kind === "running" ? <RunningDot /> : null}
      </span>
      {signal?.kind === "count" ? <TabCount count={signal} /> : null}
    </span>
  );
}

/** The highest count shown as a number; above it the tab shows "99+" and its name the number. */
const shownCountLimit = 99;

/** The count's text: the number, or "99+" above 99 (HAL-20667). */
function shownCount(value: number): string {
  return value > shownCountLimit ? `${shownCountLimit}+` : String(value);
}

/**
 * The running dot, still, never breathing (UX settled values), centred on the icon's top right
 * corner (component specs 15.2, rev. 6) with a 2px `surface` ring. In forced colours it keeps its
 * fill. The tab's name already says it, so it's hidden here.
 */
function RunningDot() {
  return (
    <span
      aria-hidden="true"
      className="absolute -end-0.75 -top-0.75 size-1.5 rounded-full bg-running ring-2 ring-surface forced-color-adjust-none forced-colors:bg-[CanvasText]"
    />
  );
}

/**
 * A tab's count, after the icon and level with it, so it hides none of the icon and stays inside
 * the pill, ring included (HAL-19399 G13, which moved it from component specs 15.2 rev. 6's spot
 * above the pill, then off the icon's corner after Noah's check HAL-20644). It's at least the
 * icon's 20px and grows towards the pill's end for "99+" or a warning mark (HAL-20667). It has a
 * 2px `surface` ring and sits on a `surface` backing so the pill doesn't show through its soft
 * fill. The backing is a flex box, so the count fills it rather than sitting on a text line's
 * baseline: the ring stays even. The tab's name already says it, so it's hidden here.
 */
function TabCount({ count }: { readonly count: PhoneTabCount }) {
  const problems = count.tone === "attention";
  const shown = shownCount(count.value);
  // One or two digits keep the icon's 20px box, as Noah checked them (HAL-20644); "99+" and a
  // warning mark take the chip's own width.
  const width = !problems && shown.length <= 2 ? "w-icon-md" : "min-w-icon-md";
  return (
    <span
      aria-hidden="true"
      className={`flex h-icon-md shrink-0 rounded-full bg-surface ring-2 ring-surface ${width}`}
    >
      <StatusChip tone={problems ? "attention" : "accent"} shape="count" name={count.name}>
        {problems ? (
          <span className="inline-flex items-center gap-0.5">
            <span className="inline-grid size-3 *:size-full">
              <WarningIcon />
            </span>
            {shown}
          </span>
        ) : (
          shown
        )}
      </StatusChip>
    </span>
  );
}
