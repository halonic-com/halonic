# router.outcome-export

- Status: active
- Since: unreleased
- Source: HAL-18652; architecture note section 6 on HAL-16984, the cost export from HAL-16999 (`router.run-outcome`)

When the cost export reads pages of Paperclip run records, it shall write each `route_outcomes` row the run-outcome export gives to the router's SQLite store, at most once per run however often the run is read, and count every run it skips by reason.

## Examples

- Given two pages of run records, the first with a run that never started and a routed run, the second with the same routed run again,
  when the export reads them,
  then the store holds one row, for the routed run, and the pass counts one added, one known and one `not-started`.
- Given the same two pages read in a second pass,
  when the export reads them,
  then the store adds no row.
- Given a routed run's row with a drift flag and no training evidence,
  when the store writes it and reads it back,
  then the row reads back unchanged.
