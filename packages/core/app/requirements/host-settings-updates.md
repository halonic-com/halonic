# app.host-settings-updates

- Status: active
- Since: unreleased
- Source: HAL-21394 (plan approved there; found on #6798, where the Inbox missed a save made in Settings › Your server in the same window)

The `HostSettings` service shall call each `onUpdate` listener with the keys whose value changed, both for its own `set` and `reset`, once the store has saved them, and for the changes made elsewhere that `onChange` reports. The service shall count a key as changed only when its value, compared through JSON, differs from the one before, so saving the same value or resetting a key with no saved value reports nothing. If the store refuses a save or a removal, then the service shall report nothing. The service shall still never call an `onChange` listener for its own saves. If a listener throws, then the service shall still call the others, and it shall not call a stopped listener.

## Examples

- Given an `onUpdate` listener and an `onChange` listener,
  when this `HostSettings` saves a model call limit of 20,
  then the `onUpdate` listener is called once, with `assistant.turn-limit`, and the `onChange` listener isn't called.
- Given a saved model call limit of 20,
  when 20 is saved again, or connector tools are reset while none is saved,
  then no listener is called.
- Given a store that fails to save,
  when a model call limit is saved or reset,
  then it throws and no listener is called.
- Given an `onUpdate` listener,
  when the CLI turns off connector tools,
  then the listener is called once, with `assistant.connector-tools`.
