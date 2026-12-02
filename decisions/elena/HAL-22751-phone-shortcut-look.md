# Decision: a sub-app shown alone on a phone runs edge to edge and names its place

- Task: HAL-22751
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22751 (the look check's direction from HAL-22723 and HAL-22748, which asked for this as a new sentence)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:puLg7+RxeNgKNDckf9fVJSmE6d5tZU1etCBe+dUNhD5XmLi59FWoK6AH351PkVjkdkzAxNUxuA0UWudvZEMzCQ==

## What changes

`shell.phone-shortcut` gains one sentence and two examples. Under 600px wide, a sub-app shown
alone with `?app=` on the served page is drawn edge to edge on one ground, with no frame and no
panel edge or rounded corners, as today's phone layout is; Home and the Inbox's list shown alone
show their own heading there. The desktop app's own windows keep their frame at every width, so
`shell.focused-apps`, `inbox.framed-sidebar` and `shell.rail-entry-window` hold as written.

`inbox.list-header`'s phone clause, the title for screen readers only under the top bar, names
the Inbox shown alone on the served page as its exception, since that page has no top bar; its
phone example now says it is about Studio's window. No other sentence or example changes, and no
test is weakened, skipped or deleted.

## Why

The look check on merged `main` found the lone view drawing the desktop window's frame on a
phone, which cut the open card's title, two grounds between the Inbox list and the open card,
and nothing on screen naming the place. The task asked for the frame rule as a new sentence
rather than a change to the existing ones. The headings are the views' existing headings, so
there is no new wording and no top bar.

## Covers

- shell.phone-shortcut
- inbox.list-header
