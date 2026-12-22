# Checks the frameless window with real mouse and keyboard input: no title bar,
# working window buttons, dragging, and double-click to maximize. Meant for CI.
# STUDIÉ must already be open on its first-run screen, at 100% display scaling.
param([Parameter(Mandatory)][int]$ProcessId)
$ErrorActionPreference = "Stop"

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Win {
  public struct RECT { public int Left, Top, Right, Bottom; }
  public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
}
"@
[Win]::SetProcessDPIAware() | Out-Null

$process = Get-Process -Id $ProcessId
$handle = $process.MainWindowHandle
if ($handle -eq [IntPtr]::Zero) { throw "STUDIÉ has no window" }

function Bounds { $r = New-Object Win+RECT; [Win]::GetWindowRect($handle, [ref]$r) | Out-Null; $r }
function Client {
  $r = New-Object Win+RECT; [Win]::GetClientRect($handle, [ref]$r) | Out-Null
  $p = New-Object Win+POINT; [Win]::ClientToScreen($handle, [ref]$p) | Out-Null
  [pscustomobject]@{ Left = $p.X; Top = $p.Y; Width = $r.Right; Height = $r.Bottom }
}
function Press { [Win]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero) }
function Release { [Win]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) }
function Click([int]$x, [int]$y) {
  [Win]::SetCursorPos($x, $y) | Out-Null; Start-Sleep -Milliseconds 300
  Press; Start-Sleep -Milliseconds 40; Release; Start-Sleep -Milliseconds 900
}
# Distances from the top right corner, matching WindowFrame.tsx.
$buttons = @{ Close = 26; Maximize = 67; Minimize = 108 }
function ClickButton([string]$name) { $c = Client; Click ($c.Left + $c.Width - $buttons[$name]) ($c.Top + 33) }
function Check([bool]$ok, [string]$what) {
  if (-not $ok) { throw "Window test failed: $what" }
  Write-Host "ok  $what"
}

[Win]::SetForegroundWindow($handle) | Out-Null
Start-Sleep 1

$bounds = Bounds; $client = Client
Check (($client.Top - $bounds.Top) -lt 12) "no system title bar (window top $($bounds.Top), content top $($client.Top))"

ClickButton Maximize
Check ([Win]::IsZoomed($handle)) "maximize button"
ClickButton Maximize
Check (-not [Win]::IsZoomed($handle)) "restore button"

$before = Bounds; $c = Client
$x = $c.Left + 500; $y = $c.Top + 20
[Win]::SetCursorPos($x, $y) | Out-Null; Start-Sleep -Milliseconds 300
Press; Start-Sleep -Milliseconds 300
foreach ($i in 1..10) { [Win]::SetCursorPos($x + 4 * $i, $y + 3 * $i) | Out-Null; Start-Sleep -Milliseconds 40 }
Release; Start-Sleep -Milliseconds 700
$after = Bounds
Check (($after.Left - $before.Left) -gt 20 -and ($after.Top - $before.Top) -gt 15) "drag to move ($($before.Left),$($before.Top) to $($after.Left),$($after.Top))"

$c = Client
[Win]::SetCursorPos($c.Left + 500, $c.Top + 20) | Out-Null; Start-Sleep -Milliseconds 700
Press; Start-Sleep -Milliseconds 30; Release; Start-Sleep -Milliseconds 120; Press; Start-Sleep -Milliseconds 30; Release
Start-Sleep 1
Check ([Win]::IsZoomed($handle)) "double-click to maximize"
ClickButton Maximize

# Windows key + Left arrow snaps the window to half of the screen.
foreach ($event in @(@(0x5B, 0), @(0x25, 1), @(0x25, 3), @(0x5B, 2))) {
  [Win]::keybd_event($event[0], 0, $event[1], [UIntPtr]::Zero); Start-Sleep -Milliseconds 80
}
Start-Sleep 1
$snapped = Bounds
Write-Host "::notice title=Window snapping::Before $($after.Left),$($after.Top),$($after.Right),$($after.Bottom). After Win+Left $($snapped.Left),$($snapped.Top),$($snapped.Right),$($snapped.Bottom)."

ClickButton Minimize
Check ([Win]::IsIconic($handle)) "minimize button"
[Win]::ShowWindow($handle, 9) | Out-Null
# Minimizing activates another window, such as the runner's terminal, which can
# stay on top of the restored one and take the click. Keep STUDIÉ above it: -1 is
# "topmost", and 3 leaves its size and position alone.
[Win]::SetWindowPos($handle, [IntPtr]::new(-1), 0, 0, 0, 0, 3) | Out-Null
[Win]::SetForegroundWindow($handle) | Out-Null
Start-Sleep 1

function Owner([IntPtr]$h) {
  $id = [uint32]0; [Win]::GetWindowThreadProcessId($h, [ref]$id) | Out-Null
  "$((Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName)"
}
# Found before the click, because the window is gone after it.
$c = Client
$point = New-Object Win+POINT; $point.X = $c.Left + $c.Width - $buttons.Close; $point.Y = $c.Top + 33
$target = Owner ([Win]::GetAncestor([Win]::WindowFromPoint($point), 2))
$front = Owner ([Win]::GetForegroundWindow())
ClickButton Close
$closed = $process.WaitForExit(8000)
if (-not $closed) {
  # Tells a click that never arrived from an app that is slow, or stuck, on exit.
  $visible = [Win]::IsWindowVisible($handle)
  $late = $process.WaitForExit(20000)
  Write-Host "::notice title=Close button::Under the pointer: $target. In front: $front. Window still visible after 8 s: $visible. Exited within 28 s: $late."
}
Check $closed "close button"
