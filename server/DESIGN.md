# 나도 AI 서버 설계 (초안 v0.1, 2026-11-30)

유료 구독자를 위해 **회사의 AI사 API 키로** 글·그림·영상을 만들어 주는 서버.
무료 사용자는 지금처럼 자기 Claude(아티팩트 `sample`, 스킬, 커넥터)를 쓰고, 이 서버를 거치지 않는다.

> 요금·크레딧 숫자의 원본은 '나도 사업 기획' 세션의 `biz/크레딧-표.md`다(2026-11-30 초안, 사용자 확정 전). `pricing.js`는 그 표를 옮긴 것이고, 표가 바뀌면 `pricing.js`만 고친다.

## 1. 한눈에 보기

```
편집기(nadoboard.html) ─┐                     ┌─ Claude API (글: 대본·콘티·그림 프롬프트)
나도웹툰(webtoon/)   ───┼─ HTTPS ─▶ 나도 AI 서버 ─┼─ 그림 AI API (사용자가 고른 것)
                        │   (로그인 토큰)        └─ 영상 AI API (WaveSpeedAI MAGI-2)
                        │
                        └─◀ 결과(글 / 그림 주소)    저장: 계정·구독·크레딧 장부(DB), 결과물(파일 저장소)
```

서버가 하는 일은 다섯 가지뿐이다.

| 부분 | 하는 일 |
|---|---|
| 로그인·계정 | 이메일 확인 코드로 로그인 → 세션 토큰 발급. 비밀번호를 저장하지 않는다. |
| 구독 상태 | 요금제(`free`/`basic`/`creator`/`studio`), 이번 기간 끝나는 날, 이번 기간 지급 크레딧. 결제사가 알려 주는 대로 바꾼다(웹훅). |
| 사용량·크레딧 | 요청 전에 **예상 크레딧을 잡아 두고(예약)**, 끝나면 **실제 사용량으로 확정**, 실패하면 **돌려준다**. 모든 변동은 장부에 한 줄씩. |
| AI 호출 중계 | 편집기가 보낸 요청을 AI사 형식으로 바꿔 부르고 결과를 돌려준다. **API 키는 서버 안에만** 있다. |
| 결과물 저장 | 만든 그림·영상을 저장소에 두고 주소(`/v1/assets/<id>`)를 준다. 글은 응답으로 바로 돌려주고 저장하지 않는다(편집기의 .ndc가 원본). |

## 2. 기술 선택 (비용 적고 혼자 운영하기 쉬운 쪽)

| 항목 | 선택 | 이유 |
|---|---|---|
| 실행 곳 | **Cloudflare Workers** | 서버 관리(OS·보안 패치·꺼짐) 없음, 무료 구간이 넓고 쓴 만큼만 냄. |
| 계정·장부 DB | **Cloudflare D1** (SQLite) | 같은 곳에 있어 설정이 하나, 장부처럼 작은 표에 충분, 무료 구간 있음. |
| 결과물 저장 | **Cloudflare R2** | 내려받기(전송) 요금이 없어 그림·영상 서비스에 유리. |
| 언어 | **JavaScript(의존성 최소)** | 편집기·커넥터와 같은 언어, 혼자 읽고 고치기 쉬움. 핵심 코드는 웹 표준 `Request → Response`로 써서 Workers와 Node 양쪽에서 그대로 돈다. |
| 로그인 | **이메일 확인 코드**(+나중에 구글 로그인) | 비밀번호 저장·유출 걱정이 없고, 사용자 대부분이 구글 메일을 씀. |
| 메일 보내기 | 거래용 메일 서비스(예: Resend) | 무료 구간으로 시작 가능. ← 가입은 사용자에게 묻는다. 발신 이름은 "나도컷"(또는 회사명 Atrnova), 발신 주소는 서비스용 주소(예: no-reply@nadocut.com). 개인 이름·개인 메일은 어디에도 쓰지 않는다(철칙 5). |
| 결제 | **포트원 V2 + 토스페이먼츠** 추천 (→ `PAYMENT.md`) | 한국 카드·간편결제·자동결제, 해외는 나중에 같은 연결에 채널 추가. 지금은 시험 모드만. ← 가입·계약은 대표님 결정 |
| 글 AI | Claude API, 공식 SDK `@anthropic-ai/sdk` | 편집기의 Claude 연동과 같은 결과. 기본 **Sonnet**(`claude-sonnet-5-5`), 가벼운 일은 Haiku, Opus는 studio만(biz 결정: Opus 기본은 원가 약 1.7배). 거절 시 서버쪽 대체(`fallbacks: "default"`, Haiku 제외). |
| 그림·영상 AI | 공급자 어댑터(`providers/`) 하나씩 추가. 그림 공급사(biz e3d57f6): preview·standard = Seedream 5 Lite, high = Nano Banana 2 | 사용자가 고를 AI가 바뀌어도 요청 형식은 그대로. |

