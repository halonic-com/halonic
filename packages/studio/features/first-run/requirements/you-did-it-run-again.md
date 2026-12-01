# first-run.you-did-it-run-again

- Status: active
- Since: unreleased
- Source: HAL-22406 (gap G4 of the first-run flow check HAL-22363; approved design `first-run-flow` section 6, "Empty Inbox after the first win"; plan approved by Liam on HAL-22374)

When **Close** on "Your first run is done." (`first-run.you-did-it`) leaves the Inbox's item pane empty, the pane shall show the Inbox's empty line, "Approvals and questions from your runs show up here.", with **Run again**, as `inbox.answered-view-close` lets an answered view's `afterClose` do. **Run again** shall start Support reply with Sam's email, the input of the first run (`first-run.run`), and open the new run's page. If the run doesn't start, the pane shall say why with the run page's failure, which takes focus so a screen reader reads it: the failure, with **Try again**, stays while a start is pending, each failed start moves focus to the new failure, and a refusal because the workspace isn't trusted offers **Review** in place of **Try again**, after which focus goes to **Run again** once the person trusts it. Where the app can't start a run, such as a desktop folder whose workflows can't run, or can't open a run's page, the pane shall show the line without **Run again**.

## Examples

- Given "Your first run is done." in the Inbox and nothing else waiting,
  when the person chooses Close,
  then the pane reads "Approvals and questions from your runs show up here." with **Run again** below it.
- Given that pane,
  when the person chooses **Run again**,
  then Support reply starts with Sam's email and its new run's page opens.
- Given the engine refuses the run,
  when the person chooses **Run again**,
  then the pane says "Couldn't start the run" with the reason and **Try again**, and focus is on that message.
- Given the workspace isn't trusted yet,
  when the person chooses **Run again**,
  then the pane offers **Review**, and once they trust the workspace, focus is on **Run again**.
