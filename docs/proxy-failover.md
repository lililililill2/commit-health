# 외부 프록시 장애 대처

외부 프록시(`https://commit-health.https.gsmsv.site`)가 죽었을 때, AWS 안의 예비 입구로 사용자를 옮기는 절차입니다.
프록시 도메인은 호스팅 플랫폼이 관리하므로 옮길 수 없고, 예비 입구는 **다른 주소**(`https://<id>.cloudfront.net`)로 열립니다.

```text
평소   브라우저 ─HTTPS─▶ gsmsv 프록시 ─HTTP─▶ ASG 인스턴스 80(web) / 8080(api)
장애   브라우저 ─HTTPS─▶ CloudFront ─HTTP─▶ 예비 ALB ─HTTP─▶ ASG 인스턴스 80(web) / 8080(api)
```

인프라 코드는 [failover.tf](../deploy/aws/terraform/failover.tf)입니다.

- CloudFront 배포는 평소에도 **비활성 상태로** 존재합니다. 요청이 없어 요금이 없고, 주소가 고정되어 Google에 미리 등록할 수 있습니다.
- ALB·대상 그룹·리스너·보안 그룹 규칙은 `failover_enabled = true`일 때만 존재합니다.
- Terraform은 SSM 값과 인스턴스 새로 고침을 다루지 않습니다. 아래 절차에서 직접 실행합니다.

## 바꾸는 값 한눈에

| 위치                                | 이름                                          | 평소                                                              | 장애 중                                                |
| ----------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| Terraform 변수 (`terraform.tfvars`) | `failover_enabled`                            | `false`                                                           | `true`                                                 |
| SSM (SecureString)                  | `/commit-health/prod/api/FRONTEND_URL`        | `https://commit-health.https.gsmsv.site`                          | `https://<id>.cloudfront.net`                          |
| SSM (SecureString)                  | `/commit-health/prod/api/CORS_ORIGIN`         | `https://commit-health.https.gsmsv.site`                          | `https://<id>.cloudfront.net`                          |
| SSM (SecureString)                  | `/commit-health/prod/api/GOOGLE_CALLBACK_URL` | `https://commit-health.https.gsmsv.site/api/auth/google/callback` | `https://<id>.cloudfront.net/api/auth/google/callback` |
| Google Cloud OAuth 클라이언트       | 승인된 리디렉션 URI                           | 두 주소 모두 등록해 둠                                            | 변경 없음                                              |
| GitHub Actions Variables            | 전부                                          | 변경 없음 (아래 확인 항목만)                                      | 변경 없음                                              |
| Android `local.properties`          | `commitHealth.releaseApiBaseUrl`              | 프록시 주소                                                       | 변경 불가 (아래 참고)                                  |

`<id>.cloudfront.net`은 `terraform output -raw failover_url`로 확인합니다. 마지막 `/`를 붙이지 않습니다.

### GitHub Actions 값

장애 때 바꿀 Actions 값은 없습니다. 미리 다음만 확인합니다.

