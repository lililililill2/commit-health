# 컨테이너 배포

웹과 API를 별도 이미지로 빌드해 기존 리버스 프록시 뒤에서 실행하는 구성입니다.
`develop` 브랜치의 AWS 배포 문서입니다. `main` 브랜치는 기존처럼 Vercel로 배포됩니다([deployment.md](deployment.md#브랜치별-배포-대상)).

```text
https://<도메인> → 프록시   ─┬─ /api/* → api 컨테이너 :8080 → 기존 PostgreSQL
                               └─ 그 외  → web 컨테이너 :3000
```

브라우저와 Android 앱은 모두 같은 공개 주소의 `/api`를 호출합니다. 웹 서버가 API를 대신 호출하지 않으므로
`/api` 라우팅은 프록시가 맡고, 웹의 `API_SERVER_ORIGIN`(Next rewrite)은 설정하지 않습니다.

## 이미지

| 이미지  | 빌드 명령 (저장소 루트에서)                                                          | 실행                                           |
| ------- | ------------------------------------------------------------------------------------ | ---------------------------------------------- |
| web     | `docker build -f apps/web/Dockerfile -t commit-health-web .`                         | Next standalone 서버 `node apps/web/server.js` |
| api     | `docker build -f apps/server/Dockerfile --target api -t commit-health-api .`         | `node dist/main.js`, 운영 의존성만 포함        |
| migrate | `docker build -f apps/server/Dockerfile --target migrate -t commit-health-migrate .` | `prisma migrate deploy` 한 번 실행 후 종료     |

- 빌드 컨텍스트는 저장소 루트이며 [.dockerignore](../.dockerignore)가 `.env*`, 키, 빌드 산출물, Android 앱을 제외합니다.
- 웹 이미지는 `NEXT_BUILD_OUTPUT=standalone`으로 빌드합니다. 이 변수가 없는 Vercel 빌드는 기존 출력 형식을 유지합니다.
- 두 이미지 모두 `node` 사용자로 실행하고 `HEALTHCHECK`를 포함합니다.
- 인스턴스에서는 빌드하지 않습니다. 배포 워크플로가 커밋 SHA 태그로 ECR에 올리고, 인스턴스는 그 태그를 받아 실행합니다.

## 웹 빌드 인자

`NEXT_PUBLIC_*` 값은 번들에 포함되므로 런타임이 아니라 `--build-arg`로 전달하고, 값이 바뀌면 이미지를 다시 빌드합니다.
빈 값은 전달하지 않은 것으로 처리합니다.

| 빌드 인자                    | 기본 동작                                 |
| ---------------------------- | ----------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`   | 생략 시 `/api` (권장: 같은 도메인 프록시) |
| `NEXT_PUBLIC_STRETCH_POSE_*` | 생략 시 기본 스트레칭 모델과 라벨         |

웹 컨테이너의 런타임 변수는 `PORT`(기본 3000)와 `HOSTNAME`(기본 `0.0.0.0`)뿐입니다.

## API 런타임 환경변수

변수 이름과 형식은 [.env.production.example](../apps/server/.env.production.example)을 따르고, 실제 값은 이미지나 저장소에 넣지 않습니다.
EC2에서는 user data의 시작 스크립트가 SSM Parameter Store에서 읽어 권한 600 env 파일로 전달합니다.

| 변수                                       | 값                                          |
| ------------------------------------------ | ------------------------------------------- |
| `NODE_ENV`                                 | `production` (이미지 기본값)                |
| `PORT`                                     | `8080` (이미지 기본값)                      |
| `FRONTEND_URL`, `CORS_ORIGIN`              | `https://<도메인>`, 마지막 `/` 없이         |
| `GOOGLE_CALLBACK_URL`                      | `https://<도메인>/api/auth/google/callback` |
| `COOKIE_SAME_SITE`                         | `lax`                                       |
| `DATABASE_URL`                             | 기존 DB의 pooled 연결                       |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 운영 OAuth 클라이언트                       |
| `NEIS_API_KEY`                             | 급식 조회 키                                |

migrate 컨테이너에는 `DATABASE_URL_UNPOOLED`(direct 연결)나 `DATABASE_URL`만 전달합니다.

## 프록시와 네트워크 요구사항

- **TLS는 프록시에서 종료합니다.** 운영 쿠키는 `Secure`와 `__Host-` 접두사를 사용하므로 HTTP로는 로그인할 수 없습니다.
- `/api/*`는 경로를 유지한 채 api로 전달합니다. `/api` 접두사를 제거하지 않습니다.
- `Origin` 헤더를 수정하지 않습니다. 변경 요청은 `Origin`이 `FRONTEND_URL`과 정확히 같아야 합니다.
- 인증 응답의 `Cache-Control: no-store`를 무시하는 캐시 설정을 두지 않습니다.
- 컨테이너 포트는 외부에 직접 열지 않습니다. Docker 포트 게시는 ufw 같은 호스트 방화벽을 우회하므로,
  같은 호스트의 프록시라면 `127.0.0.1:8080:8080`처럼 루프백에만 게시하고, 다른 호스트의 프록시라면 보안 그룹에서 프록시 IP만 허용합니다.
- api는 DB, Google OIDC, `open.neis.go.kr`로 나가는 HTTPS 연결이 필요합니다.

## 로컬 실행 (compose)

루트 [compose.yaml](../compose.yaml)은 프록시(HTTPS) → web + api를 띄우고 기존 DB에 연결합니다.

```sh
cp apps/server/.env.production.example apps/server/.env.container   # 운영이 아닌 값으로 채움
docker compose up --build
```

- `https://localhost`로 접속합니다. 운영 쿠키는 HTTPS가 필요하므로 3000/8080 포트로 직접 열지 않습니다.
  Caddy 로컬 인증서([deploy/local/Caddyfile](../deploy/local/Caddyfile))를 브라우저가 신뢰하지 않으면 경고가 표시됩니다.
- `FRONTEND_URL`, `CORS_ORIGIN`, `GOOGLE_CALLBACK_URL`은 compose가 `https://localhost` 기준으로 덮어씁니다.
  로그인하려면 개발용 OAuth 클라이언트에 `https://localhost/api/auth/google/callback`을 등록합니다.
- `.env.container`는 `.gitignore`의 `.env.*` 규칙으로 커밋되지 않습니다. 운영 DB나 운영 OAuth 값을 넣지 않습니다.
- 마이그레이션은 `up`에 포함되지 않습니다. 승인된 대상에만 `docker compose --profile migrate run --rm migrate`를 실행합니다.

## Auto Scaling 인스턴스 부팅

시작 템플릿(Amazon Linux 2023)의 user data에 [deploy/aws/user-data.sh](../deploy/aws/user-data.sh)를 넣습니다.
인스턴스가 켜지면 다음 순서로 앱이 실행되고, 재부팅 후에도 systemd(`commit-health.service`)가 다시 실행합니다.

1. Docker와 Compose 플러그인(버전 고정, sha256 확인)을 설치하고 swap(기본 2GB)을 만듭니다.
2. IMDSv2로 리전을 확인하고 SSM에서 `registry`, `image-tag`, `compose`를 읽습니다.
3. `<SSM_PREFIX>/api/` 아래 파라미터를 복호화해 `/run/commit-health/api.env`(tmpfs, 권한 600)로 만듭니다.
4. ECR에 로그인하고 [deploy/aws/compose.yaml](../deploy/aws/compose.yaml)로 web과 api를 실행합니다. web은 컨테이너 3000번을 인스턴스 80번으로 게시합니다(프록시 네트워크가 3000번 아웃바운드를 막음).

AWS 밖의 외부 프록시가 AWS API로 ASG의 `InService` 인스턴스와 퍼블릭 IP를 조회해 upstream으로 등록하고 직접 헬스체크합니다
(api `/api/health`, web `/`). 인스턴스 보안 그룹은 80과 8080을 프록시 IP에서만 허용합니다.
인프라는 [Terraform](../deploy/aws/terraform)으로 만들고, 연동 요구사항은 [aws-setup.md](aws-setup.md#외부-프록시-연동)에 정리했습니다.

### SSM 파라미터 (`SSM_PREFIX` 기본값 `/commit-health/prod`)

| 이름                               | 종류         | 작성 주체                                        |
| ---------------------------------- | ------------ | ------------------------------------------------ |
| `registry`, `image-tag`, `compose` | String       | 배포 워크플로                                    |
| `api/<변수 이름>`                  | SecureString | 운영자가 직접 등록 (API 런타임 환경변수 표 참고) |

`api/` 아래 값에는 작은따옴표를 쓸 수 없습니다. 값을 바꾼 뒤에는 인스턴스를 교체해야 반영됩니다.
CloudWatch 로그 그룹(`/commit-health/prod`)은 미리 만들어 둡니다.

## 배포 워크플로 (CD)

[ci.yml](../.github/workflows/ci.yml)이 `develop` push에서 검사와 DB 테스트를 통과하면 재사용 워크플로 [deploy.yml](../.github/workflows/deploy.yml)을 호출합니다(수동 실행도 가능). 배포 job은 다음을 수행합니다.
`develop` push의 CI는 새 push로 취소되지 않으며, 배포는 한 번에 하나씩 순서대로 실행됩니다.

1. GitHub OIDC로 배포 역할을 받습니다. 장기 액세스 키를 쓰지 않습니다.
2. web, api, migrate 이미지를 커밋 SHA 태그로 빌드해 ECR에 push합니다.
3. SSM의 `registry`, `compose`, `image-tag`를 갱신합니다.
4. ASG 인스턴스 새로 고침(새 인스턴스를 먼저 띄우는 방식, `MinHealthyPercentage=100`)을 시작하고 최대 30분 기다립니다.

마이그레이션은 실행하지 않습니다. 새 버전에 migration이 있으면 **승인을 받아** 먼저 적용한 뒤 배포합니다.
이전 버전으로 되돌리려면 SSM `image-tag`를 이전 커밋 SHA로 바꾸고 인스턴스 새로 고침을 시작합니다.

저장소 변수 `AWS_DEPLOY_ROLE_ARN`이 없으면 job이 건너뛰어지므로, AWS 준비 전에는 아무것도 배포되지 않습니다.

| 저장소 변수(Variables) | 값                                                 |
| ---------------------- | -------------------------------------------------- |
| `AWS_DEPLOY_ROLE_ARN`  | GitHub OIDC로 맡을 배포 역할 ARN                   |
| `AWS_REGION`           | 배포 리전 (`us-east-1`)                            |
| `ASG_NAME`             | Auto Scaling 그룹 이름                             |
| `SSM_PREFIX`           | 선택. 기본 `/commit-health/prod`, user data와 같게 |
| `NEXT_PUBLIC_*`        | 선택. 웹 빌드 인자                                 |

GitHub `production` environment에 필수 검토자를 지정하면 배포마다 승인을 거칩니다.
Vercel은 Git 연동 그대로 `main`을 배포합니다. `vercel.json`에는 브랜치 배포 제한을 두지 않습니다.

### IAM 권한

| 역할                    | 필요한 권한                                                                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 배포 역할 (GitHub OIDC) | 세 ECR 저장소 push, `ecr:GetAuthorizationToken`, `<SSM_PREFIX>/{registry,compose,image-tag}`의 `ssm:PutParameter`, `autoscaling:StartInstanceRefresh`·`DescribeInstanceRefreshes`       |
| 인스턴스 프로필         | ECR pull(`AmazonEC2ContainerRegistryReadOnly`), `<SSM_PREFIX>/*`의 `ssm:GetParameter`·`GetParametersByPath`, 해당 KMS 키 `kms:Decrypt`, 로그 그룹 `logs:CreateLogStream`·`PutLogEvents` |

배포 역할의 신뢰 정책은 이 저장소와 `production` environment(`sub: repo:<owner>/<repo>:environment:production`)로 제한합니다.

## Auto Scaling

- 세션과 OAuth 진행 상태는 DB에 있어 인스턴스 간 sticky session이 필요 없습니다.
- 프록시 헬스체크는 `/api/health`를 사용합니다. 이 경로는 DB를 확인하지 않으므로 DB 장애가 전체 인스턴스 교체로 이어지지 않습니다.
- 인스턴스 수 × Prisma 연결 풀(기본 약 10개)이 DB 연결 한도를 넘지 않게 최대 인스턴스 수를 정합니다.
- 웹을 여러 대로 롤링 배포하면 이전 버전 HTML이 새 인스턴스에서 `/_next/static` 파일을 찾지 못할 수 있습니다.
  배포를 짧게 끝내거나 정적 파일을 CDN에 버전별로 남겨 둡니다.

## 마이그레이션

마이그레이션은 서버 시작이나 인스턴스 부팅에 포함하지 않습니다. 대상 DB와 대기 목록을 확인하고 **승인을 받은 뒤에만**
migrate 이미지를 한 번 실행합니다. 운영에서 `migrate dev`, `migrate reset`, `db push`는 사용하지 않습니다.

```sh
docker run --rm --env-file <승인된 마이그레이션 env 파일> <registry>/commit-health-migrate:<커밋 SHA>
```
