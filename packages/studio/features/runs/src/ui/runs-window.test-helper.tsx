import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import type { PlaceViewProps } from "@halonicjs/studio-shell";
import { useState } from "react";
import { render } from "../test-support/render.tsx";
import { RunsListColumn, RunsPage } from "./runs-page.tsx";

// The Runs tests that draw the page as Studio's window does share these.

/** What the window keeps for the tab: the open run's key, which a test may set at first. */
interface WindowProps {
  readonly context: PlaceViewProps["context"];
  /** From 900px the window draws the list in its list column, beside the page. */
  readonly wide?: boolean;
  /** The open run's key the window kept for the tab before the page was drawn. */
  readonly kept?: string;
  /** Draws it as a phone does: one pane, under the phone's top bar. */
  readonly phone?: boolean;
}

/**
 * The Runs place as Studio's window draws it: from 900px (`wide`) the list in the window's list
 * column and the page beside it, sharing the tab's open run; under 900px the page alone, which
 * draws the list itself, one pane at a time. A phone is never wide.
 */
function RunsWindow({ context, wide = true, kept, phone = false }: WindowProps) {
  const [open, setOpen] = useState<string | undefined>(kept);
  const slot = { context, open, setOpen };
  return (
    <PresentationProvider presentation={phone ? "phone" : "desktop"}>
      <NarrowProvider narrow={!wide}>
        <div data-window-list="">{wide ? <RunsListColumn {...slot} /> : null}</div>
        <div data-page="">
          <RunsPage {...slot} listInFrame={wide} />
        </div>
      </NarrowProvider>
    </PresentationProvider>
  );
}

/** Draws the window around the Runs page, and gives its list column and its page. */
export function runsWindowOf(props: WindowProps) {
  const root = render(<RunsWindow {...props} />);
  const part = (name: string) => root.querySelector(`[data-${name}]`) as HTMLElement;
  return { root, listColumn: part("window-list"), page: part("page") };
}
