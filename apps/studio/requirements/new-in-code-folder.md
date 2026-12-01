# studio.new-in-code-folder

- Status: active
- Since: unreleased
- Source: HAL-22572 (plan on HAL-22568, step 2; HAL-20673 `rail-flows` line 19); builds on `workspace.code-folder-items`, `studio.first-hub`, `app.new-library-item-code-folder`

While the open folder is a code folder, when a person makes a new agent, workflow, routine, skill, connector or collection, the desktop app shall write its file under the folder's `.halonic/`, at the place its kind has at a workspace project's root, and with the first agent or workflow the Default hub's file at `.halonic/hubs/default/hub.yaml` in the same change. It shall read the hubs and the ids already taken from that `.halonic/`, so the new item loads when the folder is loaded as a code folder. In a workspace project the places shall not change.

## Examples

- Given an acme code folder with `src/index.ts` and no `.halonic/`, when the agent "Clerk" is made in `default`, then one change writes `.halonic/hubs/default/hub.yaml` and `.halonic/hubs/default/agents/clerk.agent.yaml`, and loading the folder as a code folder finds the agent `clerk`.
- Given that folder after it, when another agent "Clerk" is made in `default`, then only `.halonic/hubs/default/agents/clerk-2.agent.yaml` is written.
- Given a code folder whose `.halonic/hubs/default/hub.yaml` doesn't load, when an agent is made in `default`, then it is refused naming `.halonic/hubs/default/hub.yaml` and nothing is written.
- Given a workspace project, when the agent "Clerk" is made in `default`, then the file is still `hubs/default/agents/clerk.agent.yaml`.
