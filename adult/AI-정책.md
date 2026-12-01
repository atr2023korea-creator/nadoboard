# 성인 작품과 AI 정책 (초안, 2026-11-30)

> 서버 설계(`server/DESIGN.md`)와 맞춘다. 공급사 약관은 자주 바뀐다 → 출시 전·분기마다 다시 확인.

## 1. 공급사별 허용 범위 — 결론: **모두 노골적 성적 표현 금지**
| 공급사 (우리 용도) | 경로 | 성적 표현 | 미성년 | 실존 인물 | 출처·날짜 |
|---|---|---|---|---|---|
| **Claude** (글·대본·프롬프트) | Anthropic API | 사용 정책상 **노골적 성적 콘텐츠 금지**. 성적 맥락의 미성년 표현은 가상·역할극 포함 절대 금지, 발견 시 신고 | 절대 금지 | 성적 합성 금지 | anthropic.com/legal/aup (2026-11-12판) |
| **Seedream 5 Lite** (그림 표준) | WaveSpeedAI 또는 fal / BytePlus | WaveSpeedAI 사용 정책: **노출·성행위·노골적 성적 자료 금지(실존·가상 인물 모두)**. BytePlus GenAI 사용 정책도 적용 | 미성년·미성년으로 보이는 인물 성적 묘사 금지(AI 생성 포함) | 금지 | wavespeed.ai/static/acceptable-use (2026-09) |
| **나노 바나나 2** (그림 고급) | Google(또는 WaveSpeedAI) | Google 생성형 AI 금지 정책: **성적으로 노골적인 콘텐츠 금지**. 자동 감시, 요청·결과 55일 보관, 위반 반복 시 계정 정지. 이미지 필터가 막으면 `IMAGE_SAFETY` | 금지 | 금지 | policies.google.com/terms/generative-ai/use-policy, ai.google.dev 사용 정책 |
| **MAGI-2** (영상) | WaveSpeedAI | 위 WaveSpeedAI 정책과 같음 (모델 가중치는 Apache 2.0이지만 **우리가 쓰는 건 WaveSpeedAI 서비스**) | 금지 | 금지 | 같음 |

**뜻**
- 나도 AI(유료)로 **19세 수위 장면은 만들 수 없다.** 필터를 우회해 만들게 하면 **회사 API 계정 전체가 정지**될 수 있다 → 일반 작가 서비스까지 멈춘다. 이게 가장 큰 사업 위험.
- 19세 작품에서도 나도 AI는 **15세 수준까지**(옷 입은 장면, 키스, 암시적 연출, 배경, 인물 설정화)만 쓴다. 노골적 장면은 작가가 직접 그린다.
- 나중에 성인용 그림 AI(성인 허용 공급사 또는 자체 호스팅 공개 모델)를 쓸지는 **별도 결정** ❓ — 자체 호스팅 시 미성년·실존 인물 차단 책임이 전부 우리에게 온다. 지금은 **하지 않음** 추천.

## 2. 나도 AI 서버에서 등급별로 막을 것 (서버 세션에 요청)
요청 형식에 **`rating`**(`all`·`12`·`15`·`19`, 작품 등급 — 19세 컷이 하나라도 있으면 작품 전체 19)을 추가. 서버가 등급과 상관없이 **항상 같은 상한(15세 수준)** 을 적용하고, 등급은 기록·검수용.

