# Decision: retire click step 87, Get set up's offer in a code folder

- Approval: HAL-22862
- Kind: internal

Click step 87 (`studio-click-test.code-folder-offer-step`, from #7508, #7529 and #7531) expects
Home's Get set up in the installed desktop app to offer "Add an agent to this folder" in a code
folder without items. It has failed as `NO_OFFER` on every `studio-preview.yml` run on `main`,
also once step 86 opens the code folder.

The step can't pass: the desktop app's feature list (`apps/studio/src/studio/desktop-features.ts`)
has no Assistant feature, so the folder has no `AiChatsService` and no `ItemChatService`, and the
offer has no way to start its chat. By `first-run.code-folder-offer`'s own fallback ("where the
Assistant gives no way to start a chat, Get set up shall show the three steps") the app shows the
three steps, as the step's screenshot does. The app is right; the step tests a desktop flow the
desktop app doesn't ship. The step only ever ran on `main`, so its pull requests never showed this.

So the step, its test and its requirement go, and step 86 is the last step again, as it was
before #7508. `first-run.code-folder-offer`, `kit.setup-steps-mark` and `shell.home-open-chat`
keep their unit tests. The step comes back with the Assistant in the desktop app, which is the
board's call (asked on HAL-22868).

`studio-click-test.step-requirements` loses one test and one check with it: its per-step case for
step 87 goes, because the step is no longer in the list.

## Covers

- studio-click-test.code-folder-offer-step
- studio-click-test.code-folder-open-step
- studio-click-test.step-requirements
- packages/testing/studio-click-test/src/steps/code-folder-offer.test.ts
- packages/testing/studio-click-test/src/steps/code-folder-open.test.ts
- packages/testing/studio-click-test/src/step-requirements.test.ts
