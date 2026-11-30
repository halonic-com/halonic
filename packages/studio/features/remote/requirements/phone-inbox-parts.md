# remote.phone-inbox-parts

- Status: draft
- Since: unreleased
- Source: HAL-19092 (Noah's design check HAL-19082, items 1–9; HAL-17514 `screens` group 3, p02a and p03a–p03g); HAL-22120

The phone shall put a paired computer's Inbox and Agents tabs in the kit's phone tab bar at the bottom of the screen, Inbox counting its waiting cards. The Inbox shall list each open card as a flat row with its kind's icon, the card's title (the question's first line), "<agent> asks" with its project, the lock hint when the phone can't answer it, and its wait ("Waiting 6 h") on the right, under a "Needs you · n waiting" list heading. When a card has a project, project chips above the rows shall offer All, each project and No project when a card has none; the picked chip shall keep only its cards, and the count only them, until another chip is picked or its last card leaves, which brings back All for good. The Inbox shall show skeleton rows when the first read takes longer than a moment. An opened card shall show a labelled Back, then the Needs you chip and its wait, the title as its heading and who asks, then the rest of the question. Its first option shall be filled and the others secondary. While its answers are off, a Callout above them shall say why, with the Wi-Fi mark when the phone or the computer isn't connected and Open settings in it when the phone has no screen lock. After an answer the options shall stay, turned off, under the line that says what became of it, followed by Next.

## Examples

- Given a computer with two waiting cards,
  when its screen opens,
  then a `nav` named after the computer comes after the Inbox, and its Inbox tab reads "Inbox, 2 waiting".
- Given a card asking "Ship phase 2 now?" then "The tests are green.",
  when the Inbox lists it,
  then its row shows "Ship phase 2 now?", "Chief asks · Halonic apps" and "Waiting …", and not the second line.
- Given a phone without a screen lock,
  when the person opens a card,
  then "Set a screen lock on this phone to answer from it. Reading still works." and Open settings are in a Callout above the options.
- Given an opened card,
  when the person picks Today and the host says it was answered,
  then "You chose: Today · <time>" shows above Today and Later, both turned off, and Next is under them.
- Given cards of Halonic apps, of Ops and of no project,
  when the person picks Ops,
  then only the Ops card stays and the heading says "1 waiting"; once the Ops card leaves and another comes, all three show under All.
- Given an opened card while the computer isn't answering,
  when the Callout says "You can answer once <computer> answers again. Nothing is sent later.",
  then it carries the Wi-Fi mark, and the update line keeps the Callout's info icon.
