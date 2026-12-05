# 나도 서버 운영 (배포·되돌리기·감시·백업)

키(비밀값)의 **값**은 이 문서·화면·메시지 어디에도 쓰지 않는다. 이름만 쓴다. 처음 설치·키 넣기는 `cloud/DEPLOY.md`, 설계는 `server/DESIGN.md`.

## 0. 한눈에

| 항목 | 값 |
|---|---|
| 서버 | Cloudflare Workers `nado-api` → https://nado-api.atr2023korea.workers.dev |
| 데이터 | Durable Object `NadoServer` 하나(`idFromName('main')`, 내장 SQLite: 계정·장부·작품 목록·세션·나도컷 게시 작품·화·조회수(`pub:` 앞머리)) + R2 `nado-cloud`(암호화 작품 덩어리·AI 결과물·나도컷 게시 그림 `pub/<해시>`) |
| 비밀값 이름 | `NADO_CLOUD_KEY`(필수), `NADO_ADMIN_KEY`, `NADO_GOOGLE_DESKTOP_SECRET`, `ANTHROPIC_API_KEY`, `FAL_KEY`, `WAVESPEED_API_KEY` (2026-12-03 기준 들어가 있음). 없음: `NADO_ADMINS`(관리자 화면 명단), `FAL_BILLING_KEY`, 결제(`PORTONE_*`, `NADO_PAY_KEY`) |
| 예약 실행 | DO 알람 1시간마다 공급사 잔액 확인(`funds.js`). 정기결제 cron은 꺼짐(결제 열 때) |
| 상태 확인 | `GET /v1/health` → `{ ok, version, at }` (로그인 없음, 2026-12-03 11:57 배포부터) |

## 1. 배포 기록표

새로 배포하면 맨 위에 한 줄 더한다. 버전 ID는 `npx wrangler deployments list`의 Version.

