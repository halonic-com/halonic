import type { ReactNode, RefObject } from "react";

/** The props of `ContentHeader`. */
export interface ContentHeaderProps {
  /**
   * The 40px picture before the title: an `Avatar` with `size="header"`, or an item's mark at the
   * same size. Decoration: the title says who or what it is.
   */
  readonly picture: ReactNode;
  /** The open item's name: a chat's agent, an Inbox item's question. Cut with an ellipsis. */
  readonly title: string;
  /** One muted line under the title: "Paperclip · Acme · working". Cut with an ellipsis. */
  readonly line?: ReactNode | undefined;
  /** Icon buttons at the end, in order: a find button, a ··· menu. */
  readonly actions?: ReactNode | undefined;
  /**
   * What sets the header apart from the pane under it: the soft shadow by default, or a hairline
   * where that pane has the header's colour, as Code's and Runs' content panes do (HAL-20742).
   */
  readonly edge?: "shadow" | "hairline" | undefined;
  /**
   * The heading, for a screen that moves the focus to it, as Code's pane does once a review is
   * decided. With it the heading takes the focus from code (`tabIndex={-1}`), not from Tab.
   */
  readonly headingRef?: RefObject<HTMLHeadingElement | null> | undefined;
  /** The heading's tooltip, the full text where the title is cut short: a file's whole path. */
  readonly titleHint?: string | undefined;
}

/** The header's edge: a shadow with its line in dark and forced colours, or a hairline. */
const edgeClasses = {
  // A line in dark, where the shadow doesn't show (HAL-20776), and in forced colours, which drop
  // the shadow.
  shadow: "shadow-header forced-colors:border-b forced-colors:border-[CanvasText]",
  hairline: "border-b border-border",
} as const;

/**
 * The header over an open item in a two-pane app, the Messenger's chat and the Inbox's item alike
 * (HAL-19192, `kit.content-header`): a 40px picture, the title as a level-2 heading over one muted
 * line, and the item's actions at the end, 16px apart (12px on a phone), over a soft shadow with a
 * line in dark, or over a hairline (`kit.content-header-hairline`).
 *
 * @example
 * <ContentHeader
 *   picture={<Avatar name={agent.name} picture={picture} size="header" />}
 *   title="Chief"
 *   line="Paperclip · Acme · working"
 *   actions={<Menu trigger={moreButton} entries={entries} align="end" />}
 * />
 */
export function ContentHeader({
  picture,
  title,
  line,
  actions,
  edge = "shadow",
  headingRef,
  titleHint,
}: ContentHeaderProps) {
  return (
    // 64px tall, the new design's chat header (HAL-20728).
    <header
      className={`relative z-(--layer-sticky) flex h-16 shrink-0 items-center gap-4 phone:gap-3 bg-surface px-4 ${edgeClasses[edge]}`}
    >
      {picture}
      {/* 16px apart like the actions, less 1px: the recipe's 15px from picture to name. On a phone
          12px, so a one-pane header's title keeps the room it had (HAL-20776). */}
      <div className="-ml-px phone:ml-0 flex min-w-0 flex-1 flex-col">
        <h2
          ref={headingRef}
          tabIndex={headingRef === undefined ? undefined : -1}
          className="truncate text-chat-title"
          title={titleHint}
        >
          <bdi>{title}</bdi>
        </h2>
        {line === undefined ? null : <p className="truncate text-small text-fg-muted">{line}</p>}
      </div>
      {actions}
    </header>
  );
}
