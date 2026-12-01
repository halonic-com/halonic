# studio.folder-facts

- Status: active
- Since: unreleased
- Source: HAL-20676 (P3 of the HAL-20617 build plan); HAL-20673 rail flows, section 0 and lines 6 and 7, revision 2; review of #6873; HAL-21331; HAL-21349; the window coming to the front, HAL-21422

The app shall give each open folder's window the facts the icon rail's rules read, from the folder's own services: its git state from the Changes list, whether runs are recorded from the Runs list, and how many of the Inbox's own items wait from the Inbox. When the Changes list, the Runs list or the Inbox changes, as when history is turned on or a run starts, the app shall read the facts again and tell the rail only when one of them changed. When the rail starts listening, the app shall read the facts again, so a change before then shows at once. While the Changes list has no answer from the history, the app shall keep the last git state, starting from a repository. Where a service is missing, as the Inbox can be, the app shall count none for it. While Studio opens only workspace projects, the app shall give the kind as a workspace project with items. The app shall say the folder has a code folder inside while it holds a file in a top-level folder, such as `src/` or `repo/`, that no registered kind places, whose name doesn't start with `.` and that is neither `node_modules` nor `connections`, where the workspace keeps its connections (HAL-20673 rail flows, section 0; HAL-22460); leaving out the folders git ignores comes with HAL-21349. While the rail listens, the app shall list the folder's paths when it starts listening and again when a file changes or is saved, at most once a second, and shall use only the newest listing's answer. When the window comes to the front, by taking the focus or by its page showing again after it was hidden, the app shall read the facts again and list the folder's paths again, within the same once a second, so a folder made outside Studio shows without a restart (rail flows, line 7); the Changes list reads the history again then by itself. While a listing fails, the app shall keep the last answer, starting from none, and report the error. Until the first listing answers or fails, the app shall say the facts aren't settled; when it does, the app shall say they are and tell the rail, even when no fact changed, so the rail doesn't name a code folder that was there from the start (`shell.rail-entry-announce`). Without a way to list the folder's paths, as in a browser, the facts shall be settled from the start. The app shall count the agents' cards among what waits only once HAL-20787 does it.

## Examples

- Given the Changes list's answer is "not a repository",
  when the rail reads the facts,
  then the git state is `not-a-repository`.
- Given a run starts in a folder with none,
  when the Runs list changes,
  then the facts say runs are recorded and the rail is told once.
- Given a folder that isn't a repository,
  when the person turns on history,
  then the git state becomes `repository` without the window coming to the front.
- Given a workspace project with `src/index.ts`,
  when the rail starts listening,
  then the facts say a code folder is inside and the rail is told once.
- Given a workspace project without a code folder inside,
  when the rail starts listening and the first listing answers,
  then the facts are settled and the rail is told once, though no fact changed.
- Given a workspace project without a code folder inside, and the person makes `src/index.ts` in another program,
  when Studio's window comes to the front,
  then the paths are listed again, the facts say a code folder is inside and the rail is told once.
- Given the window takes the focus and its page shows again in one move,
  when the facts are read,
  then the paths are listed once.
- Given the Acme demo, whose `examples/` folder no kind places,
  when the rail reads the facts,
  then a code folder is inside.
- Given a workspace project whose only other folders are `hubs/`, `.vscode/` and `node_modules/`,
  when the rail reads the facts,
  then no code folder is inside.
- Given a workspace project connected to a Paperclip, whose only other folder is `connections/`,
  when the rail reads the facts,
  then no code folder is inside.
