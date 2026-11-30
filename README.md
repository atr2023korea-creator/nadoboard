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

## 파일
| 파일 | 내용 |
|---|---|
| [NDC-SPEC.md](NDC-SPEC.md) | 나도콘티 형식 규격 v0.2 |
| [nadoboard.html](nadoboard.html) | 나도보드 편집기 (파일 하나, 크롬에서 열기) |
| [viewer.html](viewer.html) | 나도 웹툰 뷰어: 공개 전 작가 미리보기. 편집기에서 만든 작품을 세로 스크롤로 보며 말풍선·컷 연출을 마무리하고 .ndc에 저장 |
| [GENRE-GUIDE.md](GENRE-GUIDE.md) | 시놉시스로 얼개를 만들 때 쓰는 장르·구조 지식과 출처 |
| [skills/](skills/) | Claude 스킬: 사용자 자신의 Claude가 나도콘티를 읽고 쓰게 함 |
| [connector/](connector/) | 커넥터(MCP): Claude 데스크톱 앱·Claude Code가 내 컴퓨터의 작품 폴더를 직접 읽고 씀 |
| [samples/나도웹툰/](samples/나도웹툰/) | 예시 작품 |
| [VISION.md](VISION.md) | 비전과 로드맵 |

## 써 보기
1. `nadoboard.html`을 크롬(또는 엣지)으로 엽니다.
2. [열기]에서 `samples/나도웹툰` 폴더를 고릅니다.
3. 버튼에 마우스를 올리면 사용법이 보입니다.

**Claude 안에서 쓰기 (아티팩트판)**: `node tools/build-artifact.js`로 만든 `dist/artifact/nadoboard.html`을 Claude 아티팩트로 공개하면, 편집기 안의 [Claude로 바로 만들기] 버튼들이 **보는 사람 자신의 Claude**로 얼개와 그림 프롬프트를 만듭니다. 이때 작품은 zip 하나로 저장하고 엽니다.

## 라이선스
- 나도콘티 형식 규격과 문서: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ko). 자유롭게 쓰고 고칠 수 있으며, 만든 사람(Jihyun Kim)을 밝혀야 합니다.
- 편집기와 도구 코드: [MIT](LICENSE)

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
2. **Predictable for people**: table cells map 1:1 to headings in the file. "View file text" always shows exactly what will be saved.
3. **Minimal tokens**: never write the same information twice; empty sections are omitted.
4. **Usage tooltips on every button**, **Korean first, with an English version**.

### Files
| File | Contents |
|---|---|
| [NDC-SPEC.md](NDC-SPEC.md) | NadoConti format specification v0.2 (Korean, with English section names) |
| [nadoboard.html](nadoboard.html) | NadoBoard editor (single file, open in Chrome) |
| [viewer.html](viewer.html) | Nado Webtoon viewer: the author's preview before publishing. Read your work as a vertical-scroll webtoon, finish balloons and panel layout, and save back to .ndc |
| [GENRE-GUIDE.md](GENRE-GUIDE.md) | Genre and story-structure knowledge with sources |
| [skills/](skills/) | Claude skill that lets the user's own Claude read and write NadoConti |
| [samples/나도웹툰/](samples/나도웹툰/) | Sample work |

### Try it
Open `nadoboard.html` in Chrome (or Edge), choose [Open], and pick the `samples/나도웹툰` folder. Switch the language to English in Settings.

### License
- NadoConti format specification and documents: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Free to use and adapt with attribution to Jihyun Kim.
- Editor and tool code: [MIT](LICENSE)
