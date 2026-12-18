# Copies keys from .env.local into AWS SSM Parameter Store (encrypted). Nothing is printed.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/push-secrets.ps1 -ParamPrefix /my-trip
param([string]$AwsProfile = 'default', [string]$Region = 'us-east-1', [string]$ParamPrefix = '/trip-site')
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)

function Read-EnvValue([string]$file, [string]$name) {
  if (-not (Test-Path $file)) { return $null }
  $line = Get-Content $file | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
  if ($line) { return ($line -replace "^$name=", '').Trim() } else { return $null }
}

$envFile = '.env.local'
$geminiFile = Read-EnvValue $envFile 'GEMINI_ENV_FILE'
$values = [ordered]@{
  'vertex-api-key' = Read-EnvValue $envFile 'VERTEX_API_KEY'
  'gemini-api-key' = $(if ($geminiFile) { Read-EnvValue $geminiFile 'GEMINI_API_KEY' } else { Read-EnvValue $envFile 'GEMINI_API_KEY' })
  'rapidapi-key'   = Read-EnvValue $envFile 'RAPIDAPI_KEY'
  'owner-hashes'   = Read-EnvValue $envFile 'OWNER_HASHES'
}

foreach ($name in $values.Keys) {
  $v = $values[$name]
  if (-not $v) { Write-Host "  $name : not found in .env.local, skipped"; continue }
  $tmp = New-TemporaryFile
  Set-Content -Path $tmp -Value $v -NoNewline -Encoding ascii
  $type = if ($name -eq 'owner-hashes') { 'String' } else { 'SecureString' }
  aws ssm put-parameter --name "$ParamPrefix/$name" --type $type --value "file://$($tmp.FullName)" --overwrite --profile $AwsProfile --region $Region --query Version --output text | Out-Null
  $ok = $LASTEXITCODE -eq 0
  Remove-Item $tmp -Force
  if ($ok) { Write-Host "  $name : saved" } else { Write-Host "  $name : FAILED" }
}
Write-Host 'Done. Next: npm run deploy'
