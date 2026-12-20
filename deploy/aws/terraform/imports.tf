# The ECR repositories and their lifecycle policies were created by hand before this stack.
# With import_existing_ecr = true, the first apply adopts them instead of failing on duplicates.
# Set it to false after that apply (or for a fresh account).
variable "import_existing_ecr" {
  description = "Adopt ECR repositories and lifecycle policies that already exist."
  type        = bool
  default     = false
}

import {
  for_each = var.import_existing_ecr ? local.ecr_repositories : toset([])
  to       = aws_ecr_repository.app[each.key]
  id       = "${var.name}-${each.key}"
}

import {
  for_each = var.import_existing_ecr ? local.ecr_repositories : toset([])
  to       = aws_ecr_lifecycle_policy.app[each.key]
  id       = "${var.name}-${each.key}"
}
