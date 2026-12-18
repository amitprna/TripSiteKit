# Stores your RapidAPI key (AeroDataBox flight status) in .env.local (gitignored). Input is hidden.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/set-rapidapi-key.ps1
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$secure = Read-Host 'RapidAPI key (X-RapidAPI-Key, input is hidden)' -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
if ($key.Length -lt 20) { Write-Host 'That does not look like a RapidAPI key.'; exit 1 }
$envFile = Join-Path $root '.env.local'
$lines = @()
if (Test-Path $envFile) { $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^RAPIDAPI_KEY=' }) }
$lines += "RAPIDAPI_KEY=$key"
[System.IO.File]::WriteAllText($envFile, ($lines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding $false))
Remove-Variable key
Write-Host 'Saved RAPIDAPI_KEY to .env.local. Restart npm run dev.'
