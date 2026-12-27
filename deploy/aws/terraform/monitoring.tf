# --- HTTPS entry health alarm --------------------------------------------------------------------
# The probe container in deploy/aws/compose.yaml requests the public HTTPS entry once a minute on
# every instance and logs "ENDPOINT_FAIL proxy=<code> app=<code>" when it does not answer 200.
# The filter turns each line into a count; the alarm emails when failures keep coming.

locals {
  alarm_email = var.alert_email == "" ? [] : [var.alert_email]
}

resource "aws_sns_topic" "alerts" {
  name = "${local.prefix}-alerts"
}

# AWS emails a confirmation link first; alerts arrive only after it is clicked.
resource "aws_sns_topic_subscription" "alert_email" {
  for_each = toset(local.alarm_email)

  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_cloudwatch_log_metric_filter" "endpoint_failures" {
  name           = "${local.prefix}-endpoint-failures"
  log_group_name = aws_cloudwatch_log_group.app.name
  pattern        = "ENDPOINT_FAIL"

  metric_transformation {
    name      = "EndpointHealthCheckFailures"
    namespace = "CommitHealth/${var.environment}"
    value     = "1"
    unit      = "Count"
  }
}

resource "aws_cloudwatch_metric_alarm" "endpoint_down" {
  alarm_name        = "${local.prefix}-endpoint-down"
  alarm_description = "The public HTTPS entry failed its health check in ${var.endpoint_alarm_minutes} of the last 5 minutes. Check probe-* streams in ${local.log_group}: app=200 with proxy=000 means the proxy is down."

  namespace   = aws_cloudwatch_log_metric_filter.endpoint_failures.metric_transformation[0].namespace
  metric_name = aws_cloudwatch_log_metric_filter.endpoint_failures.metric_transformation[0].name
  statistic   = "Sum"
  period      = 60

  # Minutes with at least one failure, out of the last five; a single blip does not alert.
  evaluation_periods  = 5
  datapoints_to_alarm = var.endpoint_alarm_minutes
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  # Probes log only failures, so a minute without data is a healthy minute.
  treat_missing_data = "notBreaching"

  alarm_actions = [aws_sns_topic.alerts.arn]
  ok_actions    = [aws_sns_topic.alerts.arn]
}
