# Decision: the folder's facts say when their first reading is in, and the rail front step checks the announcement

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22564 (review of #7463: the blocker on Code being announced when a folder opens, and the minor asking for click steps)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:UB/EULffAQHMJApkaskq9kcI5MCyI1xBJuPSeKGXVb2/VP/q5SiJsupmIFwOi7pc12+fL2hRFmPNxe1DIOpOCg==

The rail names entries that appear after its first draw (`shell.rail-entry-announce`). The app lists
the folder's paths only once the rail listens, so in a folder with a code folder inside, Code always
arrived after the first draw and the rail said "Code is now in the sidebar." each time the folder
opened. `FolderFactsSource` gets an optional `settled`, and the rail names nothing until the facts
had their first full reading.

`studio.folder-facts` gets the clause for it: until the first listing answers or fails, the facts
aren't settled; when it does, the app tells the rail even when no fact changed. That is one telling
more than before when the first listing finds no code folder, so the test "lists the paths again
when the window comes to the front" now counts two tellings, one for the settling and one for the
code folder, where it counted one. Nothing it checked before is left out.

`studio-click-test.rail-front-step` also checks that the polite live region says "Code is now in
the sidebar." once Code is back, and fails as `NOT_ANNOUNCED` when it doesn't.

## Covers

- studio.folder-facts
- studio-click-test.rail-front-step
- apps/studio/src/studio/folder-facts.test.ts
