/** Calls `listener` whenever the page's window comes to the front; returns a function that stops it. */
export function focusOf(window: object, listener: () => void): () => void {
  if (!(window instanceof EventTarget)) return () => {};
  window.addEventListener("focus", listener);
  return () => window.removeEventListener("focus", listener);
}

/**
 * Calls `listener` whenever the page's window comes to the front: it takes the focus, or its page
 * shows again after it was hidden, as a phone's browser brings a page back without a focus. Both
 * can come for one move, so the listener must not mind a second call. Returns a function that
 * stops it.
 *
 * @example
 * const stop = frontOf(window, () => facts.readAgain());
 */
export function frontOf(window: object, listener: () => void): () => void {
  const stopFocus = focusOf(window, listener);
  const page = "document" in window ? window.document : undefined;
  if (!(page instanceof EventTarget)) return stopFocus;
  const shown = () => {
    if ("visibilityState" in page && page.visibilityState === "visible") listener();
  };
  page.addEventListener("visibilitychange", shown);
  return () => {
    stopFocus();
    page.removeEventListener("visibilitychange", shown);
  };
}

/** The window's local storage, or `undefined` when it has none or won't give it. */
export function storageOf(window: object): Storage | undefined {
  try {
    return "localStorage" in window ? (window.localStorage as Storage) : undefined;
  } catch {
    return undefined;
  }
}