로컬 시험판은 같은 핵심 코드(`core.js`)를 Node의 `http`로 감싸고, DB 대신 메모리 장부(파일 저장 선택), AI 대신 **모의 공급자**(`providers/mock.js`)를 쓴다.

## 3. 보안

- **API 키는 서버에만.** 로컬은 `server/.env`(저장소에 올리지 않음, 루트 `.gitignore`에 `.env` 있음), 실제 서버는 Workers의 비밀 값(`wrangler secret put`). 저장소에는 `server/.env.example`(값 없는 이름표)만 둔다.
- 편집기·웹툰 쪽 코드에는 어떤 AI 키도 넣지 않는다. 브라우저는 **나도 세션 토큰**만 가진다.
- 세션 토큰은 무작위 32바이트, DB에는 **해시(SHA-256)만** 저장. 기한 30일, 로그아웃 시 폐기.
- 확인 코드: 6자리, 10분, 5번 틀리면 폐기. 같은 이메일에 1분에 1번만 보냄.
- 요청 크기 제한(글 입력 200KB, 그림 참고 이미지 4장), 사용자별 동시 요청 2개, 분당 요청 한도.
- CORS: 실제 서버는 `https://nadotool.com`(NADO_ORIGINS 목록)만 허용. 시험판(NADO_DEV=1)은 파일로 연 편집기(출처 `null`)와 아무 포트의 localhost도 허용. (Claude 아티팩트 안에서는 외부 요청이 막혀 있으므로 아티팩트판은 계속 사용자 자신의 Claude를 쓴다.)
- 크레딧 차감은 **요청 ID로 한 번만**(같은 `requestId`를 다시 보내도 두 번 빠지지 않음). 처리 중에 다시 오면 `wait`(429) → 끝난 뒤 같은 ID면 처음 결과. 서버가 멈춰 15분 넘게 처리 중이면 `ai_failed`로 끝냄(시험 `tests/server-retry.test.js`).
- 장부는 지우지 않고 더하기만 한다(되돌릴 때도 `refund` 줄을 추가).
- 프롬프트·결과 글은 기본으로 저장하지 않는다(사용량 숫자만). 개인정보 처리방침에 적는다.

