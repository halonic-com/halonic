# messenger.activity-steps-follow

- Status: active
- Since: unreleased
- Source: the commands-and-thinking document on HAL-18568 (revision 1), acceptance rows P6.2, P6.3 and P6.20 on HAL-20218; built on HAL-18567.

While a run's list of steps shows, the activity panel, building on `messenger.activity-steps`, shall open the list at its newest step and jump to each new step as it comes, never scrolling smoothly, with the new step fading in over 120 ms and no rise, or at once with reduced motion. Once the person scrolled up from the end, the list shall stop following and show **Jump to newest ↓**, the same pill as the chat's, which takes the person back to the newest step. Opening and closing the list shall cross-fade the panel's body over 200 ms, or 120 ms with reduced motion.

## Examples

- Given Liam working on ACME-9 and his list of steps open at its end,
  when his run adds a step,
  then the list shows it and stays at the end.
- Given the person scrolled up Liam's list of steps,
  when his run adds a step,
  then the list stays put and **Jump to newest ↓** shows; picking it goes to the newest step.
