# 레퍼런스 수집기

링크(그림·유튜브·페이지)를 붙여넣으면 Claude API가 **장르, 그림체, 분위기, 연출법**으로 나눠 주는 개발자용 도구. 모은 결과(`refs/library.json`)는 나중에 편집기 지식으로 심는다.

## 쓰는 법
1. `npm install` (처음 한 번)
2. **프로그램으로 열기 (추천)**: `tools/ref-collector/수집기 열기.cmd` 를 두 번 누르거나 `npm run refs-app`. 크롬이 아닌 따로 뜨는 창이다.
   - 브라우저로 열고 싶으면 `npm run refs` → http://localhost:4317
3. 처음이면 오른쪽 위 **Claude 연결하기** → **내 Claude로 로그인**(추천) 또는 API 키 (아래)
4. 링크를 한 줄에 하나씩 붙여넣고 **분류하기** → "확인할 것"에서 고친 뒤 **보관함에 넣기**.

## 처음 쓰는 사람: 내 Claude 구독으로 연결 (추천)
API 키 없이, 지금 쓰는 Claude 구독(팀 좌석 포함)으로 분류한다. 이 컴퓨터의 Claude Code(Claude 데스크톱 앱에 들어 있음)에 맡기는 방식이다.
1. 수집기 화면 오른쪽 위 **Claude 연결하기** → **내 Claude로 로그인**.
2. 브라우저에 로그인 승인 화면이 열리면 지금 쓰는 계정으로 승인한다. **팀 요금제라면 승인 화면의 "Switch organization(조직 전환)"으로 팀을 고른다** (개인 무료 조직으로 로그인하면 안 됨).
3. 화면으로 돌아와 **연결 확인** → "지금: 내 Claude 구독으로 연결됨".
- 분류에 쓴 만큼 구독 사용량에서 빠진다. 로그인 정보는 Claude Code 가 자기 설정 폴더에 보관한다 (저장소와 무관).
- Claude Code 위치를 직접 정하려면 환경 변수 `NADO_CLAUDE_PATH`.

## 또는: API 키 넣기
이 도구는 프로젝트 원칙(사용자 자신의 Claude 구독)의 예외로, 사용자가 직접 골라 **Claude API 키**를 쓴다. 쓴 만큼 요금이 나간다(한 링크에 아주 적은 금액).
1. https://console.anthropic.com 에 로그인한다.
2. **Billing**에서 결제 수단을 넣고 크레딧을 충전한다 (처음 한 번).
3. 왼쪽 메뉴 **API Keys** → **Create Key** → 이름(예: 나도보드 수집기)을 넣고 만든다.
4. 나온 `sk-ant-…` 글자를 복사한다. 이 화면을 닫으면 다시 볼 수 없다.
5. 수집기 화면 오른쪽 위 **API 키 넣기** → 칸에 붙여넣고 **저장**.

키가 저장되는 곳과 지키는 것
- 화면에서 넣은 키는 이 컴퓨터의 `~/.nadoboard/api-key`(저장소 밖)에만 저장된다. **API 키는 절대 저장소에 커밋하지 않는다.**
- 대신 환경 변수 `ANTHROPIC_API_KEY`로 줄 수도 있다. 이때 `.env` 파일을 쓰더라도 `.gitignore`에 들어 있어 올라가지 않는다.
- 화면에서 넣은 키는 Anthropic 공식 주소(api.anthropic.com)로만 보낸다.
- 키가 새었다고 생각되면 console.anthropic.com의 API Keys에서 그 키를 지우고(Disable/Delete) 새로 만든다.

## 사이트에서 모으기 (범위 정하기)
그림이 아주 많고 팝업·광고가 위험한 사이트도 안전하게 둘러보기 위한 기능.
- **시작 주소**: 그림 목록(갤러리·작품 목록) 페이지
- **어디까지**: 시작 주소 아래만 / 같은 사이트 전체
- **몇 번 들어갈지**(0~3), **최대 페이지 수**(~200), **최대 그림 수**(~1000), **쉬는 시간**(0.5초 이상)
- **꼭 들어갈 낱말 / 뺄 낱말**: 그림 주소로 거른다 (기본: 광고·아이콘·로고 빼기)
- **찾기** → 페이지마다 그림이 나오면 고르고(페이지마다 앞의 4장까지) → **고른 것 분류하기**: 페이지 하나에 Claude 한 번.

안전하게 만든 방법
- 사이트를 브라우저로 열지 않는다. 수집기가 HTML 글자만 받고, 스크립트(팝업·광고·자동 내려받기)는 실행하지 않는다.
- 그림은 수집기가 받아 **파일 첫 바이트로 진짜 그림인지 확인**한 것만 화면에 보여 준다 (그림인 척하는 파일 차단).
- 프로그램 창은 내 컴퓨터(127.0.0.1) 말고 다른 곳으로 가는 요청·새 창·이동·내려받기를 모두 막는다. 원래 주소는 열지 않고 **주소 복사**만 된다.
- robots.txt 를 지키고, 페이지마다 쉬어서 사이트에 부담을 주지 않는다.
- 그림은 저장하지 않는다. 보관함에는 주소와 분류 글만 남는다.

## 프로그램이 안 열릴 때 (Electron 설치)
새 npm 은 설치 스크립트를 막고, 이 컴퓨터의 Node 26 에서는 Electron 압축 풀기가 조용히 실패한 적이 있다. 그러면 PowerShell 에서:
```powershell
npm install-scripts approve electron; node node_modules/electron/install.js
$z = Get-ChildItem "$env:LOCALAPPDATA\electron\Cache" -Recurse -Filter "electron-v*-win32-x64.zip" | Select-Object -First 1
Expand-Archive $z.FullName node_modules/electron/dist -Force; Set-Content node_modules/electron/path.txt electron.exe -NoNewline
```

## 나누는 것 (한 항목)
| 칸 | 내용 |
|---|---|
| `genres` | 편집기 `GENRES`의 키 (thriller, horror, …). 장르 목록의 원본은 `nadoboard.html` 하나뿐 |
| `style` | `summary` 요약, `line` 선, `color` 색, `shading` 명암·질감, `prompt` 그림 AI용 영어 낱말 |
| `mood` | 분위기 낱말 |
| `directing` | 연출법 `{ name, how }` (구도·샷·앵글·빛·칸 리듬) |
| `tags` | 찾기용 낱말 |
| `images` | (사이트에서 모은 것만) 분류에 쓴 그림 주소들 |

## 지키는 것
- 그림은 내려받아 저장하지 않는다. 분류할 때만 잠깐 읽고 보관함에는 주소만 남긴다 (저작권, 토큰).
- Claude에게는 그림과 제목·설명만 보낸다. 페이지 본문은 보내지 않는다. 시스템 프롬프트(장르 목록)는 고정해 캐시한다.
- 모델 `claude-opus-5-5`, 노력 `low` (대충 보고 나누기). 거절되면 서버 쪽 대체 모델(`fallbacks: "default"`)로 다시 한다.
- 서버는 내 컴퓨터(127.0.0.1)에서만 열리고, 다른 사이트에서 온 요청은 거절한다.
