# Decision: a rail entry's own page lists the places the entry holds, as a place's list does

- Approval: /HAL/issues/HAL-21060 (the maintainer chose (a) on the task, 29 Nov 2026)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:b9MFJHaLlZdzgVkn1jlH77+//DnHXmMTIGTp5M3SoqtpA24jD7ZS5pl3oIDeI1tbYVuAyornejaCJ9jR82+YAA==

`shell.list-column-sections` listed the places an entry holds as rows only below a place's list.
Below the list of a page an entry brings itself (`shell.rail-entry-page`) it listed none, "until
an entry's page can be opened by name", and one example said so. With Messenger's page in the
Studio window (HAL-21060) that leaves Overview and Spend and seats with no row in a window 900px
or wider: the rail and the list column no longer lead to them.

The clause now covers both kinds of page. The window knows an entry page's name, the entry's
label, which is what the rail opens it under, so a row picked in the list on one of the held
places opens the entry's page under that name.

The example "no section rows show, and Spend and seats keeps the places beside it" is replaced by
three that say the opposite, and its test by three tests. The other examples and tests stay as
they were. No feature on `main` brings an entry page yet, so nothing a user sees changes with this
alone; Messenger's page comes on top of it.

The clause on the Studio | Files switch (HAL-21629: while another view is picked, the column shows
that view) is limited to a place's list, which sits under the switch. An entry page's list takes
the whole column, so it stays whatever the switch shows; one example and one test say so.

## Covers

- shell.list-column-sections
