# Klecks (끼워 넣기판)

나도보드의 그리기 화면(`draw.html`)이 쓰는 그림판이다. 손대지 않은 원본을 빌드만 한 것이다.

- 원본: https://github.com/bitbof/klecks (MIT, `LICENSE` 참고. "Kleki" 이름과 상표는 쓰지 않는다)
- 빌드한 커밋: `b86ba7d0edb2c48ad21ca58aae4775fccf329632` (2026-11-12)
- 만드는 법: `npm ci` → `npm run icon:build` → `npm run lang:build` → `npm run build:embed` → `dist/`에서 `.map` 파일을 뺀 나머지를 이 폴더로 복사
