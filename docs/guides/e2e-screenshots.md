# Screenshots of Studio from CI

A reviewer without a browser can still see what a Studio change looks like. CI's `e2e` job takes
a screenshot of each screen in light and dark and uploads them. Nobody has to run Studio locally.

## Get the screenshots

1. Open the pull request's checks and find the **Studio end-to-end (Playwright)** job.
2. Download the `studio-screenshots` artifact from the run's summary page, or run
   `gh run download <run-id> --name studio-screenshots`.
3. The files are named `<screen>-<state>-<light|dark>.png`, for example
   `run-card-waiting-dark.png`. They are full-page, 1440 × 900.

The artifact is kept for 7 days and is uploaded even when a test fails. The screenshots are only
looked at: no test compares them with an earlier picture.

## Add a screen

The screens of a feature live in that feature, because the shell can't import a feature. The run
card is the first: `packages/studio/features/workflows/e2e`.

1. Add a page in `e2e/pages` that draws the screen from static data, as `run-card.tsx` does. The
   page takes its state from a query parameter, and has no `data-theme`, so it follows the colour
   scheme the spec sets.
2. Add the page to `vite.config.ts`.
3. In `e2e/screenshots.spec.ts`, add a loop like the run card's. Check that the screen is shown,
   then call `page.screenshot` with `fullPage: true` and a path
   `test-results/screenshots/<screen>-<state>-<light|dark>.png`.

## Settings and the Agents list

`settings-<section>-<light|dark>.png` shows Settings open on Models, Trusted sources, Agent sandbox,
Formats or Plugins (HAL-11861). It is the shell's real Settings dialog with the real section views,
fed made-up data, so the spacing under each section's name is the app's. The Agents list is
`agents-list-two-groups-<light|dark>.png`. Other features' views reach the pages through a
`load…` function in their `api.ts`, which loads the view only when called. The phone's Settings
sheet isn't taken yet.

## Runs page

`runs-page-<table|open|one-pane>-<light|dark>.png` is the Runs page in the two-column layout
(HAL-20729): the Runs app's list column of made-up Acme runs with the runs table beside it while no
run is open (HAL-20989), then with a waiting run open in the content pane, then a 390 px window
with the run alone under **Back to Runs**. The page is in the workflows feature's
`e2e/pages/runs-page.tsx`, drawn from the runs feature's `api` entry point; its spec is
`e2e/runs-page.spec.ts`.

## Agent map

`agent-map-<light|dark>.png` is an agent's page on Flow, with a card on each side of the map, from
made-up agents (HAL-13180). `agent-map-phone-<light|dark>.png` is the same page on a 360 px phone,
where the map is three narrow columns. The unit tests fake the map panel's size, so
`e2e/agent-map.spec.ts` also fails when the panel has no room, a card sits outside it, or a phone
card is under 48 px high. The page loads through
`loadAgentScreen` in the agents feature's `api.ts`.

## Welcome

`welcome-<new|recent|failed>-<1440|360>-<light|dark>.png` shows the shell's real Welcome screen
brand-new, with five Recent rows, and after a Recent row failed to open (HAL-11985). The spec also
checks that the title and **Open folder** sit at the same y in all three states.

## Plugins

`plugins-<step>-<light|dark>.png` are the plugin screens (HAL-1740), taken by the plugins feature's
own `e2e/screenshots.spec.ts` while it walks its flow page: Settings › Plugins with nothing
installed (`empty`), the Add plugin dialog (`add`), the trust check (`trust-check`), the list with
the plugin on (`on`), the command dialog with its Result (`command-result`) and the Remove dialog
(`remove`). `e2e/pages/screens.tsx` draws the screens the flow doesn't reach, from made-up data:
the plugin's page on, not trusted yet and can't load (`page-on`, `page-not-trusted`,
`page-cant-load`), its panel (`panel`) and its cards in each state (`cards`). CI uploads them
from `packages/studio/features/plugins/test-results/screenshots`.

## Allow this address?

`allow-address-dialog-<light|dark>.png` is the Models feature's "Allow this address?" dialog over
the run that asks it, and `allow-address-waiting-<light|dark>.png` is that run's step showing
**Waiting for your answer** without the dialog (HAL-15873). `allow-address-dialog-640.png` and
`allow-address-dialog-320.png` are the dialog at 200 % zoom and in a 320 px wide window, where the
page uses the phone layout as the app does and the buttons stack. The page loads the dialog through `loadAllowAddressDialog` in the models feature's `api.ts`.
`e2e/allow-address.spec.ts` also checks row X-5 of the dialog's UX checklist: its text has 4.5:1
contrast and its focus ring 3:1 in both colour schemes, and with "more contrast" set its button
edges 3:1 too, as the kit promises there. It measures the colours the browser drew
(`e2e/contrast.ts`). At both narrow sizes nothing scrolls sideways, no text is cut and both
buttons can be reached.

## Spend and seats

`spend-and-seats-<glance|loading>-<1440|390>-<light|dark|high-contrast>.png` is the Team feature's
Spend and seats screen from a made-up team: a budget at 92 %, runs not priced yet, and a seat in
each state, at a glance and while its first read is loading (HAL-17853). The spec also checks that
nothing scrolls sideways on the 390 px phone. The page loads the screen through
`loadSpendAndSeatsScreen` in the team feature's `api.ts`.

