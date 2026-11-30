import { Button } from "../../src/button/button.tsx";
import { MoreIcon } from "../../src/icons/more-icon.tsx";
import {
  ListColumnHeader,
  type ListColumnHeaderProps,
} from "../../src/list-column-header/list-column-header.tsx";
import type { PartSection } from "../state-table.tsx";

const ignore = () => undefined;

const widthClasses = {
  // The list column's own width in a wide window.
  column: "w-80 phone:w-full",
  // The column's 208px floor, too narrow for the whole title: it is cut, the button keeps its size.
  narrow: "w-52",
} as const;

/** The header in a column, with the column's line round it so the 64px bar's edges show. */
function Header({
  width = "column",
  ...props
}: ListColumnHeaderProps & { readonly width?: keyof typeof widthClasses }) {
  return (
    <div className={`${widthClasses[width]} border border-border border-dashed`}>
      <ListColumnHeader headingLevel={2} {...props} />
    </div>
  );
}

const more = <Button variant="ghost" round icon={<MoreIcon />} label="More" onClick={ignore} />;

const actions = (
  <>
    <Button variant="secondary" size="sm" onClick={ignore}>
      New request
    </Button>
    {more}
  </>
);

export const listColumnHeaderSection: PartSection = {
  id: "list-column-header",
  number: "6",
  name: "ListColumnHeader",
  order:
    "kit 6 · the header over a list column (HAL-22137): the title alone, then with each optional part; the dashed line is the page's, to show the 64px bar",
  notApplicable:
    "hover, focus and disabled (shown by Button), selected, loading, error (the header has none)",
  rows: [
    { name: "Title alone", copies: () => <Header title="Inbox" /> },
    { name: "With detail", copies: () => <Header title="Runs" detail="2 running" /> },
    {
      name: "With line",
      copies: () => <Header title="Runs" detail="2 running" line="Today: 14 runs · $1.20" />,
    },
    { name: "With actions", copies: () => <Header title="Inbox" actions={actions} /> },
    {
      name: "Narrow column",
      copies: () => <Header width="narrow" title="Workspace requests" actions={more} />,
    },
  ],
};
