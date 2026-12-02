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
