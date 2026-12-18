# Stores your Vertex AI API key and GCP project ID in .env.local (gitignored). Input is hidden.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/set-vertex-key.ps1 -Project your-gcp-project-id
param([string]$Project = '', [string]$Location = 'global')
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($Project)) { $Project = (Read-Host 'Google Cloud Project ID').Trim() }
if ([string]::IsNullOrWhiteSpace($Project)) { Write-Host 'No project ID entered. Nothing changed.'; exit 1 }

$secure = Read-Host 'Paste your Vertex AI API key (input is hidden)' -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
if ([string]::IsNullOrWhiteSpace($key)) { Write-Host 'No key entered. Nothing changed.'; exit 1 }

$envFile = Join-Path $root '.env.local'
$lines = @()
if (Test-Path $envFile) { $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^(VERTEX_API_KEY|VERTEX_PROJECT|VERTEX_LOCATION)=' }) }
$lines += "VERTEX_API_KEY=$key"
$lines += "VERTEX_PROJECT=$Project"
$lines += "VERTEX_LOCATION=$Location"
[System.IO.File]::WriteAllText($envFile, ($lines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding $false))
Remove-Variable key
Write-Host "Saved Vertex config to .env.local (project: $Project, location: $Location). Restart npm run dev."
