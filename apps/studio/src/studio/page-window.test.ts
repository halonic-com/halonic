import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { frontOf } from "./page-window.ts";

/** A window with a page that is hidden or visible, as a browser's. */
function fakeWindow(visibilityState: "visible" | "hidden") {
  const page = Object.assign(new EventTarget(), { visibilityState });
  const window = Object.assign(new EventTarget(), { document: page });
  return { window, page };
}

// HAL-20673 rail flows, line 7: the facts are read again when the window comes to the front.
verifies("studio.folder-facts", () => {
  it("tells when the window takes the focus", () => {
    const { window } = fakeWindow("visible");
    let told = 0;
    frontOf(window, () => {
      told += 1;
    });
    window.dispatchEvent(new Event("focus"));
    expect(told).toBe(1);
  });

  it("tells when the page shows again, and not when it is hidden", () => {
    const { window, page } = fakeWindow("hidden");
    let told = 0;
    frontOf(window, () => {
      told += 1;
    });
    page.dispatchEvent(new Event("visibilitychange"));
    expect(told).toBe(0);
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(told).toBe(1);
  });

  it("stops telling once it is stopped", () => {
    const { window, page } = fakeWindow("visible");
    let told = 0;
    const stop = frontOf(window, () => {
      told += 1;
    });
    stop();
    window.dispatchEvent(new Event("focus"));
    page.dispatchEvent(new Event("visibilitychange"));
    expect(told).toBe(0);
  });

  it("listens to the focus alone for a window without a page", () => {
    const window = new EventTarget();
    let told = 0;
    frontOf(window, () => {
      told += 1;
    });
    window.dispatchEvent(new Event("focus"));
    expect(told).toBe(1);
  });
});
