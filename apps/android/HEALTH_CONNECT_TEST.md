# Commit Health Android 앱

Android 14(API 34) 이상, Kotlin + Compose, Health Connect 1.1.0을 사용합니다.
웹과 같은 Google 계정으로 로그인하면 걸음 수와 이동 거리의 하루 합계를 서버로 보냅니다.
서버 API와 보안 정책은 [docs/auth.md](../../docs/auth.md#android-앱-로그인)를 따릅니다.

## 동작

| 항목 | 처리 |
| --- | --- |
| 로그인 | 서버 nonce → Credential Manager "Google로 로그인"(`serverClientId` = 웹 클라이언트 ID) → 서버가 ID 토큰 검증 후 앱 토큰 발급 |
| 토큰 저장 | Android Keystore AES-GCM으로 암호화해 SharedPreferences에 저장, 백업·기기 이전에서 제외 |
| 읽는 기록 | StepsRecord.COUNT_TOTAL, DistanceRecord.DISTANCE_TOTAL을 한국 날짜별(24시간 단위)로 aggregate |
| 보내는 범위 | 연결한 날부터, 오늘 포함 최근 8일 이내. 같은 날짜는 서버에서 덮어씀 |
| 동기화 시점 | 앱을 열거나 다시 돌아올 때, "지금 동기화" 버튼 |
| 연결 해제 | 앱의 "연결 해제" 또는 웹 설정. 웹에서 해제하면 다음 동기화 때 401을 받고 로그아웃 |

- aggregate를 사용하므로 폰과 워치가 같은 걸음을 기록해도 Health Connect의 중복 처리와 출처 우선순위가 적용됩니다.
- 기록이 없는 날은 `null`로 보내 실제 0과 구분합니다.
- 읽기 권한은 READ_STEPS, READ_DISTANCE만 선언합니다. 과거 기록 추가 권한과 백그라운드 동기화는 아직 없습니다.
- 수동 입력 기록 제외는 aggregate의 중복 처리와 함께 쓸 수 없어 아직 적용하지 않았습니다.

## 빌드 설정

`apps/android/local.properties`(Git 제외)에 설정합니다. 클라이언트 ID는 비밀 값이 아니지만 저장소에 넣지 않습니다.

```properties
# 각 빌드가 대화하는 서버의 GOOGLE_CLIENT_ID와 같은 웹 OAuth 클라이언트 ID
commitHealth.debugGoogleWebClientId=<개발 웹 클라이언트 ID>
commitHealth.releaseGoogleWebClientId=<운영 웹 클라이언트 ID>
# 기본값은 http://localhost:8080/api (adb reverse 사용)
# commitHealth.debugApiBaseUrl=http://localhost:8080/api
commitHealth.releaseApiBaseUrl=https://<운영 API 호스트>/api
```

값이 없으면 앱이 설정 안내만 표시합니다. 디버그 빌드만 `localhost`·`127.0.0.1` HTTP를 허용합니다.

Google Cloud의 같은 프로젝트에 **Android OAuth 클라이언트**가 필요합니다.
패키지 이름은 `com.commithealth.mobile`이고, 서명 인증서 SHA-1은 디버그·배포 키마다 따로 등록합니다.

```bash
keytool -J-Duser.language=en -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
```

## 빌드와 테스트

```bash
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr" ANDROID_HOME="$LOCALAPPDATA/Android/Sdk"
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`

## 폰에서 확인 (무선 디버깅)

1. PC와 폰을 같은 Wi-Fi에 연결하고 폰의 개발자 옵션 → 무선 디버깅 → "페어링 코드로 기기 페어링"을 엽니다.
2. `adb pair <IP:포트>` 후 코드를 입력하고 `adb connect <IP:포트>`로 연결합니다.
3. 로컬 서버를 켠 뒤 `adb reverse tcp:8080 tcp:8080`으로 폰의 localhost를 PC 서버로 연결합니다.
4. `adb install -r app/build/outputs/apk/debug/app-debug.apk`로 설치합니다.
5. 앱에서 "Google로 로그인" → 권한 허용 → 웹의 커밋하기 화면과 설정에서 걸음 수와 연결 상태를 확인합니다.

| 해볼 일 | 기대 결과 |
| --- | --- |
| 처음 로그인 | 웹 설정에 기기 이름과 연결한 날 표시 |
| 권한 허용 후 걷고 "지금 동기화" | 웹 커밋하기 화면의 걸음 수·이동 거리 갱신 |
| 권한 거부 | 앱에 권한 안내, 서버로 아무것도 보내지 않음 |
| 웹 설정에서 연결 해제 후 앱 열기 | 앱이 "웹에서 연결이 해제" 안내와 함께 로그아웃 |
| 오늘 기록이 없음 | 앱과 웹 모두 0이 아닌 — 표시 |
