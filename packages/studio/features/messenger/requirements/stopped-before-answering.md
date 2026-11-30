# messenger.stopped-before-answering

- Status: active
- Since: unreleased
- Source: plan "Messenger live replies" (HAL-18743, sections 2 and 4: "Chief stopped before answering"), approved by the board on 25 Nov at 18:46; task HAL-18758

When the conversation's source says no started run of its agent goes on (`agentWorking` is `false`), the person's message is the newest message that isn't automatic, a run of the agent picked that message up (`readAt`), and an automatic note from the agent came after it, the Messenger shall show "<Agent> stopped before answering" under the conversation's messages, with **Show activity** while the activity panel is closed. The automatic notes shall stay in the chat. The line shall not show while the agent's run goes on or waits in the queue, once the agent answered, while the person searches the conversation, while a message of the person's is on its way, while the source isn't online, or when the source can't tell whether the agent works. A screen reader shall hear the line once when it appears.

## Examples

- Given Chief's run on the board's "Is 0.3 ready?" gave the progress notes "On it. Checking the build." and "The build passed, so probably yes.",
  when the run ends without an answer,
  then both notes stay, and "Chief stopped before answering" shows under them instead of "Chief is typing…".
- Given the same chat,
  when Chief answers "Confirmed: 0.3 is ready.",
  then the line goes away.
- Given the board's "Thanks" with no automatic note after it,
  when no run of Chief's goes on,
  then no line shows.
- Given the board's "Is 0.3 ready?" with the receipt "On it." after it,
  when Chief's run still waits in the queue,
  then no line shows.
