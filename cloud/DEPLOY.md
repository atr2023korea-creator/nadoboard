# 나도 서버(나도 AI + 나도 클라우드) 배포 절차

키(비밀값)의 값과 보관 위치는 이 문서에 쓰지 않는다. 설정 원본은 `server/wrangler.toml`, 설계는 `server/DESIGN.md`·`cloud/DESIGN.md`, 결제는 `server/PAYMENT.md`.

## 배포는 언제
- **대표님 허락이 있을 때만** 배포한다(밖으로 나가는 일). 허락 없이 `wrangler deploy` 하지 않는다.
- 결제 코드(`payment.js`·`points.js`·포트원)는 결제 쪽 결정이 날 때까지 배포하지 않는다. 정기결제 cron(`[triggers]`)도 그때 연다.
- 배포 전 `npm test`가 모두 통과해야 한다.

## 처음 한 번
1. `cd server` → `npx wrangler login` (Cloudflare 계정 로그인은 대표님이 한다)
2. R2 버킷 만들기: `npx wrangler r2 bucket create nado-cloud` (이미 있으면 건너뜀)
3. 비밀값 넣기 — 값은 화면·명령줄·파일에 남기지 않고 도구로만 넣는다
   - 서버가 만드는 키: `node server/tools/secret.js make NADO_CLOUD_KEY`, `... make NADO_ADMIN_KEY`
     (이 컴퓨터에 잠근 예비본을 만들고 Cloudflare 비밀값으로 넣는다. 이미 있으면 멈춘다 — 덮어쓰면 클라우드 작품을 못 읽게 된다)
   - 공급사에서 받은 키: `node server/tools/secret.js ask ANTHROPIC_API_KEY` (붙여 넣기, 글자 안 보임) → `... push ANTHROPIC_API_KEY`
     (`WAVESPEED_API_KEY`·`FAL_KEY`도 같다)
   - 구글 데스크톱 비밀값: `npx wrangler secret put NADO_GOOGLE_DESKTOP_SECRET` (표준 입력으로)
   - 결제(대표님 허락 뒤): `node server/tools/secret.js make NADO_PAY_KEY`(빌링키 잠금), 포트원 콘솔 값은 `ask PORTONE_API_SECRET`·`ask PORTONE_WEBHOOK_SECRET` → `push`. 상점 ID·채널 키는 `[vars]`. `PORTONE_LIVE`는 넣지 않는다(시험 채널)
   - 공개 값(허락 주소·구글 클라이언트 ID)은 `wrangler.toml`의 `[vars]`에 있다
4. 확인: `node server/tools/secret.js check NADO_CLOUD_KEY` (값은 보여 주지 않고 풀리는지만)

## 배포
```
cd server
npx wrangler deploy
```
- 끝나면 나오는 배포 버전 ID를 기록한다(무엇을 올렸는지: 커밋 + 더한 것).
- 되돌리기: `npx wrangler rollback <예전 버전 ID>` 또는 `npx wrangler deployments list`로 고른다.
- 저장 데이터(Durable Object SQLite·R2)는 배포로 지워지지 않는다. `[[migrations]]` 태그를 바꾸거나 지우지 않는다.

## 키 옮기기 (컴퓨터를 바꿀 때)
- 예비본은 **같은 윈도 계정에서만** 풀린다. 새 컴퓨터에서는 예비본이 풀리지 않는다.
- `NADO_CLOUD_KEY`는 잃어버리면 클라우드의 모든 작품을 못 읽는다. 컴퓨터를 바꾸기 **전에** 대표님과 함께, 옛 컴퓨터에서 값을 안전한 곳(비밀번호 관리자 등)으로 옮겨 두고 새 컴퓨터에서 `ask` 방식처럼 붙여 넣어 예비본을 다시 만든다.
- Cloudflare에 이미 들어간 비밀값은 그대로 쓰이므로 서버는 멈추지 않는다. 예비본은 서버를 새로 만들 때(`push`)를 위한 것이다.
- `make`로 새 `NADO_CLOUD_KEY`를 만들어 덮어쓰지 않는다.
