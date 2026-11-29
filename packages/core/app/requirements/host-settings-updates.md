# app.host-settings-updates

- Status: active
- Since: unreleased
- Source: HAL-21394 (plan approved there; found on #6798, where the Inbox missed a save made in Settings › Your server in the same window)

`HostSettings` shall call each `onUpdate` listener with the keys whose value changed, both for this object's own `set` and `reset`, once the store has saved them, and for the changes made elsewhere that `onChange` reports. A key shall count as changed only when its value, compared through JSON, differs from the one before, so saving the same value or resetting a key with no saved value reports nothing. A save or removal the store refuses shall report nothing. `onChange` listeners shall still never hear this object's own saves. A listener that throws shall not keep the change from the others, and a stopped listener shall not be called.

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
