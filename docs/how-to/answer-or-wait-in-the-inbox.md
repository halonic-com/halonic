# Answer a card, or see what waits on an agent, in the Inbox

The Inbox lists what agents ask of you. Two kinds of item don't take an answer
in the usual way: a card Halonic can't answer, and an approval you sent back
for changes. This page says what each looks like and what to do.

## A card that says "Answer in Paperclip"

Some cards can only be answered in Paperclip itself: a request to connect an
app, such as "Acme Clicky asks to connect GitHub", a Paperclip task assigned to
you, and a comment that mentions you. The Inbox and Messenger show what is asked
and one link, **Answer in Paperclip**. They show no
reply field and no buttons, because Halonic can't send an answer to that card.

- Choose **Answer in Paperclip** to open the card in Paperclip and answer it
  there. Until you do, it stays open in the Inbox. A mention goes by itself 14
  days after it was made, or once its task is closed.
- If the card has no page to open, it says "Answer in Paperclip" as plain
  words, without a link. Open Paperclip yourself and find it there.
- If Paperclip is offline or you are signed out, the card doesn't say so, as
  nothing is sent from it. The source line in the list still shows the state;
  see [sign in to Paperclip again](sign-in-to-paperclip-again.md).
- A connection request fills in each missing name on its own: "An agent asks to
  connect GitHub" when it names no agent, "Acme Clicky asks to connect an app"
  when it names no app. Only a card that names neither reads "An agent asks to
  connect an app".

## An approval sent back with Request changes

When you choose **Request changes** on an approval, it stays in the Inbox's list
where it was. Its title is muted and its line says "Waiting on" the agent's
name, or "Waiting on the agent" when no one is named.

- The row doesn't count in **Needs you**, waiting or new. Its open card shows no
  place in the list, such as "2 of 6".
- Click it to open its card. The card is answered: no **Approve**, **Reject** or
  **Request changes**, and no reply field.
- When the agent resubmits the approval, the row is open again and counts as
  waiting.
- When the approval ends, for example it is approved in Paperclip, the row shows
  its final state, such as "Approved by Liam · 10:00", and then goes.

## An approve that asks in Studio's own window

Approving something risky, such as hiring an agent or giving it a secret, opens
a window of Studio's own that says what the approval reaches. Only your
**Approve** there sends it; **Cancel**, or no answer within 90 seconds, sends
nothing. An **Approve** chosen after those 90 seconds sends nothing either:
approve again from the inbox.

If every such approve ends without sending, even after you choose **Approve**,
Studio's key for approving may have been lost, for example after your
computer's password store was reset or the profile folder was copied from
another computer. Studio keeps the key in the Keychain on macOS, in Windows
Credential Manager on Windows and in your keyring on Linux. When it can't read
the key there, the card says so: unlock the password store, then quit Halonic
and open it again.

When Halonic is set up with another computer's key, the card says so and offers
**Show folder**. The log (`shell.log`) says "that key isn't this computer's".
To fix it:

1. Choose **Show folder** on the card. The file manager shows
   `confirmer-key.json` in the `approvals` folder of the Halonic profile folder.
2. Quit Halonic.
3. Delete `confirmer-key.json`.
4. Open Halonic again. It gives the agent host its key again.

If the file manager doesn't open the folder, the card says so and offers
**Copy details**, which copies the system's reason.

See also [accept or reject what a run proposes](accept-or-reject-what-a-run-proposes.md).
