output "github_variables" {
  description = "Values for the GitHub repository variables used by .github/workflows/deploy.yml."
  value = {
    AWS_DEPLOY_ROLE_ARN = aws_iam_role.deploy.arn
    AWS_REGION          = var.region
    ASG_NAME            = aws_autoscaling_group.app.name
    SSM_PREFIX          = local.ssm_prefix
  }
}

output "ecr_registry" {
  value = "${local.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

output "ssm_api_parameter_path" {
  description = "Register the API runtime variables here as SecureString parameters (not managed by Terraform)."
  value       = "${local.ssm_prefix}/api/"
}

output "proxy_discovery_policy_arn" {
  description = "Attach to the IAM identity the external proxy uses to list ASG instances."
  value       = aws_iam_policy.proxy_discovery.arn
}

output "app_security_group_id" {
  value = aws_security_group.app.id
}

output "failover_url" {
  description = "HTTPS address used while the external proxy is down (FRONTEND_URL and CORS_ORIGIN)."
  value       = "https://${aws_cloudfront_distribution.failover.domain_name}"
}

output "failover_google_callback_url" {
  description = "Register this redirect URI with the Google OAuth client before it is needed."
  value       = "https://${aws_cloudfront_distribution.failover.domain_name}/api/auth/google/callback"
}

output "alerts_topic_arn" {
  description = "SNS topic of the HTTPS entry health alarm; add more subscriptions here if needed."
  value       = aws_sns_topic.alerts.arn
}
