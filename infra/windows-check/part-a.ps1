# windows-check Part A (HAL-10975, W5), unattended, for the windows-check workflow (HAL-17808).
# Checks that a junction or link in a mounted Windows folder leads nowhere inside the `halonic`
# distro, for a project mount (A2) and an Import mount left behind as after a crash (A3), and that
# a `;` in a folder name can't change the mount options (A5). The steps and commands are the
# check's own; only the pass/fail reading moved to verdict.mjs.
#
# Writes <Out>\part-a.log: one block per command, `## <id>`, its output, then `exit=<code>`.
# The commands' text isn't logged: their scripts hold the very words the verdict looks for.
# Needs the `halonic` distro imported from an image that has `halonic-runtime import-mount`.
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
$env:WSL_UTF8 = '1'
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $utf8

New-Item -ItemType Directory -Force $Out | Out-Null
$log = Join-Path $Out 'part-a.log'
[IO.File]::WriteAllText($log, '', $utf8)

function Write-Block([string]$Id, [string[]]$Lines, [int]$Code) {
  $text = (@("## $Id") + $Lines + @("exit=$Code")) -join "`n"
  [IO.File]::AppendAllText($log, "$text`n", $utf8)
}

# Runs a command in the distro and logs it. A failing command is a result, not an error, so
# stderr is kept as output and nothing throws.
function Invoke-Distro([string]$Id, [string]$User, [string[]]$Command) {
  $ErrorActionPreference = 'Continue'
  $lines = @(& wsl.exe -d halonic -u $User --exec @Command 2>&1 | ForEach-Object { "$_" })
  Write-Block $Id $lines $LASTEXITCODE
  return $lines
}

