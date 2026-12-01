# Waits until no process uses -Path, as Windows' Restart Manager sees it
# (HAL-22696). A silent install asks the Restart Manager whether Halonic.exe
# is in use (Tauri's CheckIfAppIsRunning). Any process listed that it can't
# shut down makes it stop with exit code 2 before copying anything. On a CI
# runner that can be a process still reading the Halonic.exe the install
# before has just written, such as the virus scanner. A user's computer
# updates a Halonic.exe written long before, so the check waits for that
# state, and prints who used the file, so a failure names the process.
# Exits with 0 once the file is unused, 1 when it still isn't after
# -Seconds.
param(
  [Parameter(Mandatory)][string]$Path,
  [int]$Seconds = 60
)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class RestartManager {
  [StructLayout(LayoutKind.Sequential)]
  struct UniqueProcess { public int Id; public System.Runtime.InteropServices.ComTypes.FILETIME Start; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct ProcessInfo {
    public UniqueProcess Process;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string AppName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string ServiceName;
    public int AppType; public int AppStatus; public int SessionId;
    [MarshalAs(UnmanagedType.Bool)] public bool Restartable;
  }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  static extern int RmStartSession(out uint session, int flags, string key);
  [DllImport("rstrtmgr.dll")]
  static extern int RmEndSession(uint session);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  static extern int RmRegisterResources(uint session, uint files, string[] names, uint apps, IntPtr a, uint services, string[] s);
  [DllImport("rstrtmgr.dll")]
  static extern int RmGetList(uint session, out uint needed, ref uint count, [In, Out] ProcessInfo[] infos, ref uint reasons);

  // One line per process that uses the file: "<pid> <name> (<service>)".
  public static string[] Users(string path) {
    uint session;
    int error = RmStartSession(out session, 0, Guid.NewGuid().ToString());
    if (error != 0) throw new Exception("RmStartSession failed with " + error);
    try {
      error = RmRegisterResources(session, 1, new[] { path }, 0, IntPtr.Zero, 0, null);
      if (error != 0) throw new Exception("RmRegisterResources failed with " + error);
      uint needed, count = 0, reasons = 0;
      ProcessInfo[] infos = null;
      // ERROR_MORE_DATA (234): the list grew between the two calls; ask again.
      do {
        error = RmGetList(session, out needed, ref count, infos, ref reasons);
        if (error == 234) { infos = new ProcessInfo[needed]; count = needed; }
      } while (error == 234);
      if (error != 0) throw new Exception("RmGetList failed with " + error);
      var users = new string[count];
      for (int i = 0; i < count; i++) {
        users[i] = infos[i].Process.Id + " " + infos[i].AppName + (infos[i].ServiceName == "" ? "" : " (" + infos[i].ServiceName + ")");
      }
      return users;
    } finally {
      RmEndSession(session);
    }
  }
}
'@
$deadline = (Get-Date).AddSeconds($Seconds)
$waited = $false
while ($true) {
  $users = [RestartManager]::Users((Resolve-Path $Path).Path)
  if ($users.Count -eq 0) {
    if ($waited) { "$(Split-Path -Leaf $Path) is no longer in use." }
    exit 0
  }
  "$(Split-Path -Leaf $Path) is in use by: $($users -join ', ')"
  if ((Get-Date) -ge $deadline) {
    Write-Error "$(Split-Path -Leaf $Path) is still in use after $Seconds s."
    exit 1
  }
  $waited = $true
  Start-Sleep -Seconds 2
}
