# 나도보드 데스크톱판 (1단계 시험판)

웹판 편집기 `nadoboard.html`을 **한 글자도 고치지 않고** Electron으로 감싼 윈도우(맥도 염두) 프로그램이다. 코드 하나로 웹판과 데스크톱판을 함께 간다.

## 실행
```
cd desktop
npm install          # 버전 고정 devDependencies (electron 33.2.1, electron-builder 25.1.8)
npm start            # 개발: 저장소의 ../nadoboard.html 을 바로 쓴다
npm run dist:win     # 윈도우 설치 파일 → desktop/dist/NadoBoard-Setup-<버전>.exe
```
- Node 26에서 electron 설치 스크립트가 압축을 다 못 푸는 일이 있다(`Electron failed to install correctly`). 그때는 같은 버전이 깔린 저장소 맨 위 `node_modules/electron/dist`와 `path.txt`를 복사하거나 `node node_modules/electron/install.js`를 다시 돌린다.
- 시험: 저장소 맨 위에서 `npm test` (`tests/desktop.test.js`, Electron 없이 돈다).
- 띄워 보기 시험: `NADO_SMOKE=1 npx electron . [작품.ndc]` → 편집기 제목·창구·메뉴를 한 줄로 찍고 끝난다.

## 어떻게 붙였나
| 파일 | 하는 일 |
|---|---|
| `main.js` | 창, 메뉴, `nado://app/` 으로 편집기 내보내기(이때 `<head>` 뒤에 `shim.js`를 넣는다), 디스크 창구, 파일 연결, 최근 작품, 한 개만 켜기 |
| `preload.js` | 화면에 주는 좁은 창구 `window.nadoDesktop` (폴더 번호 + 상대 경로만) |
| `shim.js` | 편집기가 크롬에서 쓰는 "폴더에 직접 저장"(`showDirectoryPicker`·폴더/파일 핸들)을 같은 모양으로 다시 만들어 창구로 보낸다 → 편집기 수정 없이 운영체제 대화상자로 열기·저장 |
| `lib/fsguard.js` | 작품 폴더 지킴이: 폴더 밖 금지(바로가기 포함), 덮어쓰기 전 `.nado-backup/`, 쓰기는 `.ndc .md`·그림만 |
| `lib/menu.js` | 메뉴·대화상자 문구 (한국어 먼저, 영어는 번역), 메뉴 말풍선(맥) |
| `lib/recent.js`, `lib/args.js` | 최근 작품 10개, 실행 인자에서 열 `.ndc`/작품 폴더 찾기 |
| `lib/updater.js` | 자동 업데이트 자리 (꺼 둠) |
| `tools/prepare.js` | 설치 파일 만들기 전에 `../nadoboard.html` → `editor/` 복사 |

## 보안
- 화면: `contextIsolation`, `sandbox`, `nodeIntegration: false`. 화면 쪽에서 `require`·`process` 없음(띄워 보기 시험으로 확인).
- 창은 `nado://app/` 밖으로 이동하지 않는다. https 링크는 웹 브라우저로, 새 창·권한 요청(클립보드 쓰기·전체 화면 말고)은 거절.
- 작품 폴더는 운영체제 대화상자·최근 작품·파일 연결로만 정해진다. 화면은 실제 경로를 모른다.
- 편집기가 인터넷을 쓰는 곳(zip 라이브러리 cdnjs, 나도 AI 서버)은 그대로 허용한다. 화면 주소(origin)는 `nado://app` 이라 서버 CORS에 이 주소를 넣어야 할 수 있다.

## 철칙
- 말풍선: 편집기 버튼은 편집기의 `data-tip` 그대로. 메뉴 말풍선은 맥만 지원(윈도우 메뉴는 말풍선 기능이 없음), 문구는 `lib/menu.js`의 `*.tip`.
- 한국어 먼저: 메뉴 언어는 편집기 설정의 화면 언어를 따라간다.
- 저장 안 한 내용이 있으면 닫을 때 운영체제 대화상자로 묻는다.

## 아직 안 한 것 (사용자에게 물을 것)
- 코드 서명 인증서 구입(없으면 윈도우가 "알 수 없는 게시자" 경고), 배포, nadocut.com에 올리기, 자동 업데이트 켜기.
- 앱 아이콘(지금은 Electron 기본).
- 커넥터 연동 설계는 `CONNECTOR-DESIGN.md`.

## 편집기 이음새 (심화 세션 be7800c, `편집기-요청.md`)
편집기에 아래 함수가 있으면 쓰고, 없으면(예전 편집기) 우회 방식으로 돈다.
- 최근 작품·파일 두 번 누르기·`.ndc` 끌어다 놓기 → `window.nadoOpenDir(폴더, 화)` (없으면 열기 버튼 대신 누르기)
- 닫기·새로 고침 때 "저장하고 닫기" → 편집기가 `nadoDesktop.setSaver(저장 함수)`로 알려 준 함수
- 바깥 변경(`lib/watch.js`, 작품 폴더 맨 위 `.ndc .md`, 나도보드가 쓴 건 뺌) → `window.nadoExternalChange(이름들)`
- 설정의 데스크톱판 줄 → `nadoDesktop.version·platform`, [작품 폴더 보기] → `nadoDesktop.showFolder()`
- 시험이 "편집기가 부르는 `nadoDesktop.X`는 모두 preload에 있다"를 검사한다. 다른 브랜치 편집기로 시험: `NADO_EDITOR=<html> node tests/desktop.test.js`, 띄우기도 `NADO_EDITOR=<html> npx electron .`
- 개발판(`npm start`)은 설치판과 기록·"한 개만 켜기"를 따로 쓴다(`userData-dev`).
