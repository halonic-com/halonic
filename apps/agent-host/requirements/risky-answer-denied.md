# agent-host.risky-answer-denied

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476 (option A: the approve is refused)

If an answer that needs the person's yes (`agent-host.risky-answer-confirm`) goes to an item whose `reach` is denied (`ports.agent-messaging-reach-denied`), such as Paperclip's binding proposal for `env.NODE_OPTIONS` or a hire whose variables hold `LD_PRELOAD`, then the agent host shall refuse it with `bad-answer` on both answer routes, after the item read again and before the shell is asked, whatever digest the send carries, and send nothing to the source. An answer the provider marked as declining shall still be sent.

## Examples

- Given Paperclip's binding proposal with `configPath: env.NODE_OPTIONS`,
  when the page approves it, or the shell sends its approve with the item's digest,
  then each is refused with `bad-answer` and nothing is sent to Paperclip.
- Given a hire whose variables hold a denied `LD_PRELOAD`,
  when it is approved,
  then it is refused with `bad-answer`; when it is rejected, the answer is sent.
- Given a hire whose variables couldn't be read,
  when it is approved,
  then it is refused with `bad-answer`.
