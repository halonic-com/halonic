---
"@halonicjs/app-studio": patch
---

On Windows with the agent host in Halonic's WSL distro, the Library, runs and model calls now name a workspace on a Windows drive to the host by the path the host sees it at. Before, the host refused the Windows path, so a connector's tools couldn't be listed ("Couldn't list the tools").
