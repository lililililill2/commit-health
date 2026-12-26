# AWS 운영 환경 설정 체크리스트

`develop` 브랜치를 AWS(EC2 Auto Scaling, AWS 밖의 외부 프록시)로 배포하기 위해 한 번 설정해야 하는 항목입니다.
구조와 동작 원리는 [container.md](container.md), Vercel 개발 서버는 [deployment.md](deployment.md)를 참고합니다.
이 문서의 명령은 AWS 계정에 리소스를 만들거나 바꾸므로 대상 계정과 리전을 확인한 뒤 실행합니다.

진행 순서: 저장소 → 네트워크·도메인 → AWS 리소스 → GitHub 배포 역할 → GitHub 저장소 → DB → 수동 배포 검증 → 도메인·앱 전환 → Vercel 전환

## Terraform으로 만드는 범위

[deploy/aws/terraform](../deploy/aws/terraform)이 1~3단계의 대부분을 만듭니다. 아래 체크리스트에서 Terraform이 만드는 항목은 값 확인용으로 읽습니다.

| Terraform이 관리                                                                                                                                                                       | 직접 준비                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| VPC·public 서브넷, 보안 그룹, ECR 3개와 수명 주기 정책, 로그 그룹, 인스턴스 역할, GitHub OIDC 배포 역할, 시작 템플릿(user data 포함), ASG와 확장 정책, 프록시용 인스턴스 조회 IAM 정책 | 외부 프록시(HTTPS, 인스턴스 조회·헬스체크), SSM `api/*` 값(비밀값은 state에 남기지 않음), GitHub 설정, DB, Google OAuth |

```powershell
cd deploy/aws/terraform
Copy-Item terraform.tfvars.example terraform.tfvars   # 값 채우기 (Git 제외)
terraform init
terraform plan     # 만들 리소스 확인
terraform apply    # AWS 계정에 리소스 생성: 대상 계정·리전 확인 후 실행
terraform output github_variables
```

- ECR을 이미 손으로 만들었다면 첫 `apply`는 `import_existing_ecr = true`로 실행하고, 이후 `false`로 바꿉니다.
- 팀이 함께 쓰면 `versions.tf`의 S3 backend 주석을 풀어 state를 공유합니다. `terraform.tfstate`는 Git에 올리지 않습니다.
- `terraform apply`는 운영 인프라를 바꾸므로 `plan` 결과를 확인한 뒤 실행합니다.

## CI 없이 인프라와 컨테이너만 확인하기

GitHub Actions를 거치지 않고 ASG 인스턴스가 컨테이너를 띄우는지, 프록시로 HTTP 접속이 되는지만 확인하는 절차입니다.
HTTPS와 Google OAuth가 없으므로 로그인과 쓰기 요청은 확인 범위가 아니며, 이 주소를 실사용자에게 공개하지 않습니다.

1. `terraform apply`로 인프라를 만듭니다. 인스턴스는 SSM 릴리스 값이 생길 때까지 15초마다 재시도합니다.
2. 저장소 루트에서 Docker Desktop과 AWS CLI 로그인 상태로 [manual-release.ps1](../deploy/aws/manual-release.ps1)을 실행합니다.
   web·api 이미지를 빌드해 ECR에 올리고 SSM `registry`, `compose`, `image-tag`를 기록합니다.
3. [check-instances.ps1](../deploy/aws/check-instances.ps1)로 인스턴스 IP, 서비스 상태, 컨테이너, 내부 헬스체크(api 200, web 200)를 확인합니다.
4. 프록시 서버에서 `curl http://<인스턴스 IP>:8080/api/health`가 200인지 확인합니다.
5. 프록시 주소로 `/api/health` 200, 비로그인 `/api/auth/me` 401(Neon 연결 확인), 웹 화면 표시를 확인합니다.

이후 릴리스를 바꾸려면 `manual-release.ps1 -Refresh`로 인스턴스를 교체합니다.

## 0. 저장소

