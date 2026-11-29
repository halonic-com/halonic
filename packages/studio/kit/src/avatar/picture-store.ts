/** One picture's bytes as the engine read them, or a refusal; the shape of `AgentMessaging.readAttachment`'s answer. */
export type PictureRead =
  | { readonly outcome: "read"; readonly bytes: Uint8Array; readonly type: string }
  | { readonly outcome: "refused" };

/** Each decoded picture, by the ID it was read with. */
export type Pictures = ReadonlyMap<string, ImageBitmap>;

/** The picture types drawn: never SVG, a document that can hold script, and no GIF. */
const pictureTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

/** No pictures: what a store holds before a read lands, and after its last view has gone. */
const noPictures: Pictures = new Map();

/**
 * Pictures read and decoded once each, for every view that shows them, however many there are and
 * whichever of them comes or goes: the Messenger's chat list in the window's list column and its
 * page share one (`messenger.agent-pictures`). A view listens with `subscribe` and asks with
 * `want`; `usePicturesFrom` does both.
 *
 * The pictures last while any view listens. Once the last one stops, they are closed and the
 * store starts over, so a later view reads them again, and one that was refused or didn't decode
 * is tried again then, not before. A read still on its way when the last view stops is kept for a
 * view that listens before it lands, as React's strict mode does, and closed otherwise.
 *
 * @example
 * const store = new PictureStore((avatar) => messaging.readAttachment(avatar));
 * const pictures = usePicturesFrom(store, avatars);
 */
export class PictureStore {
  private readonly read: (id: string) => Promise<PictureRead>;
  private pictures: Pictures = noPictures;
  private readonly asked = new Set<string>();
  private readonly onTheirWay = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor(read: (id: string) => Promise<PictureRead>) {
    this.read = read;
  }

  /** The pictures read so far; the same map until one more lands or the last view goes. */
  get(): Pictures {
    return this.pictures;
  }

  /** Reads each of `ids` that wasn't asked for yet; one asked for before starts nothing. */
  want(ids: readonly string[]): void {
    for (const id of ids) {
      if (id === "" || this.asked.has(id)) continue;
      this.asked.add(id);
      this.onTheirWay.add(id);
      void decodePicture(this.read, id).then((picture) => this.landed(id, picture));
    }
  }

  /** Calls `listener` whenever a picture lands. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.startOver();
    };
  }

  /** Closes every picture. Only a read still on its way stays asked for, so it isn't read twice. */
  private startOver(): void {
    for (const picture of this.pictures.values()) picture.close();
    this.pictures = noPictures;
    for (const id of [...this.asked]) {
      if (!this.onTheirWay.has(id)) this.asked.delete(id);
    }
  }

  private landed(id: string, picture: ImageBitmap | undefined): void {
    this.onTheirWay.delete(id);
    if (this.listeners.size === 0) {
      // Nobody is left to draw it: the next view reads it again.
      this.asked.delete(id);
      picture?.close();
      return;
    }
    if (picture === undefined) return;
    this.pictures = new Map(this.pictures).set(id, picture);
    for (const listener of [...this.listeners]) listener();
  }
}

/** The decoded picture, or `undefined` for a refused read, another type or bytes that don't decode. */
async function decodePicture(
  read: (id: string) => Promise<PictureRead>,
  id: string,
): Promise<ImageBitmap | undefined> {
  try {
    const answer = await read(id);
    // A refusal (offline, signed out, too large) leaves the initial; the source's line says why.
    if (answer.outcome !== "read" || !pictureTypes.has(answer.type)) return undefined;
    return await createImageBitmap(new Blob([new Uint8Array(answer.bytes)], { type: answer.type }));
  } catch (error) {
    console.warn("Studio couldn't show a picture:", error);
    return undefined;
  }
}