| 날짜(KST) | 버전 ID | 코드(커밋) | 무엇 | 누가 허락 |
|---|---|---|---|---|
| 2026-12-05 | `c52f2cad-ef2b-4bca-b822-b2314c53461c` | claude/nado-pc-server `95125d6` | 정책 거름망 오탐 고침(확성기의 '성기', 배우다의 '배우', 게시 글은 문장 근처에서만 결합) — 「미로」 17·18·40·46·50화 거절 원인. 되돌리면 `8d202bd3` | 대표님(총괄5) |
| 2026-12-05 | `7b075649-0de6-4eda-999c-0e524ae54093` | claude/nado-pc-server `13e8754` | 게시 글 연령·정책 기준 재검토(checkPub: 낱말 하나로 막지 않음, 19세는 노골적 묘사만, 거절은 미성년·실존 인물+성적 묘사만). 생성 검사는 그대로. 되돌리면 `c52f2cad` | 대표님(총괄5) |
| 2026-12-05 | `1a4d8af8-8f59-4388-b17b-d8f5e6f76975` | claude/nado-pc-server `bc82f70` | 게시: 미성년·실존 인물+성적 묘사는 거절 대신 경고(needs_ack) → 그래도 올리면 공개 + 운영자 검토 표시(flag, 어드민 검토 대기·admin.flagged). 되돌리면 `7b075649` | 대표님(총괄5) |
| 2026-12-05 16:46 | `8d202bd3-92c3-4326-aeac-158ddfbc9bdb` | claude/nado-pc-server `1796da3` (main 0a28991 합친 위) | 나도컷 바로 공개: 검토 대기 없이 바로 공개, 예전 대기 작품·화는 서버가 뜰 때 공개, 운영자 막기 그대로. 확인: health version 8d202bd3, `/v1/pub/catalog`에 대기였던 소설 「미로」 공개. 되돌리면 `b0807d16` | 대표님(총괄5) |
| 2026-12-03 20:15 | `494ca68b-c704-4417-83b3-7ba09e51ef0e` | main `81c4d2c` | 나도컷 게시 `/v1/pub/*` 실서버 연결(DO SQLite + R2 `pub/`, 웹툰·소설·영상, mine의 medium). 확인: health version 494ca68b, `/v1/pub/catalog` 200 `{v:1,works:[]}`. **빠진 것: `697e677`(머리말에 medium 없는 소설 화 본문이 잘리는 버그 고침) — 다음 배포에 넣어야 함.** 되돌리면 `67eec7da` | 대표님(총괄4) |
| 2026-12-03 20:42 | `eecab270-5ec0-4533-ab70-d3e8bebaf80b` | (기록 없음) | 배포 메시지 없음. | — |
| 2026-12-03 21:38 | `8a2952b5-a194-403d-ae76-e906e7b37c45` | main `a0d6bed` | `697e677`(소설 화 본문 잘림 고침) 포함 확인(a0d6bed의 pub/slim.js에 작품 매체 우선). 확인: health version 8a2952b5. 되돌리면 `eecab270` | 대표님(총괄4) |
| 2026-12-03 18:13 | `67eec7da-5989-438e-849f-0f2b9d8408c4` | (기록 없음) | — | — |
| 2026-12-03 15:13 | `46b5a044-c8b5-4ef7-9386-76d4e2297c5e` | (기록 없음) | — | — |
| 2026-12-03 14:42 | `8a41e82d-2a22-4f27-83e3-ef29d70c9464` | (기록 없음) | — | — |
| 2026-12-03 12:27 | `90db2d24-6e21-430e-a686-9c689c94d344` | main `389bec0` | 관리자 계정 멈추기·풀기, 포트원 정기결제 채널 키 따로(`PORTONE_BILLING_CHANNEL_KEY`). 확인: `/v1/health` version 90db2d24. 되돌리면 `90c13561` | 대표님(총괄4) |
| 2026-12-03 11:57 | `90c13561-2604-41f6-87cc-fa6173b09e17` | main `f7ac594` | 컷 그림 크기(size)·`/v1/me` sessionEnds·같은 requestId 재시도 안전·`/v1/health`·`/v1/convert`·.ndx·영상 동기화. 확인: health·pricing 200, convert 로그인 없이 no_auth, CORS 204, `/v1/dl/*` 302. 되돌리면 `ce2bf96b` | 대표님(총괄4) |
| 2026-12-03 09:54 | `ce2bf96b-5e25-4514-9ee5-e5e5bb94448a` | (기록 없음) | — | — |
| 2026-12-03 09:17 | `c9a47439-0d09-44ee-9321-db05c2aae5e5` | main `164eddc` | 결제 페이지·관리자 화면·나라별 내려받기 (결제는 키가 없어 꺼짐) | 대표님 |
| 2026-12-01 22:30 | `d06e1ce5-0ad7-4a78-b824-1362fbcf41ae` | (기록 없음) | — | — |
| 2026-12-01 20:53 | `69d80e9c-ec46-48a2-acf2-c395c4ea94ba` | (기록 없음) | — | — |
| 2026-12-01 16:44~20:45 | `751b2d94…` ~ `191d4308…` 7개 | (기록 없음) | 첫 배포·연결 시험 | — |

> 12-01의 9번 배포는 메시지가 없어 무엇을 올렸는지 알 수 없다. 앞으로는 아래 2절처럼 `--message`에 커밋을 적는다.

## 2. 배포 (대표님 허락이 있을 때만)

### 배포 전 점검 목록
1. [ ] 대표님 허락을 받았다 (총괄 세션을 거쳐). 결제 코드는 결제 결정 전 배포 금지(`cloud/DEPLOY.md`).
2. [ ] 올릴 코드가 main에 합쳐진 상태이고 `git status`가 깨끗하다. 커밋 해시를 적어 둔다.
3. [ ] `npm test` 모두 통과.
4. [ ] `wrangler.toml`의 `[[migrations]]` 태그(`v1`)를 바꾸거나 지우지 않았다 (데이터가 사라질 수 있음). 새 DO 클래스를 넣을 때만 새 태그를 **더한다**.
5. [ ] 새 바인딩(예: `[images]`)이 있으면 계정에서 켜져 있는지 확인 (dry-run: `npx wrangler deploy --dry-run`). 새 비밀값이 필요한 코드면 먼저 넣었다 (`npx wrangler secret list`로 이름만 확인).
6. [ ] 지금 버전 ID를 적어 둔다 (되돌리기용): `npx wrangler deployments list` 맨 아래.
7. [ ] 진행 중인 영상·익히기 작업이 있으면 끝난 뒤에 (배포하면 DO가 다시 시작해 기다리던 작업이 끊길 수 있음. 관리자 화면 또는 `wrangler tail`로 확인).

### 배포
```
cd server
npx wrangler deploy --message "main <커밋 7자리>: <한 줄 설명>"
```

