# studio-click-test.pointer-clicks

- Status: active
- Since: unreleased
- Source: HAL-22416, asked for on HAL-21419: the driver could press buttons and keys, but not make the Ctrl-click or the middle click that opens a rail entry in a new tab (`shell.rail-new-tab`)

When a step asks the driver for a Ctrl-click on the first element an XPath finds, the driver shall find the element and send WebDriver one set of actions in which Ctrl goes down, the mouse moves onto the element's middle and presses and lets go of its main button (button 0), and Ctrl comes up, and shall then release the actions, so no key or button stays held for the steps after it. When a step asks for a middle click, the driver shall send the same move with the middle button (button 1), which the page hears as `auxclick`, with the mouse alone in the actions, and shall release the actions likewise. When a step asks for a right click, the driver shall send the same move with the right button (button 2), which the page hears as `contextmenu`, with the mouse alone in the actions, and shall release the actions likewise. In the actions the keyboard and the mouse shall act in turn, each pausing while the other acts, and keys held together shall come up in reverse order. The move shall name the element under the W3C element name and under the older `ELEMENT` name, since the attached msedgedriver may answer with either (click run 45625816001; `readElement` in `src/webdriver.ts` reads both). If WebDriver finds no element, then the driver shall throw WebDriver's error and send no actions. If WebDriver refuses the actions, then the driver shall still release them, since Ctrl may already be down when the move is refused, and shall throw WebDriver's error.

## Examples

- Given a button the XPath finds as element `e1`,
  when a step Ctrl-clicks it,
  then the driver posts actions with a keyboard (Ctrl down, three pauses, Ctrl up) and a mouse (a pause, a move onto `e1`, button 0 down and up, a pause), then deletes the actions.
- Given the same button,
  when a step middle-clicks it,
  then the driver posts actions with the mouse alone (a move onto `e1`, button 1 down and up), then deletes the actions.
- Given the same button,
  when a step right-clicks it,
  then the driver posts actions with the mouse alone (a move onto `e1`, button 2 down and up), then deletes the actions.
- Given a click with Ctrl and Shift held,
  then Ctrl goes down first and comes up last, and the keyboard and the mouse have as many ticks as each other.
- Given an XPath that finds nothing,
  when a step Ctrl-clicks it,
  then the driver throws `no such element` and posts no actions.
- Given a button that leaves the page after the XPath found it,
  when a step Ctrl-clicks it and WebDriver refuses the actions as `stale element reference`,
  then the driver deletes the actions and throws `stale element reference`.
