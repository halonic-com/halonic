# messenger.team-list

- Status: active
- Since: unreleased
- Source: HAL-20673 rail flows, line 2a ("Team becomes Messenger's list, one row per agent, with its status"); HAL-21406 flow check, item 3; HAL-21416

While the Studio window's list column shows the Messenger's list (`messenger.framed-list`, from a window 900px wide) and no chat search is open, the Messenger shall show the Team below the chats, in place of the sidebar's Team group, under the heading "Team": one row for each agent the listed chats' sources know, each once, in the order of their names, with the agent's picture or initial, its name and what it is doing, in the words of the chat's header ("Working", "Idle", "Waiting", "Paused"; nothing for an activity the source can't name). While the list holds chats of more than one source, each row shall also name its agent's source, as a chat's row does. When the person picks an agent's row, the Messenger shall open that agent's chat, as the chat's own row does. While the list holds no chat with an agent, its row shall show the same parts with nothing to press. While a chat search is open, or the list holds no chat, the Messenger shall show no Team. Where the Messenger draws its list itself, in its own window or in a Studio window narrower than 900px, it shall show the chats alone, with no Team. The Team's rows shall not count as chats: Leave puts the focus on a chat's row, never on a Team row.

## Examples

- Given chats with Chief, Kim and Mara, Kim working and the others idle,
  when the Studio window 1280px wide shows Messenger's list in its list column,
  then below the chats it shows "Team" with Chief "Idle", Kim "Working" and Mara "Idle", in that order.
- Given the same list in the Studio window's list column,
  when the person picks Kim's row under "Team",
  then Kim's chat opens in the page.
- Given a channel with Chief and Writer and a chat with Chief only,
  when the Messenger's list shows,
  then the Team lists Chief and Writer, and Writer's row has nothing to press.
- Given the same list,
  when the person searches the chats for "Kim",
  then the list shows what the search found and no Team.
- Given the same chats in the Messenger's own window,
  when its list shows,
  then it lists the chats alone, with no Team.
- Given the window's list column lists Kim, Chief and the Design channel last,
  when the person leaves Design,
  then the focus goes to Chief's chat row, not to a Team row.
- Given chats with Kim in the Acme source and Kim in the Globex source,
  when the Messenger's list shows,
  then the Team shows two rows named Kim, one naming Acme and one naming Globex.
