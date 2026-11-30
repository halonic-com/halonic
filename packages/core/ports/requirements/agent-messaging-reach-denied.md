# ports.agent-messaging-reach-denied

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476; the refused names beyond the deny list on Liam's plan OK on HAL-22020

The `AgentMessaging` port shall let a source mark, in an item's `reach`, each variable and the secret's setting path that the source refuses, such as one on row C5's deny list or one that isn't key-shaped, as `denied`, and the variables it couldn't read as names with values as `envUnreadable`, and shall tell whether a `reach` is denied: one of those is set. An item shall hold together only when each of those flags it sets is `true`.

## Examples

- Given a `reach` with a `denied` variable, a `denied` secret or `envUnreadable`,
  when it is checked,
  then it is denied; a `reach` with none of them, or no `reach`, is not.
- Given a `risky` item whose `reach` has a `denied` variable and `envUnreadable`,
  when it is checked,
  then it holds together, and with either set to `false` it doesn't.
