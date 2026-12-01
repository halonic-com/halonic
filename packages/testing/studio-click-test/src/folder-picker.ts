import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type RunPowershell, runPowershell } from "./powershell.ts";

/**
 * Picks a folder in the shell's folder picker, as a person would (HAL-22571). The picker is the
 * Windows folder dialog, which WebDriver can't reach, so the click test finds it with Windows UI
 * Automation, as `shell-dialog.ts` finds the shell's task dialogs: a dialog window (`#32770`) that
 * holds the edit box named `Folder:`. The shell gives the picker Studio's window as its owner, and
 * UI Automation lists an owned dialog under its owner, not under the desktop, so the script looks
 * among the desktop's windows and among each one's children (HAL-22695: step 83 looked only at
 * the desktop's, and missed the picker while the shell waited on `pick_folder`). The script types the folder's path there and presses
 * Select Folder, by its Invoke pattern or else with BM_CLICK to the button's window. If the dialog
 * is still open after that, it prints what the dialog holds for the job log; if none showed, the
 * names of the dialogs that did.
 */
const pickScript = `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$automation = [System.Windows.Automation.AutomationElement]
$children = [System.Windows.Automation.TreeScope]::Children
$anything = [System.Windows.Automation.Condition]::TrueCondition
$descendants = [System.Windows.Automation.TreeScope]::Descendants
$invokable = [System.Windows.Automation.InvokePattern]::Pattern
$valued = [System.Windows.Automation.ValuePattern]::Pattern
$dialogIs = New-Object System.Windows.Automation.PropertyCondition($automation::ClassNameProperty, '#32770')
$folderBoxIs = New-Object System.Windows.Automation.AndCondition(
  (New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)),
  (New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, 'Folder:')))
$selectIs = New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, 'Select Folder')
function Get-Dialogs {
  $root = $automation::RootElement
  foreach ($window in @($root) + @($root.FindAll($children, $anything))) {
    $window.FindAll($children, $dialogIs)
  }
}
function Find-Picker {
  foreach ($dialog in Get-Dialogs) {
    $box = $dialog.FindFirst($descendants, $folderBoxIs)
    if ($null -ne $box) { return @($dialog, $box) }
  }
  return $null
}
function Find-Picker {
  $root = $automation::RootElement
  $found = Find-PickerIn $root
  if ($null -ne $found) { return $found }
  foreach ($window in $root.FindAll($children, [System.Windows.Automation.Condition]::TrueCondition)) {
    $found = Find-PickerIn $window
    if ($null -ne $found) { return $found }
  }
  return $null
}
Add-Type -Namespace ClickTest -Name Picker -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr SendMessage(System.IntPtr window, int message, System.IntPtr wParam, System.IntPtr lParam);'
$buttonClick = 0x00F5
$deadline = (Get-Date).AddMilliseconds([int]$env:CLICK_TEST_WAIT_MS)
do {
  $found = Find-Picker
  if ($null -ne $found) {
    $dialog, $box = $found
    $box.GetCurrentPattern($valued).SetValue($env:CLICK_TEST_FOLDER)
    $select = $dialog.FindFirst($descendants, $selectIs)
    if ($null -eq $select) {
      [Console]::Out.WriteLine("The folder picker has no Select Folder button.")
      exit 4
    }
    $pattern = $null
    if ($select.TryGetCurrentPattern($invokable, [ref]$pattern)) {
      $pattern.Invoke()
    } else {
      [void][ClickTest.Picker]::SendMessage([System.IntPtr]$select.Current.NativeWindowHandle, $buttonClick, [System.IntPtr]::Zero, [System.IntPtr]::Zero)
    }
    Start-Sleep -Milliseconds 1000
    if ($null -eq (Find-Picker)) { exit 0 }
    $seen = $dialog.FindAll($descendants, $anything) | ForEach-Object { "$($_.Current.ControlType.ProgrammaticName) '$($_.Current.Name)'" }
    [Console]::Out.WriteLine("The folder picker stayed open; it holds: " + ($seen -join '; '))
    exit 4
  }
  Start-Sleep -Milliseconds 500
} while ((Get-Date) -lt $deadline)
$open = Get-Dialogs | ForEach-Object { "'$($_.Current.Name)'" }
if ($null -ne $open) { [Console]::Out.WriteLine("Dialogs open without a Folder: box: " + ($open -join '; ')) }
exit 3
`;

/** The script's exit code when no folder picker showed in time. */
const notShown = 3;

/**
 * Makes `folder` afresh with `files`, given by their paths in it, such as `src/main.ts`; what an
 * earlier run left there goes first.
 */
export async function makeFolder(
  folder: string,
  files: Readonly<Record<string, string>>,
): Promise<void> {
  await rm(folder, { recursive: true, force: true });
  for (const [path, text] of Object.entries(files)) {
    const file = join(folder, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
}

/**
 * Picks `folder` in the shell's folder picker once it shows, waiting at most `waitMs`. Resolves
 * to why it couldn't, or undefined once picked. `run` runs the script; tests give a fake.
 */
export async function pickInFolderPicker(
  folder: string,
  waitMs: number,
  run: RunPowershell = runPowershell,
): Promise<string | undefined> {
  const { code, output } = await run(pickScript, {
    CLICK_TEST_FOLDER: folder,
    CLICK_TEST_WAIT_MS: String(waitMs),
  });
  if (code === 0) return undefined;
  const said = output.trim() === "" ? "" : ` ${output.trim()}`;
  if (code === notShown) return `No folder picker showed within ${waitMs / 1000} s.${said}`;
  return `Picking ${folder} in the folder picker exited ${code}.${said}`;
}
