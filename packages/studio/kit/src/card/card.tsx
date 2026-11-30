import { type ReactNode, useId } from "react";

/**
 * How the card looks besides its content. `disabled` is for a "Paused" or "Not connected" card,
 * which still says why. `error` is for a card whose content says what failed ("Last run failed").
 */
export type CardState = "default" | "disabled" | "error";

interface CardBase {
  readonly children: ReactNode;
  readonly state?: CardState;
}

/** A card with a header title in `text-section`. */
interface TitleHeader {
  readonly title: ReactNode;
  /** The title's heading level. Default 3: a card sits under its page's own headings. */
  readonly headingLevel?: 2 | 3 | 4;
  readonly label?: never;
}

/** A card with a small caps caption label instead of a title: the routine's When and Starts. */
interface LabelHeader {
  /** Written in sentence case ("When"); CSS draws it in capitals, so it's read as a word. */
  readonly label: string;
  /**
   * Draws the label as a heading of this level, so heading navigation finds the card. Without it
   * the label is a plain caption. The routine page's When and Starts are `h2`s next to its Rules.
   */
  readonly headingLevel?: 2 | 3 | 4;
  readonly title?: never;
}

/** A card with no header: it has nowhere to put actions. */
interface NoHeader {
  readonly title?: never;
  readonly label?: never;
  readonly headingLevel?: never;
  readonly actions?: never;
}

/** Actions belong to a header, so only a card with a title or a label takes them. */
interface HeaderActions {
  /**
   * `sm` ghost buttons, a switch or a short note, on the right of the header. When they don't fit
   * beside the name, they sit on a second row under it, left-aligned.
   */
  readonly actions?: ReactNode;
}

/**
 * A card that shows things, with optional actions in its header: on the right, or under the name
 * when both don't fit on one row.
 */
type StaticCard = CardBase &
  ((TitleHeader & HeaderActions) | (LabelHeader & HeaderActions) | NoHeader) & {
    readonly onClick?: never;
    readonly unavailable?: never;
  };

/** A card that is one button as a whole: one target, so nothing clickable inside. */
type InteractiveCard = CardBase & {
  readonly onClick: () => void;
  /**
   * The card can't be opened now: it stays in the Tab order with `aria-disabled`, names the
   * element that says why (`reason`, an element id) and ignores clicks, as `Button` does.
   */
  readonly unavailable?: { readonly reason: string } | undefined;
  readonly title?: never;
  readonly label?: never;
  readonly headingLevel?: never;
  readonly actions?: never;
};

/** The props of `Card`. */
export type CardProps = StaticCard | InteractiveCard;

const stateClasses: Record<CardState, string> = {
  default: "border-border",
  disabled: "border-border",
  error: "border-danger",
};

/**
 * A disabled card fades only its name, so the line that says why ("Paused") stays readable and
 * the header's switch, which turns it back on, keeps its own look. A card with no header has no
 * name to fade, so its box fades instead (component specs 7).
 */
const fadedClasses = "text-fg-disabled";

/** The card sets its own text style, so its content doesn't take a bigger size from the page. */
const box = "rounded-md border bg-surface text-left text-body";

/** Only an interactive card reacts: a lifted edge on hover, the hover fill while pressed. */
const reacts = ["transition", "active:bg-surface-subtle hover:shadow-1"].join(" ");

/**
 * An interactive card's classes by state. A disabled card still opens (to say why it's paused),
 * but it doesn't light up; an error card lifts but keeps its `danger` edge. With more contrast
 * `border-strong` barely differs from the resting edge, so the hover edge goes to `fg-muted` there.
 */
const interactiveClasses: Record<CardState, string> = {
  default: `block w-full focus-ring ${reacts} hover:border-border-strong contrast-more:hover:border-fg-muted`,
  disabled: "block w-full focus-ring",
  error: `block w-full focus-ring ${reacts}`,
};

/**
 * The name and the actions share one row while both fit. When they don't, the actions wrap to a
 * second row under the name, 4px below it, so a note beside a title never squeezes the title onto
 * two lines (HAL-22250). The name wraps only when it alone is wider than the card.
 */
const headerClasses =
  "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-3";

