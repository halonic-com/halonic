# first-run.code-folder-offer

- Status: draft
- Since: unreleased
- Source: HAL-22574 (plan approved on the task); HAL-22568 plan, decision 7; HAL-20673 rail flows, line 18, and the board's wording in item 7

While Get set up would show (`first-run.own-card`) and the open folder is a code folder that holds no item of a registered kind, the First Run feature shall fill Home's Get set up section with one row, **Add an agent to this folder**, with the hint "Give it a name and say what it should do." and a plus, not a number, in its circle (`kit.setup-steps-mark`), in place of the three steps. When the row is opened, the First Run feature shall start a new chat whose box holds "Add an agent to this folder", unsent, and open it in Home's content pane (`shell.home-open-chat`); where Home has no content pane, as on a phone, it shall open the new chat in the side panel, the way a phone opens chats. If the chat can't start, then the section shall show a danger toast "Couldn't start a chat." with the reason. Once the folder holds an item, the next visit to Home shall show the three steps. Where the app can't read the folder's items, or the Assistant gives no way to start a chat, Get set up shall show the three steps. If the folder's items can't be read, then Get set up shall show the three steps and report the error.

## Examples

- Given an Acme code folder with no `.halonic/` items,
  when Home opens,
  then Get set up shows one row, "Add an agent to this folder", with a plus, not "1", in its circle.
- Given the same folder in a 1280px window,
  when the row is opened,
  then a new chat opens in Home's content pane, its box holding "Add an agent to this folder", and nothing is sent.
- Given the same folder on a phone,
  when the row is opened,
  then a new chat opens in the side panel, its box holding "Add an agent to this folder".
- Given an Acme code folder with `.halonic/agents/clerk.agent.yaml`,
  when Home opens,
  then Get set up shows the three steps.
- Given a workspace project,
  when Home opens,
  then Get set up shows the three steps.
