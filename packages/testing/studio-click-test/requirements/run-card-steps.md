# studio-click-test.run-card-steps

- Status: active
- Since: unreleased
- Source: HAL-19002 (PR 4 of Liam's approved plan, 27 Nov: kinds 2 and 9)

The click test shall check an "ask first" tool call, a secret proposal and a join request as card steps (`studio-click-test.card-steps`), right after the decision's card step. These kinds seed their copies as said here, not on a task of their own:

- For a **tool call**, the board shall add a policy that makes Paperclip's built-in `mcp-remote-fixture:echo` tool require approval, and the seeded agent shall call it once per surface in one run, through Paperclip's tool gateway, with the copy's prompt as its `message`. Each call posts a confirmation on the agent's chat.
- For a **secret proposal**, the seeded agent shall propose one secret per surface in one run, with the copy's prompt as its reason and a placeholder value.
- For a **join request**, the board shall add a CEO agent, since Paperclip approves a join only in a company with an active CEO, and make an agent invite, which the seed shall accept with the copy's prompt as the agent's name. A join request comes from no agent of the company, and the Messenger shows a chat agent's own items alone, so the step shall answer it in the Inbox only.

Tool calls and secret proposals carry no idempotency key, and answering them wakes the agent again, so the run that reads the agent's cards file shall empty it, and the seed shall write the batch again before each wake it sends.

A tool call and a secret proposal sit on the agent's chat, which the Inbox's task list leaves out, so the Inbox bundles the agent's open ones into one row, "2 cards from Acme Clicky", and the step shall open the rows that name the agent until one shows the copy's prompt, as for a decision (`studio-click-test.approval-card-steps`). Each copy of a tool call shall show Halonic's own tool line, "Tool: Remote fixture echo", or the surface fails as `NO_DETAILS`; Paperclip's own prompt ("Approve Remote fixture echo?") and details name the tool too, so only that line fails without Halonic's. The step finds each copy by the prompt in the call's arguments, which Paperclip's details show as well. After each Approve the step shall say yes in the shell's "Approve this?", or fail the surface as `NO_SHELL_CONFIRMATION`. The step shall then read the copy back by its id through the test Paperclip's API, with a waiting join request counting as pending.

The kinds it checks:

1. **Tool call**: Approve action in the Inbox, Reject action in the Messenger. Paperclip has the copies `accepted`, with the tool run (`toolAction.status` `executed`), and `rejected`.
2. **Secret proposal**: Approve in the Inbox, Reject in the Messenger. Paperclip has the copies `approved` and `rejected`.
3. **Join request**: Approve in the Inbox. Paperclip has it `approved`.

## Examples

- Given the tool step's two calls, both on the agent's chat,
  then the seed finds each copy by the `message` in its arguments.
- Given a tool call whose Inbox copy shows Paperclip's "Approve Remote fixture echo?" but not "Tool: Remote fixture echo",
  then the tool step fails as `NO_DETAILS`, noting "Inbox:".
- Given a run that emptied the cards file without the proposals coming,
  then the seed writes the batch again before it wakes the agent again.
- Given a secret proposal whose two copies the Inbox bundles into "2 cards from Acme Clicky",
  then the secret step opens that row and finds its Inbox copy there.
- Given a join request,
  then its step answers in the Inbox and opens no Messenger window.
