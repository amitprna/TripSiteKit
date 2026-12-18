# Deploy (or update) your trip site on AWS: build, Lambda API, CloudFormation stack, S3 + CloudFront.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1 -StackName my-iceland-trip
param(
  [string]$AwsProfile = 'default',
  [string]$Region = 'us-east-1',
  [string]$StackName = 'trip-site',
  [string]$ParamPrefix = '/trip-site',
  [string]$VertexProject = ''
)
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)

function Invoke-Aws {
  $out = aws @args --profile $AwsProfile --region $Region
  if ($LASTEXITCODE -ne 0) { throw "aws $($args -join ' ') failed" }
  $out
}
function Test-Aws { aws @args --profile $AwsProfile --region $Region 2>&1 | Out-Null; $LASTEXITCODE -eq 0 }

# 1. Verify at least one AI key and organiser hash exist in SSM (run scripts/push-secrets.ps1 first).
$hasAi = (Test-Aws ssm get-parameter --name "$ParamPrefix/vertex-api-key") -or (Test-Aws ssm get-parameter --name "$ParamPrefix/gemini-api-key")
if (-not $hasAi) { throw "Missing SSM AI key under $ParamPrefix/. Run scripts/push-secrets.ps1 first." }
if (-not (Test-Aws ssm get-parameter --name "$ParamPrefix/owner-hashes")) { throw "Missing SSM parameter $ParamPrefix/owner-hashes. Run scripts/set-owner.ps1 then scripts/push-secrets.ps1." }

# 2. Build site and bundle Lambda API.
Write-Host 'Building the site...'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Site build failed' }
Write-Host 'Bundling the API...'
Remove-Item -Recurse -Force .build/lambda -ErrorAction SilentlyContinue
npx.cmd rolldown server/lambda.ts --format esm --platform node --external '@aws-sdk/*' --file .build/lambda/index.mjs
if ($LASTEXITCODE -ne 0) { throw 'API bundle failed' }

# 3. Package and deploy CloudFormation stack.
$account = Invoke-Aws sts get-caller-identity --query Account --output text
$artifacts = "$StackName-artifacts-$account-$Region"
if (-not (Test-Aws s3api head-bucket --bucket $artifacts)) { Invoke-Aws s3 mb "s3://$artifacts" | Out-Null }
New-Item -ItemType Directory -Force .build | Out-Null
Invoke-Aws cloudformation package --template-file template.yaml --s3-bucket $artifacts --output-template-file .build/packaged.yaml | Out-Null

$overrides = @("ParamPrefix=$ParamPrefix")
if ($VertexProject) { $overrides += "VertexProject=$VertexProject" }
if (-not (Test-Aws cloudformation describe-stacks --stack-name $StackName)) {
  $secret = -join ((48..57) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
  $overrides += "OriginSecret=$secret"
  Write-Host 'First deploy: about 5 minutes while CloudFront is created...'
} else {
  Write-Host 'Updating the stack...'
}
$deployArgs = @('cloudformation', 'deploy', '--template-file', '.build/packaged.yaml', '--stack-name', $StackName, '--capabilities', 'CAPABILITY_IAM', 'CAPABILITY_AUTO_EXPAND', '--no-fail-on-empty-changeset', '--parameter-overrides') + $overrides
Invoke-Aws @deployArgs

$o = @{}
foreach ($key in 'SiteUrl', 'BucketName', 'DistributionId') {
  $o[$key] = Invoke-Aws cloudformation describe-stacks --stack-name $StackName --query "Stacks[0].Outputs[?OutputKey=='$key'].OutputValue" --output text
}

# 4. Upload static assets with explicit cache headers and .webp content-type.
Write-Host 'Uploading the site...'
$day = 'public, max-age=86400'
Invoke-Aws s3 sync dist/assets "s3://$($o.BucketName)/assets" --delete --cache-control 'public, max-age=31536000, immutable' | Out-Null
if (Test-Path 'dist/art') {
  Invoke-Aws s3 sync dist/art "s3://$($o.BucketName)/art" --delete --exclude '*' --include '*.webp' --exclude 'raw/*' --content-type 'image/webp' --cache-control $day | Out-Null
  Invoke-Aws s3 sync dist/art "s3://$($o.BucketName)/art" --delete --exclude 'raw/*' --exclude '*.webp' --cache-control $day | Out-Null
}
foreach ($dir in 'geo', 'logos', 'photos') {
  if (Test-Path "dist/$dir") { Invoke-Aws s3 sync "dist/$dir" "s3://$($o.BucketName)/$dir" --delete --cache-control $day | Out-Null }
}
Invoke-Aws s3 sync dist/ "s3://$($o.BucketName)/" --delete --exclude 'assets/*' --exclude 'art/*' --exclude 'geo/*' --exclude 'logos/*' --exclude 'photos/*' --cache-control 'public, max-age=300' | Out-Null
Invoke-Aws cloudfront create-invalidation --distribution-id $o.DistributionId --paths '/*' | Out-Null

# 5. Update optional Netlify forwarder with the CloudFront domain.
$domain = $o.SiteUrl -replace '^https://', ''
(Get-Content forwarder/_redirects) -replace 'https://[^/\s]+\.cloudfront\.net', "https://$domain" | Set-Content forwarder/_redirects -Encoding ascii
(Get-Content forwarder/netlify.toml) -replace 'https://[^/"]+\.cloudfront\.net', "https://$domain" | Set-Content forwarder/netlify.toml -Encoding ascii

Write-Host "`nDone. Your site: $($o.SiteUrl)"
Write-Host 'Optional short URL: drop the forwarder/ folder onto https://app.netlify.com/drop'