### 배포 뒤 확인 (5분)
> 실제로 그림·영상·글을 만들어 보는 시험은 돈이 들어 **대표님 허락 뒤에만** 한다. 시험으로 만드는 그림·영상·소설은 모두 대표 캐릭터 **나도리**(24살 신입 드라마 작가, 반팔 세일러복 코스프레, 밝은 갈색 단발, 초록 눈, 오른쪽 귀에 잉크펜, 희망찬 표정)를 중심으로 만든다 (2026-12-03 대표님 지시).
1. `curl https://nado-api.atr2023korea.workers.dev/v1/health` → `version`이 새 버전 ID인지.
2. `curl .../v1/pricing` → 200. `curl .../v1/me` → 401 `no_auth` (로그인 확인이 살아 있음).
3. `npx wrangler tail nado-api --format pretty`를 5분 켜 두고 `outcome`이 `exception`이거나 상태 5xx가 없는지.
4. 나도보드 PC판에서 로그인 상태 보기(설정 → 나도 AI)와 클라우드 맞추기 한 번.
   - 나도컷 게시(`/v1/pub/*`, 2026-12-04 연결): `curl .../v1/pub/catalog` → 200 `{ v:1, works }`. 새로 만들 D1·버킷은 없다(DO SQLite + 같은 R2 버킷). 끝까지 올리기 시험은 게시 세션이 한다.
5. 1절 표에 한 줄 더한다.

## 3. 되돌리기

문제가 보이면 고치기보다 먼저 되돌린다 (데이터는 되돌려지지 않고 코드만 바뀐다).
```
cd server
npx wrangler deployments list            # 예전 버전 ID 고르기 (1절 표)
npx wrangler rollback <예전 버전 ID> --message "되돌림: <이유>"
```
- 확인: `/v1/health`의 `version`이 예전 ID인지 (health가 없던 버전이면 404 — 그 경우 `/v1/pricing` 200으로 확인).
- **조심:** 새 버전에서 데이터 모양(장부 칸·키 이름)을 바꿨다면, 예전 코드가 새 데이터를 못 읽을 수 있다. 그런 배포는 배포 전에 "되돌릴 수 있나"를 적어 둔다.
- DO migrations가 다른 버전으로는 되돌리기가 막힐 수 있다 (Cloudflare 제한). 그때는 고친 코드를 다시 배포한다.
- 되돌린 뒤 1절 표에 "되돌림" 줄을 더하고 총괄에 알린다.

## 4. 감시

### 무엇을 어디서 보나
| 보는 것 | 어디서 | 비고 |
|---|---|---|
| 살아 있나·버전 | `GET /v1/health` | 바깥 감시 서비스(예: UptimeRobot 무료)를 5분마다 걸 수 있다 ← 가입은 대표님 결정 |
| 서버 오류(500) | 관리자 화면 오류 목록 = `GET /v1/admin/errors` (최근 200개, 주소·짧은 이유만, 이메일 가림) | 관리자 세션 또는 관리자 키 |
| 실시간 요청 | `npx wrangler tail nado-api --format json` | 지난 기록은 안 보임. 켜 둔 동안만 |
| 요청 수·오류율·CPU 시간 | Cloudflare 대시보드 → Workers → nado-api → Metrics | 7일 그래프 |
| 공급사 잔액 | 관리자 화면 게이지 = `GET /v1/admin/balances`, DO 알람이 1시간마다 확인 | 바닥 전 알림(`funds.js`) |
| 정책 거절·멈춘 계정 | 관리자 대시보드 `policy` | |

### 알림 기준 (초안)
| 상태 | 기준 | 할 일 |
|---|---|---|
| 서버 꺼짐 | `/v1/health`가 2번 연속(10분) 200이 아님 | 3절 되돌리기 검토 → 총괄에 알림 |
| 서버 오류 늘어남 | 1시간에 500이 5번 이상 (`/v1/admin/errors`) 또는 대시보드 `errors24h` ≥ 20 | 오류 주소별로 묶어 원인 찾기 |
| AI 공급사 실패 | 같은 공급사 `ai_failed` 1시간 3번 이상 | 공급사 상태 페이지 확인, 잔액 확인 |
| 잔액 부족 | 공급사 잔액 < 최근 3일 평균 사용 × 7일 또는 $20 | 충전은 대표님 (결제) |
| 크레딧 기한 | Anthropic 선불 크레딧 기한 2주 전 | 대표님께 알림 (2026-12-03 기준 $119.82가 **2026-12-22**에 사라짐) |
| 느린 요청 | 글 AI 60초·그림 90초 넘음, 그 밖 2초 넘음 | `wrangler tail`의 wallTime 확인 |

