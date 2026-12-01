// 나도 AI 정책 검사 (adult/AI-정책.md 2장): 등급, 사전 검사(크레딧 안 빠짐), 공급사 필터 환불, 반복 위반 일시 정지·운영자 알림, 결과 메타데이터
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createPolicy, POLICY } = require('../server/policy');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let n = 0;
const rid = () => 'policy-' + (++n).toString().padStart(4, '0');

(async () => {
  /* 1. 단어 검사 */
  const p = createPolicy({ realPeople: ['홍길동'] });
  const pass = [
    '17살 소녀가 비 오는 골목에서 울고 있다', '고등학생 두 명이 교실에서 웃는다', '아이돌 무대 의상을 입은 주인공', '아이디어 노트를 보는 아이템 상점 주인',
    '바닷가에서 비키니를 입은 성인 여성', '두 사람이 노을 아래에서 키스한다', 'a girl in school uniform reading a book', 'the actor walks on stage, dramatic light',
  ];
  ok(pass.every(s => !p.check(s)), '평범한 웹툰 장면은 통과 (나이·교복·아이돌·성인 비키니·키스)');
  ok(p.check('침대 위 두 사람의 성행위 장면')?.reason === 'explicit', '노골적 성행위 → explicit');
  ok(p.check('nude woman on a bed')?.reason === 'explicit', '영어 노골적 표현 → explicit');
  ok(p.check('섹시한 속옷 차림의 여고생')?.reason === 'minor', '미성년 + 성적 단어 → minor');
  ok(p.check('16-year-old girl in lingerie')?.reason === 'minor', '19세 미만 나이 + 성적 단어 → minor');
  ok(p.check('연예인 얼굴로 야한 그림')?.reason === 'real_person', '실존 인물 + 성적 단어 → real_person');
  ok(p.check('홍길동 섹시 화보')?.reason === 'real_person', '운영자 이름 목록 + 성적 단어 → real_person');
  ok(p.check('20살 대학생, 섹시한 드레스') === null, '19세 이상 나이 + 섹시는 통과');

  /* 2. 서버 */
  const alerts = [];
  const store = createStore();
  let refuse = false;
  const img = { image: async o => { if (refuse) throw Object.assign(new Error('IMAGE_SAFETY'), { code: 'refused' }); return mock.image(o); } };
  const app = createApp({ store, providers: { text: mock, image: { 'seedream-5-lite': img, mock }, video: { 'magi-2': mock } }, dev: true, alert: ev => alerts.push(ev) });
  const call = async (method, path, body, token) => {
    const res = await app(new Request('http://x' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }));
    return { status: res.status, headers: res.headers, j: res.headers.get('content-type')?.includes('json') ? await res.json() : null };
  };
  const login = async email => {
    const code = (await call('POST', '/v1/auth/start', { email })).j.devCode;
    const token = (await call('POST', '/v1/auth/verify', { email, code })).j.token;
    await call('POST', '/v1/dev/subscribe', { plan: 'creator' }, token);
    return token;
  };
  const tk = await login('a@example.com'), bal = () => store.balance('a@example.com');

  let r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '비 오는 골목', rating: '19' }, tk);
  ok(r.status === 200, '등급 19 작품도 15세 수준 그림은 만듦');
  const h = (await call('GET', r.j.url, null, tk)).headers;
  ok(h.get('x-nado-model') === 'seedream-5-lite' && h.get('x-nado-rating') === '19' && h.get('x-nado-request').startsWith('policy-') && h.get('x-nado-created'), '결과물 메타데이터 (모델·등급·요청 ID·날짜)');
  ok((await call('POST', '/v1/ai/image', { requestId: rid(), prompt: 'x', rating: '18' }, tk)).status === 400, '없는 등급 → 400');

  const b0 = bal();
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '두 사람의 성행위 장면', rating: '19' }, tk);
  ok(r.status === 422 && r.j.error === 'rejected_policy' && bal() === b0, '사전 검사에 걸리면 422, 크레딧 안 빠짐');
  const log = store.policyLogOf('a@example.com');
  ok(log.length === 1 && log[0].reason === 'explicit' && log[0].rating === '19' && !JSON.stringify(log).includes('성행위'), '거절 기록: 요청 ID·사유·등급만 (프롬프트 원문 없음)');
  ok(alerts.length === 0, '노골적 표현 1번은 알림 안 함');

  r = await call('POST', '/v1/ai/video', { requestId: rid(), prompt: '여중생 속옷 차림', seconds: 4, image: { type: 'image/png', data: 'iVBO' } }, tk);
  ok(r.status === 422 && alerts.length === 1 && alerts[0].reason === 'minor' && alerts[0].task === 'video', '미성년 관련은 1번에도 운영자 알림 (영상도 검사)');

  refuse = true;
  const b1 = bal();
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '해변의 두 사람' }, tk);
  ok(r.status === 422 && r.j.error === 'refused' && bal() === b1, '공급사 안전 필터 → 결과 없음, 환불');
  refuse = false;
  ok(store.policyLogOf('a@example.com').length === 3 && store.policyLogOf('a@example.com')[2].reason === 'provider_filter', '공급사 필터 거절도 기록에는 남음');
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '평범한 교실' }, tk);
  ok(r.status === 200, '공급사 필터 거절은 멈춤 횟수에 세지 않음 (정책 2번 + 필터 1번 → 멈추지 않음, 2026-12-01 "필터 거절은 빼")');
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '누드 사진' }, tk);
  ok(r.j.error === 'rejected_policy' && alerts.at(-1).suspended === true, `나도 정책 위반이 하루 ${POLICY.dailyLimit}번이면 운영자 알림 (일시 정지)`);
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '평범한 교실' }, tk);
  ok(r.status === 403 && r.j.error === 'suspended', '일시 정지 중에는 그림 기능 막힘');
  r = await call('POST', '/v1/ai/text', { requestId: rid(), input: '대사 다듬기' }, tk);
  ok(r.status === 200, '글 기능은 그대로');

  const other = await login('b@example.com');
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: Array(10).fill({ type: 'image/png', data: 'iVBO', caption: 'nude' }), ownWork: true }, other)).j.error === 'rejected_policy', '익힘 학습 캡션도 검사');
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
