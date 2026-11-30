# messenger.activity-steps-details

- Status: active
- Since: unreleased
- Source: Liam's review of halonic#7187, Noah's design check on HAL-21855 and Nina's words check on HAL-21856; built on HAL-18567.

The activity panel, building on `messenger.activity-steps`, shall offer "All N steps ›" from a run's first step, since the preview cuts a long command at 2 lines. When the one read of an ended run's steps fails, the **Last run** card shall say "Couldn't read the commands." with **Try again**. A command shall show in a box as one block of text, so it reads in order in right-to-left text, and a screen reader shall hear "Hidden" in place of a hidden value's "•••". Repeated Paperclip task steps shall show their count: "Read 3 Paperclip tasks", and "Read a Paperclip task" for one.

## Examples

- Given Liam working on ACME-9, whose run has run `pnpm test` and nothing else,
  when the person looks at his activity panel,
  then it shows that step and "All 1 step ›".
- Given Liam's last run ended and the read of its steps failed,
  when the person looks at his activity panel,
  then the **Last run** card says "Couldn't read the commands." with **Try again**.
