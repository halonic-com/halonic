import { Button } from "@halonicjs/studio-kit";
import { useEffect, useRef, useState } from "react";
import type { TestTally, VersionTests } from "../api.ts";
import { versionWords } from "../changes-words.ts";

/** Props for {@link TestsLine}. */
export interface TestsLineProps {
  readonly tests: VersionTests | undefined;
  /** The paths of the version's ticked items, whose workflows' tests the line counts. */
  readonly paths: readonly string[];
}

/**
 * Create version's tests line (checklist part 2, 2.6): the last known result of the version's
 * workflow tests, "3/3 tests pass" or, in danger text, "1 of 3 tests fail", with **Run again**
 * while the app can run them. Opening the dialog never starts tests, and failing tests warn but
 * never block. With no known result, or no one providing the tests, there is no line.
 */
export function TestsLine({ tests, paths }: TestsLineProps) {
  const key = paths.join("\n");
  const [tally, setTally] = useState<TestTally>();
  const [running, setRunning] = useState(false);
  // The ticked items now, so a Run again that ends after they changed drops its result.
  const currentKey = useRef(key);
  currentKey.current = key;

  useEffect(() => {
    if (tests === undefined) return;
    let current = true;
    setTally(undefined);
    tests.lastResult(key === "" ? [] : key.split("\n")).then(
      (result) => current && setTally(result),
      // A result the app couldn't read is no known result: no line.
      () => current && setTally(undefined),
    );
    return () => {
      current = false;
    };
  }, [tests, key]);

  if (tests === undefined || tally === undefined || tally.total === 0) return null;
  const runAgain = tests.runAgain;

  async function run() {
    if (runAgain === undefined || running) return;
    setRunning(true);
    try {
      const result = await runAgain(paths);
      if (currentKey.current === key) setTally(result ?? tally);
    } catch {
      // The last known result still stands.
    } finally {
      setRunning(false);
    }
  }

  const failed = tally.total - tally.passed;
  return (
    <p className="flex items-center gap-2">
      <span role="status">
        {failed === 0 ? (
          <span>{versionWords.testsPass(tally.passed, tally.total)}</span>
        ) : (
          <span className="text-danger">{versionWords.testsFail(failed, tally.total)}</span>
        )}
      </span>
      {runAgain === undefined ? null : (
        <>
          <span aria-hidden="true">·</span>
          <Button variant="ghost" size="sm" busy={running} onClick={() => void run()}>
            {versionWords.runAgain}
          </Button>
        </>
      )}
    </p>
  );
}
