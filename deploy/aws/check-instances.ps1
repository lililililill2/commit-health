<#
.SYNOPSIS
  Lists the Auto Scaling instances with their public IPs and, through SSM Run Command, shows the
  start service, the containers and local health checks on each one. Read-only on the instances.

.EXAMPLE
  .\deploy\aws\check-instances.ps1
#>
param(
  [string]$Region = 'us-east-1',
  [string]$AsgName = 'commit-health-prod'
)

$ErrorActionPreference = 'Stop'

$ids = aws autoscaling describe-auto-scaling-groups --region $Region --auto-scaling-group-names $AsgName `
  --query 'AutoScalingGroups[0].Instances[].InstanceId' --output text
if ($LASTEXITCODE -ne 0 -or -not $ids -or $ids.Trim() -eq 'None') { throw "No instances in $AsgName." }
$ids = $ids.Trim() -split '\s+'

Write-Host '==> Instances'
aws ec2 describe-instances --region $Region --instance-ids $ids `
  --query 'Reservations[].Instances[].[InstanceId,State.Name,PublicIpAddress,LaunchTime]' --output table

$script = @(
  'systemctl is-active commit-health.service || true',
  'journalctl -u commit-health.service --no-pager -n 15 || true',
  'docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}" || true',
  'echo "api: $(curl -s -o /dev/null -w %{http_code} http://127.0.0.1:8080/api/health)"',
  'echo "web: $(curl -s -o /dev/null -w %{http_code} http://127.0.0.1:80/)"'
)
$parameters = @{ commands = $script } | ConvertTo-Json -Compress
$parametersFile = Join-Path $env:TEMP 'commit-health-check.json'
[System.IO.File]::WriteAllText($parametersFile, $parameters)

$commandId = (aws ssm send-command --region $Region --document-name AWS-RunShellScript `
    --instance-ids $ids --parameters "file://$parametersFile" --query Command.CommandId --output text).Trim()
Remove-Item $parametersFile
if ($LASTEXITCODE -ne 0) { throw 'SSM send-command failed (is the SSM agent online?).' }

Start-Sleep -Seconds 5
foreach ($id in $ids) {
  Write-Host "==> $id"
  for ($i = 0; $i -lt 12; $i++) {
    $status = (aws ssm get-command-invocation --region $Region --command-id $commandId --instance-id $id `
        --query Status --output text 2>$null)
    if ($status -and $status.Trim() -notin @('Pending', 'InProgress', 'Delayed')) { break }
    Start-Sleep -Seconds 5
  }
  aws ssm get-command-invocation --region $Region --command-id $commandId --instance-id $id `
    --query StandardOutputContent --output text
}
