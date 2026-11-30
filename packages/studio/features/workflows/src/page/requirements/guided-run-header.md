# workflows.page.guided-run-header

- Status: active
- Since: unreleased
- Source: first-run-flow 3.3, 3.5 and 8b.5 (HAL-7985); first-run gap G5 (HAL-22363, HAL-22375)

While a run the first-run guide adds to shows on a workflow's page, the page header's **Run** shall be a secondary button, so the run card's **Open Inbox** is the one primary button. Without a guided run it stays primary. When every model call of the run shown in the run card went to the built-in test model (`runs.sample-chip`), the card shall show the "Sample answers" chip beside the run's status chip, such as **Needs you**; a run on a real model, or one that made no model call, shall carry no chip.

## Examples

- Given the first run's run waits on the person, then the header's Run is secondary and Open Inbox is primary.
- Given no guide, then the header's Run is primary.
- Given a waiting run whose one model call went to `mock`, then its card shows "Needs you" and "Sample answers".
- Given a waiting run whose model call went to Anthropic, then its card shows no "Sample answers".
