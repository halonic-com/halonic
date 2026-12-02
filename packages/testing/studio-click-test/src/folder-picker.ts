import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type RunPowershell, runPowershell } from "./powershell.ts";

/**
 * Picks a folder in the shell's folder picker, as a person would (HAL-22571). The picker is the
 * Windows folder dialog, which WebDriver can't reach, so the click test finds it with Windows UI
 * Automation, as `shell-dialog.ts` finds the shell's task dialogs: a dialog window (`#32770`) with
 * a Select Folder button and the folder's edit box. The shell gives the picker Studio's window as
 * its parent (`pick_folder` in `native_dialogs.rs`), and UI Automation lists an owned window under
 * its owner, not under the desktop, so the script looks among the top-level windows' children too:
 * the desktop's own children alone never held it (HAL-22815, run 46799752701).
 * The box is the edit named `Folder:`, or else the one with the common dialog's id for it, `edt1`
 * (1152) or `cmb13`'s (1148): on the runner the picker showed with no edit by that name. When UI
 * Automation shows no such box (on the runner it showed only the search box), the script takes the
 * dialog's own Win32 box, the Edit window under its control 1148 or 1152, and sets its text with
 * WM_SETTEXT. It types the folder's path there and presses Select Folder, by its Invoke pattern or
 * else with BM_CLICK to the button's window. If the dialog is still open after that, it prints what
 * the dialog holds for the job log; if none showed, the top-level windows, each open dialog's
 * name, its edit and combo boxes and its child windows, and every window of Halonic's processes,
 * hidden ones too, with its owner: on main the picker showed nowhere UI Automation looks, though the
 * shell was waiting on it (HAL-22815, run 46823125161).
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
$editIs = New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
$boxLike = New-Object System.Windows.Automation.OrCondition($editIs,
  (New-Object System.Windows.Automation.PropertyCondition($automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)))
$selectIs = New-Object System.Windows.Automation.PropertyCondition($automation::NameProperty, 'Select Folder')
$folderBoxIds = @('1152', '1148')
function Find-FolderBox($dialog) {
  foreach ($edit in $dialog.FindAll($descendants, $editIs)) {
    $current = $edit.Current
    if ($current.Name -eq 'Folder:' -or $current.AutomationId -in $folderBoxIds) { return $edit }
  }
  $window = [ClickTest.Picker]::FolderBox([System.IntPtr]$dialog.Current.NativeWindowHandle)
  if ($window -ne [System.IntPtr]::Zero) { return $window }
  return $null
}
function Find-PickerIn($parent) {
  foreach ($dialog in $parent.FindAll($children, $dialogIs)) {
    if ($null -eq $dialog.FindFirst($descendants, $selectIs)) { continue }
    $box = Find-FolderBox $dialog
    if ($null -ne $box) { return @($dialog, $box) }
  }
  return $null
}
function Find-Picker {
  $root = $automation::RootElement
  $found = Find-PickerIn $root
  if ($null -ne $found) { return $found }
  foreach ($window in $root.FindAll($children, $anything)) {
    $found = Find-PickerIn $window
    if ($null -ne $found) { return $found }
  }
  return $null
}
function Set-Folder($box) {
  if ($box -is [System.IntPtr]) {
    [void][ClickTest.Picker]::SetText($box, $env:CLICK_TEST_FOLDER)
  } else {
    $box.GetCurrentPattern($valued).SetValue($env:CLICK_TEST_FOLDER)
  }
}
Add-Type -Namespace ClickTest -Name Picker -MemberDefinition @'
[DllImport("user32.dll")] public static extern System.IntPtr SendMessage(System.IntPtr window, int message, System.IntPtr wParam, System.IntPtr lParam);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern System.IntPtr SendMessage(System.IntPtr window, int message, System.IntPtr wParam, string text);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(System.IntPtr window, System.Text.StringBuilder name, int size);
[DllImport("user32.dll")] static extern System.IntPtr GetParent(System.IntPtr window);
[DllImport("user32.dll")] static extern int GetDlgCtrlID(System.IntPtr window);
public delegate bool ChildProc(System.IntPtr window, System.IntPtr data);
[DllImport("user32.dll")] static extern bool EnumChildWindows(System.IntPtr parent, ChildProc proc, System.IntPtr data);
static string ClassOf(System.IntPtr window) {
  var name = new System.Text.StringBuilder(256);
  GetClassName(window, name, name.Capacity);
  return name.ToString();
}
public static System.IntPtr FolderBox(System.IntPtr dialog) {
  var found = System.IntPtr.Zero;
  EnumChildWindows(dialog, (window, data) => {
    if (ClassOf(window) != "Edit" || !InFolderBox(window, dialog)) return true;
    found = window;
    return false;
  }, System.IntPtr.Zero);
  return found;
}
static bool InFolderBox(System.IntPtr window, System.IntPtr dialog) {
  for (var at = window; at != System.IntPtr.Zero && at != dialog; at = GetParent(at)) {
    var id = GetDlgCtrlID(at);
    if (id == 1148 || id == 1152) return true;
  }
  return false;
}
public static void SetText(System.IntPtr window, string text) { SendMessage(window, 0x000C, System.IntPtr.Zero, text); }
public static string Children(System.IntPtr dialog) {
  var seen = new System.Collections.Generic.List<string>();
  EnumChildWindows(dialog, (window, data) => {
    seen.Add(ClassOf(window) + "#" + GetDlgCtrlID(window) + "<" + ClassOf(GetParent(window)));
    return true;
  }, System.IntPtr.Zero);
  return string.Join(", ", seen);
}
[DllImport("user32.dll")] static extern bool EnumWindows(ChildProc proc, System.IntPtr data);
[DllImport("user32.dll")] static extern int GetWindowThreadProcessId(System.IntPtr window, out int process);
[DllImport("user32.dll")] static extern bool IsWindowVisible(System.IntPtr window);
[DllImport("user32.dll")] static extern System.IntPtr GetWindow(System.IntPtr window, int command);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(System.IntPtr window, System.Text.StringBuilder text, int size);
public static string ProcessWindows(int[] processes) {
  var seen = new System.Collections.Generic.List<string>();
  EnumWindows((window, data) => {
    int process;
    GetWindowThreadProcessId(window, out process);
    if (System.Array.IndexOf(processes, process) < 0) return true;
    var title = new System.Text.StringBuilder(256);
    GetWindowText(window, title, title.Capacity);
    var owner = GetWindow(window, 4);
    var shown = IsWindowVisible(window) ? "shown" : "hidden";
    var owned = owner == System.IntPtr.Zero ? "" : " owned by " + ClassOf(owner);
    seen.Add("'" + title + "' (" + ClassOf(window) + ", " + shown + owned + ")");
    return true;
  }, System.IntPtr.Zero);
  return string.Join("; ", seen);
}
'@
$buttonClick = 0x00F5
$deadline = (Get-Date).AddMilliseconds([int]$env:CLICK_TEST_WAIT_MS)
do {
  $found = Find-Picker
  if ($null -ne $found) {
    $dialog, $box = $found
    Set-Folder $box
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
$windows = $automation::RootElement.FindAll($children, $anything)
[Console]::Out.WriteLine("Top-level windows: " + (($windows | ForEach-Object { "'$($_.Current.Name)' ($($_.Current.ClassName))" }) -join '; '))
$open = @($automation::RootElement) + @($windows) | ForEach-Object { $_.FindAll($children, $dialogIs) } | ForEach-Object {
  $boxes = $_.FindAll($descendants, $boxLike) | ForEach-Object { "$($_.Current.ControlType.ProgrammaticName) '$($_.Current.Name)' #$($_.Current.AutomationId)" }
  $inner = [ClickTest.Picker]::Children([System.IntPtr]$_.Current.NativeWindowHandle)
  "'$($_.Current.Name)' [" + ($boxes -join ', ') + "] windows [" + $inner + "]"
}
if ($null -ne $open) { [Console]::Out.WriteLine("Dialogs open without a folder box: " + ($open -join '; ')) }
$halonic = [int[]]@(Get-Process -Name 'Halonic*' -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
[Console]::Out.WriteLine("Halonic's windows: " + [ClickTest.Picker]::ProcessWindows($halonic))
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
