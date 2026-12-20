locals {
  # Instance ports the proxy connects to. web is published on 80 (container port 3000) because
  # the proxy's network blocks outbound 3000.
  app_ports = { web = 80, api = 8080 }

  # Only the external proxy reaches the app ports. Instances keep a public IPv4 for outbound
  # traffic (Neon, Google, NEIS, ECR, SSM), and this group blocks every other inbound source.
  proxy_cidrs = [
    for cidr in var.proxy_cidrs : strcontains(cidr, "/") ? cidr : "${cidr}/32"
  ]
  proxy_ingress = {
    for pair in setproduct(keys(local.app_ports), local.proxy_cidrs) :
    "${pair[0]}-${pair[1]}" => { port = local.app_ports[pair[0]], cidr = pair[1] }
  }
}

resource "aws_security_group" "app" {
  name        = "${local.prefix}-app"
  description = "Commit Health web and api instances behind the external proxy"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "app_from_proxy" {
  for_each = local.proxy_ingress

  security_group_id = aws_security_group.app.id
  cidr_ipv4         = each.value.cidr
  ip_protocol       = "tcp"
  from_port         = each.value.port
  to_port           = each.value.port
}

# Outbound HTTPS/DB traffic: Neon, Google OIDC, NEIS, ECR, SSM, CloudWatch and the Compose download.
resource "aws_vpc_security_group_egress_rule" "app_all" {
  security_group_id = aws_security_group.app.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}
