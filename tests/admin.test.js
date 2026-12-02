// 관리자 서버 (server/admin.js): 관리자 명단 + OTP 2단계 로그인, 역할(owner·staff), 감사 기록(더하기만), 이메일 가리기·열람 기록,
// 대시보드·회원·크레딧 조정·멈춤 풀기·결제 목록·관리자 환불·공지·서버 오류 기록, 예전 관리자 키·주소 그대로
'use strict';
const { createApp } = require('../server/core');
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
  let clock = Date.now();
  const store = createStore(), pg = createMockPay({ now: () => clock });
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, adminKey: 'admin-test-key', admins: `boss@example.com|owner|${s1};staff@example.com|staff|${s2}`, alert: () => { } });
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
  ok(['login', 'login_bad_otp', 'reveal_email', 'credits', 'unsuspend', 'POST /v1/admin/passes', 'refund', 'notice_new'].every(a => acts.includes(a)), '감사 기록: 로그인·열람·조정·멈춤 풀기·이용권·환불·공지');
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

  // 세션 끝
  clock += 8 * 3600000 + 1;
  ok((await call('GET', '/v1/admin/me', { auth: A })).status === 401, '8시간 지나면 다시 로그인');
  // 명단이 없으면 관리자 로그인 주소가 없다
  const h3 = createApp({ store: createStore(), providers: { text: mock }, dev: true });
  ok((await h3(new Request('http://x/v1/admin/me'))).status === 404, '명단·키가 없는 서버는 관리자 주소가 없는 것처럼');
})();
