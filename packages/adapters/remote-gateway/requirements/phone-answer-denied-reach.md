# remote-gateway.phone-answer-denied-reach

- Status: active
- Since: unreleased
- Source: Julian's security review of #7245 (HAL-22028); task HAL-22036

When a paired phone answers a `risky` inbox item whose `reach`, read again from the host's view, is denied (`ports.agent-messaging-reach-denied`: a `denied` variable, a `denied` secret or `envUnreadable`), the remote gateway shall refuse the answer with `not-allowed-remotely` before the provider is called, even with the "Let phones answer risky approvals" switch on. An answer that picks an option the item marks as declining is not refused for its `reach`: the gateway handles it as any other answer (`remote-gateway.messaging-allow-list`).

## Examples

- Given the switch on and a hire whose variables include a denied `NODE_OPTIONS`,
  when the phone approves it,
  then the phone gets `not-allowed-remotely` and the provider is not called.
- Given the same hire,
  when the phone picks its declining option,
  then the answer is sent.
