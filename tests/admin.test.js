// 관리자 서버 (server/admin.js): 관리자 명단 + OTP 2단계 로그인, 역할(owner·staff), 감사 기록(더하기만), 이메일 가리기·열람 기록,
// 대시보드·회원·크레딧 조정·멈춤 풀기·결제 목록·관리자 환불·공지·서버 오류 기록, 예전 관리자 키·주소 그대로
'use strict';
const { createApp } = require('../server/core');
const { falBalance } = require('../server/balances');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const { createMockPay } = require('../server/payments/mock');
const { totp, newOtpSecret, parseAdmins, maskEmail, b32decode, b32encode } = require('../server/admin');
const otpTool = require('../server/tools/admin-otp');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;

(async () => {
  /* 1. OTP·명단·가리기 */
  // RFC 6238 시험 값 (SHA-1, 비밀 "12345678901234567890")
  const rfc = b32encode(Buffer.from('12345678901234567890'));
  ok(totp(rfc, 59000) === '287082' && totp(rfc, 1111111109000) === '081804', 'OTP: RFC 6238 시험 값과 같음 (구글 OTP 앱과 같은 방식)');
  ok(b32decode(b32encode(Buffer.from([1, 2, 3, 250]))).equals(Buffer.from([1, 2, 3, 250])), 'base32 되돌리기');
  const s1 = newOtpSecret(), s2 = newOtpSecret();
  ok(s1 !== s2 && b32decode(s1).length === 20, 'OTP 비밀은 무작위 160비트');
  const L = parseAdmins(`Boss@Example.com|owner|${s1}; staff@example.com|staff|${s2}; bad|owner|x; nootp@example.com|owner|`);
  ok(L.length === 2 && L[0].email === 'boss@example.com' && L[0].role === 'owner' && L[1].role === 'staff', '명단: 이메일|역할|비밀, 틀린 줄은 버림');
  ok(maskEmail('abcdef@gmail.com') === 'ab****@gmail.com' && maskEmail('a@x.com') === 'a****@x.com' && maskEmail('g:123456789012345') === 'g:123456…', '이메일 가리기');
  const out = []; const made = otpTool.main(['make', 'New@Example.com', 'staff'], l => out.push(l));
  ok(made.role === 'staff' && out.join('\n').includes('new@example.com|staff|' + made.secret) && parseAdmins(out.find(l => l.includes('|')).trim()).length === 1, '도구: OTP 비밀과 명단 한 줄 만들기');

  /* 2. 서버 */
  let clock = Date.now(), falUsd = 50;
  const store = createStore(), pg = createMockPay({ now: () => clock });
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, balances: { fal: async () => falUsd }, adminKey: 'admin-test-key', admins: `boss@example.com|owner|${s1};staff@example.com|staff|${s2}`, alert: () => { } });
  const call = async (method, p, { body, token, auth } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const login = async email => { const s = await call('POST', '/v1/auth/start', { body: { email } }); return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token; };
  const boss = await login('boss@example.com'), staffTok = await login('staff@example.com'), user = await login('writer.kim@example.com'), other = await login('nobody@example.com');

  // 로그인
  let r = await call('POST', '/v1/admin/login', { token: other, body: { otp: '123456' } });
  ok(r.status === 403, '명단에 없는 계정은 관리자 로그인 못 함');
  r = await call('POST', '/v1/admin/login', { body: { otp: totp(s1, clock) } });
  ok(r.status === 401, '구글(나도) 로그인 없이는 못 함');
  r = await call('POST', '/v1/admin/login', { token: boss, body: { otp: '000000' === totp(s1, clock) ? '111111' : '000000' } });
  ok(r.status === 401 && r.j.error === 'bad_code', 'OTP가 틀리면 거절');
  const code = totp(s1, clock);
  r = await call('POST', '/v1/admin/login', { token: boss, body: { otp: code } });
  ok(r.status === 200 && r.j.role === 'owner' && r.j.token && r.j.expires === clock + 8 * 3600000, 'OTP가 맞으면 관리자 세션(8시간)');
  const A = 'AdminSession ' + r.j.token;
  r = await call('POST', '/v1/admin/login', { token: boss, body: { otp: code } });
  ok(r.status === 401, '같은 6자리는 두 번 못 씀');
  for (let i = 0; i < 6; i++) r = await call('POST', '/v1/admin/login', { token: staffTok, body: { otp: 'abcdef' } });
  ok(r.status === 429 && r.j.error === 'wait', '15분에 5번 틀리면 잠깐 막힘');
  clock += 16 * 60000;
  r = await call('POST', '/v1/admin/login', { token: staffTok, body: { otp: totp(s2, clock) } });
  ok(r.status === 200 && r.j.role === 'staff', '15분 뒤 직원(staff) 로그인');
  const S = 'AdminSession ' + r.j.token;
  ok((await call('GET', '/v1/admin/me', { auth: 'AdminSession wrong' })).status === 401, '틀린 관리자 세션은 거절');
  ok((await call('GET', '/v1/admin/me', { token: boss })).status === 403, '사용자 토큰(Bearer)으로는 관리자 주소를 못 씀');

  r = await call('GET', '/v1/admin/me', { auth: A });
  ok(r.j.role === 'owner' && r.j.features.pay === true && r.j.features.pub === false && r.j.features.cloud === false, '켜진 기능 목록 (화면은 켜진 메뉴만)');

  // 회원
  r = await call('GET', '/v1/admin/users?q=writer', { auth: S });
  ok(r.status === 200 && r.j.items.length === 1 && r.j.items[0].email === 'wr****@example.com' && r.j.items[0].credits === 50 && !JSON.stringify(r.j).includes('writer.kim@'), '회원 검색: 이메일은 가려서');
  ok(/^u_[0-9a-f]{16}$/.test(r.j.items[0].id), '계정 번호는 계정 키를 드러내지 않는 해시');
  const uid = r.j.items[0].id;
  r = await call('GET', '/v1/admin/user?id=' + encodeURIComponent(uid), { auth: S });
  ok(r.status === 200 && !r.j.fullEmail && Array.isArray(r.j.ledger) && r.j.devices === 1, '회원 자세히: 장부·기기 수, 전체 이메일 없음');
  r = await call('GET', '/v1/admin/user?reveal=1&id=' + encodeURIComponent(uid), { auth: S });
  ok(r.j.fullEmail === 'writer.kim@example.com', '전체 보기를 누르면 전체 이메일');

  // 크레딧 조정: owner만, 사유 필수
  r = await call('POST', '/v1/admin/credits', { auth: S, body: { id: uid, amount: 100, reason: '보상' } });
  ok(r.status === 403, '직원은 크레딧 조정 못 함');
  r = await call('POST', '/v1/admin/credits', { auth: A, body: { id: uid, amount: 100 } });
  ok(r.status === 400, '사유 없으면 거절');
  r = await call('POST', '/v1/admin/credits', { auth: A, body: { id: uid, amount: -1000, reason: '회수' } });
  ok(r.status === 400, '잔액보다 많이 빼지 않음');
  r = await call('POST', '/v1/admin/credits', { auth: A, body: { id: uid, amount: 100, reason: '오류 보상' } });
  ok(r.status === 200 && r.j.credits === 150 && store.ledgerOf('writer.kim@example.com', 1)[0].kind === 'admin_adjust', '크레딧 조정 → 장부에 줄 더함');
  ok((await call('GET', '/v1/audit', { token: user })).j.items.some(x => x.kind === 'admin_credit' && x.amount === 100), '회원의 보안 기록에도 남음');

  // 멈춤 풀기
  store.addPolicyLog({ at: clock, email: 'writer.kim@example.com', task: 'image', reason: 'explicit' }); store.addPolicyLog({ at: clock, email: 'writer.kim@example.com', task: 'image', reason: 'explicit' }); store.addPolicyLog({ at: clock, email: 'writer.kim@example.com', task: 'image', reason: 'explicit' });
  r = await call('GET', '/v1/admin/users?q=writer', { auth: S });
  ok(r.j.items[0].suspended > clock && r.j.items[0].rejects === 3, '멈춘 계정 표시 (풀리는 때)');
  r = await call('POST', '/v1/admin/unsuspend', { auth: S, body: { id: uid, reason: '오탐' } });
  ok(r.status === 200 && r.j.rejects === 0, '직원도 멈춤 풀기 (사유 필수)');

  // 예전 관리자 주소: 세션으로도, 키로도
  r = await call('POST', '/v1/admin/passes', { auth: S, body: { type: 'days', count: 1 } });
  ok(r.status === 403, '직원은 이용권 발행 못 함');
  r = await call('POST', '/v1/admin/passes', { auth: A, body: { type: 'days', count: 1, note: '시험' } });
  ok(r.status === 200 && r.j.codes.length === 1, '대표 세션으로 이용권 발행 (예전 주소 그대로)');
  ok((await call('GET', '/v1/admin/passes', { auth: S })).j.items.length === 1, '직원도 이용권 목록은 봄');
  ok((await call('GET', '/v1/admin/passes', { auth: 'Admin admin-test-key' })).status === 200 && (await call('GET', '/v1/admin/passes', { auth: 'Admin wrong' })).status === 403, '명령줄 도구의 관리자 키는 그대로');

  // 결제 목록·관리자 환불 (시험 대행사)
  r = await call('POST', '/v1/pay/checkout', { token: user, body: { product: 'plan:basic' } });
  await call('POST', '/v1/pay/confirm', { token: user, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
  const oid = r.j.orderId;
  r = await call('GET', '/v1/admin/orders', { auth: S });
  ok(r.status === 200 && r.j.items.length >= 1 && r.j.items[0].email === 'wr****@example.com' && r.j.items[0].refundable, '결제 목록: 가린 이메일·환불 가능 표시');
  ok((await call('POST', '/v1/admin/refund', { auth: S, body: { orderId: oid, reason: '요청' } })).status === 403, '직원은 환불 못 함');
  ok((await call('POST', '/v1/admin/refund', { auth: A, body: { orderId: oid } })).status === 400, '환불 사유 필수');
  r = await call('POST', '/v1/admin/refund', { auth: A, body: { orderId: oid, reason: '고객 요청' } });
  ok(r.status === 200 && r.j.ok && store.getOrder(oid).status === 'refunded', '대표가 환불 (사용자 환불과 같은 규칙)');

  // 이용권 넣는 기한 늘리기 (5년, 발행일 기준, 쓴·취소된 것은 그대로)
  ok((await call('POST', '/v1/admin/passes', { auth: A, body: { type: 'lifetime', count: 1, redeemDays: 1828 } })).status === 400, '넣는 기한은 5년(1827일)까지');
  r = await call('POST', '/v1/admin/passes', { auth: A, body: { type: 'days', count: 4, days: 1827, redeemDays: 30, note: '늘리기' } });
  ok(r.status === 200 && r.j.codes.length === 4 && r.j.days === 1827, '기간권 일수도 5년까지 발행');
  let px = (await call('GET', '/v1/admin/passes', { auth: A })).j.items.filter(p => p.note === '늘리기');
  const rd = await call('POST', '/v1/pass/redeem', { token: other, body: { code: r.j.codes[0].code } }); ok(rd.status === 200, '시험용으로 하나 쓰기');
  px = (await call('GET', '/v1/admin/passes', { auth: A })).j.items.filter(p => p.note === '늘리기');
  const usedP = px.find(p => p.status === 'used'), [p1, p2, p3] = px.filter(p => p.status === 'ready');
  await call('POST', '/v1/admin/passes/revoke', { auth: A, body: { id: p3.id } });
  const ext = { ids: [usedP.id, p1.id, p2.id, p3.id, 'nope'], redeemDays: 1827, days: 365 };
  ok((await call('POST', '/v1/admin/passes/extend', { auth: S, body: ext })).status === 403, '직원은 기한 못 늘림');
  ok((await call('POST', '/v1/admin/passes/extend', { auth: A, body: { ...ext, redeemDays: 1828 } })).status === 400, '늘리기도 5년까지');
  r = await call('POST', '/v1/admin/passes/extend', { auth: A, body: ext });
  const fresh = r.j.updated.filter(p => p.status === 'ready'), inUse = r.j.updated.find(p => p.id === usedP.id);
  ok(r.status === 200 && fresh.length === 2 && fresh.every(p => p.redeemBy === p.createdAt + 1827 * DAY && p.days === 365), '안 쓴 것은 발행일부터 5년으로, 기간권 일수도 바꿈');
  const ou = store.getUser('nobody@example.com');
  ok(inUse && inUse.days === 365 && inUse.redeemBy === usedP.redeemBy && ou.pass.until === ou.pass.since + 365 * DAY && ou.periodEnd === ou.pass.until && inUse.until === ou.pass.until, '이미 쓰는 기간권은 받은 날부터 days로 다시 계산 (넣는 기한은 그대로)');
  ok(r.j.skipped.some(s => s.id === p3.id && s.why === 'revoked') && r.j.notFound.includes('nope'), '취소된 것은 그대로, 없는 번호는 알려 줌');
  r = await call('POST', '/v1/admin/passes/extend', { auth: A, body: { ids: [usedP.id], redeemDays: 1827 } });
  ok(r.j.updated.length === 0 && r.j.skipped[0].why === 'used' && store.getUser('nobody@example.com').pass.until === ou.pass.until, '쓰는 것은 days 없이는 그대로');
  r = await call('POST', '/v1/admin/passes/extend', { auth: 'Admin admin-test-key', body: { ids: [p1.id], redeemDays: 60 } });
  ok(r.status === 200 && r.j.updated[0].redeemBy === r.j.updated[0].createdAt + 60 * DAY && r.j.updated[0].days === 365, '명령줄 관리자 키로도, days 없으면 일수 그대로');

  // 요금제 고치기 → /v1/pricing(홈페이지)에 바로 반영
  ok((await call('GET', '/v1/pricing')).j.plans.basic.krw === 9900, '처음에는 pricing.js 기본값');
  r = await call('GET', '/v1/admin/pricing', { auth: S });
  ok(r.status === 200 && r.j.plans.basic.now.krw === 9900 && r.j.plans.basic.base.krw === 9900 && r.j.plans.webtoon_w1.now.allowance === 780 && r.j.packs.pack100.now.credits === 100 && r.j.payLinked === true && !('models' in r.j.plans.basic.now), '직원도 요금표를 봄 (고칠 수 있는 칸만, 결제 연결됨 — payment.js priceBook)');
  const patch = { plans: { basic: { krw: 12000 }, creator: { sale: true }, webtoon_w1: { cloud: 'studio' } }, packs: { pack100: { credits: 120 } } };
  ok((await call('POST', '/v1/admin/pricing/preview', { auth: S, body: { patch } })).status === 403 && (await call('POST', '/v1/admin/pricing', { auth: S, body: { patch, reason: 'x' } })).status === 403, '직원은 요금제를 못 바꿈');
  r = await call('POST', '/v1/admin/pricing/preview', { auth: A, body: { patch } });
  ok(r.status === 200 && r.j.changes.length === 4 && r.j.changes.some(c => c.key === 'basic' && c.field === 'krw' && c.from === 9900 && c.to === 12000) && r.j.changes.some(c => c.key === 'creator' && c.from === false && c.to === true), '바뀌는 것 비교 (지금 → 바뀐 뒤)');
  ok((await call('GET', '/v1/pricing')).j.plans.basic.krw === 9900, '미리 보기는 저장하지 않음');
  ok((await call('POST', '/v1/admin/pricing', { auth: A, body: { patch } })).status === 400, '사유 필수');
  for (const bad of [{ plans: { basic: { models: ['opus'] } } }, { plans: { basic: { krw: -1 } } }, { plans: { basic: { krw: 1.5 } } }, { plans: { nope: { krw: 1 } } }, { plans: { free: { krw: 1000 } } }, { plans: { webtoon_w1: { cloud: 'huge' } } }, { plans: { webtoon_w1: { allowance: 0 } } }, { packs: { pack100: { credits: 0 } } }])
    ok((await call('POST', '/v1/admin/pricing', { auth: A, body: { patch: bad, reason: 'x' } })).status === 400, '틀린 값·칸은 거절 ' + JSON.stringify(bad));
  r = await call('POST', '/v1/admin/pricing', { auth: A, body: { patch, reason: '요금 조정' } });
  ok(r.status === 200 && r.j.changes.length === 4, '대표가 저장');
  let pj = (await call('GET', '/v1/pricing')).j;
  ok(pj.plans.basic.krw === 12000 && pj.plans.creator.sale === true && pj.plans.webtoon_w1.cloud === 'studio' && pj.packs.pack100.credits === 120 && pj.plans.basic.monthlyCredits === 250 && pj.plans.basic.models.length === 2 && pj.episode.webtoon === 780, '/v1/pricing가 저장 값을 먼저 (나머지는 기본값, 응답 모양 그대로)');
  ok((await call('POST', '/v1/admin/pricing', { auth: A, body: { patch, reason: '같은 값' } })).j.changes.length === 0, '같은 값이면 바뀌는 것 없음');
  await call('POST', '/v1/admin/pricing', { auth: A, body: { patch: { plans: { free: { trialCredits: 80 } } }, reason: '체험 늘림' } });
  {
    const st = createStore(); st.setMeta('pr', store.getMeta('pr'));
    const h3 = createApp({ store: st, providers: { text: mock }, dev: true });
    const c3 = async (m, p, body, tok) => (await h3(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }))).json();
    const s3 = await c3('POST', '/v1/auth/start', { email: 'trial.new@example.com' }), t3 = (await c3('POST', '/v1/auth/verify', { email: 'trial.new@example.com', code: s3.devCode })).token;
    ok((await c3('GET', '/v1/me', null, t3)).credits === 80, '서버도 저장 값을 씀 (새 가입 체험 크레딧 50 → 80)');
  }
  r = await call('POST', '/v1/admin/pricing', { auth: A, body: { patch: { plans: { basic: { krw: null }, creator: { sale: null }, webtoon_w1: { cloud: null }, free: { trialCredits: null } }, packs: { pack100: { credits: null } } }, reason: '되돌림' } });
  pj = (await call('GET', '/v1/pricing')).j;
  ok(r.j.changes.some(c => c.key === 'basic' && c.from === 12000 && c.to === 9900) && pj.plans.basic.krw === 9900 && pj.plans.creator.sale === false && pj.packs.pack100.credits === 100 && !store.getMeta('pr').plans.basic, '빈 값(null)은 기본값으로 되돌림');
  ok((await call('GET', '/v1/admin/log', { auth: S })).j.items.some(x => x.action === 'pricing' && x.reason === '요금 조정' && /basic\.krw 9900→12000/.test(x.target)), '감사 기록에 바뀐 값·사유');

  // 공지
  r = await call('POST', '/v1/admin/notices', { auth: S, body: { title: '점검 안내', body: '12월 3일 새벽 점검', site: 'nadocut' } });
  ok(r.status === 200 && r.j.id, '공지 쓰기');
  await call('POST', '/v1/admin/notices', { auth: S, body: { title: '숨긴 글', hidden: true } });
  r = await call('GET', '/v1/notices?site=nadocut');
  ok(r.status === 200 && r.j.items.length === 1 && r.j.items[0].title === '점검 안내', '공개 공지 (로그인 없이, 숨긴 글 빼고)');
  ok((await call('GET', '/v1/notices?site=nadotool')).j.items.length === 0, '사이트별 공지');

  // 대시보드
  r = await call('GET', '/v1/admin/dashboard', { auth: S });
  ok(r.status === 200 && r.j.users.total === 4 && r.j.users.new7 === 4 && r.j.money.paidCount >= 1 && r.j.money.refundCount === 1 && 'anthropic' in r.j.aiUsd30, '대시보드: 회원·결제·환불·AI 원가');

  // 감사 기록 (더하기만, 지우는 주소 없음)
  r = await call('GET', '/v1/admin/log', { auth: S });
  const acts = r.j.items.map(x => x.action);
  ok(['login', 'login_bad_otp', 'reveal_email', 'credits', 'unsuspend', 'POST /v1/admin/passes', 'refund', 'notice_new', 'pass_extend'].every(a => acts.includes(a)), '감사 기록: 로그인·열람·조정·멈춤 풀기·이용권·환불·공지');
  ok(r.j.items.find(x => x.action === 'credits').actor === 'boss@example.com' && r.j.items.find(x => x.action === 'credits').reason === '오류 보상', '누가·사유가 남음');
  ok((await call('DELETE', '/v1/admin/log', { auth: A })).status === 404 && (await call('POST', '/v1/admin/log', { auth: A, body: {} })).status === 404, '감사 기록을 지우거나 고치는 주소는 없음');

  // 서버 오류 기록 (계정·이메일 없이)
  const h2 = createApp({ store: { ...createKvStore(memKv()), balance: () => { throw new Error('깨짐 boss@example.com'); } }, providers: { text: mock }, dev: true, admins: `boss@example.com|owner|${s1}`, adminKey: 'k' });
  const r2 = async (m, p, auth, body) => { const x = await h2(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: x.status, j: await x.json() }; };
  const err0 = console.error; console.error = () => { };
  const st = await r2('POST', '/v1/auth/start', null, { email: 'e@x.com' }); await r2('POST', '/v1/auth/verify', null, { email: 'e@x.com', code: st.j.devCode });
  console.error = err0;
  r = await r2('GET', '/v1/admin/errors', 'Admin k');
  ok(r.status === 200 && r.j.items.length >= 1 && r.j.items[0].path === 'POST /v1/auth/verify' && !JSON.stringify(r.j).includes('boss@'), '서버 오류 기록: 주소와 짧은 이유만 (이메일 지움)');

  // 외부 AI 잔액 게이지
  r = await call('POST', '/v1/admin/funds', { auth: A, body: { provider: 'anthropic', usd: 133, expiring: { usd: 118, at: clock + 19 * DAY } } });
  ok(r.status === 200, '대표가 Anthropic 잔액 적기 (구매 + 기한 있는 프로모션)');
  r = await call('GET', '/v1/admin/balances', { auth: S });
  const an = r.j.providers.find(p => p.provider === 'anthropic'), fa = r.j.providers.find(p => p.provider === 'fal'), ws = r.j.providers.find(p => p.provider === 'wavespeed');
  ok(an.usd === 133 && an.pct === 100 && an.source === 'estimate' && an.expiring.usd === 118 && an.billingUrl === 'https://platform.claude.com/settings/billing', 'Anthropic: 추정 잔액·게이지 100%·사라질 몫·결제 링크');
  ok(fa.usd === 50 && fa.source === 'api' && fa.pct === 100 && fa.billingUrl.startsWith('https://fal.ai/') && ws.usd === null && ws.pct === null && ws.billingUrl === 'https://wavespeed.ai/top-up', 'fal은 잔액 API, 모르는 업체는 게이지 비움(결제 링크는 있음)');
  ok(!JSON.stringify(r.j).match(/key|secret|token/i), '응답에 키 값 없음');
  falUsd = 10; r = await call('GET', '/v1/admin/balances', { auth: S });
  ok(r.j.providers.find(p => p.provider === 'fal').pct === 20 && r.j.providers.find(p => p.provider === 'fal').low, '쓰면 게이지가 줄고 기준 아래면 부족 표시');
  falUsd = 80; r = await call('GET', '/v1/admin/balances', { auth: S });
  ok(r.j.providers.find(p => p.provider === 'fal').pct === 100 && r.j.providers.find(p => p.provider === 'fal').base === 80, '충전해서 늘면 새 기준 100%');
  let asked = null;
  const fb = falBalance({ apiKey: 'fk', fetch: async (u, o) => { asked = { u, o }; return { ok: true, json: async () => ({ username: 'team', credits: { current_balance: 986.62, currency: 'USD' } }) }; } });
  ok(await fb() === 986.62 && asked.u === 'https://api.fal.ai/v1/account/billing?expand=credits' && asked.o.headers.authorization === 'Key fk', 'fal 잔액 읽기 (billing?expand=credits)');
  ok(await falBalance({ apiKey: 'x', fetch: async () => ({ ok: false, status: 403 }) })() === null, 'fal 키 권한이 없으면 null (추정으로 돌아감)');

  // 내려받기: 나라만 세고 파일로 넘김
  const dl = async (p, headers = {}) => h(new Request('http://x' + p, { headers }));
  let d = await dl('/v1/dl/skill', { 'cf-ipcountry': 'KR' });
  ok(d.status === 302 && d.headers.get('location') === 'https://nadotool.com/download/nadoconti-skill.zip', '내려받기 주소 → 실제 파일로 넘김');
  await dl('/v1/dl/board-html', { 'x-nado-country': 'kr' }); await dl('/v1/dl/board-html', { 'x-nado-country': 'JP' }); await dl('/v1/dl/skill', {});
  ok((await dl('/v1/dl/pc')).status === 404 && (await dl('/v1/dl/nothing')).status === 404, '파일 주소가 없는 제품(PC 설치판 등)은 꺼짐');
  // 작가 수익 (나도컷 포인트 차감 기록)
  store.addPointRow({ at: clock, email: 'reader@x', kind: 'spend', author: 'pen-a', rating: 'all', points: 10, uses: [], net: 1000, share: 0.7, authorKrw: 700 });
  store.addPointRow({ at: clock - 40 * DAY, email: 'reader@x', kind: 'spend', author: 'pen-b', rating: '19', points: 10, uses: [], net: 1000, share: 0.5, authorKrw: 500 });
  // 포인트 수수료 맞추기 (결제사 정산 자료)
  store.addPointRow({ at: clock, email: 'reader@x', kind: 'charge', lot: 'lot_f1', source: 'kr_pg', points: 100, krw: 10000, fee: 340, fx: 0, ref: 'ord_f1', until: clock + 365 * DAY });
  const fees = { items: [{ ref: 'ord_f1', fee: 250 }, { ref: 'ord_none', fee: 10 }], reason: '12월 정산서' };
  ok((await call('POST', '/v1/admin/points/fees', { auth: S, body: fees })).status === 403, '직원은 수수료 못 맞춤');
  ok((await call('POST', '/v1/admin/points/fees', { auth: A, body: { items: fees.items } })).status === 400, '수수료 맞추기: 사유 필수');
  ok((await call('POST', '/v1/admin/points/fees', { auth: A, body: { items: [{ ref: 'ord_f1', fee: 250 }, { ref: 'ord_f1', fee: 20000 }], reason: 'x' } })).status === 400 && !store.allPointRows().some(r => r.kind === 'fee_fix'), '한 줄이라도 틀리면 하나도 안 고침');
  r = await call('POST', '/v1/admin/points/fees', { auth: A, body: fees });
  ok(r.status === 200 && r.j.fixed === 1 && r.j.same === 0 && r.j.missing.join() === 'ord_none' && store.allPointRows().some(x => x.kind === 'fee_fix' && x.lot === 'lot_f1' && x.fee === 250), '대표가 정산 자료로 수수료 맞추기 (못 찾은 주문 번호 알려 줌)');
  ok((await call('GET', '/v1/admin/log', { auth: S })).j.items.some(x => x.action === 'point_fees' && x.reason === '12월 정산서'), '수수료 맞추기도 감사 기록');
  await call('GET', '/v1/me', { token: user }); await call('GET', '/v1/me', { token: other });
  r = await call('GET', '/v1/admin/stats', { auth: S });
  ok(r.status === 200 && r.j.downloads.total === 4 && r.j.downloads.top.country === 'KR' && r.j.downloads.top.n === 2 && r.j.downloads.countries.some(([c, n]) => c === 'ZZ' && n === 1) && r.j.downloads.products.skill === 2, '내려받기 나라별·1위 나라·제품별 (모르는 나라는 ZZ)');
  ok(!JSON.stringify(store.getMeta('dl')).match(/\d+\.\d+\.\d+\.\d+|@/), '내려받기 기록에 IP·계정 없음');
  ok(r.j.authors.monthKrw === 700 && r.j.authors.totalKrw === 1200, '작가 수익: 이번 달·누적');
  ok(r.j.online === 3, '지금 접속자: 최근 5분에 로그인 요청을 한 계정 수 (회원 2 + 관리자 로그인 1)');
  clock += 6 * 60000;
  ok((await call('GET', '/v1/admin/stats', { auth: S })).j.online === 0, '5분 넘게 안 쓰면 접속자에서 빠짐');

  // 세션 끝
  clock += 8 * 3600000 + 1;
  ok((await call('GET', '/v1/admin/me', { auth: A })).status === 401, '8시간 지나면 다시 로그인');
  // 출시 점검: 감사 기록이 한 칸(2MB 한도)에 끝없이 쌓이지 않게
  const mon = () => new Date(clock + 9 * 3600000).toISOString().slice(0, 7), K = 'admin-test-key';
  const denied = async () => { const tk = await login('nobody@example.com'); return call('POST', '/v1/admin/login', { token: tk, body: { otp: '123456' } }); };
  const nDenied = async () => (await call('GET', '/v1/admin/log', { auth: 'Admin ' + K })).j.items.filter(x => x.action === 'login_denied').length;
  const d0 = await nDenied();
  for (let i = 0; i < 5; i++) r = await denied();
  ok(r.status === 403 && await nDenied() === d0 + 1, '관리자가 아닌 계정이 로그인을 반복해도 거절 기록은 1시간에 1번');
  clock += 3600000 + 1; r = await denied();
  ok(await nDenied() === d0 + 2, '1시간 지나면 다시 1번 기록');
  store.setMeta('al:' + mon(), Array.from({ length: 3000 }, (_, i) => ({ at: clock, actor: 'x', action: 'filler', i })));
  clock += 3600000 + 1; await denied();
  ok(store.getMeta('aln:' + mon()) === 2 && store.getMeta('al:' + mon()).length === 3000 && store.getMeta('al:' + mon() + ':2').length === 1, '3000줄이 차면 다음 칸(al:달:2)에 더함 (앞 칸은 그대로)');
  r = await call('GET', '/v1/admin/log', { auth: 'Admin ' + K });
  ok(r.j.items.length === 3001 && r.j.items[0].action === 'login_denied' && r.j.items[3000].i === 0, '감사 기록 보기는 모든 칸을 합쳐 최신 먼저');
  // 명단이 없으면 관리자 로그인 주소가 없다
  const h3 = createApp({ store: createStore(), providers: { text: mock }, dev: true });
  ok((await h3(new Request('http://x/v1/admin/me'))).status === 404, '명단·키가 없는 서버는 관리자 주소가 없는 것처럼');

  /* 3. 클라우드 용량 (cloud가 붙은 서버): 쓴 양 = cloud.used(), 용량 = 요금제 등급 */
  const GB = 1024 ** 3, st4 = createStore();
  const fakeCloud = { handle: async () => new Response('{}'), used: e => e.startsWith('nadori') ? Math.round(0.95 * GB) : 5000 };
  const h4 = createApp({ store: st4, providers: { text: mock }, dev: true, cloud: fakeCloud, adminKey: 'k4' });
  const c4 = async (p, auth = 'Admin k4') => { const x = await h4(new Request('http://x' + p, { headers: { authorization: auth } })); return { status: x.status, j: await x.json() }; };
  for (const em of ['nadori@example.com', 'reader@example.com']) { const s = await h4(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em }) })).then(x => x.json()); await h4(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em, code: s.devCode }) })); }
  r = await c4('/v1/admin/me');
  ok(r.j.features.cloud === true, '클라우드가 붙으면 클라우드 기능 켜짐');
  r = await c4('/v1/admin/users');
  const nd = r.j.items.find(x => x.email.startsWith('na')), rdr = r.j.items.find(x => x.email.startsWith('re'));
  ok(nd.storage.used === Math.round(0.95 * GB) && nd.storage.quota === GB && nd.storage.tier === 'free' && rdr.storage.used === 5000, '회원 목록에 클라우드 쓴 양 / 용량 (무료 1GB)');
  r = await c4('/v1/admin/dashboard');
  ok(r.j.storage.used === Math.round(0.95 * GB) + 5000 && r.j.storage.nearFull === 1, '대시보드: 전체 쓴 양·90% 넘은 계정 수');
  r = await c4('/v1/admin/user?id=' + nd.id);
  ok(r.j.storage && r.j.storage.quota === GB, '회원 자세히에도 클라우드 용량');
  st4.upsertUser('nadori@example.com', { plan: 'webtoon_w1', periodEnd: Date.now() + 30 * DAY });
  r = await c4('/v1/admin/user?id=' + nd.id);
  ok(r.j.storage.tier === 'creator' && r.j.storage.quota === 100 * GB, '헤비 요금제는 그 요금제의 클라우드 등급 (webtoon_w1 → 크리에이터 100GB)');
  await h4(new Request('http://x/v1/admin/pricing', { method: 'POST', headers: { authorization: 'Admin k4', 'content-type': 'application/json' }, body: JSON.stringify({ patch: { plans: { webtoon_w1: { cloud: 'studio' } } }, reason: '시험' }) }));
  r = await c4('/v1/admin/user?id=' + nd.id);
  ok(r.j.storage.tier === 'studio' && r.j.storage.quota === 500 * GB, '어드민 [요금제]에서 고친 클라우드 등급을 먼저 (스튜디오 500GB)');
  ok(!('storage' in (await call('GET', '/v1/admin/users', { auth: 'Admin admin-test-key' })).j.items[0]), '클라우드가 없는 서버는 용량 칸 없음');

  /* 4. 관리자 계정 멈추기: 그림·영상·익힘만 막고(글·클라우드는 그대로), 사유 필수, 감사 기록, 0일은 풀 때까지 */
  const p4 = async (p, b, auth = 'Admin k4') => { const x = await h4(new Request('http://x' + p, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(b) })); return { status: x.status, j: await x.json() }; };
  const nTok = await (async () => { const s = await h4(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nadori@example.com' }) })).then(x => x.json()); return (await h4(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nadori@example.com', code: s.devCode }) })).then(x => x.json())).token; })();
  const img = () => p4('/v1/ai/image', { prompt: '나도리, 세일러복 코스프레를 한 24살 단발 여성 작가가 웃는다' }, 'Bearer ' + nTok);
  ok((await img()).j.error !== 'held', '멈추기 전에는 그림 요청이 관리자 멈춤으로 막히지 않음');
  ok((await p4('/v1/admin/hold', { id: nd.id, days: 3 })).status === 400 && (await p4('/v1/admin/hold', { id: nd.id, days: 400, reason: 'x' })).status === 400, '멈추기: 사유 없거나 365일 넘으면 거절');
  r = await p4('/v1/admin/hold', { id: nd.id, days: 3, reason: '신고 확인 중' });
  ok(r.status === 200 && r.j.held > Date.now() + 2 * DAY, '멈추기 3일');
  r = await img();
  ok(r.status === 403 && r.j.error === 'held' && /운영팀/.test(r.j.message) && r.j.why && r.j.why.reason === 'admin_hold' && r.j.why.refund === 'not_charged', '멈춘 계정의 그림 요청은 held(운영팀 안내, 크레딧 안 빠짐)');
  r = await c4('/v1/admin/user?id=' + nd.id);
  ok(r.j.held > 0, '회원 자세히에 관리자 멈춤 때');
  ok(st4.getMeta('al:' + new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7)).some(a => a.action === 'hold' && a.reason === '신고 확인 중' && a.days === 3), '감사 기록에 멈추기·사유');
  ok((await p4('/v1/admin/unhold', { id: nd.id })).status === 400, '풀기도 사유 필수');
  r = await p4('/v1/admin/unhold', { id: nd.id, reason: '확인 끝' });
  ok(r.status === 200 && (await img()).j.error !== 'held', '풀면 다시 씀');
  ok((await p4('/v1/admin/unhold', { id: nd.id, reason: '또' })).status === 404, '멈추지 않은 계정은 풀기 없음');
  r = await p4('/v1/admin/hold', { id: nd.id, days: 0, reason: '풀 때까지' });
  ok(r.j.held > 8e15, '0일 = 풀 때까지');
})();
