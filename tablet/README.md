# 나도보드 태블릿판 (안드로이드 먼저)

웹판 편집기 `nadoboard.html`을 **한 글자도 고치지 않고** 감싼 태블릿 앱이다. 같은 `www/`가 설치형 웹앱(PWA)과 안드로이드 앱(Capacitor 8) 둘 다 된다. 데스크톱판(`desktop/`)과 같은 방식: 편집기는 그대로, 앞에 연결 코드 하나.

## 만들기·깔기
```
cd tablet
npm install                 # Capacitor 8.6 (버전 고정)
npm run apk                 # 편집기 모으기 → cap sync → 디버그 apk (android/app/build/outputs/apk/debug/app-debug.apk)
npm run install-apk         # USB 디버깅으로 연결된 기기에 깔고 켜기
```
- 저장소 맨 위에서는 `npm run tablet`(www/만 만들기), `npm run tablet-apk`.
- 편집기가 바뀌면(데스크톱 UI 세션의 새 디자인이 main에 들어오면) **`npm run apk` 다시 한 번**이면 된다. 다른 브랜치 편집기로: `NADO_EDITOR=<html> npm run apk`.
- 빌드 도구: 안드로이드 스튜디오(JDK·SDK). `tools/gradle.js`가 스튜디오의 JBR과 `%LOCALAPPDATA%/Android/Sdk`를 찾아 쓴다. Capacitor 8 플러그인이 JDK 21을 요구해서 `android/settings.gradle`의 foojay로 Gradle이 JDK 21을 한 번 받아 둔다(2026-11-30 허락). JDK 25에서 돌도록 Gradle은 9.3.1.
- PC 작품 옮기기: `npm run push-works -- "C:/Users/pc/Documents/나도작품"` (앱이 직접 써서 안드로이드 11+에서도 읽힘, 태블릿에 이미 있는 파일은 안 건드림)
- 레퍼런스 보관함 옮기기: `npm run push-refs -- "C:/project-app/project-nado/refs"` → 그림체 고르기 📚 (데스크톱판 `refs()`와 같은 모양, library.json + thumbs/lines만, 설치 파일에는 안 넣음). 옮긴 뒤 앱을 다시 켜야 목록이 새로 읽힌다.
- 시험: 저장소 맨 위 `npm test` (`tests/tablet.test.js`, 안드로이드 도구 없이 돈다).
- 기기 화면 확인: `adb forward tcp:9334 localabstract:webview_devtools_remote_<pid>` → `http://127.0.0.1:9334/json`의 ws로 CDP(디버그 apk만 열림).