## 5. 비용 (2026-12-03 실측, 사용자 1명 시험 단계)

| 항목 | 지금 | 무료 구간 / 단가 | 비고 |
|---|---|---|---|
| Workers 요청·CPU | 아주 적음 | 무료: 하루 10만 요청 / 유료 $5/월에 1천만 요청 | DO가 모든 요청을 받으므로 DO 요청 수도 같다 |
| Durable Object (SQLite) | 1개 | 유료 플랜: 월 100만 요청·저장 5GB 포함 | 장부·목록만, 파일은 R2 |
| R2 `nado-cloud` | 69.7MB, 174개 | 저장 10GB/월 무료, 이후 $0.015/GB·월. 내려받기 전송료 없음 | 1만 명 × 평균 200MB ≈ 2TB ≈ $30/월 |
| Cloudflare Images (컷 그림 크기 맞추기) | 아직 0 (다음 배포부터) | 달마다 고유 변환 5,000건 무료, 그 뒤 1,000건에 $0.50 | 크기를 고른 그림 1장 = 1건 |
| 외부 AI (지난 30일) | fal 약 $2, Anthropic $0, WaveSpeed $0 | 크레딧 30일 사용 474 | 원가 ≈ 크레딧 × $0.01 (DESIGN 4절) |
| 공급사 잔액 | Anthropic $134.82(그중 $119.82 12-22 소멸), fal $986.62(추정), WaveSpeed $2,010.56 | | 관리자 화면 게이지 |

## 6. 백업·복구

### 지켜야 할 것 (데이터를 잃는 길)
1. **`NADO_CLOUD_KEY`를 잃으면 클라우드의 모든 작품을 못 읽는다.** 예비본은 이 컴퓨터의 같은 윈도 계정에서만 풀린다(`server/tools/secret.js`). 컴퓨터를 바꾸기 전에 `cloud/DEPLOY.md`의 "키 옮기기"를 대표님과 함께 한다. `make`로 덮어쓰지 않는다.
2. `wrangler.toml`의 `[[migrations]]`를 지우거나 이름(`NadoServer`)을 바꾸지 않는다 → DO 데이터 전체가 사라질 수 있다.
3. `npx wrangler delete`, `r2 bucket delete`, `r2 object delete`는 대표님 허락 없이 절대 하지 않는다.

### 지금 있는 것
- DO SQLite: Cloudflare가 **30일 시점 복구**(Point-in-time recovery)를 해 준다. 다만 이를 쓰려면 코드에서 `ctx.storage.getBookmarkForTime(시각)` → `onNextSessionRestoreBookmark(북마크)`를 부르는 관리자 주소가 필요하다 → **아직 없음(다음 할 일)**.
- R2: 버전 보관 없음. 지운 파일은 되살릴 수 없다. 작품 덩어리는 사용자 기기에도 원본이 있다(클라우드는 사본).

### 다음 할 일 (제안, 대표님 결정 필요한 것 표시)
- [ ] DO 시점 복구 관리자 주소 (owner 전용, 복구 전 현재 북마크를 기록) — 코드만, 배포는 허락 뒤.
- [ ] 장부·계정 하루 1번 내보내기: DO 알람에서 SQLite 표를 JSON으로 R2 `backup/`에 7일치 보관 (암호화). 저장 비용 거의 없음.
- [ ] R2 두 번째 버킷(다른 지역)으로 주 1회 복사 ← 비용·계정 일이라 대표님 결정.

### 복구 절차 (초안)
1. 무엇이 망가졌는지 범위를 정한다(한 계정 / 전체, 장부 / 작품 파일).
2. 코드 문제면 3절 되돌리기 먼저.
3. 한 계정 장부: 관리자 `adjust` 줄로 바로잡는다(장부는 지우지 않고 더하기만).
4. 전체 DO: 시점 복구(위 관리자 주소가 생긴 뒤) — 그 시각 이후 결제·크레딧 기록이 사라지므로 대표님 허락 필수.
5. 작품 파일: 사용자의 기기 원본에서 다시 올리게 안내(클라우드 창의 맞추기).

