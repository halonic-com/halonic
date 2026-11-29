# The update test (HAL-1206, flow-install-update 4.5 and 4.6, failure path 2).
# Both installers are built with the test key's public half and the update
# address http://127.0.0.1:8765/latest.json, which this script serves.
#   1. 0.1.0 is installed, finds 0.1.1, downloads it and, on "Restart to
#      update", installs it and opens again as 0.1.1. A workspace file, a run
#      log and the settings are byte-for-byte the same afterwards, and the
#      install record is cleared by the new version's first start.
#   2. A 0.1.2 whose signature is made with another key is refused: the
#      state is signature-mismatch and 0.1.1 stays installed.
#   3. A 0.1.2 whose download fails changes nothing either.
#   4. A 0.1.2 that doesn't start (built without its agent host) never
#      proves it starts, so after 180 s the installer kept for 0.1.1 puts
#      0.1.1 back, which then reports that 0.1.2 didn't install.
#   5. The 0.1.2 installer run by hand (`/S`) installs over 0.1.1.
# The fresh install, the update in 1 and the install in 5 each leave exactly
# Halonic, Halonic Inbox and Halonic Messenger in the Start menu; before 1
# and 5 it gets an older version's shortcuts (HAL-18322). In 1 the Inbox is
# open before "Restart to update", so 0.1.1 reopens it while it starts: in
# its frame, Halonic Inbox.exe, when the install has one (HAL-21117). The
# frame quits with Halonic, and the installer waits for it before it
# replaces the frame's exe (HAL-20480).
# The updater is driven through the Studio page's own update_* commands
# (update-driver.mjs), so the test takes the path a person takes.
param(
  [Parameter(Mandatory)][string]$OldSetup,
  [Parameter(Mandatory)][string]$NewSetup,
  [Parameter(Mandatory)][string]$BrokenSetup,
  [Parameter(Mandatory)][string]$Key,
  [Parameter(Mandatory)][string]$OtherKey,
  [Parameter(Mandatory)][string]$Serve
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'start-menu.ps1')
$port = 8765
$devtools = 9222
$address = "http://127.0.0.1:$port"
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Halonic'
$profileFolder = Join-Path $env:LOCALAPPDATA 'halonic'
$record = Join-Path $profileFolder 'updates\updater.json'
$driver = Join-Path $PSScriptRoot 'update-driver.mjs'
$studio = Resolve-Path (Join-Path $PSScriptRoot '../..')
# The setup version this build's srt needs, from its one record (HAL-5404).
$srtSetupVersion = (Get-Content (Join-Path $studio '../../packages/adapters/sandbox-srt/windows-setup-version.json') -Raw | ConvertFrom-Json).setupVersion

# The test key has no password. Signs with --app-version, as the release
# does: the app requires the signature to name the version.
function Get-Signature([string]$File, [string]$Version, [string]$KeyFile) {
  Push-Location $studio
  try {
    pnpm exec tauri signer sign --app-version $Version --private-key-path $KeyFile --password= $File | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "signing $File failed" }
  } finally { Pop-Location }
  $text = (Get-Content "$File.sig" -Raw).Trim()
  Remove-Item "$File.sig"
  $text
}

function Set-Manifest([string]$Version, [string]$FileName, [string]$Signature) {
  $manifest = [ordered]@{
    version   = $Version
    notes     = "Update test $Version"
    pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{ 'windows-x86_64' = @{ url = "$address/$FileName"; signature = $Signature } }
    # As the release's manifest has it (HAL-5404): the updater must still accept it.
    # The same number as this build's, so no update here sets the sandbox up again.
    halonic   = @{ srtWindowsSetupVersion = $srtSetupVersion }
  }
  $manifest | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $Serve 'latest.json') -Encoding utf8NoBOM
}

