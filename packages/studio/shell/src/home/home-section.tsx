import { EmptyState, ListHeading } from "@halonicjs/studio-kit";
import {
  type ComponentType,
  createContext,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useStudioHost } from "../engine/studio-host-context.ts";
import { detailsOf } from "../errors/copy-details-words.ts";
import { errorMessageFor } from "../errors/error-message.ts";
import { useCopyDetails } from "../page/copy-details.ts";
import { asUnreachable } from "../page/page-unreachable.tsx";
import { type HomeCardContribution, type HomeSection, homeSectionTitles } from "../points/home.ts";
import type { Registered } from "../points/point-store.ts";
import { loadView } from "../view.ts";
import { ViewErrorBoundary } from "../view-error-boundary.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { HomeErrorReport } from "./home-errors.ts";
import { SectionSkeleton } from "./home-loading.tsx";

/** What a Home card's view gets: the context of the feature that added the card. */
export interface HomeCardProps {
  readonly context: WorkspaceContext;
  /**
   * `0` at first, and after each press of the section's Try again a number no section on Home has
   * had before. A view that keeps a failed load across renders, so React's retries throw the same
   * error rather than load again, loads again when this changes. Sections share their first load
   * but never a later one, so one section's failed Try again isn't another's (HAL-13446).
   */
  readonly attempt: number;
  /**
   * Opens a chat in Home's content pane, as a chat row in Home's list does. Absent where Home has
   * no content pane, as on a phone, or no feature set Home's view.
   */
  readonly openChat?: (chatId: string) => void;
}

/** What Home's view gives the sections in its content pane as {@link HomeCardProps.openChat}. */
export const HomeOpenChat = createContext<((chatId: string) => void) | undefined>(undefined);

/** The last attempt handed out by any section's Try again; see {@link HomeCardProps.attempt}. */
let lastAttempt = 0;

/** The heading of each section's error when its card can't load (microcopy 3.3). */
export const homeSectionErrors: Readonly<Record<HomeSection, string>> = {
  problems: "Couldn't load problems",
  setup: "Couldn't load setup",
  "needs-you": "Couldn't load what needs you",
  "recent-runs": "Couldn't load recent runs",
  spend: "Couldn't load spend",
  cards: "Couldn't load cards",
};

/**
 * Get set up shows no skeleton: it appears only once it knows setup isn't done (PH 2.6). Problems
 * neither: it appears only while a file has an error (C348).
 */
const withoutSkeleton: ReadonlySet<HomeSection> = new Set<HomeSection>(["problems", "setup"]);

/** Tells the section whether its card has nothing to show; see {@link HomeSectionEmpty}. */
const HomeSectionEmptyReport = createContext<(empty: boolean) => void>(() => {});

/**
 * Rendered by a card's view when it has nothing to show, such as Cards while no plugin that's
 * installed has a card (plugins design 8.2). The whole section, heading included, is hidden while
 * it's rendered, so Home never shows a heading with nothing under it. The view stays mounted, so
 * the section comes back as soon as the view renders something else.
 *
 * @example
 * if (cards.length === 0) return <HomeSectionEmpty />;
 */
export function HomeSectionEmpty() {
  const report = useContext(HomeSectionEmptyReport);
  useLayoutEffect(() => {
    report(true);
    return () => report(false);
  }, [report]);
  return null;
}

/** Props for {@link HomeSectionRegion}. */
export interface HomeSectionRegionProps {
  readonly card: Registered<HomeCardContribution>;
  readonly context: WorkspaceContext;
}

/**
 * One section of Home: a region named by its heading, with the card's rows under it. The section
 * loads and fails on its own (UX checklist 1.9): its skeleton while the card's view or its data
 * loads, and in place of the rows, if either fails, the start-aligned error with Try again. When
 * Try again works, focus goes to the heading; when it fails again, to the error's title. Focus moves
 * only right after Try again: if the card later loads again (a data refresh), focus stays where the
 * user put it.
 *
 * A card's view shows it is loading by suspending, as with React's `use`, and that it failed by
 * throwing.
 */