### 그림·영상 정책 검사 (adult/AI-정책.md 2장, 19+ 세션 요청 2026-11-30)
공급사(Claude·Seedream·나노 바나나·MAGI-2)는 모두 노골적 성적 표현·미성년 성적 묘사·실존 인물 성적 합성을 금지한다. 우회되면 **회사 API 계정 전체가 정지**될 수 있다.
- 요청에 `rating`(`all`·`12`·`15`·`19`, 기본 `all`). 등급과 상관없이 생성 상한은 **늘 15세 수준**, 등급은 기록·검수용.
- ① 사전 검사(`policy.js`, 지금 됨): 예약(hold) 전에 노골적 표현 / 미성년(학년·19세 미만 나이) + 성적 단어 / 실존 인물(운영자 이름 목록) + 성적 단어 → **크레딧 차감 없이** `rejected_policy`(422). 그림·영상·익힘 시트 설명·학습 캡션 모두.
- ② 참조 그림 검사(다음 단계): `refs`·`image`가 실사 인물 사진(얼굴 검출 + 사진/그림 분류)이고 `rating: '19'`이면 거절.
- ③ 결과 검사: 공급사 안전 필터(예: Google `IMAGE_SAFETY`)는 공급자가 `refused`로 올리면 결과 없이 **환불**하고 거절 기록에 남긴다. 멈춤 횟수에는 세지 않는다(2026-12-01 대표 결정 "필터 거절은 빼"). 우리 분류기(노출·미성년 외모)는 다음 단계.
- ④ 반복 위반(지금 됨): 계정마다 24시간 안 **나도 정책 위반**(`rejected_policy`) 3번이면 그림·영상·익힘이 멈춘다(`suspended` 403, 글은 그대로) + 운영자 알림. 미성년 관련은 1번에도 알림. 시험판 알림은 서버 기록, 실제는 운영자 메일·메신저.
- ⑤ 기록(지금 됨): 거절마다 요청 ID·계정·작업·등급·사유만 남긴다. 프롬프트 원문은 남기지 않는다(보관 기간 ⚖ 자문 뒤 정함).
- ⑥ 결과 메타데이터(지금 됨): 결과물에 모델·날짜·요청 ID·등급을 두고 내려받을 때 `x-nado-*` 머리로 준다. 파일 안에 넣기(C2PA·PNG 정보 칸)는 다음 단계.

## 4. 크레딧 흐름

```
요청 도착 → 로그인 확인 → 구독 확인(유료 기간이 끝났으면 402) → 모델 허용 확인(403) → 예상 크레딧 계산
 → 잔액 부족이면 402 → 예약(hold) → AI 호출
 → 성공: 실제 사용량으로 확정(settle, 남는 예약은 돌려줌) → 결과 + 남은 크레딧
 → 실패: 예약 전부 돌려줌(refund) → 오류
```

- 크레딧 1개 = 원가 약 $0.01. 글 단가는 원가보다 높게 두고 남는 돈으로 서버비·인건비를 낸다(사용자 결정, biz). 요청마다 소수까지 더한 뒤 올림(최소 1). Haiku는 요청이 10만 토큰을 넘으면 비싼 구간 단가.
- 글: 모델별 1천 토큰당 입력·캐시 읽기·출력 단가(`TEXT_MODELS`). 예약은 캐시 없이 최대 출력 기준, 확정은 실제 사용량.
- 그림: 등급별 장당 정액(preview 5 / standard 7 / high 14). 영상: 초당 fast 12, creator 이상, MAGI-2(Sand AI)를 **WaveSpeedAI**로 (사용자 결정, biz 656a62c 실측: 1080p 소리 포함 초당 $0.08, 5초에 약 167초. fal에는 MAGI-2가 없고 Sand AI 직접 API는 가입 막힘). **고급 영상(high, Veo 3.1)은 보류**: MAGI-2와 비슷한데 비싸서, 다음에 고급 영상 요금제를 다시 짠다(사용자 결정 2026-11-30). 요청이 오면 `not_ready`(501).
- 무료: 가입할 때 체험 크레딧 50을 한 번 준다. 유료: 매달 지급(basic 250 / creator 800 / studio 2700).
- 이월·추가 구매: creator 1달, studio 2달 이월. 추가 크레딧 pack100·pack500(1년). 차감 순서는 **이월분 → 이번 달 지급분 → 추가 구매분**. 시험판은 잔액 합계만 보고, 묶음별 기한·차감 순서는 D1판(3단계)에서 장부에 묶음 칸을 두어 구현한다.
- 장부 종류: `trial`(가입 체험), `grant`(구독 지급), `pack`(추가 구매), `hold`, `settle`, `refund`, `adjust`(운영자 조정), `expire`(기한 지남).

## 5. 요청 형식 (편집기·나도웹툰 ↔ 서버) 초안

모든 요청: `Authorization: Bearer <세션 토큰>`, JSON. 오류는 `{ "error": "<코드>", "message": "<한국어 설명>" }`.

