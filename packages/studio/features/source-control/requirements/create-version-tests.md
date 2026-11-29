# source-control.create-version-tests

- Status: active
- Since: unreleased
- Source: HAL-14881 (T9 follow-up); ux-checklists-t8-t9 (HAL-1360) part 2, 2.6 (CHECK Tests); req-source-control (HAL-110) SC 4; T7 test results (HAL-1300)

When Create version holds workflows whose tests have a last known result, the dialog shall show the tests line under What's in it: "All 3 tests pass" when all passed ("The test passes" for one), or "1 of 3 tests fail" in danger text when any failed, with **Run again** while the app can run the tests. The result shall be the last known one, read from the workflows' tests: opening the dialog shall never start tests. **Run again** shall run the tests of the version's workflows and show their new result. Failing tests shall warn and never block Create version. With no known result, no workflow with tests, or no app support for tests, there shall be no line. The line shall follow the ticked items.

## Examples

- Given the version holds "Answer mail", whose 3 tests passed when they last ran,
  when the person opens Create version,
  then the dialog says "All 3 tests pass · Run again" and no tests run.
- Given one of the 3 tests failed,
  then the line says "1 of 3 tests fail" in danger text, and Create version still creates the version.
- Given the person presses Run again,
  then the tests run and the line shows their new result.
- Given the version holds no workflow with tests, or the app provides no tests,
  then the dialog shows no tests line.
