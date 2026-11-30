import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import { act, Fragment, StrictMode, useState } from "react";
import { InboxViewState } from "../inbox-view-state.ts";
import { renderWithUpdate } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import type { InboxViewProps } from "./inbox-view-props.ts";
import { settled } from "./request-form.test-helper.tsx";

// The tests of the Inbox split between the window's list column and the page share these.

/**
 * The view's props, whether the window is 900px or wider, whether the tab shows another place
 * (`away`), and whether React's StrictMode draws it, as Studio's window does in a dev build.
 */
export type WindowProps = Omit<InboxViewProps, "slot" | "part"> & {
  readonly wide: boolean;
  readonly away?: boolean | undefined;
  readonly strict?: boolean | undefined;
};

/**
 * The Inbox as Studio's window draws it. From 900px (`wide`) the list is in the window's list
 * column and the page is beside it, and they share the tab's open item; under 900px the page draws
 * the whole Inbox, one pane at a time, with the same open item. While the tab shows another place
 * (`away`), the window keeps the tab's open item and draws neither.
 */
function StudioWindow({ wide, away = false, strict = false, ...view }: WindowProps) {
  const [open, setOpen] = useState<string>();
  const slot = { open, setOpen };
  const Mode = strict ? StrictMode : Fragment;
  return (
    <Mode>
      <PresentationProvider presentation="desktop">
        <NarrowProvider narrow={!wide}>
          <div data-window-list="">
            {wide && !away ? <InboxView {...view} slot={slot} part="list" /> : null}
          </div>
          <div data-page="">
            {away ? "Runs" : <InboxView {...view} slot={slot} part={wide ? "pane" : undefined} />}
          </div>
        </NarrowProvider>
      </PresentationProvider>
    </Mode>
  );
}

/**
 * Draws the window around the Inbox: its list column, its page, and `resize` and `leave`. Both
 * share one page state, as the workspace's `InboxViewStateService` in Studio, returned as `view`.
 */
export async function windowOf(given: WindowProps) {
  const view = given.view ?? new InboxViewState(given.inbox);
  const props = { ...given, view };
  const { container, update } = renderWithUpdate(<StudioWindow {...props} />);
  await settled();
  const part = (name: string) => container.querySelector(`[data-${name}]`) as HTMLElement;
  return {
    view,
    listColumn: part("window-list"),
    page: part("page"),
    resize: async (wide: boolean) => {
      update(<StudioWindow {...props} wide={wide} />);
      await settled();
    },
    /** Shows another place in the tab, and the Inbox again with `false`. */
    leave: async (away = true) => {
      update(<StudioWindow {...props} away={away} />);
      await settled();
    },
  };
}

/** The row of that title in `list`. */
export function cell(list: HTMLElement, title: string): HTMLElement {
  const cells = list.querySelectorAll<HTMLElement>('[role="grid"] [role="gridcell"]');
  const found = [...cells].find((each) => each.textContent?.includes(title));
  if (found === undefined) throw new Error(`no row "${title}"`);
  return found;
}

/** Presses `element` as a pointer does, and waits for what follows. */
export async function press(element: Element | null | undefined) {
  if (!(element instanceof HTMLElement)) throw new Error("nothing to press");
  await act(async () => {
    element.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    element.click();
  });
  await settled();
}