- [o] 로컬 Node를 [.node-version](../.node-version)(24.15.0)에 맞추고 `pnpm agent:verify --scope all --build` 통과
- [o] `docker compose up --build`로 로컬에서 health, 비로그인 401, 로그인·로그아웃 확인 ([로컬 실행](container.md#로컬-실행-compose))
- [o] [deploy.yml](../.github/workflows/deploy.yml)의 `aws-actions/configure-aws-credentials` 고정 SHA가 해당 태그의 커밋인지 확인
- [o] [user-data.sh](../deploy/aws/user-data.sh)의 `COMPOSE_VERSION`을 최신 Compose 릴리스로 올릴지 결정

## 1. 네트워크와 도메인

- [o] 리전 결정: `us-east-1`. ECR, SSM, Terraform, GitHub `AWS_REGION`을 모두 이 리전으로 맞춥니다. DB와 리전이 다르면 쿼리마다 왕복 지연이 생깁니다.
- [o] VPC: public 서브넷을 AZ 2개 이상에 둡니다. 인스턴스는 다음 중 하나로 둡니다.
  - private 서브넷 + NAT Gateway (고정 비용 발생)
  - public 서브넷 + 공인 IP, 인바운드는 보안 그룹으로 차단
- [ ] 인스턴스가 DB, Google, `open.neis.go.kr`, ECR, SSM, CloudWatch, GitHub(Compose 설치)로 나가는 HTTPS 연결 가능
- [o] 보안 그룹
  - 인스턴스: 80(web), 8080(api)을 외부 프록시 IP(`proxy_cidrs`)에서만 허용. SSH 대신 SSM Session Manager 사용
- [ ] 외부 프록시가 **HTTPS**로 서비스되는지 확인(아래 [외부 프록시 연동](#외부-프록시-연동))

## 2. AWS 리소스

### ECR

- [o] 저장소 3개를 Private, Mutable 태그, 푸시 시 스캔으로 생성: `commit-health-web`, `commit-health-api`, `commit-health-migrate`
  - 워크플로가 커밋 SHA 태그를 다시 push할 수 있도록(재실행·롤백) Immutable로 두지 않습니다.
- [o] 세 저장소에 수명 주기 정책 적용

```json
{
  "rules": [
    {
      "rulePriority": 1,
      "description": "Expire untagged images after 1 day",
      "selection": {
        "tagStatus": "untagged",
        "countType": "sinceImagePushed",
        "countUnit": "days",
        "countNumber": 1
      },
      "action": { "type": "expire" }
    },
    {
      "rulePriority": 2,
      "description": "Keep the latest 20 images for rollback",
      "selection": { "tagStatus": "any", "countType": "imageCountMoreThan", "countNumber": 20 },
      "action": { "type": "expire" }
    }
  ]
}
```

```powershell
$region = "us-east-1"
foreach ($name in "commit-health-web", "commit-health-api", "commit-health-migrate") {
  aws ecr create-repository --region $region --repository-name $name --image-tag-mutability MUTABLE --image-scanning-configuration scanOnPush=true
  aws ecr put-lifecycle-policy --region $region --repository-name $name --lifecycle-policy-text file://ecr-lifecycle.json
}
```

PowerShell에서 실행합니다(cmd 아님). `ecr-lifecycle.json`은 VS Code에서 UTF-8로 저장하고, 그 파일이 있는 폴더에서 실행합니다.

### CloudWatch Logs

- [ ] 로그 그룹 `/commit-health/prod` 생성과 보존 기간 지정. user data가 그룹을 만들지 않으므로 먼저 만듭니다.

### SSM Parameter Store

- [ ] `/commit-health/prod/api/` 아래에 변수 하나당 파라미터 하나를 SecureString으로 등록

| 파라미터                                           | 값                                               |
| -------------------------------------------------- | ------------------------------------------------ |
| `api/FRONTEND_URL`, `api/CORS_ORIGIN`              | `https://<운영 도메인>` (마지막 `/` 없이)        |
| `api/GOOGLE_CALLBACK_URL`                          | `https://<운영 도메인>/api/auth/google/callback` |
| `api/COOKIE_SAME_SITE`                             | `lax`                                            |
| `api/DATABASE_URL`                                 | 운영 DB pooled 연결                              |
| `api/GOOGLE_CLIENT_ID`, `api/GOOGLE_CLIENT_SECRET` | 운영 OAuth 클라이언트                            |
| `api/NEIS_API_KEY`                                 | 급식 조회 키                                     |

- 값에 작은따옴표(`'`)를 쓸 수 없습니다. 값을 바꾸면 인스턴스를 교체해야 반영됩니다.
- `registry`, `image-tag`, `compose`는 배포 워크플로가 만듭니다.

### IAM 인스턴스 프로필

- [ ] `AmazonEC2ContainerRegistryReadOnly`, `AmazonSSMManagedInstanceCore`
- [ ] `ssm:GetParameter`, `ssm:GetParametersByPath` on `arn:aws:ssm:<리전>:<계정>:parameter/commit-health/prod/*`
- [ ] SecureString 키의 `kms:Decrypt`
- [ ] `logs:CreateLogStream`, `logs:PutLogEvents` on 로그 그룹 `/commit-health/prod`

### 시작 템플릿

- [ ] Amazon Linux 2023 AMI, t3.small 이상 권장, 위 인스턴스 프로필, 인스턴스 보안 그룹
- [ ] 메타데이터: IMDSv2 필수(`HttpTokens=required`)
- [ ] user data에 [deploy/aws/user-data.sh](../deploy/aws/user-data.sh) 전체 붙여 넣기. 상단 `SSM_PREFIX`, `LOG_GROUP`이 위 설정과 같은지 확인

### 외부 프록시 권한

- [ ] 프록시가 쓰는 IAM 사용자·역할에 `terraform output proxy_discovery_policy_arn` 정책 연결(ASG·인스턴스 조회 전용)

### Auto Scaling 그룹

- [ ] 위 시작 템플릿 사용, 헬스체크 유형 EC2(앱 헬스체크는 외부 프록시가 수행)
- [ ] 최소·원하는·최대 용량 지정. 인스턴스 새로 고침이 새 인스턴스를 먼저 띄우므로 최대 > 원하는 용량
- [ ] 확장 정책: 평균 CPU 60% 대상 추적
- [ ] 최대 인스턴스 수 × 연결 풀(약 10)이 DB 연결 한도 이하인지 확인

### 그 밖

- [ ] AWS Budgets 비용 알림

## 3. GitHub 배포 역할 (AWS IAM)

- [ ] IAM OIDC 공급자 `token.actions.githubusercontent.com`, audience `sts.amazonaws.com`
- [ ] 배포 역할 신뢰 정책을 이 저장소의 `production` environment로 제한:
      `token.actions.githubusercontent.com:sub` = `repo:<owner>/commit-health:environment:production`
  - 계정에 따라 GitHub가 `repo:<owner>@<owner_id>/commit-health@<repo_id>:environment:production`처럼 ID가 들어간 sub를 보냅니다.
    배포가 `Not authorized to perform sts:AssumeRoleWithWebIdentity`로 실패하면 CloudTrail(us-east-1)의 거부된
    `AssumeRoleWithWebIdentity` 이벤트에서 `userName`을 확인하고, `terraform.tfvars`의 `github_repository_oidc_id`에 넣어 적용합니다.
- [ ] 권한
  - `ecr:GetAuthorizationToken` (`*`)
  - `ecr:BatchCheckLayerAvailability`, `InitiateLayerUpload`, `UploadLayerPart`, `CompleteLayerUpload`, `PutImage`, `BatchGetImage` on `repository/commit-health-*`
  - `ssm:PutParameter` on `parameter/commit-health/prod/{registry,compose,image-tag}`
  - `autoscaling:StartInstanceRefresh`, `autoscaling:DescribeInstanceRefreshes`

## 4. GitHub 저장소

- [ ] Environment `production`: 필수 승인자 지정, 배포 브랜치를 `develop`으로 제한
- [ ] Variables

| 변수                  | 값                                                            |
| --------------------- | ------------------------------------------------------------- |
| `AWS_DEPLOY_ROLE_ARN` | 3단계 배포 역할 ARN                                           |
| `AWS_REGION`          | 배포 리전                                                     |
| `ASG_NAME`            | Auto Scaling 그룹 이름                                        |
| `SSM_PREFIX`          | 선택. 기본 `/commit-health/prod`                              |
| `NEXT_PUBLIC_*`       | 선택. 웹 빌드 인자([container.md](container.md#웹-빌드-인자)) |

`AWS_DEPLOY_ROLE_ARN`을 등록하는 순간부터 `develop` CI 성공 시 배포가 실행됩니다. 다른 항목을 먼저 끝냅니다.

## 5. DB와 마이그레이션

- [ ] 운영 DB 결정: 기존 Neon 유지 또는 RDS 이전(이전은 별도 계획과 승인 필요)
- [ ] DB 허용 목록에 인스턴스(또는 NAT)의 나가는 IP 추가
- [ ] 운영 DB의 `migrate status` 확인 후, 대기 중인 migration은 **승인을 받아** 배포 전에 한 번 적용([마이그레이션](container.md#마이그레이션))

## 6. 수동 배포 검증

- [ ] `develop`에 push(또는 PR 머지) → CI의 Deploy to AWS job 승인
- [ ] 인스턴스 새로 고침 성공, 프록시가 새 인스턴스 IP를 찾아 헬스체크 통과
- [ ] CloudWatch `/commit-health/prod`에 web, api 로그 확인
- [ ] 프록시 주소의 `/api/health` 200, 비로그인 `/api/auth/me` 401
- [ ] 실제 Google 로그인, 새로고침 후 유지, 로그아웃

## 7. 도메인과 앱 전환

- [ ] Google Cloud 운영 OAuth 클라이언트에 `https://<운영 도메인>/api/auth/google/callback` 등록
- [ ] Android `commitHealth.releaseApiBaseUrl=https://<운영 도메인>/api`, `releaseWebUrl` 변경 후 새 릴리스

Android 앱은 당분간 기존 Vercel 서버와 그 DB를 계속 사용합니다. AWS 웹과는 DB가 분리되어 있으므로 웹과 앱의 데이터는 공유되지 않습니다.

## 8. Vercel 유지

`main`은 계속 Vercel로 배포합니다. Vercel 두 프로젝트의 Production Branch가 `main`인지 확인합니다.
Android를 AWS로 옮기기 전까지 Vercel의 환경변수와 DB는 바꾸지 않습니다.

## 외부 프록시 연동

AWS 밖의 프록시가 유일한 입구입니다. 프록시는 AWS API로 ASG 인스턴스를 찾아 퍼블릭 IP로 요청을 보내고, 직접 헬스체크합니다.
인스턴스의 퍼블릭 IP는 DB, Google, NEIS, ECR, SSM으로 나가는 경로이므로 유지하고, 들어오는 요청은 보안 그룹이 프록시 IP만 허용합니다.

| 항목          | 요구사항                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 인스턴스 조회 | `DescribeAutoScalingGroups`(ASG 이름 = `terraform output github_variables`의 `ASG_NAME`)에서 `InService` 인스턴스만 사용 → `DescribeInstances`의 `PublicIpAddress` |
| 라우팅        | `/api`, `/api/*` → `<IP>:8080` (경로 유지), 나머지 → `<IP>:80`                                                                                                     |
| 헬스체크      | api `GET /api/health` 200, web `GET /` 200~399. DB를 확인하지 않는 경로라 DB 장애로 인스턴스가 모두 빠지지 않습니다                                                |
| 헤더          | `Origin`, `Cookie`를 수정하지 않고 전달, 인증 응답의 `Cache-Control: no-store` 유지                                                                                |
| **TLS**       | **브라우저와 프록시 사이는 HTTPS여야 합니다**(아래 참고). 프록시와 인스턴스 사이는 HTTP                                                                            |
| 인스턴스 교체 | 배포 시 새 인스턴스를 먼저 띄우고(워밍업 300초) 기존 인스턴스를 종료합니다. 헬스체크 실패 인스턴스는 바로 제외합니다                                               |

### HTTPS가 필요한 이유

운영 모드(`NODE_ENV=production`)의 api는 다음을 요구하므로, 프록시를 HTTP로만 열면 로그인이 동작하지 않습니다.

- `FRONTEND_URL`, `GOOGLE_CALLBACK_URL`이 `https`가 아니면 api가 시작되지 않습니다([environment.ts](../apps/server/src/config/environment.ts)).
- 세션 쿠키는 `Secure`, `__Host-` 접두사를 사용해 HTTP 페이지에서는 저장되지 않습니다.
- Google OAuth는 localhost가 아닌 `http` 리디렉션 URI를 허용하지 않습니다.
- 스트레칭 카메라는 HTTPS 페이지에서만 동작합니다.

프록시 도메인에 인증서를 적용합니다. 비표준 포트를 유지하면 `FRONTEND_URL`에도 포트를 포함합니다(예: `https://<도메인>:<포트>`).

### 현재 구성

```text
브라우저 ─HTTPS─▶ commit-health.https.gsmsv.site (VM 호스팅의 HTTPS 서브도메인, 와일드카드 인증서)
        ─HTTP──▶ 프록시 VM 80 (HAProxy, ASG 인스턴스 조회·헬스체크)
        ─HTTP──▶ 인스턴스 80(web) / 8080(api)
```

- TLS는 호스팅 플랫폼이 처리하므로 HAProxy에는 인증서를 두지 않습니다.
- 프록시 서버망이 3000번 아웃바운드를 막아 web은 인스턴스 80번으로 게시합니다.
- SSM `api/FRONTEND_URL`, `api/CORS_ORIGIN`은 `https://commit-health.https.gsmsv.site`,
  `api/GOOGLE_CALLBACK_URL`은 같은 주소의 `/api/auth/google/callback`입니다.
- 이 주소의 DNS는 호스팅 플랫폼이 관리하므로 Route 53 장애 조치를 붙일 수 없습니다. Google OAuth 앱을 정식 게시하려면 소유한 도메인이 필요합니다.
- 기존 `http://` 프록시 주소로도 화면은 열리지만 `Secure` 쿠키 때문에 로그인은 되지 않습니다.

## 프록시 장애 대처

외부 프록시가 죽으면 도메인을 옮길 수 없으므로 AWS 쪽 예비 입구로 주소를 바꿉니다([failover.tf](../deploy/aws/terraform/failover.tf)).

```text
브라우저 ─HTTPS─▶ <id>.cloudfront.net (CloudFront 기본 인증서)
        ─HTTP──▶ 예비 ALB 80 (CloudFront IP만 허용)
        ─HTTP──▶ 인스턴스 80(web) / 8080(api), /api/* 는 api
```

- CloudFront 배포는 평소에도 **비활성 상태로 만들어 둡니다**. 요청이 없으면 요금이 없고, 주소가 고정되어 Google 콘솔에 미리 등록할 수 있습니다.
- ALB는 `failover_enabled = true`일 때만 만들어집니다. 켜져 있는 동안 시간당 요금(us-east-1 약 $0.0225/시간 + LCU)이 붙습니다.
- 캐시는 쓰지 않으며(`Managed-CachingDisabled`), `Origin`·`Cookie`를 포함한 모든 요청 헤더를 그대로 넘깁니다(`Managed-AllViewer`).

### 미리 해 둘 것 (한 번)

1. `failover_enabled = false` 그대로 `terraform plan`과 `terraform apply`를 실행해 비활성 CloudFront 배포를 만듭니다.
2. `terraform output failover_google_callback_url`의 주소를 Google OAuth 클라이언트의 승인된 리디렉션 URI에 추가합니다.

### 장애 때

1. 프록시 주소가 정말 응답하지 않는지 확인합니다.
2. `terraform apply -var failover_enabled=true`를 실행합니다. ALB 생성과 CloudFront 배포 반영에 10분 안팎이 걸립니다.
3. SSM의 api 값을 예비 주소로 바꿉니다(`<예비 주소>` = `terraform output -raw failover_url`).
   ```sh
   aws ssm put-parameter --overwrite --type SecureString --name /commit-health/prod/api/FRONTEND_URL --value "<예비 주소>"
   aws ssm put-parameter --overwrite --type SecureString --name /commit-health/prod/api/CORS_ORIGIN --value "<예비 주소>"
   aws ssm put-parameter --overwrite --type SecureString --name /commit-health/prod/api/GOOGLE_CALLBACK_URL --value "<예비 주소>/api/auth/google/callback"
   ```
4. 인스턴스 새로 고침으로 바뀐 값을 반영합니다.
   ```sh
   aws autoscaling start-instance-refresh --auto-scaling-group-name commit-health-prod --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":200,"InstanceWarmup":300}'
   ```
5. 예비 주소에서 로그인과 기록 저장을 확인한 뒤 사용자에게 주소를 알립니다.

- 쿠키가 도메인별이라 모든 사용자가 다시 로그인합니다. 데이터는 DB에 그대로 있습니다.
- Android 앱은 빌드에 API 주소가 들어가므로 다시 빌드하기 전까지 동기화되지 않습니다.
- api 값을 바꾸기 전에는 CSRF 검사(`Origin` = `FRONTEND_URL`)로 저장 요청이 403이 됩니다.

### 복구 때

1. SSM 세 값을 프록시 주소(`https://commit-health.https.gsmsv.site`)로 되돌리고 인스턴스 새로 고침을 실행합니다.
2. 새 인스턴스가 정상인지 확인한 뒤 `terraform apply -var failover_enabled=false`로 ALB를 지웁니다. CloudFront 배포는 비활성으로 남습니다.
