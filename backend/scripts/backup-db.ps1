<#
.SYNOPSIS
  Backs up the portal schema (default dennys_ops) to backups\<schema>-<timestamp>.dump
  using pg_dump's custom format. Reads DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS,
  DB_SCHEMA from the environment (same variables the API uses).

.EXAMPLE
  npm run db:backup
  powershell -File scripts\backup-db.ps1 -OutDir D:\Backups -KeepDays 30
#>
param(
  [string]$OutDir = (Join-Path $PSScriptRoot '..\backups'),
  [int]$KeepDays = 14
)
$ErrorActionPreference = 'Stop'

function Find-PgTool([string]$name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin' -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Parent.Name -replace '\D', '') } -Descending
  foreach ($dir in $candidates) {
    $exe = Join-Path $dir.FullName "$name.exe"
    if (Test-Path $exe) { return $exe }
  }
  throw "$name was not found. Add PostgreSQL's bin folder to PATH."
}

$pgDump = Find-PgTool 'pg_dump'
$dbHost = if ($env:DB_HOST) { $env:DB_HOST } else { 'localhost' }
$port = if ($env:DB_PORT) { $env:DB_PORT } else { '5432' }
$db = if ($env:DB_NAME) { $env:DB_NAME } else { 'hospitality_expense' }
$user = if ($env:DB_USER) { $env:DB_USER } else { 'postgres' }
$schema = if ($env:DB_SCHEMA) { $env:DB_SCHEMA } else { 'dennys_ops' }
if (-not $env:DB_PASS) { throw 'DB_PASS is not set.' }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$file = Join-Path (Resolve-Path $OutDir) "$schema-$stamp.dump"

$env:PGPASSWORD = $env:DB_PASS
try {
  & $pgDump --host $dbHost --port $port --username $user --dbname $db --schema $schema --format custom --no-owner --file $file
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }
} finally {
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

$size = [math]::Round((Get-Item $file).Length / 1KB, 1)
Write-Host "Backup written: $file ($size KB)"

if ($KeepDays -gt 0) {
  Get-ChildItem $OutDir -Filter "$schema-*.dump" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } |
    ForEach-Object { Remove-Item $_.FullName; Write-Host "Removed old backup $($_.Name)" }
}
