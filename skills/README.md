# 나도콘티 스킬

Claude에게 나도콘티(.ndc) 읽고 쓰는 법, 장르·구조 지식, 트리 방식을 가르치는 스킬이다. 설치하면 **사용자 자신의 Claude**가 나도콘티 전문가가 된다.

## 들어 있는 것
```
nadoconti/
├─ SKILL.md                 할 일별 방법 (얼개, 그림 프롬프트, 고치기)
└─ references/
   ├─ format.md             형식 규칙 (필요할 때만 읽음)
   ├─ tree-method.md        트리 방식 (필요할 때만 읽음)
   └─ genres.md             장르·구조 지식 (자동 생성, 고른 장르만 읽음)
```
토큰을 아끼려고(철칙 3) 본문은 짧게 두고, 참고 문서는 필요할 때만 읽게 나눴다.

## 만들기
```
node tools/build-skill.js
```
- `genres.md`를 `nadoboard.html`의 장르 데이터에서 다시 만든다. 장르 지식은 편집기에서만 고친다.
- `dist/nadoconti-skill.zip` (설치용)과 `.claude/skills/nadoconti` (이 프로젝트의 Claude Code용)를 만든다.

## 설치
- **Claude 앱·웹**: 설정의 기능(Capabilities) 메뉴에서 스킬을 올리는 곳에 `dist/nadoconti-skill.zip`을 올린다. 메뉴 이름과 위치는 앱 버전에 따라 다를 수 있고, 팀 요금제는 관리자가 스킬 사용을 켜 두어야 할 수 있다.
- **Claude Code**: 이 프로젝트에서는 이미 `.claude/skills/nadoconti`에 들어 있다. 다른 곳에서도 쓰려면 `nadoconti` 폴더를 `~/.claude/skills/`에 복사한다.

## 써 보기
- "이 시놉시스로 나도콘티 얼개 만들어 줘" → 이야기 푸는 방식(트리 추천 / 한 번에)을 묻고 진행
- "프로젝트(_마스터.ndc) 보고 3화 펼쳐 줘"
- "1화의 #1-2 컷 그림 프롬프트 써 줘"
