# Starts the Sto. Tomas Library system: makes sure MySQL is running, then runs the API
# (which also serves the website) and restarts it if it ever exits.
# Run by the "Library API" scheduled task (see install-tasks.ps1); can also be run by hand.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$serverDir = Join-Path $root 'server'
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$port = 4000
$envFile = Join-Path $serverDir '.env'
if (Test-Path $envFile) {
  $m = Select-String -Path $envFile -Pattern '^PORT=(\d+)' | Select-Object -First 1
  if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}

function Write-Log($msg) { Add-Content (Join-Path $logDir ("launcher-{0:yyyyMMdd}.log" -f (Get-Date))) ("{0:s} {1}" -f (Get-Date), $msg) }

# Keep a month of logs.
Get-ChildItem $logDir -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Force

# Never start a second copy.
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  Write-Log "port $port already in use; not starting another API"
  exit 0
}

# MySQL (XAMPP). If it is not already running, start it directly (no XAMPP control panel needed).
function Test-Mysql { [bool](Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue) }
if (-not (Test-Mysql)) {
  $mysqld = 'C:\xampp\mysql\bin\mysqld.exe'
  if (Test-Path $mysqld) {
    Write-Log 'starting MySQL'
    Start-Process $mysqld -ArgumentList '--defaults-file=C:\xampp\mysql\bin\my.ini', '--standalone' -WindowStyle Hidden
    $deadline = (Get-Date).AddSeconds(90)
    while (-not (Test-Mysql) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
  }
  if (-not (Test-Mysql)) { Write-Log 'MySQL is not running and could not be started'; exit 1 }
}

$node = (Get-Command node -ErrorAction Stop).Source
Set-Location $serverDir
while ($true) {
  $log = Join-Path $logDir ("api-{0:yyyyMMdd}.log" -f (Get-Date))
  Write-Log 'starting API'
  # cmd does the redirection: PowerShell 5 turns a native program's stderr output into errors.
  cmd.exe /c ('"{0}" index.js >> "{1}" 2>&1' -f $node, $log)
  Write-Log "API exited with code $LASTEXITCODE; restarting in 5 seconds"
  Start-Sleep -Seconds 5
}
