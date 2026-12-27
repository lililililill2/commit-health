# Google 로그인

## API와 흐름

| API                             | 접근          | 결과                                                                    |
| ------------------------------- | ------------- | ----------------------------------------------------------------------- |
| `GET /api/auth/google`          | 공개          | OAuth 요청을 DB에 저장하고 Google로 303 이동                            |
| `GET /api/auth/google/callback` | 공개          | state·PKCE·nonce·ID 토큰 검증 후 사용자 upsert, DB 세션 발급            |
| `GET /api/auth/me`              | 로그인        | `{ user: { id, createdAt, updatedAt }, csrfToken }`, 미인증 시 401      |
| `POST /api/auth/logout`         | 로그인 + CSRF | DB 세션 삭제와 쿠키 제거, 204                                           |
| `POST /api/auth/activity`       | 로그인 + CSRF | 실제 활동에 따라 DB 세션과 HttpOnly 쿠키의 만료를 24시간 뒤로 갱신, 204 |

로그인 성공 시 프론트엔드 `/`, 실패 시 `/auth/error`로 이동합니다. 외부 return URL을 입력받지 않습니다.
홈은 로그인 상태를 내부에서 확인하며, 세션이 있으면 기숙사 화면을 표시합니다. 로그인 화면에는 상태 확인 문구를 표시하지 않습니다.
설정(`/settings`)에서 로그아웃할 수 있습니다. 보호된 페이지는 `RequireSession`을 사용하며 실제 데이터 접근은 백엔드의 기본 인증 guard가 검증합니다.

사용자는 Google의 `sub`로 식별합니다. User의 이메일·이름·사진은 저장하지 않습니다.
Google access/refresh/ID 토큰은 영구 저장하거나 프론트엔드에 전달하지 않습니다.
opaque 세션 쿠키의 SHA-256 해시만 DB에 저장하며 CSRF 토큰은 `/me`에서 받아 브라우저 메모리에만 둡니다.
자동 로그인은 마지막 사용부터 24시간 유지되며 서버 재시작 후에도 유지됩니다. 로그인 시점부터 무조건 24시간이 지나면 종료되는 방식이 아닙니다. 보이는 창에 방문·복귀하거나 실제 포인터·키보드·휠 입력이 있을 때 최대 1분 단위로 세션과 쿠키의 만료를 갱신합니다. 자동 조회, 숨겨진 탭, 합성 입력만으로는 갱신하지 않습니다. 24시간 동안 서버에 활동 확인이 도착하지 않으면 다시 로그인해야 하며, 만료되거나 로그아웃한 세션은 활동 요청으로 되살릴 수 없습니다.
기존 7일 세션은 마지막 사용 시각을 기록하지 않았으므로 과거 활동을 소급 판단하지 않습니다. 다음 실제 사용 확인 시 24시간 정책으로 전환합니다. 로그인할 때 현재 브라우저의 이전 세션을 폐기하고 새 쿠키를 발급합니다.
OAuth 요청은 10분 만료, 브라우저 쿠키에 바인딩되며 한 번만 사용할 수 있습니다.
OAuth는 브라우저당 HttpOnly 임시 쿠키 하나를 재사용하며 로그인 시도마다 쿠키를 추가하지 않습니다.
동시에 대기할 로그인 요청은 브라우저별 최대 8개입니다. 초과하면 가장 오래된 요청을 교체하며, 나머지 탭의 요청은 유지합니다.
브라우저 비밀 값으로부터 만든 고정된 8개 DB 키와 트랜잭션 단위 잠금으로 동시 시작 요청에도 제한을 적용합니다.
콜백은 브라우저 쿠키와 state가 일치하는 만료 전 요청만 원자적으로 소비합니다. 다른 탭을 위해 임시 쿠키는 지우지 않고 10분 후 만료시킵니다.
이전 버전의 state별 쿠키도 만료 전 콜백에서는 계속 처리하며, 사용한 기존 쿠키만 제거합니다.
인증 실패 로그에는 정해진 처리 단계와 오류 분류만 기록하며 URL·코드·토큰·예외 원문은 기록하지 않습니다.
만료된 세션·OAuth 요청은 새 로그인 요청 때 정리하며, 만료된 세션은 인증 요청에서도 거부·정리합니다.

