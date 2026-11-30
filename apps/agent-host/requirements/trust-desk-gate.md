# agent-host.trust-desk-gate

- Status: draft
- Since: unreleased
- Source: HAL-22308 (follow-up of HAL-22217, step 5d of the plan on HAL-21548); `agent-host.approval-desk-gate`; `app-rules.same-as-native`

When the agent host is asked to trust a folder or an agent's instructions, it shall ask the app's rules (`grant_decision` in `@halonicjs/adapter-app-rules`) first, always telling them the folder was not picked, and shall save no record the rules refuse. When the rules ask the person, the host shall publish the rules' question on the approval desk and save the record only when the desk ends that approval as approved: a signed no, another open approval and no answer before the deadline shall each leave the record unsaved. The gate is off until Studio's trust dialog stops writing these records (5f, HAL-21572).

## Examples

- Given a folder trust request,
  when a signed yes arrives on the desk,
  then the record is saved, and before that it isn't.
- Given an instruction trust request,
  when the person answers no, or nobody answers before the deadline,
  then no record is saved.
- Given a folder that holds the profile folder,
  when it is to be trusted,
  then the rules refuse it and nothing is asked or saved.
