# kit.rail-button-new-tab-key

- Status: active
- Since: unreleased
- Source: HAL-22641, from the words and accessibility check on HAL-22638 (WCAG 2.2 SC 2.1.1 Keyboard); `kit.rail-button-new-tab`

Where the kit's `RailButton` is given a way to open its app in a new tab (`onOpenInNewTab`), Ctrl Enter (Cmd Enter on a Mac) on the focused button shall call that in place of `onSelect`, once however long the keys are held, so the keyboard does what a Ctrl-click does (`kit.rail-button-new-tab`). Where it is given none, Ctrl Enter or Cmd Enter shall call `onSelect` as a Ctrl-click does. A plain Enter shall still call `onSelect`. While an input method is composing, Ctrl Enter shall do nothing.

## Examples

- Given a RailButton "Inbox" with `onOpenInNewTab`,
  when the user focuses it and presses Ctrl Enter or Cmd Enter,
  then `onOpenInNewTab` is called once each time and `onSelect` never.
- Given the same button,
  when the user presses Enter with no key held,
  then `onSelect` is called and `onOpenInNewTab` isn't.
- Given a RailButton "Settings" without `onOpenInNewTab`,
  when the user presses Ctrl Enter,
  then `onSelect` is called.
- Given a RailButton "Inbox" with `onOpenInNewTab`,
  when the user keeps Ctrl Enter held,
  then `onOpenInNewTab` is called once.
