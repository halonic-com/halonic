// @vitest-environment jsdom
import { act, StrictMode, Suspense, use } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, unmountAll } from "../test/render.tsx";
import { type PictureRead, PictureStore } from "./picture-store.ts";
import { usePicturesFrom } from "./use-pictures.ts";

/** The picture decoder jsdom lacks: every picture decodes. */
beforeEach(() => {
  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ close: () => {} }));
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const png: PictureRead = { outcome: "read", bytes: new Uint8Array([137, 80]), type: "image/png" };

/** Lets every read on its way land, and React draw what landed. */
async function landed(): Promise<void> {
  await act(() => new Promise<void>((done) => setTimeout(done, 0)));
}

/** A view on `store`: says how many of its pictures were read. */
function View({ store, ids }: { readonly store: PictureStore; readonly ids: readonly string[] }) {
  const pictures = usePicturesFrom(store, ids);
  return <output>{pictures.size}</output>;
}

/** A view whose render never ends, so React never runs its effects. */
function NeverDrawn({ store }: { readonly store: PictureStore }) {
  usePicturesFrom(store, ["mara"]);
  use(neverLands);
  return null;
}

const neverLands = new Promise<never>(() => {});

describe("usePicturesFrom", () => {
  it("asks for its pictures only once it listens, so one that lands at once is drawn", async () => {
    const store = new PictureStore(async () => png);
    const listens = vi.spyOn(store, "subscribe");
    const asks = vi.spyOn(store, "want");

    const { container } = render(<View store={store} ids={["mara", "mara"]} />);
    expect(asks).toHaveBeenCalledTimes(1);
    expect(listens.mock.invocationCallOrder[0]).toBeLessThan(asks.mock.invocationCallOrder[0] ?? 0);

    await landed();
    expect(container.textContent).toBe("1");
  });

  it("starts no read while it draws: a render that never ends reads nothing", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);

    // Its own root, so the render that waits is awaited as React asks.
    const root = createRoot(document.createElement("div"));
    await act(async () =>
      root.render(
        <Suspense fallback="waiting">
          <NeverDrawn store={store} />
        </Suspense>,
      ),
    );
    await landed();

    expect(read).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("reads once in strict mode, and draws the picture when it lands", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);

    const { container } = render(
      <StrictMode>
        <View store={store} ids={["mara"]} />
      </StrictMode>,
    );
    await landed();

    expect(read).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe("1");
  });

  it("reads nothing again for a new render with the same pictures, and reads one more that comes", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    const { container, rerender } = render(<View store={store} ids={["mara"]} />);
    await landed();

    rerender(<View store={store} ids={["mara"]} />);
    rerender(<View store={store} ids={["mara", "noor"]} />);
    await landed();

    expect(read).toHaveBeenCalledTimes(2);
    expect(container.textContent).toBe("2");
  });
});