export function HomeSectionRegion({ card, context }: HomeSectionRegionProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [attempt, setAttempt] = useState(0);
  const CardView = useCardView(card, attempt);
  // Set by Try again and cleared once focus has moved. React runs a shown child's layout effects
  // again each time its Suspense shows it again, so a flag that stayed set would move focus again.
  const [focusPending, setFocusPending] = useState(false);
  const retry = () => {
    lastAttempt += 1;
    setAttempt(lastAttempt);
    setFocusPending(true);
  };
  const focusMoved = useCallback(() => setFocusPending(false), []);
  const [empty, setEmpty] = useState(false);
  const signal = useCardSignal(card, context);
  const name = card.title?.(context) ?? homeSectionTitles[card.id];
  const host = useStudioHost();
  const openChat = useContext(HomeOpenChat);

  return (
    <section aria-labelledby={headingId} hidden={empty}>
      <ListHeading
        id={headingId}
        headingRef={headingRef}
        name={name}
        {...(signal === undefined ? {} : { detail: signalDetail(signal, card.signalTone) })}
      />
      <ViewErrorBoundary
        // A new attempt starts a new boundary, which forgets the error and mounts the card again.
        key={attempt}
        fallback={(error) => (
          <SectionError
            section={card.id}
            // A card whose code couldn't load on the served Studio or the phone says the computer
            // can't be reached (`shell.page-unreachable`), not that Halonic can't explain it.
            error={asUnreachable(host, error, `show ${name}`)}
            focus={focusPending}
            onFocused={focusMoved}
            onRetry={retry}
          />
        )}
      >
        <HomeSectionEmptyReport value={setEmpty}>
          <Suspense fallback={skeletonFor(card.id)}>
            <CardView
              context={context}
              attempt={attempt}
              {...(openChat === undefined ? {} : { openChat })}
            />
            {focusPending ? <FocusOnShow target={headingRef} onFocused={focusMoved} /> : null}
          </Suspense>
        </HomeSectionEmptyReport>
      </ViewErrorBoundary>
    </section>
  );
}

/**
 * The words of the card's signal for its heading, such as "1 waiting", or `undefined` at zero or
 * without one. Read again whenever the card says its signal changed.
 */
function useCardSignal(card: HomeCardContribution, context: WorkspaceContext): string | undefined {
  // Home builds a new context each render; the latest one is read, so the section subscribes once.
  const latest = useRef(context);
  latest.current = context;
  const subscribe = useCallback(
    (listener: () => void) => card.subscribeSignal?.(latest.current, listener) ?? (() => {}),
    [card],
  );
  return useSyncExternalStore(subscribe, () => {
    const signal = card.signal?.(latest.current);
    return signal === undefined || signal.value <= 0 ? undefined : signal.spoken;
  });
}

/** The count after the heading, in the card's tone when it has one: Needs you's violet. */
function signalDetail(signal: string, tone: HomeCardContribution["signalTone"]): ReactNode {
  return tone === "warning" ? <span className="text-warning">{signal}</span> : signal;
}

/** The shape of a section's skeleton when it isn't rows: Cards show two cards, Spend one. */
const skeletonShapes: Partial<Record<HomeSection, "cards" | "card">> = {
  spend: "card",
  cards: "cards",
};

/**
 * What a section shows while its card loads: a card or cards, else rows. A section without a
 * skeleton stays hidden, heading included, until its card renders something, so Home never shows
 * its heading alone and then drops it (C348).
 */
function skeletonFor(section: HomeSection) {
  if (withoutSkeleton.has(section)) {
    return <HomeSectionEmpty />;
  }
  return <SectionSkeleton shape={skeletonShapes[section] ?? "rows"} />;
}

/** The card's view, imported the first time the section shows, and again for each Try again. */
function useCardView(card: HomeCardContribution, attempt: number): ComponentType<HomeCardProps> {
  // A new attempt makes a new `lazy`, so it imports again: `lazy` keeps a failed import.
  return useMemo(
    () =>
      lazy(async () => ({
        default: await loadView<ComponentType<HomeCardProps>>(card),
      })),
    [card, attempt],
  );
}

function SectionError({
  section,
  error,
  focus,
  onFocused,
  onRetry,
}: {
  readonly section: HomeSection;
  readonly error: unknown;
  readonly focus: boolean;
  readonly onFocused: () => void;
  readonly onRetry: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const title = homeSectionErrors[section];
  const message = errorMessageFor(error, { title });
  const reason = message.body.trim();
  const copyDetails = useCopyDetails();
  // The error isn't a live region: the page says the reason once for every section (a11y 1.5).
  // A kinded error without a message, or with only spaces, has no reason to say; reporting it
  // would only hide "Loading Home" while other sections still load, or say a lone full stop.
  const report = useContext(HomeErrorReport);
  useEffect(() => (reason === "" ? undefined : report(reason)), [report, reason]);
  return (
    <>
      <EmptyState
        tone="error"
        align="start"
        headingLevel={3}
        titleRef={titleRef}
        title={title}
        description={reason}
        action={{ label: "Try again", onClick: onRetry }}
        {...(message.action?.id === "copy-details" && {
          // An error Halonic can't explain: its own text goes only to the clipboard (F13).
          link: {
            label: message.action.label,
            onClick: () => void copyDetails(detailsOf(title, error)),
          },
        })}
      />
      {focus ? <FocusOnShow target={titleRef} onFocused={onFocused} /> : null}
    </>
  );
}

/**
 * Moves focus to `target` when it shows, as Try again's button has just gone (a11y 1.4), then
 * calls `onFocused` so the section can stop rendering it.
 */
function FocusOnShow({
  target,
  onFocused,
}: {
  readonly target: RefObject<HTMLElement | null>;
  readonly onFocused: () => void;
}) {
  useLayoutEffect(() => {
    target.current?.focus();
    onFocused();
  }, [target, onFocused]);
  return null;
}