| 요청 | 보냄 | 받음 |
|---|---|---|
| `POST /v1/auth/start` | `{ email }` | `{ ok }` (시험판은 `devCode`도) |
| `POST /v1/auth/verify` | `{ email, code }` | `{ token, user }` |
| `POST /v1/auth/logout` | — | `{ ok }` |
| `GET /v1/me` | — | `{ email, plan, periodEnd, credits, sessionEnds }` — sessionEnds: 이 기기 로그인이 끝나는 때(ms, 쓰면 30일씩 늘고 처음 로그인부터 90일 상한) |
| `GET /v1/usage?limit=50` | — | `{ items: [{ at, kind, amount, task }] }` |
| `POST /v1/ai/text` | `{ requestId, task, input, model?(sonnet|haiku|opus), images?, maxTokens? }` | `{ text, truncated, model, cost, credits }` |
| `POST /v1/ai/image` | `{ requestId, provider?, tier?(preview|standard|high), prompt, refs?(내 결과물 assetId 최대 4), size?('800x2844' 같은 컷 그림 크기, 비율 1:4.25까지) }` | `{ assetId, url, cost, credits, size?, resized? }` — size: Seedream은 같은 비율로 크게(960x4080 등), Nano Banana 2는 더 긴 정해진 비율+2K(21 크레딧) → Cloudflare Images로 줄이기·가운데 자르기 |
| `POST /v1/ai/video` | `{ requestId, provider?(magi-2), tier?(fast), prompt, seconds(4~10), image(첫 장면) 또는 refs(인물 기준 그림 최대 10) — 각 그림은 내 assetId 또는 `{type, data(base64)}`, audio?(기본 true) }` | **202** `{ jobId, status:'running', url:'/v1/jobs/<id>', hold }` (공급사 연결 전·보류 등급은 `not_ready`) |
| `GET /v1/jobs/<id>` | — | `{ jobId, status(running|done|failed), credits, assetId?, url?, loraId?, cost?, error?, message? }` 내 작업만 |
| `POST /v1/ikhim/sheet` | `{ requestId, ref(기준 그림), desc? }` | `{ images:[{assetId, url, caption}]×12, cost(60), credits }` 하나라도 실패하면 전액 환불 |
| `POST /v1/ikhim/train` | `{ requestId, images(10~20: assetId · {id,caption} · {type,data,caption}), kind?(character|style), name?, ownWork:true }` | **202** 작업 → 끝나면 `loraId` (450, 실패하면 전액 환불) |
| `GET /v1/loras` · `DELETE /v1/loras/<id>` | — | 내 LoRA 목록(id·kind·name) / LoRA와 학습 그림 함께 지움. 남의 것 403 |
| `POST /v1/ai/image` + `lora:[{id, scale?(0~2)}]` | 최대 2개 | 익힌 컷 5 크레딧, Klein LoRA 모델. 남의 LoRA 403 |
| `GET /v1/assets/<id>` | — | 그림 파일 (본인 것만) |
| `GET /v1/pricing` | — | 크레딧 표 (편집기가 예상 비용을 보여 줄 때) |

