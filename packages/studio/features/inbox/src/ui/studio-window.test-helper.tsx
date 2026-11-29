import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import { act, useState } from "react";
import { renderWithUpdate } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import type { InboxViewProps } from "./inbox-view-props.ts";
import { settled } from "./request-form.test-helper.tsx";

// The tests of the Inbox split between the window's list column and the page share these.

/** The view's props, whether the window is 900px or wider, and what the tab's slot holds at first. */
export type WindowProps = Omit<InboxViewProps, "slot" | "part"> & {
  readonly wide: boolean;
  readonly openAtFirst?: string | undefined;
};

/**
 * The Inbox as Studio's window draws it. From 900px (`wide`) the list is in the window's list
 * column and the page is beside it, and they share the tab's open item; under 900px the page draws
 * the whole Inbox, one pane at a time, with the same open item.
 */
function StudioWindow({ wide, openAtFirst, ...view }: WindowProps) {
  const [open, setOpen] = useState(openAtFirst);
  const slot = { open, setOpen };
  return (
    <PresentationProvider presentation="desktop">
      <NarrowProvider narrow={!wide}>
        <div data-window-list="">
          {wide ? <InboxView {...view} slot={slot} part="list" /> : null}
        </div>
        <div data-page="">
          <InboxView {...view} slot={slot} part={wide ? "pane" : undefined} />
        </div>
      </NarrowProvider>
    </PresentationProvider>
  );
}

/** Draws the window around the Inbox: its list column, its page, and `resize` across 900px. */
export async function windowOf(props: WindowProps) {
  const { container, update } = renderWithUpdate(<StudioWindow {...props} />);
  await settled();
  const part = (name: string) => container.querySelector(`[data-${name}]`) as HTMLElement;
  return {
    listColumn: part("window-list"),
    page: part("page"),
    resize: async (wide: boolean) => {
      update(<StudioWindow {...props} wide={wide} />);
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
