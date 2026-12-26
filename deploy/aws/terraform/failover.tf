# --- Failover entry for when the external proxy is down ------------------------------------------
# CloudFront gives an HTTPS address (https://<id>.cloudfront.net) without a domain of our own, so
# the __Host- session cookies still work. The distribution always exists but stays disabled and
# costs nothing; its address is fixed, so it can be registered with Google ahead of time.
# The ALB exists only while var.failover_enabled is true, because it is billed by the hour.
# Switching steps: docs/aws-setup.md "프록시 장애 대처".

locals {
  failover       = var.failover_enabled ? 1 : 0
  failover_ports = var.failover_enabled ? local.app_ports : {}
}

data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

# Forwards every viewer header, cookie and query string: the API checks Origin for CSRF.
data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewer"
}

resource "aws_security_group" "failover_alb" {
  count = local.failover

  name        = "${local.prefix}-failover-alb"
  description = "Commit Health failover ALB, reachable only from CloudFront"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "failover_alb_from_cloudfront" {
  count = local.failover

  security_group_id = aws_security_group.failover_alb[0].id
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

resource "aws_vpc_security_group_egress_rule" "failover_alb_to_app" {
  for_each = local.failover_ports

  security_group_id            = aws_security_group.failover_alb[0].id
  referenced_security_group_id = aws_security_group.app.id
  ip_protocol                  = "tcp"
  from_port                    = each.value
  to_port                      = each.value
}

resource "aws_vpc_security_group_ingress_rule" "app_from_failover_alb" {
  for_each = local.failover_ports

  security_group_id            = aws_security_group.app.id
  referenced_security_group_id = aws_security_group.failover_alb[0].id
  ip_protocol                  = "tcp"
  from_port                    = each.value
  to_port                      = each.value
}

resource "aws_lb" "failover" {
  count = local.failover

  name               = "${local.prefix}-failover"
  load_balancer_type = "application"
  security_groups    = [aws_security_group.failover_alb[0].id]
  subnets            = aws_subnet.public[*].id
}

resource "aws_lb_target_group" "failover" {
  for_each = local.failover_ports

  name                 = "${local.prefix}-fo-${each.key}"
  port                 = each.value
  protocol             = "HTTP"
  vpc_id               = aws_vpc.main.id
  deregistration_delay = 30

  health_check {
    path                = each.key == "api" ? "/api/health" : "/"
    matcher             = "200-399"
    interval            = 15
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

# The external proxy's routing: /api/* goes to the API, everything else to the web.
resource "aws_lb_listener" "failover" {
  count = local.failover

  load_balancer_arn = aws_lb.failover[0].arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.failover["web"].arn
  }
}

resource "aws_lb_listener_rule" "failover_api" {
  count = local.failover

  listener_arn = aws_lb_listener.failover[0].arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.failover["api"].arn
  }

  condition {
    path_pattern {
      values = ["/api/*"]
    }
  }
}

# Registers current and future ASG instances; the ASG keeps its EC2 health checks.
resource "aws_autoscaling_attachment" "failover" {
  for_each = local.failover_ports

  autoscaling_group_name = aws_autoscaling_group.app.name
  lb_target_group_arn    = aws_lb_target_group.failover[each.key].arn
}

resource "aws_cloudfront_distribution" "failover" {
  enabled         = var.failover_enabled
  comment         = "${local.prefix} failover entry, used only while the external proxy is down"
  price_class     = "PriceClass_100"
  http_version    = "http2and3"
  is_ipv6_enabled = true

  origin {
    origin_id = "app"
    # A disabled distribution never contacts its origin, so any valid host name works while idle.
    domain_name = var.failover_enabled ? aws_lb.failover[0].dns_name : var.failover_idle_origin

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id         = "app"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
    compress                 = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