- `task`: `outline`(얼개), `cut-prompt`(컷 그림 프롬프트), `review`(검토), `free`(그 밖). 서버가 작업별 고정 안내문을 **맨 앞에 같은 순서로** 붙여 Claude 프롬프트 캐시를 쓴다 (철칙 3: 토큰 최소). 편집기는 지금처럼 필요한 맥락만 `input`에 담는다.
- 그림 `provider`를 비우면 등급의 기본 공급사(`/v1/pricing`의 `imageProviders`). 연결 전이면 `not_ready`. `refs`는 인물 기준 그림 → 공급사 edit 방식(fal `/edit`, `image_urls`)으로 인물 일관성.
- `images`: `[{ type: "image/png", data: "<base64>", what: "러프 콘티…" }]` — 편집기 `cutImages()`가 만드는 목록 그대로.
- 오류 코드: `no_auth`(401), `bad_code`(401), `no_plan`(402), `no_model`(403), `no_credits`(402), `too_big`(413), `rate_limited`(429), `ai_failed`(502), `refused`(422), `not_ready`(501, 준비 중·보류).
- 나도 익힘(사용자 확정 2026-11-30, ikhim/PLAN.md 3·7장): 요금제 지급분과 별개로 쓸 때마다 차감. 시트 = Seedream 5 Lite edit 12장, 익히기 = fal `blackforestlabs/flux-3/klein/base/trainer`(zip: 그림 + 같은 이름 .txt 캡션, steps 1000, 약 $4.30·6분), 익힌 컷 = `.../klein/text-to-image/lora`. 학습 전에 `ownWork: true`(내가 그렸거나 쓸 권리) 확인. 트리거 단어(`nado_xxxxxx`)는 서버가 정해 프롬프트 앞에 붙인다. LoRA는 회사 저장소(R2)에 계정과 묶어 두고, 공급사에는 짧게만 열리는 서명 주소를 넘긴다(시험판은 파일 자체를 공급자 함수에 넘김). 첫 익히기 할인은 폭 미정(`IKHIM.firstTrainDiscount` = 0). fal 연결은 그림 공급사 연결 때 함께.
- 영상은 오래 걸려(약 3분) 작업 방식: 시작하면 바로 예약하고 202, 편집기는 `/v1/jobs/<id>`를 5~10초마다 보다가 done이면 결과를 받고 끝남 알림. 실패하면 예약을 돌려줌. 공급사는 4~30초를 받지만 크레딧 보호로 우선 10초까지. 실제 서버(3단계)는 Cloudflare Queues(또는 `waitUntil`)로 기다리고 작업은 D1에 둔다.
- 글 흐름(스트리밍)은 2단계: 같은 주소에 `stream: true` → `text/event-stream`으로 조각을 보냄.

### 편집기 연결 (심화 세션에 요청할 것)
편집기에는 이미 `runClaude(input, { onText, images })`가 있고, 아티팩트의 `sampleFn(input, opts)`를 부른다.
서버판은 **같은 모양의 함수**를 하나 더 두면 나머지 코드는 그대로 쓸 수 있다.

```js
// 설정에서 [나도 AI(유료)]로 로그인하면 sampleFn 대신 이것을 쓴다
async function nadoServerSample(input, { images, signal, task = 'free' } = {}) {
  const r = await fetch(NADO_API + '/v1/ai/text', { method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + nadoToken },
    body: JSON.stringify({ requestId: crypto.randomUUID(), task, input,
      images: images?.map(x => ({ type: x.b.type, data: /* base64 */ '', what: x.what })) }) });
  const j = await r.json();
  if (!r.ok) throw { code: j.error, message: j.message };   // aiErrMsg()가 코드로 한국어 안내
  return { text: j.text, truncated: j.truncated };
}
```
필요한 화면: 설정의 "나도 AI 로그인"(이메일→코드), 남은 크레딧 표시, 요청 전 예상 크레딧 말풍선. 모든 버튼에 말풍선·ko/en 번역.

### 나도웹툰 연결
나도웹툰은 지금 로그인 없는 읽기 전용이다. 같은 로그인(`/v1/auth/*`)과 `/v1/me`를 그대로 쓰면 3단계(계정·댓글)·4단계(유료 보기)의 계정이 하나로 이어진다. 포인트·결제는 biz 결정 뒤에 `/v1/points/*`로 추가.

### 독자 포인트 (설계만, 서버 아직 없음 — 19+ 세션 요청 2026-11-30, biz 독자결제·정산.md "정한 것", adult/운영안.md 6장)
- 충전 기록과 잔액 묶음마다 `source`(`kr_pg` · `paypal` · `eximbay` · `bonus`)를 둔다. 장부는 작가 크레딧처럼 더하기만, 묶음 단위(충전 1건 = 묶음 1개, 남은 양을 기록).
- 차감 순서: 보너스 먼저 → 충전분(오래된 것부터). 회차 `rating`이 `'19'`이면 `source: 'paypal'` 묶음은 **건너뛴다**(PayPal 정책).
- 쓸 수 있는 포인트가 모자라면 `insufficient_eligible_points`(402)로 `{ eligible, paypal }`을 함께 돌려줘 화면이 "PayPal 포인트는 19세 작품에 쓸 수 없음"을 보여 주게 한다. 그냥 모자라면 `no_points`.
- 차감 기록에 어느 묶음(출처)에서 얼마를 썼는지 남긴다(`[{ lot, source, amount }]`) → 정산·결제사 감사용.

