# messenger.activity-steps-list-header

- Status: active
- Since: unreleased
- Source: Noah's design check on HAL-21855 and Liam's review of halonic#7210; built on HAL-18567.

While a run's list of steps shows, the activity panel, building on `messenger.activity-steps`, shall lead its header with **‹ Activity** in place of **‹ Channel** or a narrow window's **‹ Chief**, one back link per level, and title the header "Commands and thinking". **‹ Activity** shall take the focus as the list opens, and going back shall put the header's title back and the focus on the link that opened the list. A thought shall offer **Show all** only when its clamp cuts it.

## Examples

- Given Liam working on ACME-9, whose run has 5 steps,
  when the person picks "All 5 steps ›",
  then the header reads "‹ Activity" and "Commands and thinking", with the focus on **‹ Activity**.
- Given a thought that fits in its 2 lines,
  when the panel shows it,
  then no **Show all** shows under it.
