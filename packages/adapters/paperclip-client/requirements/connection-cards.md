# paperclip-client.connection-cards

- Status: active
- Since: unreleased
- Source: board acceptance list on HAL-19002, item 10 ("Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with"); task HAL-21370

The Paperclip provider shall map a `connection_intent` card, Paperclip's card that asks to connect an app, to an inbox item whose question says who asks to connect which app: "_agent_ asks to connect _app_", from the card's `requestingAgentName` and `serviceName`, each on one line. When the card names no agent the question shall say "An agent", and when it names no app, "an app". The item shall have no options and no questions, and `answerElsewhere` with the site "Paperclip" (`ports.agent-messaging-answer-elsewhere`), whether or not the connection gives it a `webLink`, so apps show no way to answer it and say where it is answered. When the item has a `webLink`, its `answerElsewhere` shall have the same link (`paperclip-client.item-kinds`). The provider shall send nothing for any answer to it, since the card is answered only in Paperclip's own flow.

## Examples

- Given a pending `connection_intent` card with the agent "Acme Clicky" and the app "GitHub",
  when the inbox is read,
  then its item asks "Acme Clicky asks to connect GitHub", with no options and `answerElsewhere` naming "Paperclip".
- Given a `connection_intent` card that names neither,
  when the inbox is read,
  then its item asks "An agent asks to connect an app".
- Given that card,
  when the person sends a reply or an option,
  then the provider sends nothing.
