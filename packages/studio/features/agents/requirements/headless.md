# agents.headless

- Status: active
- Since: unreleased
- Source: HAL-21564 (renderer prep step 3c of the plan on HAL-21548, with the board's addition of 29 Nov, 09:52 CET: ranged reads, not whole lists)

The Agents feature shall run without screens: its feature shall register and offer its services with no React or React DOM loaded, so another renderer, or a test in Node, can list the agents, open one and change its settings through them. The Agents feature shall read its list of agents by range (as `app.ranged-lists` reads a list), in the host's order, so a renderer never needs the whole list. A row's id in a ranged read shall name its agent's hub and id, since two hubs can hold an agent with the same id. When the agents change, the Agents feature shall tell a watcher how the list changed, by id, instead of sending the whole list again; a change that leaves the list as it was shall tell nothing. A Try it chat shall draw its streamed text on the frames its renderer gives it, and on the screen's frames when it is given none.

## Examples

- Given Triage, Writer and Reviewer in Acme's Support hub, when a headless app reads 1 row from position 1, then the page holds Writer, starts at 1 and has total 3.
- Given Writer on the model "fast", when a headless app opens Writer and changes its model to "careful", then Writer's settings name "careful".
- Given a watcher of the list, when Writer is renamed Copywriter, then the watcher hears Writer's row updated, and nothing added or removed.
- Given a Try it chat given its own frames, when the reply streams "Do", then the chat shows it only after the next of those frames runs.
- Given the headless app's run in a fresh Node, when its modules are listed, then neither React nor React DOM is among them.