## Pull requests

`pull-requests-<attention|all-open|detail|old|loading|failed|no-snapshot|no-access>-<1440|390>-<light|dark|high-contrast>.png`
is the Team feature's Pull requests screen from a made-up repo, for the design check against
HAL-17515's P1–P10 (HAL-18328): stuck PRs and those coming up, All open by state, an old snapshot,
loading, a failed first read, no snapshot and no access. `detail` is one PR's own page, headed by
its author line (HAL-19765). The spec also checks that nothing scrolls
sideways on the 390 px phone. The page loads the screen through `loadPullRequestsScreen` in the
team feature's `api.ts`.

## A run at a plan limit

`plan-limit-<waiting|reserve>-<1440|390>-<light|dark>.png` is the Inbox card of a made-up run
waiting at its customer's plan limit, as flow C3 and board 10 word and draw it (HAL-19051): this
month's usage used up, and a step that needs more agent time than is left. The spec also checks
that nothing scrolls sideways on the 390 px phone. The page draws the card through `PlanLimitCard`
in the Inbox feature's `api.ts`.

## Billing banners

`billing-banner-<payment-failed|trial-ends|no-plan>-<1440|390>-<light|dark>.png` is the banner
under a served Studio's top bar for each billing state Cloud can pick, as board 10's round 5 draws
it (HAL-22118), over a made-up account menu host. The spec also checks that nothing scrolls
sideways on the 390 px phone. The page loads the banner through `loadBillingBanner` in the account
menu feature's `api.ts`.

## The Update button

`update-button-<light|dark>.png` is the title bar's right end with **Update**, and
`update-dialog-<signature|failed>-<light|dark>.png` the Update available dialog opened from it when
the update's signature was refused or its download failed (HAL-19575). The strip stands in for the
title bar; the button and the dialog are the settings feature's own, over a made-up updater, and
load through `loadUpdateButton` in its `api.ts`.

## The phone tab bar's count

`first-run-tab-bar-<1|12>-<light|dark>.png` is the kit's phone tab bar at 390 px with Home, Inbox
and Runs drawn with the Studio's own icons, Inbox picked with a one- or a two-digit count beside its
icon, for the house-style check of HAL-19399's G13 (HAL-20644).
`first-run-tab-bar-home-<light|dark>.png` is the same bar with Home picked and a count of 3 on the unpicked Inbox tab.
`first-run-tab-bar-120-<light|dark>.png` shows a count of 120 as "99+", the count growing away
from the icon and the pill growing for that tab only, and `first-run-tab-bar-problems-<12|120>-<light|dark>.png`
the same tab with a problems count, its warning mark before the number (HAL-20667).

## An agent's question

`agent-card-<light|dark>.png` is the Inbox card of an open question a made-up agent put to the
person, with who asks, the work it came from and Approve and Reject, on the lifted card surface
(HAL-19651). The page draws the card through `AgentItemCard` in the Inbox feature's `api.ts`.

## Who asks and what kind

`item-pictures-<light|dark>.png` draws who asks as the picture and the item's kind as its badge, at
the Inbox row's 48 px, the item header's 40 px and Needs you's 28 px (HAL-19666): made-up agents on
their tints, one with a picture, a person's initials, a sender nobody named, and the Inbox's own
items with no badge. The page draws them with the kit's `Avatar` and `KindIcon`.

## Reactions

`phone-reactions-chips-<light|dark>.png` is the phone's chat at 390 px with chips under a made-up
agent's message and under the person's own, the person's 👍 pressed (HAL-20426), and
`phone-reactions-sheet-<light|dark>.png` the same chat with the long-press sheet open on the
agent's message. `messenger-reactions-row-<agent|own>-<light|dark>.png` is the desktop Messenger's
chat in a 600 px pane with the **Add a reaction** row open beside "Morning" or "Thanks". The pages
load the chat through `loadPhoneChat` in the remote feature's `api.ts` and the transcript through
`loadMessengerTranscript` in the Messenger's; the spec is `e2e/reactions.spec.ts`.

## Pictures for halonic.dev

`e2e/site-screenshots.spec.ts` takes the pictures the website shows (HAL-10732): the run page of a
made-up Review pull request run (`run-steps-light.png`, `run-steps-dark.png`) and the Inbox card
"Publish the review?" (`approval-light.png`, `approval-dark.png`). They are in the same artifact,
but cropped to the screen's content, at 2x, with names that don't change. The data is invented and
uses the site's names. The run page lists only the steps a run reached, so the step after the
approval isn't in the picture.

The workflow page of the site's own `review-pull-request.workflow.yaml` is there too (HAL-21581):
`workflow-window-<light|dark>.png` is the real Studio window at 1280 × 800 on the workspace
`my-notes`, with Library current in the rail (no row of Library's list is current while a workflow
is open), and `workflow-canvas-<light|dark>.png` the canvas alone at 600 × 420. Its page,
`e2e/pages/site-workflow.html`, loads the window's own CSS (`site-workflow.css`), so the text is in
the Inter the app bundles rather than the runner's fallback font.

Don't run Playwright on the shared runner (HAL-2418). Push and let CI run it. See
[the shell's README](../../packages/studio/shell/README.md) for the shell's own end-to-end tests.
