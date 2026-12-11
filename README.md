# 나도보드 · 나도콘티 (.ndc)

> **"나도 할 수 있다. 누구나 할 수 있다."**

**나도콘티(.ndc)** 파일 형식과 **나도보드** 편집기는 대한민국의 **Jihyun Kim**이 만들었습니다.
2026년 11월 29일 처음 공개.

[English below](#english)

## 무엇인가
- **나도콘티(.ndc)**: 웹툰 대본·콘티를 위한 공개 텍스트 형식. 사람에게는 표처럼 읽히고, AI에게는 칸이 정확히 나뉜 대본으로 읽힙니다. 토큰을 최소로 쓰도록 설계했습니다.
- **나도보드**: 나도콘티를 화이트보드 표처럼 편집하는 웹 편집기. 글작가는 글을, 그림작가는 콘티 그림을 넣고, AI(Claude)가 그림 프롬프트와 얼개를 돕습니다.

## 원칙
1. **AI 친화**: 파일은 순수 마크다운 텍스트, 그림은 `assets/`의 별도 파일.
2. **사람에게는 예측 가능하게**: 표의 칸과 파일의 제목이 1:1. "파일 내용 보기"로 저장될 텍스트를 언제든 확인.
3. **토큰은 최소로**: 같은 정보를 두 번 쓰지 않고, 빈 칸은 생략.
4. **모든 버튼에 사용법 말풍선**, **한국어 기반 + 영어판**.

## 이 저장소
| 무엇 | 어디 |
|---|---|
| 나도콘티 형식 규격 | [NDC-SPEC.md](NDC-SPEC.md) · [NDX-SPEC.md](NDX-SPEC.md) |
| PC·태블릿 설치 파일 | [Releases](https://github.com/atr2023korea-creator/nadoboard/releases/latest) · 홈페이지 https://nadotool.com |
| 버그 신고 | [Issues](https://github.com/atr2023korea-creator/nadoboard/issues) |

나도보드 프로그램 코드는 이 저장소에 없습니다.

## 라이선스
- 나도콘티 형식 규격과 문서: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ko). 자유롭게 쓰고 고칠 수 있으며, 만든 사람(Jihyun Kim)을 밝혀야 합니다.
- 나도보드 프로그램(편집기·데스크톱·태블릿·서버·커넥터·도구) 코드: 저작권 보유, 무단 복제·수정·배포 금지 ([LICENSE](LICENSE)). 예시 작품도 CC BY 4.0.

---

## English

**The NadoConti (.ndc) file format and the NadoBoard editor were created by Jihyun Kim of the Republic of Korea.**
First published on November 29, 2026.

"Nado" means "me too" in Korean: *I can do it too. Anyone can.*

### What it is
- **NadoConti (.ndc)**: an open text format for webtoon scripts and storyboards. People read it like a table; AI reads it as a script with clearly separated sections. Designed to use as few tokens as possible.
- **NadoBoard**: a web editor that edits NadoConti like a whiteboard table. Writers add text, artists add rough conti sketches, and AI (Claude) helps with image prompts and outlines.

### Principles
1. **AI-friendly**: files are plain Markdown text; images are separate files in `assets/`.

### This repository
- Format specs: [NDC-SPEC.md](NDC-SPEC.md) · [NDX-SPEC.md](NDX-SPEC.md)
- PC and tablet installers: [Releases](https://github.com/atr2023korea-creator/nadoboard/releases/latest) · https://nadotool.com
- Bug reports: [Issues](https://github.com/atr2023korea-creator/nadoboard/issues)

The NadoBoard program code is not in this repository.

### License
- NadoConti format specification and documents: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Free to use and adapt with attribution to Jihyun Kim.
- NadoBoard software (editor, desktop, tablet, server, connector, tools): all rights reserved; copying, modifying or redistributing it without permission is prohibited ([LICENSE](LICENSE)). The sample works are also CC BY 4.0.
