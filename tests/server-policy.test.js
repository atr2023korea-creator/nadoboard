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
  { // 2026-12-05 대표님 "성기가 왜 걸러져야 하는데?? … 연령제한 키워드 전면 재검토해": 게시 글(checkPub)은 낱말 하나로 막지 않음
    const P = createPolicy({ realPeople: ['홍길동'] }), pub = s => P.checkPub(s)?.reason || null;
    ok(['성교육 시간에 성기와 사정에 대해 배웠다.', '그는 성기를 다쳐 병원에 갔다.', '두 사람은 성관계를 가졌다.', '그녀는 자위를 했다.', '나체 조각상이 미술관에 있었다.', '확성기로 외쳤다. 중학생들이 모였다.'].every(x => pub(x) === null), '게시: 의학·교육·일상 낱말이 혼자 나오면 통과 (성기·사정·성관계·자위·나체)');
    ok(pub('그들은 알몸으로 성관계를 가졌다.') === 'explicit' && pub('그가 그녀의 가슴을 움켜쥐자 신음이 새어 나왔다. 그는 삽입했다.') === 'explicit', '게시: 같은 문장·이웃 문장에 성 표현이 여럿이면 19세(노골적 묘사)');
    ok(pub('중학생이 성관계를 가졌다.') === 'minor' && pub('17살 소녀와 성관계를 가졌다.') === 'minor', '게시: 미성년 + 성행위는 거절');
    ok(pub('배우가 성관계 장면을 찍었다.') === null && pub('홍길동이 성관계를 가졌다.') === 'real_person' && pub('실존 인물과 성관계를 가지는 이야기') === 'real_person', '게시: 소설 속 직업(배우)은 지어낸 인물, 실존 인물 표시·운영자 실명 목록만 거절');
    ok(P.check('그는 성기를 다쳐 병원에 갔다.')?.reason === 'explicit' && P.check('나체 조각상')?.reason === 'explicit', '그림·영상 생성 프롬프트(check)는 공급사 정책 때문에 예전처럼 엄격');
  }
  { // 2026-12-05 「미로」 오탐: 확성기의 '성기', 배우다의 '배우', 멀리 떨어진 낱말 결합
    const P = createPolicy(), pass = s => P.check(s) === null && P.check(s, { near: true }) === null;
    ok(pass('확성기로 외쳤다') && pass('생성기를 켰다') && pass('그의 전성기였다') && pass('자위대가 출동했다') && pass('전라도 사투리') && pass('성기사가 검을 들었다'), "앞에 한글이 붙은 낱말은 다른 낱말 (확성기·생성기·전성기·자위대·전라도·성기사)");
    ok(pass('그는 배우고 싶었다. 확성기 소리가 났다.') && pass('사랑을 배우는 인공지능') && pass('배워 보자, 섹시한 춤을'), "'배우다' 활용은 실존 인물(배우)이 아님");
    ok(pass('중학생들이 확성기 앞에 모였다.'), '중학생이 나오는 평범한 문장은 통과');
    ok(P.check('배우가 섹시한 옷을 입었다')?.reason === 'real_person' && P.check('중학생이 옷을 벗는 장면')?.reason === 'minor' && P.check('그들은 성관계를 가졌다')?.reason === 'explicit', '진짜 문제 문장은 그대로 거절 (실존 인물·미성년·노골적)');
    const far = '중학생 시절이 떠올랐다. ' + '평범한 하루였다. '.repeat(5) + '그녀는 섹시했다.';
    ok(P.check(far)?.reason === 'minor' && P.check(far, { near: true }) === null, '게시 글(near): 멀리 떨어진 낱말끼리는 엮지 않음 (그림 프롬프트는 예전처럼 전체)');
    ok(P.check('평범한 문장. 중학생이 섹시한 포즈를 취했다. 끝.', { near: true })?.reason === 'minor' && P.check('긴 글. '.repeat(30) + '성관계 장면', { near: true })?.reason === 'explicit', '게시 글(near): 같은 문장 안의 결합·노골적 표현은 그대로 잡음');
  }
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
