# settings.sandbox-choice-in-settings

- Status: active
- Since: unreleased
- Source: HAL-21504; HAL-21501 (option B, once the real canary of HAL-10552 landed); HAL-3777 (plan) Settings → Sandbox's **Change**

Where the app offers Settings › Agent sandbox's setup and gives the sandbox choice, the section shall show a quiet **Change** button in the desktop app. When the person presses it, the Studio shall show the sandbox choice of `settings.sandbox-choice-flow` over the whole window, with its halo and no scrim, starting on S1 Choose, with **Other options** leading to S2. Opened from Settings, its screens shall show no "Step 2 of 3", and each shall have a ✕ that, like Escape, closes the choice without saving anything. The cards and which of them can be picked shall come only from the host's choice, so a backend whose trust check hasn't passed is shown unavailable with its reason. When the person sets up a backend or confirms **Continue without sandbox**, the Studio shall close the choice, save the pick through the host and then check the sandbox again. When the host refuses or can't save the pick, the Studio shall say "Couldn't change the sandbox:" with the host's reason under **Change**, and the saved choice shall stay. While the host can't be asked, the choice shall say it couldn't check this computer. Served Studio, and an app that doesn't offer the section's setup, shall show no **Change**.

## Examples

- Given Windows and the host's trust check passed for srt,
  when the person presses **Change**, then **Other options**,
  then S2 lists "Sandbox for Windows" with "Experimental", and picking it and pressing **Set up Sandbox for Windows** saves `srt`.
- Given Windows and the trust check for srt failed,
  when S2 shows,
  then "Sandbox for Windows" is unavailable and says the check failed.
- Given the choice is open,
  when the person presses its ✕,
  then it closes and nothing is saved.
- Given the host refuses the pick,
  when the save ends,
  then the section reads "Couldn't change the sandbox: …" with the host's reason.
