# quick-ask.offline

- Status: active
- Since: unreleased
- Source: HAL-19522, the offline states designed on HAL-19384 for the approved box (words checked on HAL-19391)

While the picked agent's source isn't online, the quick-ask box shall show a still amber dot and
"{source} is offline" on the right of the hint row, and shall still take typing and **Ask**. While
an agent's source isn't online, the agent picker shall show "Offline" with a still amber dot in
place of what the agent is doing, and the agent shall still be pickable. If the agent's source goes
offline after a question was sent and before it is answered, the box shall show a still amber dot
and "Lost the connection to {source}. The answer will still show up in your chat with {agent}." in
place of the working line, without the line saying that the box can close. When the source is
online again, the box shall show the working line again while the agent works.

## Examples

- Given Chief's source "Paperclip · Acme" offline,
  when the box opens on Chief,
  then the hint row says "Paperclip · Acme is offline", and asking anyway shows "Not sent".
- Given Liam's source offline,
  when the person opens the picker,
  then Liam's row says "Offline" with an amber dot, and Enter on it picks Liam.
- Given Chief working on a question,
  when Paperclip · Acme goes offline,
  then the working line gives way to "Lost the connection to Paperclip · Acme. The answer will
  still show up in your chat with Chief." alone, and the working line comes back once the source
  is online.
