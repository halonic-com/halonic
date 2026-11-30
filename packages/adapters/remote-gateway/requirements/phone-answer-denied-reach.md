# remote-gateway.phone-answer-denied-reach

- Status: active
- Since: unreleased
- Source: Julian's security review of #7245 (HAL-22028); task HAL-22036

When a paired phone answers a `risky` inbox item whose `reach`, read again from the host's view, sets a variable on row C5's deny list, names a denied secret or says its variables can't be read (`envUnreadable`), the remote gateway shall refuse the answer with `not-allowed-remotely` before the provider is called, whatever the "Let phones answer risky approvals" switch says, unless the answer picks an option the item marks as declining, which it shall send as any other answer.

## Examples

- Given the switch on and a hire whose variables include a denied `NODE_OPTIONS`,
  when the phone approves it,
  then the phone gets `not-allowed-remotely` and the provider is not called.
- Given the same hire,
  when the phone picks its declining option,
  then the answer is sent.
