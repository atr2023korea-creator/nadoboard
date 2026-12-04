# 나도콘티 커넥터 (MCP)

Claude 데스크톱 앱이나 Claude Code가 **내 컴퓨터의 작품 폴더**를 직접 읽고 쓰게 해 주는 작은 프로그램이다. 사용자 자신의 Claude로 돈다.

- `nado-mcp.js`와 같은 저장소의 `ndc-master.js`(마스터·백업 규칙), 추가 설치 없음. [Node.js](https://nodejs.org)만 있으면 된다.
- 안전: 작품 폴더 밖은 읽지도 쓰지도 않는다. 덮어쓰기 전에 이전 내용을 작품 폴더의 `.nado-backup/`에 남긴다.
- 토큰 최소: 작품 하나의 맥락(마스터, 작품설정, 화 목록)은 한 번에 읽고, 장르 지식은 고른 것만 읽는다.
- 규칙 문서(`skills/nadoconti/references/`)와 마스터·백업 규칙(`ndc-master.js`)을 같은 저장소에서 읽으므로, 저장소 폴더 구조 그대로 둔다.

## 도구
| 도구 | 하는 일 |
|---|---|
| `nado_list_works` | 작품 목록 (화 수, 작품설정·프로젝트 유무) |
| `nado_read_work` | 작품 하나의 맥락을 한 번에: 프로젝트(`_마스터.ndc`, 화 순서)·작품설정 전문, 화 목록 |
| `nado_read_file` | .ndc / .md 하나 읽기 |
| `nado_write_file` | .ndc / .md 쓰기 (형식 검사, 덮어쓰기 전 백업·솎아 내기. 예전 구성.md 는 프로젝트(`_마스터.ndc`)로 바꿔 씀) |
| `nado_list_assets` | 그림 목록 |
| `nado_view_image` | 그림 하나 보기 (콘티를 보고 그림 프롬프트를 쓸 때) |
| `nado_cast` | 컷에 나오는 인물과 그 컷의 모습(변신): 그 모습의 외모·시트만 (그림 프롬프트를 쓸 때) |
| `nado_guide` | 규칙을 필요한 만큼: 형식, 트리 방식, 고른 장르 |

## 설치

**작품 폴더**: 작품 폴더들을 담을 폴더 하나를 정한다. 예: `C:\Users\나\Documents\나도작품` (그 안에 `나도웹툰\`, `다른작품\` …)

### Claude 데스크톱 앱
1. 설정 → 개발자 → 구성 편집을 눌러 `claude_desktop_config.json`을 연다.
2. 아래를 넣는다 (경로는 내 컴퓨터에 맞게, 윈도우는 `\\`로).
```json
{
  "mcpServers": {
    "nadoconti": {
      "command": "node",
      "args": ["C:\\project-app\\project-nado\\connector\\nado-mcp.js", "C:\\Users\\나\\Documents\\나도작품"]
    }
  }
}
```
3. Claude 앱을 완전히 껐다 켠다.

### Claude Code
```
claude mcp add nadoconti -- node /경로/connector/nado-mcp.js /경로/나도작품
```
이 저장소 폴더에서는 `.mcp.json`에 이미 들어 있다 (예시 작품 `samples/`를 작품 폴더로 씀). 처음 쓸 때 Claude Code가 사용을 허락할지 묻는다.

## 써 보기
- "나도작품에 어떤 작품이 있어?"
- "나도웹툰 프로젝트 보고 3화 펼쳐 줘" → 트리 방식으로 3화 얼개를 보여 주고, 확인하면 `나도웹툰_3화.ndc`로 저장
- "2화 #1-1 컷 콘티 보고 그림 프롬프트 써 줘"

스킬(`skills/nadoconti`)과 함께 쓰면 더 정확하다.
