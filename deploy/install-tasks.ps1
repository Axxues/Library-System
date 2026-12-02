# Registers the scheduled tasks for the library PC. Run once, from a normal PowerShell window:
#   powershell -ExecutionPolicy Bypass -File deploy\install-tasks.ps1
# Add -AtStartup (needs an elevated "Run as administrator" window) to start the API when Windows
# boots, even before anyone signs in. Without it the API starts when this user signs in.
param([switch]$AtStartup)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$user = "$env:USERDOMAIN\$env:USERNAME"
$ps = (Get-Command powershell.exe).Source

$trigger = if ($AtStartup) { New-ScheduledTaskTrigger -AtStartup } else { New-ScheduledTaskTrigger -AtLogOn -User $user }
$api = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f (Join-Path $root 'deploy\start-library.ps1'))
$apiSettings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
$principal = if ($AtStartup) { New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited } else { New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited }
Register-ScheduledTask -TaskName 'Library API' -Action $api -Trigger $trigger -Settings $apiSettings -Principal $principal -Force | Out-Null

$node = (Get-Command node).Source
$backup = New-ScheduledTaskAction -Execute $node -Argument 'scripts\backup.js --verify' -WorkingDirectory (Join-Path $root 'server')
$backupSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName 'Library Backup' -Action $backup -Trigger (New-ScheduledTaskTrigger -Daily -At 2:00AM) -Settings $backupSettings -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) -Force | Out-Null

Get-ScheduledTask -TaskName 'Library API', 'Library Backup' | Select-Object TaskName, State | Format-Table -AutoSize
Write-Host ('API task trigger: ' + $(if ($AtStartup) { 'at Windows startup' } else { 'at sign-in of ' + $user }))
