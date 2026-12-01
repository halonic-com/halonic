# studio-click-test.home-needs-you-step

- Status: active
- Since: unreleased
- Source: HAL-22439, from Nora's review of #7406 (HAL-21421): no click step visited Home or named `inbox.home`

When the click test has four or more items waiting in the open workspace's Inbox, the click test shall open Home and read Needs you. It shall fail the step as `NO_NEEDS_YOU` when Needs you doesn't show, as `FEW_WAITING` when "See all N in Inbox" names fewer than four, as `NEEDS_YOU_ROWS` when Needs you doesn't show exactly three rows, as `NO_SEE_ALL` when no "See all N in Inbox" shows, and as `SEE_ALL_NO_INBOX` when pressing it doesn't open the Inbox's list. It shall start four Support reply runs from the Inbox's New request, which wait at their review step, because Home lists the open workspace's waiting runs and not Paperclip's cards; it needs no Paperclip. It shall run after the Runs list's filters, which read the wait card's run, and leave its runs waiting. It shall start them in a wide window, because the narrow one opens New request as a sheet with no request form, and fail the step as `NO_INBOX` when the Inbox doesn't open, as `NO_REQUEST_FORM` when New request shows no form, and as `NO_SEND` when the form has no Send. It shall wait for each request's row to join the Inbox's list column before sending the next, because the form ignores a Send while a request starts, and fail the step as `REQUEST_NOT_STARTED` when one doesn't start.

## Examples

- Given four Support reply runs waiting, Home's Needs you showing three rows and "See all 4 in Inbox", and pressing it opens the Inbox's list,
  then the step passes.
- Given Needs you showing three rows and no "See all N in Inbox",
  then the step fails as `NO_SEE_ALL`.
- Given "See all 3 in Inbox",
  then the step fails as `FEW_WAITING`.
- Given Needs you showing four rows,
  then the step fails as `NEEDS_YOU_ROWS`.
- Given a Send that starts no run,
  then the step fails as `REQUEST_NOT_STARTED`.
