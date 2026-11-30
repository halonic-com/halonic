// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { show, stubFrames, unmount } from "../test-support.tsx";
import { PointOfLight } from "./point-of-light.tsx";

/** One root that is drawn again with a new target, as the canvas does when the active step changes. */
async function mount() {
  const element = document.createElement("div");
  document.body.append(element);
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(element);
  return {
    element,
    render: (target: { x: number; y: number }, reducedMotion: boolean) =>
      act(async () =>
        root.render(<PointOfLight target={target} color="blue" reducedMotion={reducedMotion} />),
      ),
    done: () => {
      act(() => root.unmount());
      element.remove();
    },
  };
}

/** An IntersectionObserver whose `report` says whether the light is on screen. */
function stubOnScreen() {
  const observer = { report: (_isIntersecting: boolean) => {} };
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        observer.report = (isIntersecting) => callback([{ isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  return observer;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  unmount();
  // The stubs come off first: the fake timers replace the frame functions they put back.
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

verifies("workflows.canvas.point-of-light-rest", () => {
  it("draws nothing without an active step", async () => {
    const page = await show(<PointOfLight target={undefined} color="blue" />);
    expect(page.querySelector("[data-testid=point-of-light]")).toBeNull();
  });

  it("draws one light, hidden from assistive technology and taking no clicks", async () => {
    const page = await show(<PointOfLight target={{ x: 10, y: 20 }} color="blue" />);
    const lights = page.querySelectorAll("[data-testid=point-of-light]");
    expect(lights).toHaveLength(1);
    expect(lights[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(lights[0]?.className).toContain("pointer-events-none");
  });

  it("keeps the core in the status colour with no filter, and the still glow at 80 %", async () => {
    const page = await show(<PointOfLight target={{ x: 10, y: 20 }} color="blue" reducedMotion />);
    const light = page.querySelector<HTMLElement>("[data-testid=point-of-light]");
    expect(light?.style.filter).toBe("");
    expect(
      light?.querySelector<HTMLElement>("[data-testid=point-of-light-glow]")?.style.opacity,
    ).toBe("0.8");
    expect(light?.lastElementChild?.getAttribute("style")).toContain("background: blue");
    expect(light?.lastElementChild?.getAttribute("style")).not.toContain("filter");
  });

  it("flies to a new target with the same single light", async () => {
    const { element, render, done } = await mount();
    await render({ x: 0, y: 0 }, false);
    await render({ x: 120, y: 0 }, false);
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(element.querySelectorAll("[data-testid=point-of-light]")).toHaveLength(1);
    done();
  });

  it("cross-fades under reduced motion and does not travel", async () => {
    const { element, render, done } = await mount();
    await render({ x: 0, y: 0 }, true);
    const oldLight = element.querySelector<HTMLElement>("[data-testid=point-of-light]");
    await render({ x: 120, y: 0 }, true);
    const lights = element.querySelectorAll<HTMLElement>("[data-testid=point-of-light]");
    expect(lights).toHaveLength(2);
    expect(lights[0]?.style.transform).toBe("translate(0px, 0px)");
    expect(lights[1]?.style.transform).toBe("translate(120px, 0px)");
    expect(lights[0]?.style.transition).toContain("120ms");
    // The element that stood on the old place is the one that fades out; it is not reused.
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(lights[0]).toBe(oldLight);
    expect(lights[0]?.style.opacity).toBe("0");
    expect(lights[1]?.style.opacity).toBe("1");
    // The old dot stays until its 120 ms fade has finished.
    await act(async () => {
      vi.advanceTimersByTime(80);
    });
    expect(element.querySelectorAll("[data-testid=point-of-light]")).toHaveLength(2);
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(element.querySelectorAll("[data-testid=point-of-light]")).toHaveLength(1);
    done();
  });

  it("draws the new place at once when the target changes while the light is off screen", async () => {
    const onScreen = stubOnScreen();
    const { element, render, done } = await mount();
    await render({ x: 0, y: 0 }, false);
    act(() => onScreen.report(false));
    await render({ x: 120, y: 40 }, false);
    const light = element.querySelector<HTMLElement>("[data-testid=point-of-light]");
    expect(light?.style.transform).toContain("translate(1");
    done();
  });

  it("lands exactly on the dot on its first frame, however late that frame comes", async () => {
    const { frame } = stubFrames(vi.stubGlobal);
    const page = await show(<PointOfLight target={{ x: 200, y: 136 }} color="blue" />);
    const light = page.querySelector<HTMLElement>("[data-testid=point-of-light]");
    frame(5000);
    expect(light?.style.transform).toBe("translate(200px, 136px)");
    // From there the float eases in, so the light leaves the dot only on a later frame.
    frame(6000);
    expect(light?.style.transform).not.toBe("translate(200px, 136px)");
  });

  it("lands exactly on the dot again when it comes back on screen", async () => {
    const { frame } = stubFrames(vi.stubGlobal);
    const onScreen = stubOnScreen();
    const page = await show(<PointOfLight target={{ x: 200, y: 136 }} color="blue" />);
    const light = page.querySelector<HTMLElement>("[data-testid=point-of-light]");
    frame(1000);
    frame(4000);
    act(() => onScreen.report(false));
    act(() => onScreen.report(true));
    frame(9000);
    expect(light?.style.transform).toBe("translate(200px, 136px)");
  });

  it("lands exactly on the new dot when the target changes while the light is off screen", async () => {
    const { frame } = stubFrames(vi.stubGlobal);
    const onScreen = stubOnScreen();
    const { element, render, done } = await mount();
    await render({ x: 0, y: 0 }, false);
    frame(1000);
    act(() => onScreen.report(false));
    // The fake clock starts at 0, so it has to pass the 1000 ms frame for the light to have rested.
    act(() => vi.advanceTimersByTime(5000));
    await render({ x: 120, y: 40 }, false);
    const light = element.querySelector<HTMLElement>("[data-testid=point-of-light]");
    expect(light?.style.transform).toBe("translate(120px, 40px)");
    done();
  });
});
