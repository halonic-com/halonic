# settings.sandbox-onboarding

- Status: active
- Since: unreleased
- Source: HAL-13321 (the mount PR); HAL-21823 (one **Change**, with #7170); HAL-3777 (plan) first-start onboarding, the visible badge and Settings → Sandbox; ux-checklists O11, O12, W4; SB5, SB6 (C410); D44 (HAL-16772)

Where the app gives the agent sandbox and the sandbox choice host, the Studio shall ask the host for the person's sandbox choice when the window opens. When the first answer has no saved choice, the Studio shall open the sandbox onboarding modal on its first screen, once on this device, so another folder or the next start doesn't open it again; when a choice is saved, it shall open nothing. Escape shall close the modal and give focus back to what had it before. Choosing a card shall save that backend through the host, then open Settings › Agent sandbox; for Sandbox in WSL it shall also start the same setup as the command "Set up the agent sandbox". Confirming "Continue without sandbox" shall save no sandbox. When the host refuses to save, the modal shall stay open and a toast shall say why. The header badge that `settings.sandbox-status-view` decides shall show in the window's header badges, with no tooltip, and pressing it shall open Settings › Agent sandbox. Settings › Agent sandbox shall show the status row first, with no **Set up**, restart, **Change** or **Turn off** of its own: the section's own buttons and its **Change** (`settings.sandbox-choice-in-settings`) do those jobs, and a pick saved through that **Change** shall update the badge and the row. The row's **Check again** shall show only when the host couldn't answer. Where the app doesn't give the agent sandbox, as on macOS and Linux, neither the modal, the badge nor the row shall show.

## Examples

- Given the host answers with nothing saved,
  when the window opens,
  then the modal shows "Keep agents inside your project", and after Escape it stays closed, also after the next start.
- Given the saved backend is Sandbox in WSL and it is in use,
  when the window opens,
  then no modal shows, the header badge reads "Sandbox: on" and pressing it opens Settings › Agent sandbox.
- Given the host can't answer,
  when Settings › Agent sandbox shows,
  then the row says it couldn't check, with **Check again**.
- Given the app gives no agent sandbox,
  when the window opens,
  then no modal, no badge and no row show.
- Given Sandbox in WSL is in use and the badge reads "Sandbox: on",
  when the person saves another sandbox through the section's **Change**,
  then the badge and the row show that sandbox's state.
