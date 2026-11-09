<#
.SYNOPSIS
  Restores a backup made by backup-db.ps1 into its schema (DB_SCHEMA, default
  dennys_ops). Everything currently in that schema is dropped first, so stop
  the API and take a fresh backup before running this.

.EXAMPLE
  npm run db:restore -- -File backups\dennys_ops-20261109-120000.dump
#>
param(
  [Parameter(Mandatory = $true)][string]$File,
  [switch]$Force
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

if (-not (Test-Path $File)) { throw "Backup file not found: $File" }
$pgRestore = Find-PgTool 'pg_restore'
$psql = Find-PgTool 'psql'
$dbHost = if ($env:DB_HOST) { $env:DB_HOST } else { 'localhost' }
$port = if ($env:DB_PORT) { $env:DB_PORT } else { '5432' }
$db = if ($env:DB_NAME) { $env:DB_NAME } else { 'hospitality_expense' }
$user = if ($env:DB_USER) { $env:DB_USER } else { 'postgres' }
$schema = if ($env:DB_SCHEMA) { $env:DB_SCHEMA } else { 'dennys_ops' }
if (-not $env:DB_PASS) { throw 'DB_PASS is not set.' }

if (-not $Force) {
  $answer = Read-Host "This replaces ALL data in schema '$schema' of database '$db'. Type the schema name to continue"
  if ($answer -ne $schema) { Write-Host 'Cancelled.'; exit 1 }
}

$env:PGPASSWORD = $env:DB_PASS
try {
  & $psql --host $dbHost --port $port --username $user --dbname $db -v ON_ERROR_STOP=1 -c "DROP SCHEMA IF EXISTS `"$schema`" CASCADE;"
  if ($LASTEXITCODE -ne 0) { throw 'Dropping the schema failed.' }
  & $pgRestore --host $dbHost --port $port --username $user --dbname $db --no-owner --exit-on-error $File
  if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }
} finally {
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}
Write-Host "Restored $File into schema '$schema'."
