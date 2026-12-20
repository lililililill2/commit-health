data "aws_ssm_parameter" "al2023_ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-${var.ami_architecture}"
}

locals {
  # Reuse deploy/aws/user-data.sh as the single boot script, with this stack's SSM prefix and log group.
  user_data = replace(
    replace(
      file("${path.module}/../user-data.sh"),
      "SSM_PREFIX=/commit-health/prod",
      "SSM_PREFIX=${local.ssm_prefix}",
    ),
    "LOG_GROUP=/commit-health/prod",
    "LOG_GROUP=${local.log_group}",
  )
}

resource "aws_launch_template" "app" {
  name                   = local.prefix
  image_id               = data.aws_ssm_parameter.al2023_ami.value
  instance_type          = var.instance_type
  user_data              = base64encode(local.user_data)
  update_default_version = true

  iam_instance_profile {
    arn = aws_iam_instance_profile.instance.arn
  }

  network_interfaces {
    associate_public_ip_address = true
    security_groups             = [aws_security_group.app.id]
  }

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
    http_endpoint               = "enabled"
  }

  block_device_mappings {
    device_name = "/dev/xvda"
    ebs {
      volume_size           = 20
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = local.prefix }
  }

  lifecycle {
    # A new AMI release should not replace instances on every plan; roll it out deliberately.
    ignore_changes = [image_id]
  }
}

resource "aws_autoscaling_group" "app" {
  name                      = local.prefix
  vpc_zone_identifier       = aws_subnet.public[*].id
  min_size                  = var.asg_min_size
  max_size                  = var.asg_max_size
  desired_capacity          = var.asg_desired_capacity
  health_check_type         = "EC2"
  health_check_grace_period = 300

  launch_template {
    id      = aws_launch_template.app.id
    version = "$Latest"
  }

  tag {
    key                 = "Name"
    value               = local.prefix
    propagate_at_launch = true
  }

  lifecycle {
    # Scaling policies change the desired capacity at runtime.
    ignore_changes = [desired_capacity]
  }
}

# The external proxy discovers instances through the AWS API and health-checks them itself.
resource "aws_autoscaling_policy" "cpu" {
  name                   = "cpu-target"
  autoscaling_group_name = aws_autoscaling_group.app.name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }
    target_value = 60
  }
}