## 어떻게 붙였나
| 파일 | 하는 일 |
|---|---|
| `tools/prepare.js` | `../nadoboard.html` → `www/index.html` (`<head>` 뒤에 `tablet-shim.js`·manifest), cdnjs jszip → `vendor/jszip`(인터넷 없이 저장), 그리기·펜·말풍선(`draw.html` `pen.html` `balloon.html` `ndx-core.js` `vendor/`)도 같이, 서비스 워커 판 번호 |
| `web/tablet-shim.js` | ① 폴더 저장: 편집기의 `showDirectoryPicker`·폴더/파일 핸들을 Capacitor Filesystem으로 다시 만듦 → 태블릿 **문서/NadoBoard/<작품>/** (내 파일 앱에서 보임, 앱을 지워도 남음). 작품 폴더 밖 금지, 덮어쓰기 전 `.nado-backup/`, 쓰기는 .ndc .md 그림 영상 .ndx만 ② 작품 폴더 고르기 창(운영체제 폴더 창 대신) ③ 안드로이드 뒤로 가기: 열린 창 닫기 → 앱 내리기 ④ **내 Claude 연결: Anthropic API 키** ⑤ `nadoTablet.share` (다른 앱으로 보내기) |
| `web/manifest.webmanifest`, `web/sw.js` | 설치형 웹앱 (https에서만 서비스 워커, 나도 AI 서버 주소는 건드리지 않음) |
| `tools/icon.js` | 임시 아이콘(콘티 칸 셋) — 디자인 아이콘이 나오면 바꾼다 |
| `android/` | Capacitor가 만든 안드로이드 프로젝트 (com.atrnova.nadoboard, 나도보드, 0.1.0) |

## 나도 클라우드 (PC에서 하던 작품을 태블릿에서 이어 하기)
- `cloud/client.js`(클라우드 세션)가 저장소에 있으면 `prepare.js`가 함께 넣고, 없으면 이 기능은 꺼져 있다.
- 작품은 이미 `문서/NadoBoard/<작품>/`에 파일로 있으므로, IndexedDB 대신 **그 폴더를 그대로 쓰는 어댑터**(`cloudFolder`, 데스크톱 `folder-node.js`와 같은 모양)를 쓴다. 맞춘 모습은 `.nado-cloud.json`에 둔다.
- 작품 고르기 창 [☁ 클라우드] → **구글로 로그인**(아래, 나도 AI와 같은 토큰, 기기 이름 "태블릿 · 모델") → 클라우드 작품 [받기](글 먼저, 그림은 컷을 열 때 `fetchFile`) / [지금 작품 올리기] / [지금 맞추기], "그림 모두 미리 받기", "19세 작품 그림 보이기"(기본 끔 → 그림 흐림).
- 저장하면 4초 모아서 맞춘다. 인터넷이 없으면 기기에 두고 연결되면 맞춘다. 오른쪽 아래 상태 ☁✓ / ☁↑ / ☁⚠(누르면 [두 판 비교]) / ☁✕.
- 서버 주소는 나도 AI 설정의 주소. 서버 `NADO_ORIGINS`에 앱 주소 `https://localhost`가 있어야 한다.

## 구글 로그인 (나도 클라우드·나도 AI, 2026-12-01 사용자 결정: 로그인은 구글 하나)
- 앱 안 웹뷰에서 구글 로그인 화면을 열면 안 된다(구글 정책). 안드로이드 **Credential Manager**(Sign in with Google)를 쓰는 `@capgo/capacitor-social-login`(8.7.11 고정, `capacitor.config.json`에서 구글만 켬)으로 ID 토큰을 받아 서버 `POST /v1/auth/google {idToken, device, scopes}`로 보낸다. 응답은 `{token, user, deviceId}`.
- `web/tablet-shim.js`의 `GOOGLE_WEB_CLIENT_ID`에 **웹** 클라이언트 ID(토큰의 aud)를 넣는다. 비어 있으면 "준비 중". 안드로이드 클라이언트 ID는 앱에 넣지 않고 구글 콘솔에만 등록한다(패키지 이름 + SHA-1).
- SHA-1 뽑기: `npm run sha1`(이 PC의 디버그 키) · `npm run sha1 -- <출시키.jks> <별칭>`(출시 키, 비밀번호는 keytool이 직접 물음) · `npm run sha1 -- --apk <서명된.apk>`. 디버그 키는 PC마다 다르다. 플레이 앱 서명을 쓰면 플레이 콘솔의 앱 서명 키 SHA-1도 등록.
- 편집기(나도보드)의 웹용 구글 버튼은 태블릿에서 `nadoTablet.googleLogin()`을 부르면 된다(`googleReady()`로 준비 여부). 토큰은 `nadoboard-nado-ai`에 함께 저장된다. 오류: `bad_google`(401) → 다시 로그인, `not_ready`(501) → 준비 중.
- 기기에 구글 계정이 하나는 있어야 한다. 구글 콘솔 동의 화면이 "테스트"면 시험할 계정을 테스트 사용자에 넣는다.

## 정식 서버 전, 태블릿에서 나도 AI 시험하기 (2026-12-01)
- `npm run local-ai`: 이 PC에서 나도 AI 시험 서버를 켜고 `adb reverse tcp:8787`로 태블릿의 `localhost:8787`(편집기 기본 주소)을 PC로 잇는다. USB를 다시 꽂으면 다시 실행.
- 비밀값은 `server/.env`(저장소 밖). `ANTHROPIC_API_KEY`가 있으면 진짜 Claude. 장부는 `NADO_STORE_FILE`(%LOCALAPPDATA%/nado-server/store.json)에 남아 껐다 켜도 로그인이 유지된다. 시험판이라 이메일 코드가 화면에 바로 채워진다.

## Claude 연결 (태블릿)
- 태블릿에는 Claude Code가 없어서, 데스크톱판의 "이 컴퓨터의 Claude Code" 대신 **사용자가 태블릿에서 직접 넣는 Anthropic API 키**로 부른다. 설정 → [내 Claude 연결] → 키 넣기 → Anthropic에 맞는지 확인 → 이 기기 안(localStorage)에만 저장. 키는 앱·저장소에 없다.
- 요청은 나도 AI 서버와 같게: 모델 Sonnet 5.5, 최대 4000, 작업별 고정 안내문(server/core.js `SYSTEM`)을 캐시.
- 편집기에는 데스크톱판과 같은 창구 이름(`nadoDesktop.sample·claudeStatus·connectClaude·cancelSample·showFolder`)으로 붙어서 편집기 수정이 없다. `nadoDesktop.tablet = true`.
- 회사 서버 "나도 AI"(유료)가 올라가면 편집기의 나도 AI 로그인도 그대로 쓸 수 있다. 단 서버 `NADO_ORIGINS`에 앱 주소 **`https://localhost`** 를 넣어야 한다.

## 태블릿 점검 (2026-11-30, 갤럭시 탭 S9 Ultra SM-X910, 가로·세로)
확인함: 설치·실행, 가로/세로 표, 스타일 정하기 창(철칙 4), 작품 폴더 고르기 창, 실제 저장·읽기·백업·막기, 그리기(Klecks) 열림, Claude 연결 창, api.anthropic.com까지 요청이 닿음(가짜 키 → 401).

고칠 곳 (편집기 쪽은 총괄에 요청 — 편집기는 지금 UI 세션이 고치는 중):
1. **[편집기] 설정의 앱 줄 이름이 "데스크톱판"** → `nadoDesktop.tablet`이면 "태블릿판"(`desk.h`), [작품 폴더 보기] 말풍선도 태블릿 문구로.
2. **[편집기] 손가락 크기**: 컷 도구(↑ ↓ + ×)·씬 줄 도구가 약 30px → 태블릿(터치)에서는 44px 이상. `(pointer: coarse)`일 때만 키우면 데스크톱은 그대로.
3. **[편집기] 말풍선(철칙 1) 터치**: 넓은 화면은 휴대폰 모드가 아니라서 길게 누르기 말풍선이 되는지 손으로 확인 필요. 안 되면 `pointer: coarse`에서도 휴대폰과 같은 길게 누르기.
4. **[편집기] "붙여넣기(Ctrl+V)" 안내**가 터치 기기에선 "길게 눌러 붙여넣기".
5. **[편집기] 앱이 뒤로 가거나 꺼질 때 저장**: 지금은 저장 안 한 내용이 앱 종료 시 사라질 수 있다. 편집기가 임시 저장(localStorage 초안)을 하거나 `setSaver`를 앱 내릴 때 부르기.
6. **[편집기] 보내기 버튼**: `nadoTablet.share({name, data})`로 .ndc를 카카오톡·메일·드라이브로.
7. [태블릿] PC에서 복사해 넣은 작품 폴더: 안드로이드 11+에서는 앱이 만들지 않은 파일을 못 읽을 수 있다 → 다음 판에서 안드로이드 폴더 고르기(SAF) 플러그인.
8. [태블릿] 큰 그림·영상: 파일 내용을 base64로 오가서 수십 MB 영상은 느리다 → 영상은 다음 판에서 스트림 방식.
9. [태블릿] `.ndc` 파일을 내 파일 앱에서 눌러 열기(intent-filter), S펜 필압은 Klecks가 받는지 손으로 확인.
10. 아직 안 함(사용자에게 물을 것): 서명 키·플레이 스토어 등록·디자인 아이콘·설치형 웹앱을 어느 주소에 올릴지.