| 변수                                                          | 확인할 것                                                                                                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`                                    | **비어 있거나 `/api`여야 합니다.** 프록시 주소를 절대 경로로 넣었다면 웹 이미지에 박혀 예비 주소에서 API를 못 부릅니다. `/api`로 바꾸고 미리 한 번 배포합니다 |
| `AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`, `ASG_NAME`, `SSM_PREFIX` | 그대로. 아래 명령어의 `ASG_NAME`, `SSM_PREFIX`, `AWS_REGION`에 같은 값을 씁니다                                                                               |

- 장애 중에도 `develop` 배포는 그대로 동작합니다. 배포는 `registry`, `compose`, `image-tag` SSM 값만 쓰고 `api/*` 값은 건드리지 않으므로 예비 주소 설정이 유지됩니다.
- 배포 워크플로는 Terraform을 실행하지 않으므로 `failover_enabled`를 바꾸지 않습니다.

## 명령어 준비

아래 명령은 Git Bash, macOS/Linux 셸, AWS CloudShell 기준입니다. **AWS CLI v2**를 씁니다(v1은 `https://` 값을 URL로 읽으려 합니다).

```sh
cd deploy/aws/terraform
export AWS_REGION=us-east-1                 # Actions의 AWS_REGION
export ASG_NAME=commit-health-prod          # Actions의 ASG_NAME
export SSM_PREFIX=/commit-health/prod       # Actions의 SSM_PREFIX
export PROXY_URL=https://commit-health.https.gsmsv.site
```

`ASG_NAME`, `SSM_PREFIX`, `AWS_REGION`은 `terraform output github_variables`로도 확인할 수 있습니다.

## 0. 미리 해 둘 것 (한 번)

1. 비활성 CloudFront 배포를 만듭니다.

   ```sh
   terraform plan -out failover-idle.plan
   ```

   기대하는 plan: CloudFront 배포 하나만 생성됩니다.

   ```text
   + aws_cloudfront_distribution.failover
   Plan: 1 to add, 0 to change, 0 to destroy.
   ```

   다른 리소스의 변경·삭제가 보이면 적용하지 않고 원인을 먼저 확인합니다.

   ```sh
   terraform apply failover-idle.plan
   terraform output -raw failover_url
   terraform output -raw failover_google_callback_url
   ```

2. Google Cloud 콘솔 → 운영 OAuth 클라이언트 → 승인된 리디렉션 URI에 `failover_google_callback_url` 값을 **추가**합니다. 기존 프록시 콜백은 지우지 않습니다.
   `cloudfront.net` 주소가 거부되거나 동의 화면의 승인된 도메인 등록을 요구하면, 장애 전에 해결 방법(소유 도메인 등)을 정해 둡니다.
3. GitHub Actions의 `NEXT_PUBLIC_API_BASE_URL`이 비어 있거나 `/api`인지 확인합니다.
4. 현재 SSM 값을 기록해 둡니다. URL 세 개만 출력하며 비밀 값은 조회하지 않습니다.

   ```sh
   for key in FRONTEND_URL CORS_ORIGIN GOOGLE_CALLBACK_URL; do
     aws ssm get-parameter --region "$AWS_REGION" --with-decryption \
       --name "$SSM_PREFIX/api/$key" --query Parameter.Value --output text
   done
   ```

5. 가능하면 사용자가 적은 시간에 아래 1~3단계를 한 번 연습해 걸리는 시간과 Google 로그인을 확인합니다.

## 1. 장애 판단

- 브라우저와 다른 네트워크(휴대폰 데이터 등)에서 `$PROXY_URL/api/health`가 응답하지 않는지 확인합니다.
- 인스턴스는 살아 있는지 확인합니다. `InService`가 보이면 프록시만의 문제입니다.

  ```sh
  aws autoscaling describe-auto-scaling-groups --region "$AWS_REGION" \
    --auto-scaling-group-names "$ASG_NAME" \
    --query 'AutoScalingGroups[0].Instances[].[InstanceId,LifecycleState,HealthStatus]' --output table
  ```

## 2. 전환

1. 예비 입구를 켜는 plan을 만듭니다.

   ```sh
   terraform plan -var failover_enabled=true -out failover-on.plan
   ```

   기대하는 plan:

   ```text
   + aws_security_group.failover_alb[0]
   + aws_vpc_security_group_ingress_rule.failover_alb_from_cloudfront[0]
   + aws_vpc_security_group_egress_rule.failover_alb_to_app["api"], ["web"]
   + aws_vpc_security_group_ingress_rule.app_from_failover_alb["api"], ["web"]
   + aws_lb.failover[0]
   + aws_lb_target_group.failover["api"], ["web"]
   + aws_lb_listener.failover[0]
   + aws_lb_listener_rule.failover_api[0]
   + aws_autoscaling_attachment.failover["api"], ["web"]
   ~ aws_cloudfront_distribution.failover   (enabled: false → true, origin: example.com → ALB 주소)
   Plan: 13 to add, 1 to change, 0 to destroy.
   ```

   `destroy`가 0이 아니거나 ASG·시작 템플릿·기존 보안 그룹 규칙이 바뀌면 멈춥니다.

2. 적용합니다. ALB 생성(2~3분)과 CloudFront 반영(5~15분)을 기다리므로 10분 안팎 걸립니다.

   ```sh
   terraform apply failover-on.plan
   export FAILOVER_URL="$(terraform output -raw failover_url)"
   ```

3. **`terraform.tfvars`의 `failover_enabled`를 `true`로 바꿉니다.** 장애 중에 `-var` 없이 `terraform apply`를 실행해도 예비 입구가 꺼지지 않게 하기 위함입니다.

4. 예비 주소까지 경로가 열렸는지 확인합니다. `200`이 나오면 됩니다.

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' "$FAILOVER_URL/api/health"
   ```

   이 시점에는 화면은 열리지만, api가 아직 프록시 주소를 기준으로 동작하므로 저장 요청은 403이고 Google 로그인은 프록시 주소로 돌아갑니다.

5. SSM 값을 예비 주소로 바꿉니다.

   ```sh
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/FRONTEND_URL" --value "$FAILOVER_URL"
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/CORS_ORIGIN" --value "$FAILOVER_URL"
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/GOOGLE_CALLBACK_URL" --value "$FAILOVER_URL/api/auth/google/callback"
   ```

6. 인스턴스 새로 고침으로 바뀐 값을 반영합니다. 새 인스턴스를 먼저 띄우고(워밍업 300초) 기존 인스턴스를 내리므로 5~10분 걸립니다.

   ```sh
   refresh_id="$(aws autoscaling start-instance-refresh --region "$AWS_REGION" \
     --auto-scaling-group-name "$ASG_NAME" \
     --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":200,"InstanceWarmup":300}' \
     --query InstanceRefreshId --output text)"
   aws autoscaling describe-instance-refreshes --region "$AWS_REGION" \
     --auto-scaling-group-name "$ASG_NAME" --instance-refresh-ids "$refresh_id" \
     --query 'InstanceRefreshes[0].[Status,PercentageComplete]' --output text
   ```

   `Successful`이 나올 때까지 마지막 명령을 반복합니다.

7. 예비 주소에서 확인합니다.
   - [ ] `$FAILOVER_URL/api/health` 200, 로그인 전 `/api/auth/me` 401
   - [ ] Google 로그인 후 방 화면이 뜨고, 새로고침해도 유지
   - [ ] 기록 하나 저장 성공(403이 나오면 5~6단계 반영 전)
   - [ ] CloudWatch `/commit-health/prod`의 api 로그에 오류가 없음

8. 사용자에게 예비 주소를 알립니다. 쿠키가 주소별이라 **모두 다시 로그인**해야 하며, 기록은 그대로라는 점을 함께 알립니다.

## 3. 복구

프록시가 다시 살아나면 **SSM을 먼저 되돌리고, ALB는 마지막에** 지웁니다. 순서를 바꾸면 그 사이에 두 주소 모두에서 로그인과 저장이 되지 않습니다.

1. `$PROXY_URL`로 요청이 인스턴스까지 오는지 확인합니다. 이 단계에서 `/api/health`가 200이면 됩니다.
2. SSM 값을 프록시 주소로 되돌립니다.

   ```sh
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/FRONTEND_URL" --value "$PROXY_URL"
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/CORS_ORIGIN" --value "$PROXY_URL"
   aws ssm put-parameter --region "$AWS_REGION" --overwrite --type SecureString \
     --name "$SSM_PREFIX/api/GOOGLE_CALLBACK_URL" --value "$PROXY_URL/api/auth/google/callback"
   ```

3. 2단계 6번과 같은 명령으로 인스턴스 새로 고침을 하고 `Successful`을 기다립니다.
4. 프록시 주소에서 로그인과 기록 저장을 확인하고, 사용자에게 원래 주소로 돌아왔다고 알립니다.
5. 예비 입구를 끕니다. `terraform.tfvars`의 `failover_enabled`를 `false`로 되돌린 뒤 plan을 만듭니다.

   ```sh
   terraform plan -out failover-off.plan
   ```

   기대하는 plan: 2단계에서 만든 13개 삭제, CloudFront는 비활성으로 변경.

   ```text
   ~ aws_cloudfront_distribution.failover   (enabled: true → false, origin: ALB 주소 → example.com)
   - aws_lb.failover[0] 외 12개
   Plan: 0 to add, 1 to change, 13 to destroy.
   ```

   ```sh
   terraform apply failover-off.plan
   ```

   Terraform이 CloudFront를 먼저 비활성으로 바꾼 뒤 ASG 연결을 풀고(진행 중 요청 30초 마무리) ALB를 지웁니다. 인스턴스는 그대로 남습니다.

## 시간과 비용

| 구간          | 소요 시간                              | 비용 (us-east-1, 대략)                         |
| ------------- | -------------------------------------- | ---------------------------------------------- |
| 평소 (비활성) | -                                      | $0                                             |
| 전환          | Terraform 10분 안팎 + 새로 고침 5~10분 | -                                              |
| 장애 중       | -                                      | ALB 약 $0.54/일 + LCU, CloudFront 무료 한도 안 |
| 복구          | 새로 고침 5~10분 + Terraform 5~15분    | -                                              |

가격은 변할 수 있으므로 AWS 요금 페이지에서 확인합니다.

## 주의

- **`-var`는 그 실행에만 적용됩니다.** 장애 중에는 `terraform.tfvars`에 `failover_enabled = true`를 적어 두고, 모든 apply 전에 plan에서 `aws_lb.failover` 삭제가 없는지 확인합니다.
- **사용자 재로그인:** 세션 쿠키는 주소별이라 전환·복구 때마다 다시 로그인해야 합니다. 데이터는 DB에 그대로 있습니다.
- **Android 앱:** API 주소가 빌드에 들어가므로(`commitHealth.releaseApiBaseUrl`) 장애 중에는 걸음 수 동기화가 되지 않습니다. 장애가 길면 예비 주소로 새 릴리스를 만들어야 합니다.
- **403 구간:** 2단계 2번부터 6번이 끝날 때까지는 예비 주소에서 저장이 403이 됩니다. 공지는 7번 확인 후에 합니다.
- **보안:** ALB는 CloudFront IP 목록에서 오는 요청만 받습니다. 다른 CloudFront 배포를 통한 접근까지 막는 비밀 헤더 검사는 없습니다. 모든 사용자 API는 로그인과 CSRF를 요구합니다.
- **장애 감지:** 아래 헬스체크 알림이 오면 이 문서의 1단계부터 진행합니다. 전환은 수동입니다.

## 장애 감지 알림

각 ASG 인스턴스의 `probe` 컨테이너([compose.yaml](../deploy/aws/compose.yaml))가 1분마다 다음 두 곳을 요청합니다.

- 프록시 주소 `https://commit-health.https.gsmsv.site/api/health`
- 같은 인스턴스의 api `http://api:8080/api/health`

프록시 주소가 200이 아니면 CloudWatch 로그 그룹 `/commit-health/prod`의 `probe-<인스턴스 ID>` 스트림에 한 줄을 남깁니다.

```text
ENDPOINT_FAIL proxy=000 app=200
```

| 로그                      | 뜻                                                                      |
| ------------------------- | ----------------------------------------------------------------------- |
| `proxy=000 app=200`       | 프록시가 응답하지 않음(죽음, DNS, TLS). 이 문서의 대처 대상             |
| `proxy=502~504 app=200`   | 프록시는 살아 있으나 인스턴스로 연결하지 못함(인스턴스 조회, 보안 그룹) |
| `proxy=5xx app=000`/`5xx` | 프록시가 아니라 앱 문제. 이 문서가 아니라 배포·로그를 확인              |

[monitoring.tf](../deploy/aws/terraform/monitoring.tf)가 이 줄을 지표 `CommitHealth/prod` → `EndpointHealthCheckFailures`로 세고, 최근 5분 중 3분(`endpoint_alarm_minutes`) 이상 실패하면 알람 `commit-health-prod-endpoint-down`이 SNS로 이메일을 보냅니다. 정상으로 돌아오면 복구 메일도 옵니다.

### 설정 (한 번)

1. `terraform.tfvars`에 받을 주소를 넣습니다: `alert_email = "<받을 이메일>"`
2. `terraform plan -out monitoring.plan` → 기대하는 plan:

   ```text
   + aws_sns_topic.alerts
   + aws_sns_topic_subscription.alert_email["<받을 이메일>"]
   + aws_cloudwatch_log_metric_filter.endpoint_failures
   + aws_cloudwatch_metric_alarm.endpoint_down
   Plan: 4 to add, 0 to change, 0 to destroy.
   ```

3. `terraform apply monitoring.plan` 후 AWS가 보낸 확인 메일의 링크를 누릅니다. 누르기 전에는 알림이 오지 않습니다.
4. `probe` 컨테이너는 `compose.yaml`과 함께 다음 `develop` 배포(또는 [manual-release.ps1](../deploy/aws/manual-release.ps1))로 인스턴스에 반영됩니다.
5. 배포 후 몇 분간 `probe-*` 스트림에 `ENDPOINT_FAIL`이 쌓이지 않는지 확인합니다. 정상인데도 `proxy=000`이 계속 나오면 프록시가 AWS에서 오는 요청을 막는 것이므로 알람을 믿기 전에 해결합니다.

### 로그 보기

CloudWatch Logs Insights에서 `/commit-health/prod`를 고르고 실행합니다.

```text
fields @timestamp, @logStream, @message
| filter @message like /ENDPOINT_FAIL/
| sort @timestamp desc
| limit 50
```

### 참고

- 인스턴스가 여러 대면 대수만큼 기록되지만, 알람은 "실패가 있었던 분"을 세므로 메일은 한 번 옵니다.
- 장애 대처로 예비 주소를 쓰는 동안에도 프로브는 프록시 주소를 계속 확인하므로 알람은 `ALARM`으로 남고, 프록시가 살아나면 복구 메일이 옵니다. 복구 시작 신호로 씁니다.
- 인스턴스가 모두 죽으면 로그를 남길 주체가 없어 이 알람은 울리지 않습니다.
- 비용(us-east-1, 대략): 지표 1개 $0.30/월, 알람 1개 $0.10/월(둘 다 계정당 10개까지 무료), SNS 이메일 월 1,000건 무료, 로그는 실패 줄만 남아 사실상 0.
