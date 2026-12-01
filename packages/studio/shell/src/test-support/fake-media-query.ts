/** Pixels in an `em` of a media query: the browser's default font size. */
const pixelsPerEm = 16;

/**
 * A `window.matchMedia` for tests, which jsdom lacks: a `(width < Npx)` query matches while the
 * fake width is below N, a `(height <= Nem)` query while the fake height is at most N em, and
 * `resize` tells the listeners, as a browser does. Any other query never matches.
 */
export class FakeMediaQueries {
  private width: number;
  private height: number;
  private readonly listeners = new Set<() => void>();

  constructor(width: number, height = 800) {
    this.width = width;
    this.height = height;
  }

  /** Puts this fake in place of `window.matchMedia`; returns a function that takes it out. */
  install(): () => void {
    const original = window.matchMedia;
    window.matchMedia = (query) => this.match(query);
    return () => {
      window.matchMedia = original;
    };
  }

  /** Changes the window's width, and its height when given, and tells every listener. */
  resize(width: number, height = this.height): void {
    this.width = width;
    this.height = height;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private match(query: string): MediaQueryList {
    const listeners = this.listeners;
    const media = { media: query, matches: this.matches(query) } as MediaQueryList;
    media.addEventListener = (_type: string, listener: unknown) => {
      listeners.add(listener as () => void);
    };
    media.removeEventListener = (_type: string, listener: unknown) => {
      listeners.delete(listener as () => void);
    };
    return media;
  }

  private matches(query: string): boolean {
    const below = /\(width < (\d+)px\)/.exec(query)?.[1];
    if (below !== undefined) return this.width < Number(below);
    const atMost = /\(height <= (\d+)em\)/.exec(query)?.[1];
    if (atMost !== undefined) return this.height <= Number(atMost) * pixelsPerEm;
    return false;
  }
}
