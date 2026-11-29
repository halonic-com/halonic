# studio-click-test.connection-card-step

- Status: active
- Since: unreleased
- Source: HAL-21370 (item 10 of the board's acceptance list on HAL-19002: "Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with")

The click test shall check a request to connect an app, Paperclip's `connection_intent` card, right after the join request's card step and needing Connect Paperclip. The seeded agent shall ask to connect one app per surface in one run, GitHub for the Inbox and Linear for the Messenger, through its run's connection tools: the agent's command (`card-agent.ts`) posts `{ "service": "<id>" }` to the address in `PAPERCLIP_RUNTIME_TOOLS_CONNECTION_REQUEST_URL` with the token in `PAPERCLIP_RUNTIME_TOOLS_TOKEN`, and answers as refused in a run that has neither. Paperclip posts each card on the run's task, the agent's chat. A person's comment on that task expires such a card, and each wake of the agent is one, so the seed shall take only a card that is still pending, the newest whose payload names the app.

The step shall open the Inbox's copy in the main window from the rows that name the agent, as for a tool call (`studio-click-test.run-card-steps`), and the Messenger's in the agent's chat. On each surface it shall wait for the copy's prompt, "Acme Clicky asks to connect GitHub" or "Acme Clicky asks to connect Linear", or fail the surface as `NO_CARD`. In the innermost card that holds the prompt, it shall fail the surface as `NO_ANSWER_IN_PAPERCLIP` unless the card says "Answer in Paperclip", and as `ANSWER_OFFERED` when the card has a button, a reply field or any other control. It shall try both surfaces even when the first fails, and name the surface in each note. It clicks nothing on the cards, so it shall then read both copies back through the test Paperclip's API and fail as `NOT_PENDING` unless both are still pending. A seed that fails shall fail the step as `NOT_SEEDED`.

## Examples

- Given an Inbox and a chat that each show their copy with "Answer in Paperclip" and no control,
  then the step passes, and the test Paperclip still has both requests pending.
- Given an Inbox copy that shows a reply field and **Send answer**,
  then the step fails as `ANSWER_OFFERED`, noting "Inbox:".
- Given a chat copy that says "Open in Paperclip" instead,
  then the step fails as `NO_ANSWER_IN_PAPERCLIP`, noting "Messenger:".
- Given an Inbox whose rows never show "Acme Clicky asks to connect GitHub",
  then the step fails as `NO_ROW`, and still checks the chat's copy.
- Given a Paperclip that has the Messenger's request expired after both copies showed,
  then the step fails as `NOT_PENDING`, noting "Messenger: Paperclip has the request expired."
- Given a first run whose two cards a second wake expired,
  then the seed takes the second run's pending cards.
- Given an agent that never posts the requests,
  then the step fails as `NOT_SEEDED`.