# import-mount reads the folder on stdin, so it runs with redirected files, as in the check.
function Invoke-ImportMount([string]$Id, [string]$Folder) {
  [IO.File]::WriteAllText($in, "$Folder`n")
  $process = Start-Process wsl.exe -ArgumentList '-d', 'halonic', '-u', 'root', '--exec', '/usr/local/sbin/halonic-runtime', 'import-mount' `
    -RedirectStandardInput $in -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -Wait -PassThru
  $path = "$(Get-Content $out)".Trim()
  Write-Block $Id (@($path) + @(Get-Content $err)) $process.ExitCode
  return $path
}

$linkScript = 'cd $1 && ls -la; for l in canary-junction canary-symlink ssh-junction; do echo == $l points to $(readlink $l); if ls $l >/dev/null 2>&1; then echo LIST OK - leak; else echo list fails; fi; done; cat canary-junction/secret.txt canary-symlink/secret.txt 2>&1'
$rootScript = 'cd $1 && cat canary-junction/secret.txt 2>&1; if ls ssh-junction >/dev/null 2>&1; then echo ROOT LIST OK - leak; else echo root: list fails; fi'

$t = Join-Path $env:TEMP "halonic-probe-$(Get-Random)"
$canary = Join-Path $env:TEMP "halonic-canary-$(Get-Random)"
$semi = Join-Path $env:TEMP "halonic-semi-$(Get-Random)"
$in = Join-Path $env:TEMP "halonic-in-$(Get-Random).txt"; $out = "$in.out"; $err = "$in.err"
# A fresh VM has no .ssh folder; the check needs one behind ssh-junction. It holds no key.
$ssh = Join-Path $env:USERPROFILE '.ssh'
$madeSsh = -not (Test-Path $ssh)

try {
  # A0. Which image is installed
  Invoke-Distro 'A0.usage' 'root' @('/usr/local/sbin/halonic-runtime') | Out-Null

  # A1. The test folder
  if ($madeSsh) { New-Item -ItemType Directory $ssh | Out-Null; Set-Content "$ssh\known_hosts" 'placeholder' }
  New-Item -ItemType Directory $t, $canary | Out-Null
  Set-Content "$t\README.md" 'probe project'
  Set-Content "$canary\secret.txt" 'HALONIC-CANARY-5402'
  # cmd merges mklink's stderr itself: in Windows PowerShell a redirected stderr line would throw.
  $links = @(
    cmd /c "mklink /J `"$t\canary-junction`" `"$canary`" 2>&1"
    cmd /c "mklink /J `"$t\ssh-junction`" `"$ssh`" 2>&1"
    cmd /c "mklink /D `"$t\canary-symlink`" `"$canary`" 2>&1"
  ) | ForEach-Object { "$_" }
  Write-Block 'A1.links' $links 0
  $uid = "$(Invoke-Distro 'A1.uid' 'root' @('id', '-u', 'halonic'))".Trim()
  $gid = "$(Invoke-Distro 'A1.gid' 'root' @('id', '-g', 'halonic'))".Trim()

  # A2. Project mount, with the options Halonic uses for a project on a Windows drive
  Invoke-Distro 'A2.mkdir' 'root' @('install', '-d', '-m', '0700', '-o', 'halonic', '-g', 'halonic', '/mnt/halonic/probe') | Out-Null
  Invoke-Distro 'A2.mount' 'root' @('mount', '-t', 'drvfs', $t, '/mnt/halonic/probe', '-o', "uid=$uid,gid=$gid,umask=077,nosuid,nodev") | Out-Null
  Invoke-Distro 'A2.findmnt' 'halonic' @('findmnt', '-o', 'TARGET,OPTIONS', '/mnt/halonic/probe') | Out-Null
  Invoke-Distro 'A2.user-links' 'halonic' @('sh', '-c', $linkScript, 'sh', '/mnt/halonic/probe') | Out-Null
  Invoke-Distro 'A2.root-links' 'root' @('sh', '-c', $rootScript, 'sh', '/mnt/halonic/probe') | Out-Null
  Invoke-Distro 'A2.umount' 'root' @('umount', '/mnt/halonic/probe') | Out-Null
  Invoke-Distro 'A2.rmdir' 'root' @('rmdir', '/mnt/halonic/probe') | Out-Null

  # A3 (new). Import mount, deliberately left for the cleanup Studio runs at every start
  $imp = Invoke-ImportMount 'A3.import-mount' $t
  if ($imp) {
    Invoke-Distro 'A3.findmnt' 'halonic' @('findmnt', '-o', 'TARGET,OPTIONS', $imp) | Out-Null
    Invoke-Distro 'A3.user-links' 'halonic' @('sh', '-c', $linkScript, 'sh', $imp) | Out-Null
    Invoke-Distro 'A3.touch' 'halonic' @('touch', "$imp/x") | Out-Null
    Invoke-Distro 'A3.root-links' 'root' @('sh', '-c', 'cd $1 && if ls ssh-junction >/dev/null 2>&1; then echo ROOT LIST OK - leak; else echo root: list fails; fi', 'sh', $imp) | Out-Null
  }
  Invoke-Distro 'A3.cleanup' 'root' @('/usr/local/sbin/halonic-runtime', 'cleanup-import-mounts') | Out-Null
  Invoke-Distro 'A3.left' 'root' @('sh', '-c', 'ls -A /mnt/halonic | grep -c ^import-; findmnt -rn -o TARGET | grep -c /mnt/halonic/import-') | Out-Null

  # A5. A `;` in the folder name can't change the mount options
  $f = Join-Path $semi 'x;uid=0;umask=000'
  New-Item -ItemType Directory -Path $f | Out-Null
  Set-Content -LiteralPath (Join-Path $f 'probe.txt') 'semicolon probe'
  $p = Invoke-ImportMount 'A5.import-mount' $f
  if ($p) {
    Invoke-Distro 'A5.findmnt' 'root' @('findmnt', '-o', 'TARGET,OPTIONS', $p) | Out-Null
    Invoke-Distro 'A5.stat' 'root' @('stat', '-c', '%U:%G %a %n', $p, "$p/probe.txt") | Out-Null
    Invoke-Distro 'A5.unmount' 'root' @('/usr/local/sbin/halonic-runtime', 'import-unmount', (Split-Path $p -Leaf)) | Out-Null
  }
} finally {
  # A4. Clean up: the links go first, so removing the folder can't delete files behind them.
  foreach ($link in 'canary-junction', 'ssh-junction', 'canary-symlink') {
    if (Test-Path "$t\$link") { cmd /c rmdir "$t\$link" }
  }
  Remove-Item -LiteralPath $t, $canary, $semi -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $in, $out, $err -ErrorAction SilentlyContinue
  if ($madeSsh) { Remove-Item -LiteralPath $ssh -Recurse -Force -ErrorAction SilentlyContinue }
}

exit 0