## 6. 단계

1. **(지금) 로컬 시험판** — 모의 AI로 "로그인 → 크레딧 확인 → AI 요청 → 차감 → 결과". `npm test`에 포함.
2. 실제 Claude 연결(로컬, 개발자 키) + 스트리밍 + 편집기 연결(심화 세션).
3. Cloudflare에 올리기(D1·R2), 메일 발송 연결. ← 가입·배포·도메인(`api.nadotool.com`)은 사용자에게 묻는다
4. 결제 연결 — 설계·시험 모드 코드 됨(`PAYMENT.md`, `payment.js`, `payments/`). 실제 대행사 가입·키·채널 전환은 대표님 결정
5. 그림 AI 공급자 추가(fal 또는 같은 키로 WaveSpeedAI의 Seedream 5·나노 바나나 2). 영상 MAGI-2는 공급자 준비됨(`providers/wavespeed.js`), 서비스용 키·충전·비밀값 보관은 사용자 결정.

## 7. 파일

```
server/
├─ DESIGN.md      이 문서
├─ core.js        핵심: 요청 처리(웹 표준 Request→Response), 로그인·구독·크레딧·중계
├─ store.js       메모리 장부(시험판), 파일로 저장 선택. 나중에 D1판을 같은 모양으로
├─ pricing.js     크레딧 표 (원본 biz/크레딧-표.md)
├─ policy.js      그림·영상 정책 사전 검사 (등급과 상관없이 15세 수준 상한)
├─ payment.js     결제: 구독·갱신·해지·환불·업그레이드 (PAYMENT.md)
├─ payments/      결제 대행사 어댑터: mock.js(시험) · portone.js(실제) · webhook.js(서명)
├─ providers/
│  ├─ mock.js     모의 AI (키 없이 시험)
│  ├─ claude.js   실제 Claude (2단계, 키가 있을 때만)
│  └─ wavespeed.js 영상 MAGI-2 (WAVESPEED_API_KEY가 있을 때만)
├─ index.js       로컬 실행: node server/index.js  (http://localhost:8787)
└─ .env.example   필요한 비밀 값 이름 (값은 넣지 않음)
```
- 나도 클라우드(작품 동기화)는 `cloud/`에 있고 `createApp({ cloud })`로 붙는다. 기기 토큰·기기 해제·권한·HTTPS만은 이 서버에 함께 들어갔다 → `cloud/DESIGN.md`.
- 로그인은 구글로만(`google.js`, `POST /v1/auth/google`): 웹·안드로이드는 ID 토큰, 데스크톱은 PKCE 루프백 code를 서버가 교환. 계정 키는 `g:<구글 sub>`, 이메일은 보여 주기용(`shownEmail`). 이메일 코드 로그인은 개발·시험용(`emailLogin`, 기본 dev일 때만). 준비: `cloud/GOOGLE-SETUP.md`.
- 이용권(`passes.js`): 관리자가 `node server/tools/pass.js issue --type lifetime|days`로 코드(NADO-XXXX-XXXX-XXXX, 서버엔 해시만)를 발행하고, 사용자는 `POST /v1/pass/redeem`으로 넣는다. 평생권 = 스튜디오·30일마다 월 2700까지 다시 채움(쌓이지 않음), 기간권 = 작가 요금제·3일·300(끝나면 남은 이용권 크레딧은 사라짐). 넣는 기한 30일, 15분에 5번 틀리면 15분 막음, 관리자 키는 비밀값 `NADO_ADMIN_KEY`(+ `tools/secret.js`로 잠근 예비본). 정책 검사·15세 상한은 그대로.
