#!/bin/bash
# EC2 launch template user data for Commit Health instances in an Auto Scaling group.
# Target AMI: Amazon Linux 2023 (x86_64 or arm64). The instance profile needs the permissions in
# docs/container.md. Configuration values and secrets come from SSM Parameter Store under
# SSM_PREFIX, never from this script.
set -euo pipefail

# --- Settings (match the deploy workflow's SSM_PREFIX and the CloudWatch log group) -------------
SSM_PREFIX=/commit-health/prod
LOG_GROUP=/commit-health/prod
COMPOSE_VERSION=v2.29.7
SWAP_SIZE_MB=2048
# -----------------------------------------------------------------------------------------------

dnf install -y docker
systemctl enable --now docker

case "$(uname -m)" in
  x86_64) compose_arch=x86_64 ;;
  aarch64) compose_arch=aarch64 ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac
compose_url="https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-${compose_arch}"
mkdir -p /usr/local/lib/docker/cli-plugins
curl -fsSL -o /tmp/docker-compose "$compose_url"
expected="$(curl -fsSL "${compose_url}.sha256" | awk '{print $1}')"
echo "${expected}  /tmp/docker-compose" | sha256sum -c -
install -m 0755 /tmp/docker-compose /usr/local/lib/docker/cli-plugins/docker-compose
rm -f /tmp/docker-compose

# Small instances (t3.micro/small) run web and api together; swap avoids OOM kills on spikes.
if [ "$SWAP_SIZE_MB" -gt 0 ] && ! swapon --show | grep -q /swapfile; then
  dd if=/dev/zero of=/swapfile bs=1M count="$SWAP_SIZE_MB" status=none
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap defaults 0 0' >> /etc/fstab
fi

mkdir -p /etc/commit-health
cat > /etc/commit-health/settings <<EOF
SSM_PREFIX=${SSM_PREFIX}
LOG_GROUP=${LOG_GROUP}
EOF

cat > /usr/local/bin/commit-health-start <<'SCRIPT'
#!/bin/bash
# Fetches the released image tag, compose file and API configuration from SSM, then starts the app.
set -euo pipefail
. /etc/commit-health/settings

imds_token="$(curl -fsS -X PUT http://169.254.169.254/latest/api/token \
  -H 'X-aws-ec2-metadata-token-ttl-seconds: 300')"
AWS_REGION="$(curl -fsS -H "X-aws-ec2-metadata-token: ${imds_token}" \
  http://169.254.169.254/latest/meta-data/placement/region)"
INSTANCE_ID="$(curl -fsS -H "X-aws-ec2-metadata-token: ${imds_token}" \
  http://169.254.169.254/latest/meta-data/instance-id)"
# INSTANCE_ID names the CloudWatch log streams in compose.yaml (web-<id>, api-<id>).
export AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION" LOG_GROUP INSTANCE_ID

param() {
  aws ssm get-parameter --name "${SSM_PREFIX}/$1" --query Parameter.Value --output text
}
REGISTRY="$(param registry)"
IMAGE_TAG="$(param image-tag)"
export REGISTRY IMAGE_TAG

workdir=/run/commit-health
install -d -m 0700 "$workdir"
param compose > "${workdir}/compose.yaml"

# API configuration: one SecureString/String parameter per variable under ${SSM_PREFIX}/api/.
# Values are written single-quoted so Compose does not interpolate them.
umask 077
env_file="${workdir}/api.env"
: > "${env_file}.tmp"
aws ssm get-parameters-by-path --path "${SSM_PREFIX}/api/" --with-decryption \
  --query 'Parameters[].[Name,Value]' --output text |
  while IFS=$'\t' read -r name value; do
    key="${name##*/}"
    case "$value" in
      *"'"*) echo "Parameter ${key} contains a single quote, which the env file cannot hold" >&2; exit 1 ;;
    esac
    printf "%s='%s'\n" "$key" "$value" >> "${env_file}.tmp"
  done
mv "${env_file}.tmp" "$env_file"

aws ecr get-login-password | docker login --username AWS --password-stdin "${REGISTRY%%/*}"
docker compose -p commit-health -f "${workdir}/compose.yaml" pull
docker compose -p commit-health -f "${workdir}/compose.yaml" up -d --remove-orphans
SCRIPT
chmod 0755 /usr/local/bin/commit-health-start

cat > /etc/systemd/system/commit-health.service <<'UNIT'
[Unit]
Description=Commit Health web and api containers
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/bin/commit-health-start
ExecStop=/usr/bin/docker compose -p commit-health -f /run/commit-health/compose.yaml down
Restart=on-failure
RestartSec=15
TimeoutStartSec=600

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now commit-health.service
