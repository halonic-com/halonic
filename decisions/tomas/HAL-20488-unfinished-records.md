# Decision: an unfinished action record is deleted 90 days after its newest event

- Approval: /HAL/issues/HAL-20488 (Liam's OK on the port's wording)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:nsoOYHwHOjXNw1mnfEuTIOjIN9gv3w4GQhtK+kGHHlYtnLgSrKWtA+TUU2wLD0RaOcqAe1ptgrpF1SHfAbB0BA==

The shell deleted a request's record 90 days after its first
`action.finished`. A record that never got one (Studio closed mid-stepper, a
crash) was kept forever, and it names private repositories and accounts. A
request expires at most 24 hours after it arrives, so a record whose newest
event is 90 days old can never run again: deleting it keeps "a request runs
at most once".

- `studio.src-tauri.crates.action-send.action-records` now deletes a record
  90 days after its first `action.finished`, or, when it has none, 90 days
  after its newest event, and gains an example for that.
- `ports.action-records` says the same in what the port's documentation
  states.

No test or `expect` is removed; `tests/records.rs` gains
`an_unfinished_record_is_deleted_ninety_days_after_its_newest_event`, which
checks both `read` and `sweep` a second before and at 90 days.

Nothing a user sees changes; the records folder only holds less.

## Covers

- studio.src-tauri.crates.action-send.action-records
- ports.action-records
