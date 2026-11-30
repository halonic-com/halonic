# agent-host.engine-run-version

- Status: active
- Since: unreleased
- Source: HAL-22229 (Run and Run now on the desktop's background engine read the files from engine start); `app.runs-read-latest-version`, `app.run-records-its-version`

When the engine role starts a run for a start that names no version, such as Studio's Run or Run now, it shall start it on the version a routine tick would start at that moment (`versions.routines.runVersion()`), so a change saved or committed after the engine opened reaches the next run and the run's `run.started` records that version. A start that names a version shall start on that version. If no version is live, then the engine role shall start no run and fail the start.

## Examples

- Given an engine opened with history off,
  when `providers/mock.yaml` is saved with a new reply and Run now is pressed,
  then the run starts on the saved files as they are now.
- Given a start that names `{"reads":"saved-files"}`,
  when it reaches the engine role,
  then it starts on that version without reading the live one.
- Given a repository with no commit yet,
  when Run is pressed,
  then no run starts and the start fails.
