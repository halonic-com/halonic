/** How many problems a client keeps; older ones are only counted. */
export const keptProblems = 100;

/**
 * The newest problems of a connection, with a count of the older ones it
 * dropped, so a chatty other side (a stray `console.log` on stdout writes one
 * unreadable line each time) can't grow it for the life of the connection.
 */
export class ProblemLog {
  private readonly kept: string[] = [];
  private droppedCount = 0;

  /** Adds a problem, dropping the oldest one past {@link keptProblems}. */
  add(problem: string): void {
    this.kept.push(problem);
    if (this.kept.length > keptProblems) {
      this.kept.shift();
      this.droppedCount += 1;
    }
  }

  /** The kept problems, oldest first. */
  get problems(): readonly string[] {
    return [...this.kept];
  }

  /** How many older problems were dropped. */
  get dropped(): number {
    return this.droppedCount;
  }
}
