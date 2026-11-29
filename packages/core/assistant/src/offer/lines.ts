/**
 * Finds the 1-based line that holds a character offset. The line starts are
 * worked out once, so placing many leaks in a large file stays fast.
 */
export class LineIndex {
  /** The offset where each line starts, in order. */
  private readonly starts: number[] = [0];

  constructor(text: string) {
    let newline = text.indexOf("\n");
    while (newline !== -1) {
      this.starts.push(newline + 1);
      newline = text.indexOf("\n", newline + 1);
    }
  }

  /** A binary search for the last line that starts at or before the offset. */
  lineAt(offset: number): number {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((this.starts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low + 1;
  }
}
