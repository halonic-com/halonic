# paperclip.seats-forecast-empty-alert

- Status: active
- Since: unreleased
- Source: HAL-22450; the forecast job (`paperclip.seats-forecast-job`) went empty for a day because `seats.read` stopped storing readings, and nothing said so

When `seats.forecast` finds no seat window to forecast while at least one seat in the settings has a stored reading, it shall log one error that says the forecast reads only good readings of the last 24 hours and gives the age in hours of the newest good stored reading of those seats, or, when none of them has a good stored reading, says so; with no seat folder, account, connection id or agent name.

## Examples

- Given a made-up seat whose newest stored reading, a good one, is 25 hours old,
  when `seats.forecast` runs,
  then it logs 0 seat windows and one error saying the newest good reading is 25.0 hours old.
- Given that seat's newest reading failed 6 minutes ago and its newest good one is 25 hours old,
  when `seats.forecast` runs,
  then the error gives 25.0 hours.
- Given three made-up seats: one whose newest good reading is 30 hours old, one 25 hours old, and one with only failed readings,
  when `seats.forecast` runs,
  then the error gives 25.0 hours, the newest good reading across the seats.
- Given that every stored reading of the seat failed,
  when `seats.forecast` runs,
  then the error says no seat has a good stored reading.
- Given no stored reading, or stored readings only of a seat the settings don't list,
  when `seats.forecast` runs,
  then it logs no error.
- Given a seat window to forecast,
  when `seats.forecast` runs,
  then it logs no error.