function Invoke-Driver {
  node $driver $devtools @args | Out-Host
  if ($LASTEXITCODE -ne 0) {
    Get-Process Halonic, halonic-agent-host, msedgewebview2 -ErrorAction SilentlyContinue | Format-Table Name, Id, StartTime | Out-Host
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -in '127.0.0.1','::1','0.0.0.0','::' } | Sort-Object LocalPort | Format-Table LocalAddress, LocalPort, OwningProcess | Out-Host
    Get-CimInstance Win32_Process -Filter "Name like 'msedgewebview2%'" -ErrorAction SilentlyContinue | Select-Object -First 2 -ExpandProperty CommandLine | Out-Host
    Get-ChildItem (Join-Path $profileFolder 'updates') -ErrorAction SilentlyContinue | Out-Host
    Get-Content (Join-Path $profileFolder 'updates\updates.log') -ErrorAction SilentlyContinue | Out-Host
    throw "update-driver $args failed"
  }
}

# The shell gives WebView2 its own browser arguments, which beat the
# WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS variable. WebView2's registry policy
# beats them, and also covers the Halonic the installer reopens after an update.
# The runner is an administrator, so the machine-wide key is writable too.
$policyKeys = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments', 'HKCU:\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
function Start-Halonic {
  foreach ($key in $policyKeys) {
    New-Item -Path $key -Force | Out-Null
    New-ItemProperty -Path $key -Name 'Halonic.exe' -Value "--remote-debugging-port=$devtools" -PropertyType String -Force | Out-Null
  }
  Start-Process (Join-Path $dir 'Halonic.exe') | Out-Null
}

function Stop-Halonic {
  Get-Process Halonic, 'Halonic Inbox', 'Halonic Messenger', halonic-agent-host -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
}

# Halonic.exe's version, as major.minor.patch: Windows may add a fourth part.
# Empty while an installer has taken it away.
function Get-InstalledVersion {
  $exe = Get-Item (Join-Path $dir 'Halonic.exe') -ErrorAction SilentlyContinue
  if (-not $exe) { return '' }
  (($exe.VersionInfo.ProductVersion -split '[.+-]')[0..2]) -join '.'
}

function Wait-Until([scriptblock]$Done, [int]$Seconds, [string]$What) {
  foreach ($i in 1..($Seconds / 2)) {
    if (& $Done) { return }
    Start-Sleep -Seconds 2
  }
  throw "timed out after $Seconds s: $What"
}

function Get-Record { Get-Content $record -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json }

function Assert-UserData([hashtable]$Before) {
  foreach ($file in $Before.Keys) {
    $now = (Get-FileHash $file -Algorithm SHA256).Hash
    if ($now -ne $Before[$file]) { throw "$file changed" }
  }
  Write-Output "user data unchanged: $($Before.Count) files"
}

# HAL-11048: the reopen after "Restart to update" sometimes isn't seen. Says
# what is running, what the installer left behind and what Windows logged, so
# a failed run tells "never started", "started and died" and "slow" apart.
function Write-ReopenReport([datetime]$Since, [hashtable]$Seen) {
  Write-Output "--- reopen report: no Halonic within 180 s of update_restart ($($Since.ToString('HH:mm:ss')) local) ---"
  Write-Output "installed: $(Get-InstalledVersion); Halonic processes seen while waiting: $(if ($Seen.Count) { ($Seen.GetEnumerator() | ForEach-Object { "$($_.Key) from $($_.Value.ToString('HH:mm:ss'))" }) -join ', ' } else { 'none' })"
  Get-Process | Where-Object { $_.Name -match 'Halonic|setup|installer|agent|explorer|msedgewebview2' } | Sort-Object Name | Format-Table Id, Name, SessionId, StartTime, MainWindowTitle, Path -AutoSize | Out-String -Width 250 | Write-Output
  Get-CimInstance Win32_Process -Filter "Name like '%setup%' or Name like '%installer%' or Name like 'Halonic%'" -ErrorAction SilentlyContinue | ForEach-Object { "$($_.ProcessId) parent $($_.ParentProcessId): $($_.CommandLine)" } | Write-Output
  Get-WinEvent -FilterHashtable @{ LogName = 'Application'; StartTime = $Since.AddSeconds(-30) } -ErrorAction SilentlyContinue |
    Where-Object { $_.Message -match 'Halonic|halonic-agent-host|msedgewebview2' } | Select-Object -First 10 |
    ForEach-Object { "$($_.TimeCreated.ToString('HH:mm:ss')) $($_.ProviderName) $($_.Id): $($_.Message -replace '\s+', ' ')" } | Write-Output
  $updates = Join-Path $profileFolder 'updates'
  Get-ChildItem $updates -Recurse -ErrorAction SilentlyContinue | ForEach-Object { "$($_.FullName)  $($_.Length)  $($_.LastWriteTime.ToString('HH:mm:ss'))" } | Write-Output
  Get-Content (Join-Path $updates 'updates.log') -ErrorAction SilentlyContinue | Write-Output
  Get-Content $record -ErrorAction SilentlyContinue | Write-Output
  Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Halonic' -ErrorAction SilentlyContinue | Select-Object DisplayVersion, InstallLocation | Format-List | Out-String | Write-Output
  Get-ChildItem $dir -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)  $($_.LastWriteTime.ToString('HH:mm:ss'))" } | Write-Output
}