| 검사 | 언제 | 내용 |
|---|---|---|
| ① 프롬프트 사전 검사 | 그림·영상 요청 전 | 금지어·문맥 분류(노골적 성행위, 미성년+성적 단어 조합, 실존 인물 이름+성적 단어). 걸리면 **크레딧 차감 없이** `rejected_policy` |
| ② 참조 그림 검사 | `refs`·`image` 업로드 시 | 실존 인물 사진(실사 얼굴) + 성인 작품 → 거절. 노출 분류 |
| ③ 결과 검사 | 공급사 결과 받은 뒤 | 공급사 필터(예: `IMAGE_SAFETY`) + 우리 분류기(노출·미성년 외모). 걸리면 결과 폐기·**환불(refund)** |
| ④ 반복 위반 | 계정 단위 | 정책 거절 N회/일 → 그림 기능 일시 정지 + 운영자 알림. 미성년 관련 시도는 1회라도 운영자 검토 |
| ⑤ 기록 | 모든 거절 | 요청 id·계정·사유(프롬프트 원문은 최소 보관 ⚖ 기간) — 공급사·수사 요청 대응 |
- **반영 상태 (2026-11-30, 서버 브랜치 claude/server-889e96 커밋 7c94114, main 전)**: ① `rating` 기록(상한 늘 15세) ② 단어 기반 사전 검사 `server/policy.js` → 차감 없이 `rejected_policy`(422), 그림·영상·익힘 시트·캡션 모두 ③ 공급사 거절 → 환불 + 거절 기록(멈춤 횟수에는 안 셈, 2026-12-01 대표 결정) ④ 24시간 나도 정책 위반 3번 → 그림·영상 일시 정지(글은 그대로) + 운영자 알림, 미성년 관련은 1번에도 알림 ⑤ 거절 기록은 요청 id·계정·작업·등급·사유만(원문 안 남김) ⑥ 결과 메타(모델·요청·등급·날짜). **다음 단계**: 참조 그림 실사 검사, 결과 분류기, 파일 안 메타(C2PA). 독자 포인트 출처 구분(PayPal 19세 제외)은 서버 DESIGN.md에 설계만.
- 단어 검사는 1차 거름망일 뿐이다(돌려 말하기에 약함) → 게시 검수(사람)가 최종.
- 서버의 예약(hold)→확정(settle)/환불(refund) 구조를 그대로 쓴다: ①은 hold 전, ③은 refund.
- 글(Claude)은 공급사 정책 자체로 막힌다. 성인 작품 대본 보조는 **연출·구성·대사 다듬기까지**, 노골적 묘사 작성은 요청하지 않는다. 편집기 안내 문구도 그렇게.

## 3. 무료판(내 AI 연결)과의 차이
| | 무료 (내 AI 연결) | 유료 (나도 AI) |
|---|---|---|
| 만들 때 정책 | 사용자 자신의 AI 약관 | 위 공급사 약관 + 우리 서버 검사 |
| 우리 책임 | 생성엔 관여 안 함 → 알림만("당신 AI의 약관을 따릅니다") | 생성 경로 제공자 → 검사 의무 |
| **게시할 때** | **똑같이 검수** (어디서 만들었든 나도컷에 올리면 같은 기준) | 같음 |
| 사람이 직접 그린 19세 장면 | 게시 검수 통과하면 가능 | 같음 |
- 핵심: **"어디서 만들었나"가 아니라 "무엇을 올렸나"로 검수**한다. 내 AI·다른 도구로 만든 금지 표현도 게시 단계에서 막는다.

## 4. 생성물 표시·검수
- 작품 페이지의 "AI 활용" 표시(글/그림/영상) — biz `권리·약관-초안.md` 3장과 같음. 19세 작품도 동일. ⚖ 인공지능 기본법 표시 범위.
- 나도 AI로 만든 그림은 파일에 생성 정보(모델·날짜·요청 id) 메타데이터를 남긴다 → 신고 시 "우리 AI가 만든 것인지" 바로 확인.
- 19세 작품 검수 때 AI 생성 컷은 **미성년 외모·실존 인물 닮음**을 특히 본다(AI가 동안 얼굴을 자주 만든다). 인물 설정(나이)을 `.ndc` 인물 칸에 적게 하고, 검수자가 설정 나이와 그림을 맞춰 본다.

## 5. 출처 (2026-11-30)
- Anthropic 사용 정책: https://www.anthropic.com/aup , 아동 안전 안내: https://support.claude.com/en/articles/15591275-child-safety-guidance-for-developers
- Google 생성형 AI 금지 정책: https://policies.google.com/terms/generative-ai/use-policy , Gemini API 사용 정책: https://ai.google.dev/gemini-api/docs/usage-policies , 이미지 안전 필터: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/gemini-image-responsible-ai
- WaveSpeedAI 사용 정책: https://wavespeed.ai/static/acceptable-use , NSFW 정책 글: https://wavespeed.ai/blog/commercial-compliance/wavespeedai-nsfw-content-generation-policy/
- BytePlus GenAI 사용 정책: https://docs.byteplus.com/en/docs/legal/acceptable_use_policy_byteplus_genai
- fal 사용 정책(경로로 쓸 경우): https://fal.ai/legal/acceptable-use-policy