## 개발 환경 설정

`apps/server/.env`에 다음 값을 설정합니다. 실제 비밀정보는 Git과 채팅에 넣지 않습니다.

```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:8080/api/auth/google/callback
FRONTEND_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:3000
COOKIE_SAME_SITE=lax
```

Google Cloud의 웹 애플리케이션 OAuth 클라이언트에 위 callback을 정확하게 등록합니다.
프론트엔드 `.env.local`은 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api`를 사용합니다.
`localhost`와 `127.0.0.1`을 섞지 마세요. 쿠키와 Origin이 일치하지 않습니다.
DB migration을 적용하고 두 개발 서버를 재시작한 뒤 홈의 Google 로그인 버튼으로 시작합니다.
Google 설정이 없으면 Health API는 실행되며 로그인만 실패 페이지로 이동합니다.

## 쿠키와 CSRF

개발 HTTP는 HttpOnly·host-only·SameSite=Lax 쿠키를 사용합니다.
운영은 `NODE_ENV=production`, HTTPS callback·프론트엔드·CORS origin이 필수이며 Secure와 `__Host-` 쿠키 이름을 사용합니다.
같은 사이트의 프론트엔드·API는 `COOKIE_SAME_SITE=lax`, 다른 사이트의 HTTPS 구성만 `none`을 사용합니다.
브라우저의 서드파티 쿠키 정책 때문에 다른 사이트 구성이 차단될 수 있으므로 가능하면 같은 사이트의 HTTPS 구성을 사용하세요.
OAuth 요청 쿠키는 Google의 최상위 GET callback을 받을 수 있도록 항상 SameSite=Lax입니다.
쿠키의 Domain을 확장하지 않습니다. CORS는 명시된 origin과 credentials만 허용하고 Axios는 `withCredentials`를 사용합니다.

인증된 변경 요청은 정확한 `Origin: FRONTEND_URL`과 세션에 연결된 `X-CSRF-Token`을 모두 요구합니다.
토큰 없는 변경 요청과 로그아웃은 403으로 거부됩니다. OAuth callback은 전용 state·PKCE·nonce 검증으로 보호합니다.
세션은 HttpOnly 쿠키, CSRF는 메모리 Query 캐시에만 두며 localStorage·sessionStorage에 저장하지 않습니다.
로그아웃하면 Query 캐시도 비워 다른 사용자 정보가 남지 않게 합니다.

GET callback의 authorization code는 Google Authorization Code Flow가 전달하는 일회성 쿼리 값입니다.
이 프로토콜상의 전달을 제외하고 code를 다른 URL·응답·로그에 복사하지 않습니다.
callback 응답은 즉시 깨끗한 프론트엔드 URL로 이동하고 `no-store`, `Referrer-Policy: no-referrer`를 설정합니다.
운영 reverse proxy·분석 도구에서도 `/api/auth` 요청의 쿼리, Cookie, Set-Cookie, Authorization, CSRF 헤더와 본문 토큰을 기록하지 않도록 설정해야 합니다.

## Android 앱 로그인

앱은 웹과 같은 Google 계정으로 로그인하며 쿠키 대신 앱 전용 Bearer 토큰을 사용합니다.

| API                                | 접근          | 결과                                                                                       |
| ---------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| `POST /api/app/auth/nonce`         | 공개          | 10분 만료, 1회용 nonce 발급(DB에는 해시만 저장)                                            |
| `POST /api/app/auth/google`        | 공개          | `{ idToken, nonce, deviceName }`의 ID 토큰 검증 후 사용자 upsert, `{ token, connectedOn }` |
| `DELETE /api/app/auth/session`     | 앱 토큰       | 앱에서 연결 해제, 204                                                                      |
| `PUT /api/app/metrics`             | 앱 토큰       | `{ days: [{ recordDate, steps, distanceMeters }] }` 저장, 204                              |
| `GET /api/app/home`                | 앱 토큰       | 닉네임·목표, 마이페이지 잔디(`days`, `streak`)와 오늘 기록(`records`), 읽기 전용           |
| `POST /api/app/quick-record/draft` | 앱 토큰       | `{ text }`를 AI가 오늘 기록 초안으로 정리, 저장하지 않음                                   |
| `POST /api/app/quick-record`       | 앱 토큰       | 사용자가 확인한 수면·식사·카페인·컨디션 저장, `{ saved, failed }`                          |
| `GET /api/app/records/daily/:kind` | 앱 토큰       | 마이페이지 그래프와 같은 기록별 하루 값(`/api/records/daily/:kind`와 같은 응답)            |
| `GET /api/app/device`              | 로그인        | `{ device: { name, connectedOn, lastSeenAt } \| null }`                                    |
| `DELETE /api/app/device`           | 로그인 + CSRF | 웹에서 연결 해제, 204                                                                      |
| `GET /api/app/metrics/today`       | 로그인        | `{ recordDate, dayEndsAt, steps, distanceMeters, syncedAt }`, 기록이 없으면 `null`         |

- 앱은 Credential Manager에 nonce와 웹 클라이언트 ID(`GOOGLE_CLIENT_ID`)를 `serverClientId`로 넘겨 ID 토큰을 받습니다. 서버는 서명·issuer·audience(웹 클라이언트 ID)·만료·nonce를 검증하고 `sub`로 웹과 같은 사용자를 찾습니다.
- Google Cloud에는 패키지 이름과 서명 SHA-1을 등록한 Android OAuth 클라이언트가 같은 프로젝트에 필요합니다. 디버그·배포 서명마다 등록합니다.
- 앱 토큰은 32바이트 무작위 값이며 DB에는 SHA-256 해시만 저장합니다. 계정당 기기 1대이며 다시 로그인하면 이전 기기 토큰을 교체하고 처음 연결한 날(`connectedOn`)은 유지합니다. Google ID 토큰은 저장하지 않습니다.
- 앱 토큰 경로는 `@AppDeviceAuth()`로 표시하며 브라우저 쿠키 세션으로는 접근할 수 없고, 앱 토큰으로는 쿠키 세션 경로에 접근할 수 없습니다. Bearer 토큰은 브라우저가 자동으로 보내지 않으므로 Origin·CSRF 검사를 하지 않습니다.
- 업로드 날짜는 한국 날짜로 오늘부터 7일 전까지이며 `connectedOn` 이전, 미래, 중복 날짜는 400입니다. 걸음 수는 0–100,000, 이동거리는 0–150,000m 정수이며 `null`은 기록 없음입니다. 같은 날짜는 덮어씁니다.
- 연결을 해제해도 이미 올린 걸음 수 기록은 남습니다.
- 앱은 마지막 `GET /api/app/home` 응답을 오프라인 표시용으로 앱 내부에 저장합니다. 백업에서 빼고, 로그아웃하거나 웹에서 연결이 해제되면 지웁니다.

## 데스크톱 컨디션 위젯 연결

Windows 컨디션 위젯은 Google 로그인을 직접 하지 않고, 웹에 로그인한 사용자가 발급한 1회용 연결 코드로 위젯 전용 Bearer 토큰을 받습니다.

| API                                | 접근          | 결과                                                                               |
| ---------------------------------- | ------------- | ---------------------------------------------------------------------------------- |
| `POST /api/desktop/pairing-code`   | 로그인 + CSRF | `{ challenge? }`로 10분 만료 1회용 코드 `{ code: "XXXX-XXXX", expiresAt }` 발급    |
| `POST /api/desktop/auth/pair`      | 공개          | `{ code, deviceName, verifier? }`를 확인하고 `{ token }` 발급, 코드는 즉시 폐기    |
| `DELETE /api/desktop/auth/session` | 위젯 토큰     | 위젯에서 연결 해제, 204                                                            |
| `GET /api/desktop/condition`       | 위젯 토큰     | `{ recordDate, dayEndsAt, condition: { score, note, updatedAt } \| null }`         |
| `PUT /api/desktop/condition`       | 위젯 토큰     | `{ score: 0–100, note? (60자) }`를 오늘(한국 날짜) 컨디션으로 저장, 위와 같은 응답 |
| `GET /api/desktop/device`          | 로그인        | `{ device: { name, connectedAt, lastSeenAt } \| null }`                            |
| `DELETE /api/desktop/device`       | 로그인 + CSRF | 웹에서 연결 해제, 204                                                              |

- 브라우저 로그인: 위젯이 `127.0.0.1`의 임시 포트에서 기다리며 `/desktop/connect?port=…&challenge=…`를 엽니다. 로그인한 사용자가 "위젯 연결하기"를 누르면 웹이 challenge를 붙여 코드를 발급받아 `http://127.0.0.1:port/callback`으로만 넘깁니다. challenge가 있는 코드는 위젯이 가진 verifier(`base64url(SHA-256(verifier)) = challenge`)와 함께여야 교환됩니다.
- 웹 설정의 위젯 연결 화면은 없앴습니다. 코드는 혼동 문자를 뺀 32자 집합의 8자리이고 DB에는 해시만 저장하며 계정당 1개(새로 발급하면 이전 코드 폐기)입니다.
- 위젯 토큰은 32바이트 무작위 값이며 DB에는 SHA-256 해시만 저장합니다. 계정당 위젯 1대이며 다시 연결하면 이전 위젯 토큰을 교체합니다. 폰 연결(`AppDevice`)과는 따로 관리합니다.
- 위젯 토큰 경로는 `@DesktopAuth()`로 표시하며 쿠키 세션으로는 접근할 수 없고, 위젯 토큰으로는 쿠키 세션 경로나 앱 토큰 경로에 접근할 수 없습니다.
- 컨디션 `note`를 생략하면 저장된 한마디를 유지하고, 빈 문자열이면 지웁니다. 웹 컨디션 패널도 같은 한마디를 보여 주고 고칠 수 있습니다.

