import {
  type ItemRef,
  loadView,
  type OpenItemOptions,
  type ViewRef,
} from "@halonicjs/studio-shell";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import type {
  AfterCloseViewProps,
  AnsweredViewProps,
  InboxAnsweredView,
} from "../answered-view.ts";
import type { AfterAnswer } from "../decide.ts";
import type { Inbox } from "../inbox.ts";
import type { WaitItem } from "../inbox-items.ts";

/** Props for {@link AnsweredView}. */
export interface AnsweredViewLoaderProps<Props extends object = AnsweredViewProps> {
  readonly view: ViewRef;
  readonly props: Props;
  /** The answered card, shown while the view loads and if it can't load. */
  readonly fallback: ReactNode;
  /** Classes for a box around the loaded view only: none while it loads or if it can't load. */
  readonly className?: string | undefined;
}

/**
 * The view that claimed an answer, in the card's place. While it loads, and if it can't load,
 * the answered card stays as it is, decided bar and all: the answer is recorded either way, so
 * a view that fails to load costs the extra screen and nothing else.
 */
export function AnsweredView<Props extends object = AnsweredViewProps>({
  view,
  props,
  fallback,
  className,
}: AnsweredViewLoaderProps<Props>) {
  const [View, setView] = useState<ComponentType<Props> | null>(null);
  useEffect(() => {
    let current = true;
    loadView<ComponentType<Props>>(view).then(
      (loaded) => current && setView(() => loaded),
      (error: unknown) => console.error("Couldn't load the view after your answer.", error),
    );
    return () => {
      current = false;
    };
  }, [view]);
  if (View === null) return fallback;
  if (className === undefined) return <View {...props} />;
  return (
    <div className={className}>
      <View {...props} />
    </div>
  );
}

/**
 * The empty item pane after Close on an answered view (`inbox.answered-view-close`): its source's
 * `afterClose` view when it has one, else what the pane shows with nothing open (`children`),
 * which also shows while the view loads and if it can't load. A one-pane Inbox has no item pane
 * while nothing is open, so it draws this under the Needs you list instead, with no `children`
 * (`inbox.answered-view-close-one-pane`).
 */
export function AfterClose({
  view,
  openItem,
  root,
  children,
  className,
}: AfterCloseViewProps & {
  readonly view: ViewRef | undefined;
  /** Notes where focus was when the view goes. */
  readonly root: (node: HTMLElement | null) => (() => void) | undefined;
  /** None under the list of a one-pane Inbox, which has no empty pane to fall back to. */
  readonly children?: ReactNode;
  /** Classes for a box around the loaded view only, such as a pull-up that needs its padding. */
  readonly className?: string | undefined;
}) {
  if (view === undefined) return children;
  return (
    <div ref={root} className="contents">
      <AnsweredView view={view} props={{ openItem }} fallback={children} className={className} />
    </div>
  );
}

/** Where a wait card's `answeredViews` comes from, and what a view that claims an answer gets. */
export interface AnsweredViews {
  readonly inbox: Pick<Inbox, "answeredSource">;
  /** Closes the claimed view, with its source's `afterClose` for the pane to show. */
  readonly close: (afterClose: ViewRef | undefined) => void;
  readonly openItem?: ((item: ItemRef, options?: OpenItemOptions) => void) | undefined;
}

/**
 * The source whose view claims a recorded answer, if any. A `claims` that throws is logged and
 * claims nothing, so the card keeps its decided bar.
 */
export function claimedView(
  views: AnsweredViews | undefined,
  item: WaitItem,
  event: string,
  after: AfterAnswer,
): InboxAnsweredView | undefined {
  if (views === undefined) return undefined;
  try {
    return views.inbox.answeredSource(item, event, after);
  } catch (error) {
    console.error("Couldn't find the view after your answer.", error);
    return undefined;
  }
}
