# agent-host-client.tool-approval-store

- Status: active
- Since: unreleased
- Source: HAL-21569 (step 5e of the plan on HAL-21548); `ToolApprovalStore` port v1; `contracts.tool-approval-store`; `agent-host.tool-approval-routes`

The tool approval store stand-in shall implement `ToolApprovalStore` by asking the host's `POST /v1/tool-approvals/get`, `list`, `approve`, `revoke`, `note-waiting` and `forget-waiting`, and shall list the tools of a source that wait for approval with `POST /v1/tool-approvals/waiting`. It shall send only the key's three fields for `get` and `revoke`, never a path or file name. When the host answers 409 `approval_unreadable`, the stand-in shall throw `UnreadableToolApprovalError` naming the workspace, the source and the tool the host named (`null` when it named none); for any other refusal, an `AgentHostError` with the host's kind. It shall refuse an answer whose approval is for another source or tool, and an answer of another shape, rather than give it to the engine.

## Examples

- Given a host that answers 409 `approval_unreadable` with `toolName: "lookup"`,
  when the engine gets the approval for `lookup`,
  then the stand-in throws an `UnreadableToolApprovalError` whose `toolName` is `lookup`.
- Given a host that answers an approval of `search` for a `get` of `lookup`,
  when the engine gets it,
  then the stand-in throws and gives no approval.
- Given a host that answers 404 `unknown_workspace`,
  when the engine lists a source's approvals,
  then the stand-in throws an `AgentHostError` of kind `unknown_workspace`.
- Given a key passed as a whole approval,
  when the stand-in revokes it,
  then the host gets only `location`, `source` and `name`.
