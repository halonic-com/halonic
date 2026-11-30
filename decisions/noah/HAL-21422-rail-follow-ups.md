# Decision: More and Home follow the rail, and the facts are read again when the window comes to the front

- Task: HAL-21422
- Approval: HAL-21422, from the flow check on HAL-21406 (item 10) and the plan on HAL-21411: the rail flows on HAL-20673, lines 7, 27 and 44, already say this; the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:QdsMF3FwcsDLXUCV6CJrS/cvWoB6agA32gHuueSVhHyZPKRv1KLJ8ZSLIfVXeV/W8sSg5ndXbrRRvbrnyvQ8Ag==

## What changes

Three requirements get a rule the rail flows already hold. No rule is taken away, and no test was weakened, skipped or deleted: every test that was there still runs as it was.

- `shell.more-page`: where the window gives the More page the rail's entries, the page lists the shown entries the bottom navigation doesn't have (Code, Library, Changes), in the rail's order, then Settings, and of the places only those no rail entry holds. In Studio's window, Agents, Workflows and Routines are no longer rows of More: Library's entry holds them, and they are sections of Library's list, as beside the rail. A More page that gets no rail lists the places as before.
- `shell.home-sections`: where the window gives Home the rail's entries, Needs you shows only while the rail shows Inbox, and Recent runs and Spend only while it shows Runs. A section whose entry no feature added stays.
- `studio.folder-facts`: when the window comes to the front, the app reads the facts again and lists the folder's paths again.

A new requirement, `shell.rail-entry-appears`, holds the fade of an entry that appears (line 9), and the click test gets two steps with their own requirements.

## Why

The flow check found the phone's More page and Home following the old places while the rail follows the open folder's facts, so a code folder's More offered Library where its rail hides it, and Home showed Recent runs with no Runs to open. A folder made in another program showed on the rail only after a file was saved in Studio.

## Covers

- shell.more-page
- shell.home-sections
- studio.folder-facts
