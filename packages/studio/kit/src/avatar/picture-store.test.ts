import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type PictureRead, PictureStore } from "./picture-store.ts";

interface FakePicture {
  closed: boolean;
  close(): void;
}

const decoded: FakePicture[] = [];

/** The picture decoder Node lacks: every picture decodes, and says once it was closed. */
beforeEach(() => {
  vi.stubGlobal("createImageBitmap", () => {
    const picture: FakePicture = {
      closed: false,
      close: () => {
        picture.closed = true;
      },
    };
    decoded.push(picture);
    return Promise.resolve(picture);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  decoded.length = 0;
});

const png: PictureRead = { outcome: "read", bytes: new Uint8Array([137, 80]), type: "image/png" };

/** Lets every read on its way land: each is a chain of settled promises, done before the next task. */
function landed(): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, 0));
}

describe("PictureStore", () => {
  it("reads a picture once for all its views, and tells each of them when it lands", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    const list = vi.fn();
    const page = vi.fn();
    store.subscribe(list);
    store.subscribe(page);

    store.want(["mara", "mara"]);
    store.want(["mara"]);
    await landed();

    expect(read).toHaveBeenCalledTimes(1);
    expect(store.get().get("mara")).toBe(decoded[0]);
    expect(list).toHaveBeenCalledTimes(1);
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("keeps its pictures while one view stays, and closes them once the last has gone", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    const listGoes = store.subscribe(() => {});
    const pageGoes = store.subscribe(() => {});
    store.want(["mara"]);
    await landed();
    const before = store.get();

    pageGoes();
    store.want(["mara"]);
    expect(store.get()).toBe(before);
    expect(decoded[0]?.closed).toBe(false);

    listGoes();
    expect(decoded[0]?.closed).toBe(true);
    expect(store.get().size).toBe(0);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("reads again for a view that comes after the last one went", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    store.subscribe(() => {})();
    const goes = store.subscribe(() => {});
    store.want(["mara"]);
    await landed();
    goes();

    store.subscribe(() => {});
    store.want(["mara"]);
    await landed();

    expect(read).toHaveBeenCalledTimes(2);
    expect(store.get().get("mara")).toBe(decoded[1]);
    expect(decoded[1]?.closed).toBe(false);
  });

  it("keeps a read on its way for a view that listens again before it lands, as strict mode does", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    const goes = store.subscribe(() => {});
    store.want(["mara"]);
    goes();
    store.subscribe(() => {});
    store.want(["mara"]);
    await landed();

    expect(read).toHaveBeenCalledTimes(1);
    expect(store.get().get("mara")).toBe(decoded[0]);
    expect(decoded[0]?.closed).toBe(false);
  });

  it("closes a picture that lands after its last view went, and reads it for the next view", async () => {
    const read = vi.fn(async () => png);
    const store = new PictureStore(read);
    const goes = store.subscribe(() => {});
    store.want(["mara"]);
    goes();
    await landed();
    expect(decoded[0]?.closed).toBe(true);
    expect(store.get().size).toBe(0);

    store.subscribe(() => {});
    store.want(["mara"]);
    await landed();
    expect(read).toHaveBeenCalledTimes(2);
    expect(store.get().get("mara")).toBe(decoded[1]);
  });

  it("holds no picture for a refused read, another type or a failed read, and doesn't try again", async () => {
    const svg: PictureRead = {
      outcome: "read",
      bytes: new Uint8Array([60]),
      type: "image/svg+xml",
    };
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const read = vi.fn(async (id: string): Promise<PictureRead> => {
      if (id === "gone") throw new Error("engine gone");
      return id === "drawing" ? svg : { outcome: "refused" };
    });
    const store = new PictureStore(read);
    const told = vi.fn();
    store.subscribe(told);

    store.want(["refused", "drawing", "gone", ""]);
    await landed();
    store.want(["refused", "drawing", "gone"]);
    await landed();

    expect(read).toHaveBeenCalledTimes(3);
    expect(store.get().size).toBe(0);
    expect(decoded).toHaveLength(0);
    expect(told).not.toHaveBeenCalled();
    expect(warned).toHaveBeenCalledTimes(1);
  });
});
