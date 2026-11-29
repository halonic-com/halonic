import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type PictureRead, PictureStore, type Pictures } from "./picture-store.ts";

/**
 * Reads each of `ids` once with `read` and decodes it for `Avatar`'s `picture`, while the caller is
 * mounted (`inbox.picture-badge`): a later render with the same IDs reads nothing again, and one
 * that was refused or didn't decode isn't tried again until the caller mounts again, so its initial
 * stays.
 * The pictures are closed on unmount. The Inbox reads the pictures of the agents who ask with it.
 * Views that come and go apart from each other share a {@link PictureStore} instead, through
 * {@link usePicturesFrom}.
 *
 * @example
 * const avatars = agents.flatMap((agent) => agent.avatar ?? []);
 * const pictures = usePictures((avatar) => messaging.readAttachment(avatar), avatars);
 */
export function usePictures(
  read: (id: string) => Promise<PictureRead>,
  ids: readonly string[],
): Pictures {
  // The latest `read`, so a caller's new arrow function each render starts no read.
  const reader = useRef(read);
  reader.current = read;
  const [store] = useState(() => new PictureStore((id) => reader.current(id)));
  return usePicturesFrom(store, ids);
}

/**
 * The pictures `store` holds, with each of `ids` read once for all the views that show it
 * (`messenger.agent-pictures`); the caller draws again when one lands. The store closes its
 * pictures once the last view that reads it unmounts.
 *
 * @example
 * const pictures = usePicturesFrom(picturesOf(messenger), avatars);
 */
export function usePicturesFrom(store: PictureStore, ids: readonly string[]): Pictures {
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const get = useCallback(() => store.get(), [store]);
  const pictures = useSyncExternalStore(subscribe, get, get);

  // One line per ID, so a new render with the same IDs starts nothing.
  const wanted = [...new Set(ids)].join("\n");
  useEffect(() => {
    store.want(wanted.split("\n"));
  }, [store, wanted]);

  return pictures;
}
