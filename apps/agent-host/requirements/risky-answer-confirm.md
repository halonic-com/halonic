# agent-host.risky-answer-confirm

- Status: active
- Since: unreleased
- Source: architecture note HAL-17491, section 6.8 condition 2 (revision 17), decided on HAL-20274; plan on HAL-20278, approved by Liam, with Julian's additions; task HAL-20441; declining options, the note, the fresh read and unoffered options from the review on HAL-20469; the strict read from its second round; the paired server's read and the read past the cache from HAL-20500, plan approved by Liam on HAL-21433; the approval desk from HAL-21572, plan approved by Liam on HAL-22361

When Studio sends `POST /v1/messaging/answer`, the agent host shall read the item again from the workspace's `AgentMessaging`, whichever engine serves the workspace (this computer's provider or a paired server), and shall refuse an item it no longer lists with the result `refused`, reason `not-found`, sending nothing. When the item's risk is anything but `normal` and the answer isn't an option the item offers with `declines` set, whatever the option's ID, the host shall send nothing until the person's yes. Where the host has an approval desk, it shall ask the desk with that confirmation and its digest (`agent-host.approval-desk-gate`); otherwise it shall answer 409 `needs_confirmation` with `confirmation`: the item's first line as its title, who asks, the label of the option picked, the note sent with it under the option's `noteLabel`, the item's `reach`, and the SHA-256 digest of the whole item and the answer in a fixed key order, each line without format characters and cut between code points. When such an answer picks an option the item doesn't offer, the host shall refuse it with the result `refused`, reason `bad-answer`, before asking. When the local copy holds the item as anything but `normal`, and on every confirmed send, the host shall first read the item's source again with a read that starts after the request, never joining one already in flight, and if that read fails, the host shall answer 502 `messaging_failed` and send nothing. Where the host has no approval desk and Studio's shell sends `POST /v1/messaging/answer-confirmed` with the item, the answer and a digest, the host shall send the answer only when the item and the answer still give that digest, and otherwise answer 409 `item_changed` and send nothing. The host shall read the item after that read from the sources, never from its cache, keeping only the port's fields. Where the workspace's engine is a paired server, that read shall be the server's `refresh-now` (`server.messaging-routes`), so the server reads Paperclip again before the host checks the digest. The phone's path keeps its own owner check.

## Examples

- Given a host without an approval desk and a pending `hire_agent` approval on this computer's Paperclip,
  when Studio sends Approve on `POST /v1/messaging/answer`,
  then the host answers 409 `needs_confirmation` with the hire's agent, adapter and variables, and Paperclip hears nothing.
- Given the same approval on a paired server,
  when Studio sends Approve on `POST /v1/messaging/answer`,
  then the host answers 409 `needs_confirmation`, and the server hears no answer.
- Given that approval,
  when Studio sends Reject,
  then the host sends it at once.
- Given the digest the host gave for that approval,
  when the agent changes the hire's variables and the shell then sends `answer-confirmed` with that digest,
  then the host answers 409 `item_changed` and sends nothing.
- Given a risky decision whose destructive option the agent named `reject`,
  when Studio sends that option,
  then the host answers 409 `needs_confirmation` and sends nothing.
- Given a budget override,
  when Studio sends Approve with the note "21474836.47",
  then the confirmation shows "21474836.47" under "New limit, in dollars".
- Given a secret proposal the host's local copy holds,
  when the agent changes it in Paperclip and, before any poll, the shell sends `answer-confirmed` with the earlier digest,
  then the host answers 409 `item_changed` and sends nothing.
- Given that secret proposal and the digest the host gave for it,
  when the agent changes it and Paperclip then fails the read at the shell's `answer-confirmed`,
  then the host answers 502 `messaging_failed` and sends nothing.
- Given that secret proposal, the digest the host gave for it, and a source that reads as offline after a good read,
  when the agent changes it and the shell sends `answer-confirmed` with the earlier digest,
  then the host answers 409 `item_changed` and sends nothing.
- Given a hire on a paired server after the server's first sync,
  when the agent changes the hire's variables in the server's Paperclip and, before any poll, the shell sends `answer-confirmed` with the earlier digest,
  then the host answers 409 `item_changed`, and the server's Paperclip hears no answer.
