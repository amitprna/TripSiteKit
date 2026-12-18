# Cleanly removes all AWS resources for a finished trip after backing up DynamoDB locally.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/teardown.ps1 -StackName trip-site -ParamPrefix /trip-site
param(
  [string]$AwsProfile = 'default',
  [string]$Region = 'us-east-1',
  [string]$StackName = 'trip-site',
  [string]$ParamPrefix = '/trip-site'
)
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "This will delete CloudFormation stack '$StackName', its S3 bucket, DynamoDB table, and SSM parameters under '$ParamPrefix/'."
$confirm = Read-Host "Type $StackName to continue"
if ($confirm -ne $StackName) { Write-Host 'Cancelled.'; exit 0 }

$bucket = aws cloudformation describe-stacks --stack-name $StackName --profile $AwsProfile --region $Region --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text
$table = aws cloudformation describe-stacks --stack-name $StackName --profile $AwsProfile --region $Region --query "Stacks[0].Outputs[?OutputKey=='TableName'].OutputValue" --output text

# 1. Back up DynamoDB first (UTF-8 safe on Windows).
if ($table) {
  New-Item -ItemType Directory -Force backup | Out-Null
  $stamp = (Get-Date).ToString('yyyy-MM-dd')
  $env:PYTHONUTF8 = '1'
  aws dynamodb scan --table-name $table --profile $AwsProfile --region $Region > "backup/dynamodb-$stamp.json"
  Write-Host "Backed up DynamoDB to backup/dynamodb-$stamp.json"
}

# 2. Empty site bucket and delete CloudFormation stack.
if ($bucket) { aws s3 rm "s3://$bucket" --recursive --profile $AwsProfile --region $Region | Out-Null }
aws cloudformation delete-stack --stack-name $StackName --profile $AwsProfile --region $Region
Write-Host "Stack deletion started (CloudFront takes ~15 minutes to finish)."

# 3. Remove SSM parameters and artifacts bucket.
foreach ($n in 'vertex-api-key', 'gemini-api-key', 'rapidapi-key', 'owner-hashes') {
  aws ssm delete-parameter --name "$ParamPrefix/$n" --profile $AwsProfile --region $Region 2>$null | Out-Null
}
$account = aws sts get-caller-identity --profile $AwsProfile --region $Region --query Account --output text
$artifacts = "$StackName-artifacts-$account-$Region"
aws s3 rb "s3://$artifacts" --force --profile $AwsProfile --region $Region 2>$null | Out-Null
Write-Host 'Cleaned up SSM parameters and artifacts bucket.'
