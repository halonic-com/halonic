# settings.sandbox-onboarding

- Status: active
- Since: unreleased
- Source: HAL-13321 (the mount PR); HAL-3777 (plan) first-start onboarding, the visible badge and Settings → Sandbox; ux-checklists O11, O12, W4; SB5, SB6 (C410); D44 (HAL-16772)

Where the app gives the agent sandbox and the sandbox choice host, the Studio shall ask the host for the person's sandbox choice when the window opens. When the first answer has no saved choice, the Studio shall open the sandbox onboarding modal on its first screen, once on this device, so another folder or the next start doesn't open it again; when a choice is saved, it shall open nothing. Escape shall close the modal and give focus back to what had it before. Choosing a card shall save that backend through the host, then open Settings › Agent sandbox; for Sandbox in WSL it shall also start the same setup as the command "Set up the agent sandbox". Confirming "Continue without sandbox" shall save no sandbox. When the host refuses to save, the modal shall stay open and a toast shall say why. The header badge that `settings.sandbox-status-view` decides shall show in the window's header badges, with no tooltip, and pressing it shall open Settings › Agent sandbox. Settings › Agent sandbox shall show the status row first; its **Set up** and restart shall be left to the section's own buttons, with **Change** offered in their place, and **Check again** shall show only when the host couldn't answer. **Change** shall open the modal on the cards and **Turn off** on the confirmation. Where the app doesn't give the agent sandbox, as on macOS and Linux, neither the modal, the badge nor the row shall show.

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