# The text of a window and of every control in it, through WM_GETTEXT, which
# also reads another process's controls. A hung window gives up after 1 s.
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class WindowText {
  delegate bool EnumProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc proc, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, IntPtr wParam, StringBuilder lParam, uint flags, uint timeout, out IntPtr result);
  static string Text(IntPtr hwnd) {
    var text = new StringBuilder(1024);
    IntPtr result;
    SendMessageTimeout(hwnd, 0x000D, (IntPtr)text.Capacity, text, 0x0002, 1000, out result);
    return text.ToString();
  }
  public static string[] Of(IntPtr window) {
    var texts = new List<string> { Text(window) };
    EnumChildWindows(window, (hwnd, _) => { texts.Add(Text(hwnd)); return true; }, IntPtr.Zero);
    return texts.ToArray();
  }
}
'@

# HAL-11982: the 0.1.2 installer sometimes doesn't finish within 120 s. Says
# whether it never started, sits in a window nobody sees (title, children of
# setup) or waits on a file: lists the installer and helper processes with
# their window titles, every file in the install folder another process still
# holds open, and what Halonic itself logged.
function Write-InstallReport([string]$Title) {
  Write-Output "--- install report: $Title ($((Get-Date).ToString('HH:mm:ss')) local) ---"
  $updates = Join-Path $profileFolder 'updates'
  Write-Output "installed: $(Get-InstalledVersion)"
  Get-Process | Where-Object { $_.Name -match 'Halonic|setup|installer|agent|srt|sandbox|whoami|uninstall|msedgewebview2' } | Sort-Object Name | Format-Table Id, Name, SessionId, StartTime, MainWindowTitle, Path -AutoSize | Out-String -Width 250 | Write-Output
  Get-CimInstance Win32_Process -Filter "Name like '%setup%' or Name like '%installer%' or Name like 'Halonic%' or Name like 'halonic%'" -ErrorAction SilentlyContinue | ForEach-Object { "$($_.ProcessId) parent $($_.ParentProcessId): $($_.CommandLine)" } | Write-Output
  # What the installer's window says, e.g. an abort message on its page.
  Get-Process | Where-Object { $_.Name -match 'setup|installer' -and $_.MainWindowHandle -ne 0 } | ForEach-Object {
    Write-Output "window of $($_.Id): $(([WindowText]::Of($_.MainWindowHandle) | Where-Object { $_ }) -join ' | ')"
  }
  Get-ChildItem $dir -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object {
    $locked = $false
    try { [IO.File]::Open($_.FullName, 'Open', 'ReadWrite', 'None').Close() } catch { $locked = $true }
    "$($_.FullName.Substring($dir.Length))  $($_.Length)  $($_.LastWriteTime.ToString('HH:mm:ss'))$(if ($locked) { '  IN USE' })"
  } | Write-Output
  Get-ChildItem $updates -Recurse -ErrorAction SilentlyContinue | ForEach-Object { "$($_.FullName)  $($_.Length)  $($_.LastWriteTime.ToString('HH:mm:ss'))" } | Write-Output
  Get-Content (Join-Path $updates 'updates.log') -ErrorAction SilentlyContinue | Write-Output
  Get-Content (Join-Path $updates 'updater.json') -ErrorAction SilentlyContinue | Write-Output
}

