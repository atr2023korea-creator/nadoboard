# 나도 관리자 화면 (admin/)

나도 서버(`server/`)를 관리하는 정적 화면. 서버 쪽은 `server/admin.js`(`/v1/admin/*`). 설계는 공유 노트 `어드민-설계안.md`.

## 파일
- `index.html` · `app.js`: 화면 (외부 스크립트는 구글 로그인 하나만, 한국어 먼저 `I18N.ko` → `I18N.en`)
- `_headers`: Cloudflare Pages 머리값 (검색엔진 제외·CSP·다른 사이트에 끼우기 금지)
- `robots.txt`: 검색엔진 제외

## 로그인
1. 나도 구글 로그인 (관리자 명단의 이메일만)
2. 휴대폰 OTP 앱 6자리 → 관리자 세션 8시간 (창을 닫으면 끝)

## 처음 켜기 (대표님 허락 뒤, 총괄이)
1. 관리자마다 OTP 비밀 만들기: `node server/tools/admin-otp.js make <구글 이메일> owner` → 휴대폰 OTP 앱에 키 넣기
2. 명단 넣기: `npx wrangler secret put NADO_ADMINS` (값 `이메일|역할|비밀;…`, 저장소·파일에 쓰지 않음)
3. 서버 `NADO_ORIGINS`에 관리자 화면 주소 더하기, 구글 OAuth 웹 클라이언트 승인 출처에도 더하기
4. 이 폴더만 Cloudflare Pages(예: admin.nadotool.com)로 올리기. 원하면 앞에 Cloudflare Access를 한 겹 더

## 시험
- 내 컴퓨터: `node server/index.js`(시험 서버) → 화면 설정에서 서버 주소 `http://localhost:8787` → 이메일 확인 코드로 로그인
- `node tests/admin.test.js`, `node tests/admin-ui.test.js`

## 외부 AI 잔액 게이지 · 윗줄 수치 (2026-12-03)
- 게이지: Anthropic(공개 잔액 API 없음 → [충전액 적기]로 적은 값 − 서버가 쓴 원가, 기한 있는 프로모션 몫 따로), fal(잔액 API, 키 권한 billing:usage:read — 없으면 비밀값 `FAL_BILLING_KEY`), WaveSpeed(잔액 API). 원은 마지막 충전 뒤 가장 많았던 잔액 대비. 아래에 각 업체 결제 페이지 링크.
- 윗줄(모든 화면): 지금 접속(최근 5분, 서버 메모리), 작가 수익(이번 달·누적), 내려받기·1위 나라.
- 내려받기 세기: 사이트 링크를 `https://<서버>/v1/dl/<제품>`으로 바꾸면 서버가 나라 코드만 세고 실제 파일로 넘긴다(IP 저장 안 함). 제품: board-html·board-zip·skill (pc·tablet·memo는 파일 주소가 생기면 `NADO_DOWNLOADS`로 켬).
