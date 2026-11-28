# studio.sandbox-wsl-setup-through-shell

- Status: draft
- Since: unreleased
- Source: HAL-16765 (scope, PR 2), HAL-16771; the failure lines HAL-16780, HAL-21478; the parts' download HAL-20593

Where Studio runs on Windows with the agent host in Halonic's WSL distro, and the shell says so through `sandbox_wsl_setup_offered`, the Studio app shall set the sandbox up for Settings › Agent sandbox through the shell's `sandbox_wsl_setup`, called with no argument but the channel its download's progress comes on (`{ part, received, size }`, handed on to the section as `received` of `size`, a step of any other shape skipped), and not through the agent host, which can't start without its distro. A missing distro shall read as needing a setup that asks for no administrator rights (`withoutAdmin`, `settings.agent-sandbox-setup-without-admin`). A setup that is done, or that needs Windows to restart, shall leave no outcome, so the check that follows says Ready or Restart needed; until Studio starts again after a restart, the check shall say Restart needed while the host can't start. A turned-down prompt shall end as cancelled, the shell's time limit as a setup that didn't finish, and an earlier setup still running as a setup still running. A failure shall read the sandbox-start catalogue's reason for its code, except that a distro called `halonic` that Halonic didn't import, a WSL kernel too old or unreadable, and a missing image each read their own line; a part that couldn't be downloaded (`download_failed`, offline among others) reads "Halonic couldn't download it. Check your internet connection, then try again." with **Try again**, its details only in the log; a host the shell couldn't start reads "Windows couldn't start Halonic's sandbox helper.", and a setup that ended without saying how reads that the host stopped before it said, both with what the shell said kept only for **Copy details**, as is what a setup that broke or refused the shell's flags said (the code `error` or the refusal's), whose failure reads the catalogue's reason for `other`. A distro that was imported but doesn't start (the code `distro-wont-start` with the reason `other`) shall read its own line saying so, with **Try again**; with any other reason that code reads the catalogue's line for its reason. Any other failure that reads the catalogue's reason for `other` shall keep what the setup said for **Copy details**, in place of **Try again**, so that sentence never stands without its cause (HAL-21478). An answer of any other shape shall be refused. The section shall be told that this setup downloads the sandbox (`setupDownloads`), and a setup without it, such as the native sandbox, that it doesn't. Where the shell doesn't offer it, the setup shall run as before.

## Examples

- Given the shell answers that the setup is done,
  when the section sets the sandbox up,
  then it leaves no outcome and the shell was asked with no argument.
- Given the shell couldn't start the host because the distro is missing,
  when the section checks,
  then it needs setting up, without administrator rights.
- Given the shell answers that Windows must restart,
  when the section sets the sandbox up and checks while the host can't start,
  then the check says Restart needed.
- Given the setup failed with the reason `other` and the code `distro-not-ours`,
  when the section sets the sandbox up,
  then the failure reads the line for a distro Halonic didn't import, not "Halonic can't tell what the sandbox is missing."
- Given the setup failed with the reason `other` and the code `error`,
  when the section sets the sandbox up,
  then the failure reads the catalogue's reason for `other`, with what the setup said for **Copy details**.
- Given the setup failed with the reason `other` and the code `distro-wont-start`,
  when the section sets the sandbox up,
  then the failure says Halonic's WSL distribution doesn't start, with **Try again**.
- Given the setup failed with the reason `distro-missing` and the code `distro-wont-start`,
  when the section sets the sandbox up,
  then the failure reads the catalogue's reason for `distro-missing`.
- Given the shell couldn't start the host in the new distro and gave the reason `other` with no code,
  when the section sets the sandbox up,
  then the failure reads the catalogue's reason for `other`, with what the shell said for **Copy details**.
- Given the setup failed with the reason `virtualisation-off`,
  when the section sets the sandbox up,
  then the failure reads the catalogue's reason for `virtualisation-off`.
- Given the shell says the WSL setup isn't offered, or can't say,
  when Studio starts,
  then the shell's WSL setup isn't used.
