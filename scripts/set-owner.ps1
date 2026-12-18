# Sets the organiser passphrase hash in .env.local (gitignored); typing is hidden and never printed.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/set-owner.ps1
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)
$secure = Read-Host 'Organiser passphrase (typing is hidden)' -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$phrase = $plain.Trim().ToLowerInvariant()
Remove-Variable plain
if ($phrase.Length -lt 6) { Write-Host 'Use at least 6 characters.'; exit 1 }
$sha = [Security.Cryptography.SHA256]::Create()
$bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes('trip-planner:v1:' + $phrase))
Remove-Variable phrase
$hash = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$file = '.env.local'
$lines = @(); if (Test-Path $file) { $lines = @(Get-Content $file | Where-Object { $_ -notmatch '^OWNER_HASHES=' }) }
$lines += "OWNER_HASHES=$hash"
[System.IO.File]::WriteAllText((Join-Path (Get-Location) $file), ($lines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding $false))
Write-Host 'Saved organiser hash to .env.local. Sign in with this passphrase to see the Feedback inbox.'