/**
 * The name takes the row's free room, which puts the actions at the right end of a shared row and
 * at the left of their own row once they wrap. `ml-auto` would keep them right on that row too.
 */
const nameClasses = "min-w-0 grow";

const actionsClasses = "flex shrink-0 items-center gap-2";

/**
 * A header with actions is the box a Switch's `rowTarget` covers, and on a phone it's a 48px row,
 * so that target is as big as the phone's other rows.
 */
const headerWithActionsClasses = `${headerClasses} relative phone:min-h-touch`;

/**
 * A card that is one button as a whole; an unavailable one stays focusable but opens nothing. It
 * keeps its look, since only now it can't open (HAL-17515 s09): `aria-disabled` and no hover lift
 * say so. Only a `disabled` card, which is paused, fades.
 */
function CardButton(props: InteractiveCard) {
  const { onClick, unavailable } = props;
  const state = props.state ?? "default";
  const faded = state === "disabled" ? ` ${fadedClasses}` : "";
  const reacting = interactiveClasses[unavailable === undefined ? state : "disabled"];
  const classes = `${box} ${stateClasses[state]}${faded} ${reacting} p-4`;
  return (
    <button
      type="button"
      className={classes}
      aria-disabled={unavailable === undefined ? undefined : true}
      aria-describedby={unavailable?.reason}
      onClick={unavailable === undefined ? onClick : undefined}
    >
      {props.children}
    </button>
  );
}

/**
 * A self-contained summary on a page: a routine, a model provider, a stat. Never a card inside a
 * card. With `onClick` the whole card is one `<button>`; it then holds no buttons of its own, and
 * only phrasing content (text, `<span>`, icons), never a `<div>`, `<p>` or heading.
 *
 * @example
 * <Card title="Model providers" actions={<Button size="sm" variant="ghost">Add</Button>}>…</Card>
 * <Card label="When" actions={onSwitch}>Every weekday at 9:00</Card>
 * <Card onClick={openRoutine}>…</Card>
 */
export function Card(props: CardProps) {
  const state = props.state ?? "default";
  const headerId = useId();

  if (props.onClick !== undefined) return <CardButton {...props} />;

  const header = cardHeader(props, headerId, state === "disabled");
  // With no name to take the free room, the actions keep their place on the right themselves.
  const actions = isShown(props.actions) ? (
    <div className={header === null ? `ml-auto ${actionsClasses}` : actionsClasses}>
      {props.actions}
    </div>
  ) : null;
  const classes = `${box} ${stateClasses[state]}`;
  if (header === null && actions === null) {
    const faded = state === "disabled" ? ` ${fadedClasses}` : "";
    return <div className={`${classes}${faded} p-4`}>{props.children}</div>;
  }
  const body = (
    <>
      <div className={actions === null ? headerClasses : headerWithActionsClasses}>
        {header}
        {actions}
      </div>
      <div className="p-4">{props.children}</div>
    </>
  );
  // An empty title must never take the card's controls with it: the actions keep their row, in
  // an unnamed card.
  if (header === null) {
    return <div className={classes}>{body}</div>;
  }
  return (
    <section className={classes} aria-labelledby={headerId}>
      {body}
    </section>
  );
}

/** The header's name: a title heading, a caption label (a heading when it has a level), or nothing. */
function cardHeader(props: StaticCard, id: string, faded: boolean): ReactNode {
  if (isShown(props.title)) {
    const Heading = `h${props.headingLevel ?? 3}` as const;
    return (
      <Heading
        id={id}
        className={
          faded ? `${nameClasses} text-section ${fadedClasses}` : `${nameClasses} text-section`
        }
      >
        {props.title}
      </Heading>
    );
  }
  if (isShown(props.label)) {
    const Label = props.headingLevel === undefined ? "p" : (`h${props.headingLevel}` as const);
    return (
      <Label
        id={id}
        className={`${nameClasses} text-label uppercase ${faded ? fadedClasses : "text-fg-muted"}`}
      >
        {props.label}
      </Label>
    );
  }
  return null;
}

/**
 * True when there's something to show. A screen often writes `title={name && …}` or starts a
 * label as "", and an empty header would still name the section and draw its divider.
 */
function isShown(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}