## 7. 알려진 한계 (2026-12-03 점검)
- **모든 요청이 DO 하나(`main`)를 지난다.** 지금은 충분히 빠르다(서버 안 처리 0~70ms). 동시 사용자 수백 명·큰 파일 올리기가 몰리면 한 줄로 서서 느려진다 → 사용자 1천 명 무렵 클라우드 덩어리 올리기를 Worker에서 R2로 바로(DO 거치지 않게) 나누는 것을 검토.
- **클라우드 영상 덩어리 한도 300MB(`cloud/server.js` `MAX.video`)가 Cloudflare 한도보다 크다.** 요청 본문은 100MB까지(무료·Pro 플랜), DO 메모리는 128MB라 수십 MB부터 메모리 초과 위험(받은 내용 + 암호화 사본). 나눠 올리기 또는 한도 낮추기가 필요 → nado-cloud2.
- 한국에서 요청 한 번 왕복 약 0.45~0.75초(서버 처리보다 네트워크가 대부분). CORS 미리 묻기 기억(max-age 2시간)을 2026-12-03 추가해 PC·웹에서 요청마다 한 번씩 줄어든다(다음 배포부터).

## 8. 막는 장치 (보안 점검 2026-12-04, `tests/security-1204.test.js`)
- **본문 크기**: Worker 입구(DO에 넘기기 전)에서 주소별 한도(`server/limits.js`: 로그인·결제 64KB, 관리 1MB, 글 AI 16MB, 그림·영상 AI 20MB, 익히기 64MB, 형식 바꾸기 41MB, 나도컷 32MB, 클라우드 100MB, 그 밖 1MB). 넘으면 413 `too_big`. 길이를 안 밝힌 본문은 흘려보내며 세다가 끊는다.
- **요청 수**: `wrangler.toml [[ratelimits]]` — `AUTH_LIMIT`(/v1/auth/*, IP당 1분 20번), `OPEN_LIMIT`(토큰 없는 요청, IP당 1분 600번). 넘으면 429 `rate_limited`. 결제 웹훅은 세지 않음. IP는 Cloudflare가 세기만 함.
- **서버가 다시 켜졌을 때**: AI 예약마다 `hold:<ref>` 표시를 두고, DO가 켜질 때·1시간 알람 때 `recover()`가 앞 서버의 예약(그리고 2시간 넘게 남은 예약)을 돌려주고 진행 중 작업을 실패(`server_restart`)로 끝낸다. 관리자 알림 `task: recover`.
- **나도컷**: 운영자가 막은 화는 다시 올려도 막힌 채 검토 대기, 막힌 작품이 있는 계정의 새 작품은 `review`(어드민 [풀기]로 공개). 계정당 하루 그림 3000개·3GB(`pub/server.js LIMITS.dayFiles·dayBytes`, 넘으면 429 `daily_upload`). `pub.tidy()`는 알람에서 하루 한 번.
- **그 밖**: 그림 공급사(`provider`)는 등급 기본 공급사만, 값은 비싼 쪽 · 글 AI 예약은 글자 × 1.5토큰 + 그림 장당 1600토큰 · 환불은 크레딧을 먼저 거두고 주문을 `refunding`으로 잠근 뒤 대행사 취소(실패하면 되돌림) · 클라우드 용량은 올리는 중인 바이트까지 셈 · 구글 인증서는 모르는 kid로 1분에 한 번만 다시 받음 · 이용권 목록의 쓴 사람 이메일은 직원에게 가림.

## 9. 앱 새 판 알림 (2026-12-04)
- 읽기: `GET /v1/app/latest?app=tablet|pc` → `{ version, code, url, notes, notesEn, force }`(로그인 없이, 1분 캐시). 태블릿은 켤 때 code가 자기 빌드 번호보다 크면 [받기] 카드, force면 [나중에] 없음.
- 바꾸기(대표·관리자 키만, 직원은 보기만): `POST /v1/admin/app-latest {app, version, code, url, notes, notesEn, force}`. url은 https의 nadotool·nadocut·GitHub 주소만, 비우면 내려받기 주소(`NADO_DOWNLOADS`의 tablet·pc). 정하기 전 code 0 = 알림 없음.
- 예: 태블릿 1.0.2(빌드 102)를 GitHub 릴리스에 올린 뒤 `curl -X POST https://<서버>/v1/admin/app-latest -H "authorization: Admin <키>" -H "content-type: application/json" -d '{"app":"tablet","version":"1.0.2","code":102,"url":"https://github.com/…/nado.apk","notes":"버그 고침","notesEn":"Bug fixes"}'`
