# kit.rail-button-new-tab

- Status: active
- Since: unreleased
- Source: HAL-21419, from the flow check on HAL-21406 (item 6); HAL-20673 rail flows, line 33; `kit.rail-button`

Where the kit's `RailButton` is given a way to open its app in a new tab (`onOpenInNewTab`), a Ctrl-click, a Cmd-click or a middle click on it shall call that in place of `onSelect`, and a plain click shall still call `onSelect`. Where it is given none, a Ctrl-click or a Cmd-click shall call `onSelect` as a plain click does, and a middle click shall do nothing. A middle click shall never follow the button's address, with or without a way to open a new tab.

## Examples

- Given a RailButton "Inbox" with `onOpenInNewTab`,
  when the user Ctrl-clicks it, Cmd-clicks it or middle-clicks it,
  then `onOpenInNewTab` is called each time and `onSelect` never.
- Given the same button,
  when the user clicks it with no key held,
  then `onSelect` is called and `onOpenInNewTab` isn't.
- Given a RailButton "Settings" without `onOpenInNewTab`,
  when the user Ctrl-clicks it,
  then `onSelect` is called; and when the user middle-clicks it, nothing is called.
- Given a RailButton "Library" with the address `#library`,
  when the user middle-clicks it,
  then the address isn't followed.
