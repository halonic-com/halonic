// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act, useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Presentation, PresentationProvider } from "../presentation/presentation.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { useToastClearOf } from "./toast-clear-of.ts";
import { ToastStoreProvider } from "./toast-provider.tsx";
import { ToastRegion } from "./toast-region.tsx";
import { createToastStore, type ToastStore } from "./toast-store.ts";

/**
 * jsdom has no layout, so each test gives the boxes of the 820 × 700 window Noah measured on
 * HAL-22593 (finding 6): the content wrapper fills it, the message box takes its bottom 112px,
 * and Send sits at its right. The toast is 20px high, 16px above the wrapper's bottom at rest.
 */
const wrapperBox = DOMRect.fromRect({ x: 0, y: 0, width: 820, height: 700 });
const messageBox = DOMRect.fromRect({ x: 10, y: 588, width: 800, height: 112 });
const sendBox = DOMRect.fromRect({ x: 744, y: 640, width: 52, height: 36 });
const toastHeight = 20;

let store: ToastStore;
let boxes: Map<Element, DOMRect>;
let observed: (() => void) | undefined;

beforeEach(() => {
  store = createToastStore();
  boxes = new Map();
  observed = undefined;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return boxes.get(this) ?? new DOMRect();
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        observed = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function MessageBox() {
  const box = useRef<HTMLDivElement>(null);
  useToastClearOf(box);
  return (
    <div ref={box} data-message-box>
      <button type="button">Send</button>
    </div>
  );
}

/** The page with or without its message box, and the region, placed as the shell places them. */
function page(withBox: boolean, presentation: Presentation = "desktop") {
  return (
    <PresentationProvider presentation={presentation}>
      <ToastStoreProvider store={store}>
        {withBox ? <MessageBox /> : null}
        <ToastRegion store={store} />
      </ToastStoreProvider>
    </PresentationProvider>
  );
}

function open(presentation: Presentation = "desktop") {
  const rendered = render(page(true, presentation));
  const { container } = rendered;
  const region = container.querySelector("section");
  const box = container.querySelector("[data-message-box]");
  const send = container.querySelector("button");
  if (region === null || box === null || send === null) {
    throw new Error("The page needs its region, its message box and Send.");
  }
  boxes.set(container, wrapperBox);
  boxes.set(box, messageBox);
  boxes.set(send, sendBox);
  return { ...rendered, region, box };
}

function show(title: string) {
  act(() => {
    store.show({ tone: "info", title });
  });
}

/** Where the region's newest toast is in the window, from the `bottom` it was given. */
function toastAt(region: HTMLElement): DOMRect {
  const bottom = region.style.bottom === "" ? 16 : Number.parseFloat(region.style.bottom);
  const y = wrapperBox.bottom - bottom - toastHeight;
  return DOMRect.fromRect({ x: 484, y, width: 276, height: toastHeight });
}

function overlap(a: DOMRect, b: DOMRect): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return Math.max(width, 0) * Math.max(height, 0);
}

verifies("kit.toast-clear-of-box", () => {
  it("sits 8px above the message box, clear of Send (820 × 700)", () => {
    const { region } = open();
    expect(overlap(toastAt(region), sendBox)).toBeGreaterThan(0);
    show("You can pin up to 3 chats.");
    expect(region.style.bottom).toBe(`${wrapperBox.bottom - messageBox.top + 8}px`);
    expect(overlap(toastAt(region), sendBox)).toBe(0);
    expect(toastAt(region).bottom).toBe(messageBox.top - 8);
  });

  it("goes back to 16px once the message box unmounts", () => {
    const { region, rerender } = open();
    show("You can pin up to 3 chats.");
    expect(region.style.bottom).toBe("120px");
    rerender(page(false));
    expect(region.style.bottom).toBe("");
    expect(toastAt(region).bottom).toBe(wrapperBox.bottom - 16);
  });

  it("follows the message box when it grows", () => {
    const { region, box } = open();
    show("You can pin up to 3 chats.");
    boxes.set(box, DOMRect.fromRect({ ...messageBox.toJSON(), y: 540, height: 160 }));
    act(() => observed?.());
    expect(region.style.bottom).toBe("168px");
  });

  it("rests at its place while no toast shows", () => {
    const { region } = open();
    expect(region.style.bottom).toBe("");
  });

  it("keeps the phone's own place", () => {
    const { region } = open("phone");
    show("You can pin up to 3 chats.");
    expect(region.style.bottom).toBe("");
  });
});
