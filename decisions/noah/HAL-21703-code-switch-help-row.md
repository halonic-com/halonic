# Decision: Code's list goes under the Studio | Files switch, and Help shows below every list

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21702 (the maintainer's pick, option 1: this follow-up does both parts for every list from 900px); the layout on https://paperclip.halonic.com/HAL/issues/HAL-21635 (option a: only the places give way to a list)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:PbD61qNLi04A9XVjMkkW5XIuANP571shNjOIIAPBRrZ/7CgvGwHvMG4N18wvXEm8mseKH0/3pNYSW5AE/x/8Bg==

From 900px the window's list column shows the active page's own list in place of the places. Two
things went with the places that HAL-21635 said should stay: the Studio | Files switch above an item
kind's list, and the Help row. This note covers the text and the tests that change to bring them
back.

`shell.rail-frame`: an item kind's list, such as Code's tree, now takes the path a place's list has
taken since HAL-21629. The column keeps the switch and shows the list under it while Studio is
picked. While Files or another view is picked, the column shows that view and the item's page draws
its own list, as it does under 900px, so the window still shows one list column. The requirement's
two sentences on an item kind's list say so now, and two examples are new. The list a rail entry's
page brings, such as Messenger's, still takes the whole column (`shell.rail-entry-page`, unchanged).

`files.code-page`: the same for Code, in its own words. The sentence on the window's list column
now holds only while Studio is picked on the switch, and a new sentence says that Code's page draws
its own list column beside the content pane while another view is picked. One example is new.

`shell.help-menu`: one new sentence and three examples. While the list column shows a list in place
of the places, the Help row, and the Settings row where the sidebar has one, show below that list
and the rows of the places it lists (`shell.list-column-sections`). The line that ends the list is
their divider; a second one shows only between the section rows and Help. This holds for every list
the column shows: a place's (Changes, the Inbox), an item kind's (Code), Home's view's and the one a
rail entry's page brings. The rest of the requirement is unchanged: Help still sits just above
Settings, and with no group there is no Help row.

One test changed: `shell.rail-frame`'s "keeps an item kind's list in the window's list column, once,
while Files is picked" checked the behaviour this note ends. Two tests take its place: the switch
stays above an item kind's list and shows Files when picked, and the item's page draws its list
while Files is picked and leaves it out again on Studio. No other test was weakened or removed. New
tests name `shell.help-menu` (Help below each kind of list, its place among the rows, its menu, no
row without a group, the Places list under 900px, Help above Settings) and `files.code-page` (Code's
page draws its tree beside the pane while the column shows the Files view). The click test gains a
step for the Help row below Changes' list (`studio-click-test.changes-help-row`, a new requirement),
which moves the later steps' numbers in its README by one.

## Covers

- shell.rail-frame
- shell.help-menu
- files.code-page
