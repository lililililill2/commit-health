variable "region" {
  description = "AWS region for every resource."
  type        = string
  default     = "us-east-1"
}

variable "name" {
  description = "Resource name prefix. ECR repository names are <name>-web, <name>-api and <name>-migrate."
  type        = string
  default     = "commit-health"
}

variable "environment" {
  description = "Environment name used in the SSM prefix and log group (/<name>/<environment>)."
  type        = string
  default     = "prod"
}

variable "github_repository" {
  description = "GitHub repository allowed to deploy, as <owner>/<repo>."
  type        = string
}

variable "github_repository_oidc_id" {
  description = "Same repository with immutable IDs, as <owner>@<owner_id>/<repo>@<repo_id>, for accounts whose OIDC sub claim includes IDs. Read it from the denied AssumeRoleWithWebIdentity event in CloudTrail."
  type        = string
  default     = ""

  validation {
    condition     = var.github_repository_oidc_id == "" || can(regex("^[^/@]+@[0-9]+/[^/@]+@[0-9]+$", var.github_repository_oidc_id))
    error_message = "github_repository_oidc_id must look like <owner>@<owner_id>/<repo>@<repo_id>."
  }
}

variable "create_github_oidc_provider" {
  description = "Create the GitHub Actions OIDC provider. Set false if the account already has one."
  type        = bool
  default     = true
}

# --- Network -------------------------------------------------------------------------------------

variable "vpc_cidr" {
  description = "CIDR block of the VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "az_count" {
  description = "Number of availability zones (an ALB needs at least 2)."
  type        = number
  default     = 2
}

variable "proxy_cidrs" {
  description = "Addresses of the external proxy (for example [\"203.0.113.10/32\"]). Only these reach ports 80 (web) and 8080 (api)."
  type        = list(string)

  validation {
    condition     = length(var.proxy_cidrs) > 0
    error_message = "Set at least one proxy CIDR; otherwise nothing can reach the instances."
  }

  # A bare address such as "203.0.113.10" is accepted and treated as "203.0.113.10/32".
  validation {
    condition = alltrue([
      for cidr in var.proxy_cidrs :
      can(cidrnetmask(strcontains(cidr, "/") ? cidr : "${cidr}/32"))
    ])
    error_message = "Each proxy_cidrs entry must be an IPv4 address or CIDR, for example \"203.0.113.10/32\"."
  }
}

# --- Instances -----------------------------------------------------------------------------------

variable "instance_type" {
  description = "EC2 instance type for web and api containers on the same instance."
  type        = string
  default     = "t3.small"
}

variable "ami_architecture" {
  description = "Amazon Linux 2023 architecture matching instance_type: x86_64 or arm64."
  type        = string
  default     = "x86_64"
}

variable "asg_min_size" {
  type    = number
  default = 1
}

variable "asg_desired_capacity" {
  type    = number
  default = 1
}

variable "asg_max_size" {
  description = "Must exceed the desired capacity so an instance refresh can launch before terminating."
  type        = number
  default     = 3
}

variable "log_retention_days" {
  type    = number
  default = 30
}

# --- Failover (failover.tf) ----------------------------------------------------------------------

variable "failover_enabled" {
  description = "Serve the app through the failover ALB and CloudFront while the external proxy is down. Bills the ALB by the hour while true."
  type        = bool
  default     = false
}

variable "failover_idle_origin" {
  description = "Placeholder origin host for the disabled CloudFront distribution; never contacted."
  type        = string
  default     = "example.com"
}

# --- Monitoring (monitoring.tf) ------------------------------------------------------------------

variable "alert_email" {
  description = "Email that receives the HTTPS entry health alarm. Empty creates the topic without a subscription."
  type        = string
  default     = ""
}

variable "endpoint_alarm_minutes" {
  description = "Minutes with a failed HTTPS entry health check, out of the last 5, that raise the alarm."
  type        = number
  default     = 3

  validation {
    condition     = var.endpoint_alarm_minutes >= 1 && var.endpoint_alarm_minutes <= 5
    error_message = "endpoint_alarm_minutes must be between 1 and 5."
  }
}
