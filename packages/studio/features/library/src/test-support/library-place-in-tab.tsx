import type { PlaceViewProps } from "@halonicjs/studio-shell";
import { useState } from "react";
import { LibraryListColumn, LibraryPlace } from "../ui/library-place.tsx";

/** Props for {@link LibraryPlaceInTab}. */
export interface LibraryPlaceInTabProps extends PlaceViewProps {
  /** Whether the window draws the Library's list in its own list column, as from 900px. */
  readonly listInFrame?: boolean;
}

/**
 * The Library place as a tab shows it, for a test: the page, and beside it the window's list
 * column while `listInFrame` is on (`shell.rail-frame`). It keeps the tab's open item, as the
 * shell does, so the list column and the page share it.
 */
export function LibraryPlaceInTab({ listInFrame = false, ...props }: LibraryPlaceInTabProps) {
  const [open, setOpen] = useState<string>();
  const page = <LibraryPlace {...props} open={open} setOpen={setOpen} listInFrame={listInFrame} />;
  if (!listInFrame) return page;
  return (
    <>
      <div data-place-list="library">
        <LibraryListColumn context={props.context} open={open} setOpen={setOpen} />
      </div>
      <div data-tab-page="">{page}</div>
    </>
  );
}
