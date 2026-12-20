<#
.SYNOPSIS
  Builds the web and api images locally, pushes them to ECR and publishes the release to SSM,
  the same way .github/workflows/deploy.yml does, without GitHub Actions.

.DESCRIPTION
  Run from the repository root in PowerShell with AWS CLI credentials for the target account and
  Docker Desktop running. Instances waiting at boot pick the release up on their next retry
  (every 15 seconds); running instances only change when -Refresh starts an instance refresh.
  This writes to ECR and SSM in the given account: confirm the account and region first.

.EXAMPLE
  .\deploy\aws\manual-release.ps1
  .\deploy\aws\manual-release.ps1 -Refresh
#>
param(
  [string]$Region = 'us-east-1',
  [string]$SsmPrefix = '/commit-health/prod',
  [string]$AsgName = 'commit-health-prod',
  [string]$Tag = '',
  [switch]$Refresh
)

$ErrorActionPreference = 'Stop'

function Invoke-Checked {
  param([string]$Description, [scriptblock]$Command)
  Write-Host "==> $Description"
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "$Description failed (exit code $LASTEXITCODE)" }
}

if (-not (Test-Path 'deploy/aws/compose.yaml')) {
  throw 'Run this script from the repository root.'
}

if (-not $Tag) {
  $sha = (git rev-parse --short HEAD).Trim()
  $dirty = git status --porcelain
  if ($dirty) { $Tag = "$sha-local-$(Get-Date -Format 'yyyyMMddHHmmss')" } else { $Tag = $sha }
}

$account = (aws sts get-caller-identity --query Account --output text).Trim()
if ($LASTEXITCODE -ne 0) { throw 'AWS CLI is not signed in.' }
$registry = "$account.dkr.ecr.$Region.amazonaws.com"
Write-Host "Account $account, region $Region, tag $Tag"

# Windows PowerShell 5.1 re-encodes text piped between native programs, which corrupts the ECR
# token (400 Bad Request). Let cmd.exe pipe the bytes unchanged.
Invoke-Checked 'Log in to ECR' {
  cmd /c "aws ecr get-login-password --region $Region | docker login --username AWS --password-stdin $registry"
}

# Instances are x86_64 (t3); build for that platform even on other hosts.
Invoke-Checked 'Build web image' {
  docker build --platform linux/amd64 -f apps/web/Dockerfile -t "$registry/commit-health-web:$Tag" .
}
Invoke-Checked 'Build api image' {
  docker build --platform linux/amd64 -f apps/server/Dockerfile --target api -t "$registry/commit-health-api:$Tag" .
}
Invoke-Checked 'Push web image' { docker push "$registry/commit-health-web:$Tag" }
Invoke-Checked 'Push api image' { docker push "$registry/commit-health-api:$Tag" }

Invoke-Checked 'Publish registry to SSM' {
  aws ssm put-parameter --region $Region --name "$SsmPrefix/registry" --type String --overwrite --value $registry | Out-Null
}
Invoke-Checked 'Publish compose file to SSM' {
  aws ssm put-parameter --region $Region --name "$SsmPrefix/compose" --type String --overwrite --value 'file://deploy/aws/compose.yaml' | Out-Null
}
Invoke-Checked 'Publish image tag to SSM' {
  aws ssm put-parameter --region $Region --name "$SsmPrefix/image-tag" --type String --overwrite --value $Tag | Out-Null
}

if ($Refresh) {
  # A file avoids the different JSON quoting rules of Windows PowerShell 5.1 and PowerShell 7.
  $preferences = Join-Path $env:TEMP 'commit-health-refresh.json'
  [System.IO.File]::WriteAllText($preferences, '{"MinHealthyPercentage":100,"MaxHealthyPercentage":200,"InstanceWarmup":300}')
  try {
    Invoke-Checked 'Start instance refresh' {
      aws autoscaling start-instance-refresh --region $Region --auto-scaling-group-name $AsgName `
        --preferences "file://$preferences"
    }
  }
  finally {
    Remove-Item $preferences -ErrorAction SilentlyContinue
  }
}

Write-Host "Released $Tag. Check the instances with .\deploy\aws\check-instances.ps1"
