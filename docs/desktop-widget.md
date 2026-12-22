# 데스크톱 컨디션 위젯

[apps/desktop-widget](../apps/desktop-widget)은 Windows 바탕화면에 떠 있는 Electron 위젯입니다. 오늘 컨디션 점수(0–100)와 한마디를 웹과 같은 계정으로 기록합니다. 서버 API와 연결 방식은 [auth.md](auth.md#데스크톱-컨디션-위젯-연결)를 따릅니다.

pnpm 워크스페이스에서 제외되어 있으며 위젯 폴더의 `package-lock.json`과 npm으로 따로 설치·빌드합니다. CI는 위젯을 빌드하지 않고 Prettier 검사만 합니다.

## 실행과 빌드

```powershell
cd apps/desktop-widget
npm ci
npm start                 # 개발 실행
npx electron-builder --win nsis portable   # dist/에 설치판과 포터블판 생성
```

- 실행 중인 위젯(트레이 포함)이 `dist/`의 exe를 잡고 있으면 빌드가 멈추거나 실패합니다. 트레이의 "종료"로 모두 끈 뒤 빌드합니다.
- 배포할 때는 `package.json`의 `version`을 올려야 기존 설치본의 자동 업데이트가 새 버전을 받습니다. `build.publish.url`은 아직 예전 배포 주소를 가리킵니다.

## 구조

- [main.js](../apps/desktop-widget/main.js): 창·트레이, 서버 선택, 위젯 토큰 보관(Windows `safeStorage`로 암호화, 서버별 파일), API 호출(`net.fetch`), 브라우저 연결용 `127.0.0.1` 임시 서버.
- [preload.js](../apps/desktop-widget/preload.js): 렌더러에 `widgetAPI`만 노출합니다. 렌더러는 sandbox이며 네트워크·파일에 직접 접근하지 않고 CSP로 외부 리소스를 막습니다.
- [renderer/](../apps/desktop-widget/renderer): 로그인(브라우저·연결 코드), 컨디션 구슬·슬라이더·한마디, 설정(서버, 자동 실행, 투명도) 화면.

## 연결할 서버

설정에서 운영(`https://commit-health.vercel.app`), 테스트(`https://commit-health.https.gsmsv.site`), 로컬(`https://localhost`) 중 고릅니다. 서버마다 계정과 DB가 다르므로 토큰도 서버별로 저장하고, 서버를 바꾸면 그 서버의 연결 상태를 보여 줍니다.

로컬 Docker의 Caddy는 내부 인증서를 씁니다. 위젯은 TLS 검사를 끄지 않으므로, proxy 컨테이너의 `/data/caddy/pki/authorities/local/root.crt`를 현재 사용자의 "신뢰할 수 있는 루트 인증 기관"에 등록해야 로컬에 연결됩니다. proxy 데이터 볼륨을 새로 만들면 다시 등록합니다.