New-Item -ItemType Directory -Force $Serve | Out-Null
$server = Start-Process python -ArgumentList '-m', 'http.server', "$port", '--bind', '127.0.0.1', '--directory', $Serve -PassThru -WindowStyle Hidden
try {
  # Halonic 0.1.0, and the user's data from using it.
  $p = Start-Process $OldSetup -ArgumentList '/S' -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "the 0.1.0 installer exited with $($p.ExitCode)" }
  if ((Get-InstalledVersion) -ne '0.1.0') { throw "installed $(Get-InstalledVersion), not 0.1.0" }
  Assert-StartMenu $dir 'a fresh install'
  Set-OlderStartMenu $dir
  $workspace = Join-Path $env:RUNNER_TEMP 'update-workspace'
  $seeded = @{
    (Join-Path $profileFolder 'settings\host.json')                      = '{"version":1,"values":{}}'
    (Join-Path $profileFolder 'workspaces\update-test\runs\run-1.jsonl') = '{"type":"run.started","runId":"run-1"}'
    (Join-Path $workspace 'halonic.yaml')                                = 'name: update-test'
  }
  $before = @{}
  foreach ($file in $seeded.Keys) {
    New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
    Set-Content $file $seeded[$file] -Encoding utf8NoBOM
    $before[$file] = (Get-FileHash $file -Algorithm SHA256).Hash
  }

  # 1. 0.1.0 updates to 0.1.1 on "Restart to update" and opens again.
  $newName = Split-Path $NewSetup -Leaf
  Copy-Item $NewSetup (Join-Path $Serve $newName)
  Set-Manifest '0.1.1' $newName (Get-Signature (Join-Path $Serve $newName) '0.1.1' $Key)
  Start-Halonic
  Invoke-Driver wait ready 300
  # The Inbox, through its frame where the installer made one, or else as
  # an older shortcut starts it. Recorded open, so 0.1.1 reopens it at start.
  $inboxFrame = Join-Path $dir 'Halonic Inbox.exe'
  $frame = $null
  if (Test-Path $inboxFrame) { $frame = Start-Process $inboxFrame -PassThru } else { Start-Process (Join-Path $dir 'Halonic.exe') -ArgumentList '--app', 'inbox' | Out-Null }
  $openWindows = Join-Path $profileFolder 'studio\open-windows.json'
  Wait-Until { (Get-Content $openWindows -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json).windows.label -contains 'inbox' } 60 'the Inbox opening and being recorded open'
  Invoke-Driver call update_restart
  $reopenFrom = Get-Date
  $reopened = $false
  $seen = @{}
  foreach ($i in 1..90) {
    Start-Sleep -Seconds 2
    # Note every Halonic that shows up, so a relaunch that starts and dies
    # again within one 2 s step still leaves a trace.
    foreach ($proc in (Get-Process Halonic -ErrorAction SilentlyContinue)) { $seen[$proc.Id] = $proc.StartTime }
    if ((Get-InstalledVersion) -eq '0.1.1' -and (Get-Process Halonic -ErrorAction SilentlyContinue)) {
      $reopened = $true
      break
    }
  }
  if (-not $reopened) {
    Write-ReopenReport $reopenFrom $seen
    throw "Halonic didn't reopen as 0.1.1 (installed: $(Get-InstalledVersion))"
  }
  $entry = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Halonic'
  if ($entry.DisplayVersion -ne '0.1.1') { throw "the uninstall entry says $($entry.DisplayVersion)" }
  Assert-StartMenu $dir 'the update to 0.1.1'
  if ($frame -and (Get-Process -Id $frame.Id -ErrorAction SilentlyContinue)) { throw "0.1.0's Inbox frame is still running after the update" }
  # The frames are made again as hard links to 0.1.1's Halonic.exe, not left
  # as 0.1.0's (the runner's disk is NTFS, so no copy is needed).
  $halonicExe = Join-Path $dir 'Halonic.exe'
  $links = @(fsutil hardlink list $halonicExe | ForEach-Object { Split-Path $_ -Leaf })
  foreach ($name in @('Halonic Inbox.exe', 'Halonic Messenger.exe')) {
    if ($links -notcontains $name) { throw "$name isn't a hard link to Halonic.exe after the update (links: $($links -join ', '))" }
  }
  # The new version's first start reads the install record and clears it,
  # then proves it starts, and the installer kept for 0.1.0 goes.
  try {
    Wait-Until { $saved = Get-Record; $saved -and -not $saved.install } 60 "0.1.1 clearing the install record"
  } catch {
    Write-InstallReport 'install record not cleared within 60 s of 0.1.1 reopening'
    throw
  }
  $updates = Join-Path $profileFolder 'updates'
  Wait-Until { Test-Path (Join-Path $updates 'started-0.1.1') } 120 '0.1.1 proving it starts'
  if (Test-Path (Join-Path $updates 'installers\Halonic-0.1.0-windows-x64-setup.exe')) { throw "0.1.0's kept installer wasn't removed" }
  if (-not (Test-Path (Join-Path $updates 'installers\Halonic-0.1.1-windows-x64-setup.exe'))) { throw "0.1.1's installer wasn't kept" }
  # Beside it, the setup version its srt needs, for the rollback guard (HAL-5404 S3).
  $setupVersion = (Get-Content -Raw (Join-Path $PSScriptRoot '../../../../packages/adapters/sandbox-srt/windows-setup-version.json') | ConvertFrom-Json).setupVersion
  $kept = Get-Content (Join-Path $updates 'installers\Halonic-0.1.1.srt-setup') -Raw -ErrorAction SilentlyContinue
  if ("$kept".Trim() -ne "$setupVersion") { throw "0.1.1's kept setup version is '$kept', not $setupVersion" }
  if (Test-Path (Join-Path $updates 'installers\Halonic-0.1.0.srt-setup')) { throw "0.1.0's kept setup version wasn't removed" }
  Assert-UserData $before
  # The bytes this update downloaded (HAL-20594): the installer, and the
  # sandbox parts 0.1.1 fetched into the profile's parts\ folder after its
  # restart. A part is deleted once installed, so the folder only shows one
  # still waiting; none while the installer bundles the parts.
  $installerBytes = (Get-Item (Join-Path $updates 'installers\Halonic-0.1.1-windows-x64-setup.exe')).Length
  $partBytes = [long](Get-ChildItem (Join-Path $profileFolder 'parts') -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  $downloaded = "Update 0.1.0 to 0.1.1 downloaded $installerBytes bytes of installer and $partBytes bytes of sandbox parts still in parts\."
  Write-Output $downloaded
  if ($env:GITHUB_STEP_SUMMARY) { Add-Content $env:GITHUB_STEP_SUMMARY "### Windows update`n`n$downloaded" -Encoding utf8NoBOM }
  Stop-Halonic

  # 2. A signature from another key: refused, deleted, nothing installed.
  Set-Manifest '0.1.2' $newName (Get-Signature (Join-Path $Serve $newName) '0.1.2' $OtherKey)
  Start-Halonic
  Invoke-Driver wait signature-mismatch 300
  Stop-Halonic
  if ((Get-InstalledVersion) -ne '0.1.1') { throw "a bad signature changed the install to $(Get-InstalledVersion)" }
  Assert-UserData $before

  # 3. A download that fails: nothing changes.
  Set-Manifest '0.1.2' 'missing-setup.exe' (Get-Signature (Join-Path $Serve $newName) '0.1.2' $Key)
  Start-Halonic
  Invoke-Driver wait download-failed 300
  Stop-Halonic
  if ((Get-InstalledVersion) -ne '0.1.1') { throw "a failed download changed the install to $(Get-InstalledVersion)" }
  Assert-UserData $before

  # 4. A 0.1.2 that doesn't start: back to 0.1.1 by itself.
  $brokenName = Split-Path $BrokenSetup -Leaf
  Copy-Item $BrokenSetup (Join-Path $Serve $brokenName)
  Set-Manifest '0.1.2' $brokenName (Get-Signature (Join-Path $Serve $brokenName) '0.1.2' $Key)
  Start-Halonic
  Invoke-Driver wait ready 300
  Invoke-Driver call update_restart
  try {
    Wait-Until { (Get-InstalledVersion) -eq '0.1.2' } 120 '0.1.2 installing'
  } catch {
    Write-InstallReport 'no 0.1.2 within 120 s of update_restart'
    throw
  }
  try {
    Wait-Until { (Get-InstalledVersion) -eq '0.1.1' -and (Get-Process Halonic -ErrorAction SilentlyContinue) } 420 'going back to 0.1.1'
  } catch {
    # Say where the way back stopped: which installer ran, what started, what the log says.
    Write-Output "installed: $(Get-InstalledVersion)"
    Get-Process | Where-Object { $_.Name -match 'Halonic|setup|agent|whoami|uninstall' } | Format-Table Id, Name, StartTime, Path -AutoSize | Out-String | Write-Output
    Get-ChildItem $updates -Recurse -ErrorAction SilentlyContinue | ForEach-Object { "$($_.FullName)  $($_.Length)  $($_.LastWriteTime)" } | Write-Output
    Get-Content (Join-Path $updates 'updates.log') -ErrorAction SilentlyContinue | Write-Output
    Get-Content (Join-Path $updates 'updater.json') -ErrorAction SilentlyContinue | Write-Output
    Get-ChildItem $dir -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)  $($_.LastWriteTime)" } | Write-Output
    throw
  }
  try {
    Wait-Until { $saved = Get-Record; $saved.install.target -eq '0.1.2' -and $saved.install.failures -eq 1 } 60 "0.1.1 counting 0.1.2 as didn't install"
  } catch {
    Write-Output "installed: $(Get-InstalledVersion)"
    Get-Content (Join-Path $updates 'updater.json') -ErrorAction SilentlyContinue | Write-Output
    Get-Content (Join-Path $updates 'updates.log') -ErrorAction SilentlyContinue | Write-Output
    Get-Process | Where-Object { $_.Name -match 'Halonic|setup|agent|whoami' } | Format-Table Id, Name, StartTime, Path -AutoSize | Out-String | Write-Output
    throw
  }
  $log = Get-Content (Join-Path $updates 'updates.log') -Raw
  if ($log -notmatch 'Installing 0\.1\.2 over 0\.1\.1\. If 0\.1\.2 doesn''t start, run .+Halonic-0\.1\.1-windows-x64-setup\.exe to go back') { throw "updates.log doesn't say how to go back: $log" }
  # The rollback guard let it go back: same setup version, so nothing refused.
  if ($log -match 'installer: ') { throw "the installer logged a rollback guard line: $log" }
  Assert-UserData $before

  # 5. An install by hand over an older version, as a newer preview over the
  # last one (HAL-18308). Halonic and the way back are closed first.
  Stop-Halonic
  Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($BrokenSetup)) -ErrorAction SilentlyContinue | Stop-Process -Force
  Set-OlderStartMenu $dir
  $p = Start-Process $BrokenSetup -ArgumentList '/S' -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "the 0.1.2 installer over 0.1.1 exited with $($p.ExitCode)" }
  if ((Get-InstalledVersion) -ne '0.1.2') { throw "installed $(Get-InstalledVersion) by hand, not 0.1.2" }
  Assert-StartMenu $dir 'an install over 0.1.1'
  Write-Output 'update test passed'
} finally {
  Stop-Halonic
  $server | Stop-Process -Force -ErrorAction SilentlyContinue
  Remove-Item -Path $policyKeys -Recurse -ErrorAction SilentlyContinue
  $uninstall = Join-Path $dir 'uninstall.exe'
  if (Test-Path $uninstall) { Start-Process $uninstall -ArgumentList '/S' -Wait | Out-Null }
}