## 이후 사용자 데이터 구현 규칙

백엔드 API는 기본적으로 인증이 필요합니다. 공개할 경로에만 `@Public()`을 명시합니다.
`@CurrentUser()`의 `id`를 사용자 식별자로 사용하세요. 요청 body·query의 `userId`는 소유권 증거가 아닙니다.
건강 기록·캐릭터 조회/수정은 항상 `where: { id: resourceId, userId: currentUser.id }`처럼 소유자를 함께 제한합니다.
현재는 이 기반만 제공하며 건강 기록·캐릭터 모델이나 API는 추가하지 않았습니다.

## 수동 검증

1. 처음 쓰는 Google 계정으로 로그인하고 홈에 기숙사 화면이 표시되는지 확인합니다.
2. 새로고침과 서버 재시작 후 로그인 상태가 복원되는지 확인합니다.
3. 같은 Google 계정으로 다시 로그인해 User가 중복 생성되지 않는지 확인합니다.
4. 설정에서 로그아웃 후 `/api/auth/me`가 401이고 홈에 Google 로그인 버튼이 표시되는지 확인합니다.
5. Google 동의 취소 시 실패 안내가 나오고 다시 로그인할 수 있는지 확인합니다.

자동 검증은 `pnpm test`, `pnpm test:e2e`, `pnpm test:db`입니다.
DB 테스트는 실제 DB와 로컬 서명 OIDC provider를 사용하며 Google의 실제 동의 화면 검증과 구분합니다.
`test:db`는 `.env.test` 또는 환경변수의 `TEST_DATABASE_URL`만 사용하며 `commit_health_test` 이외의 DB는 거부합니다.
개발 `.env`의 `DATABASE_URL`은 테스트 연결의 fallback으로 사용하지 않습니다. 테스트 시작 전에 전용 migration을 적용합니다.
