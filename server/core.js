// 나도 AI 서버 핵심. 웹 표준 Request → Response 로 써서 Node(index.js)와 Cloudflare Workers 양쪽에서 돈다.
// 흐름: 로그인 → 구독·크레딧 확인 → 예약(hold) → AI 호출 → 확정(settle) 또는 돌려줌(refund) → 결과
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');
const { createPolicy, RATINGS, POLICY } = require('./policy');
const { createPasses } = require('./passes');
const { createPayments } = require('./payment');
const { freeBalance } = require('./credit-lots');
const { createFunds } = require('./funds');
const { createAdmin, parseAdmins, DOWNLOADS, maskEmail } = require('./admin');
const { createPriceBook } = require('./price-book');
const { limitRequest } = require('./limits');

const DAY = 86400000;
// 영상 형식 바꾸기 (POST /v1/convert): 무료(원가 1센트 미만)라 계정당 하루 한도. 큰 영상은 본문에 그대로(base64 없이) 보내 서버 메모리를 아낀다
const CONVERT = { formats: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'gif'], inputs: ['video/mp4', 'video/webm', 'video/quicktime'], maxBytes: 40 * 1048576, jsonMax: 28e6, perDay: 20, dayBytes: 500 * 1048576 };
const LIMITS = { inputChars: 200000, images: 4, concurrent: 2, perMinute: 30, codeTries: 5, codeTtl: 10 * 60000, codeGap: 60000, sessionTtl: 30 * DAY, sessionMax: 90 * DAY, assetDays: 180 };

// 작업별 고정 안내문: 요청 맨 앞에 같은 순서로 두어 프롬프트 캐시를 쓴다 (철칙 3)
const SYSTEM = {
  outline: '너는 웹툰 구성 작가다. 나도콘티(.ndc) 형식으로 목차·씬·컷 얼개를 쓴다. 빈 칸은 생략한다.',
  'cut-prompt': '너는 웹툰 컷을 그림 AI 프롬프트로 바꾸는 전문가다. 주어진 컷과 인물 정보만으로 한 문단 프롬프트를 쓴다.',
  review: '너는 웹툰 대본 검토자다. 인물 외모·말투가 어긋난 곳과 빈 칸을 짧게 짚는다.',
  free: '너는 나도보드의 웹툰 제작 도우미다. 짧고 정확하게 답한다.',
};

// 익힘 시트 12장: 같은 인물을 여러 각도·표정으로 (Seedream edit). [그림 AI 지시, 학습 캡션]
const SHEET_VIEWS = [
  ['full body, front view, standing, plain light grey background', 'full body, front view, standing'],
  ['full body, three-quarter view, standing, plain light grey background', 'full body, three-quarter view'],
  ['full body, side profile, walking, plain light grey background', 'full body, side profile, walking'],
  ['full body, back view, plain light grey background', 'full body, back view'],
  ['close-up of the face, front view, neutral expression, plain background', 'face close-up, front, neutral'],
  ['close-up of the face, angry expression, plain background', 'face close-up, angry'],
  ['close-up of the face, crying with tears, plain background', 'face close-up, crying'],
  ['close-up of the face, three-quarter view, faint smile, plain background', 'face close-up, three-quarter, smile'],
  ['close-up of the face, three-quarter view, surprised, plain background', 'face close-up, surprised'],
  ['sitting on a bench at night, streetlight', 'sitting on a bench at night'],
  ['upper body, looking down, soft morning light, simple room', 'upper body, looking down, room'],
  ['upper body, side profile, looking out of a window, daylight', 'upper body, side profile, by a window'],
];

const MSG = {
  no_auth: '로그인이 필요합니다.', bad_code: '확인 코드가 맞지 않거나 시간이 지났습니다.', bad_request: '요청 형식이 맞지 않습니다.',
  pay_closed: '결제를 준비하고 있어요. 곧 열립니다.', no_plan: '구독 기간이 끝났습니다. 구독을 이어 가거나 내 AI를 연결해 주세요.', no_model: '이 요금제에서는 고를 수 없는 모델입니다.', no_credits: '크레딧이 부족합니다. 추가 크레딧을 사거나 내 AI를 연결해 주세요.', too_big: '요청이 너무 큽니다.',
  rate_limited: '요청이 너무 잦습니다. 잠시 뒤 다시 해 주세요.', daily_limit: '오늘 쓸 수 있는 영상 형식 바꾸기 횟수나 용량을 다 썼습니다. 내일 다시 해 주세요.', convert_failed: '영상 형식을 바꾸지 못했습니다. 잠시 뒤 다시 해 주세요.', ai_failed: 'AI 호출에 실패했습니다. 크레딧은 돌려드렸습니다.', ai_empty: 'AI가 이번에는 빈 답을 보냈습니다. 크레딧은 돌려드렸습니다. 다시 해 주세요.',
  refused: 'AI가 이 요청을 거절했습니다. 크레딧은 돌려드렸습니다.', not_found: '찾을 수 없습니다.', not_ready: '아직 준비 중인 기능입니다.', forbidden: '내 것이 아니라서 쓸 수 없습니다.', rejected_policy: '나도 AI 정책상 만들 수 없는 요청입니다. 크레딧은 빠지지 않았습니다.', suspended: '정책에 맞지 않는 요청이 반복되어 그림·영상 기능이 잠시 멈췄습니다. 하루 뒤에 다시 쓸 수 있습니다.', no_rights: '내가 그렸거나 쓸 권리가 있는 그림인지 확인해 주세요.', wait: '조금 뒤에 다시 보내 주세요.',
  no_space: '클라우드 용량이 찼습니다. 안 쓰는 작품을 지우거나 용량을 늘려 주세요. 내 기기의 작품은 그대로입니다.', bad_hash: '올린 파일이 깨졌습니다. 다시 올려 주세요.', bad_path: '작품 폴더 안의 파일만 올릴 수 있습니다.', missing_blob: '파일 내용이 아직 올라가지 않았습니다. 다시 맞춰 주세요.', https_only: '보안 연결(HTTPS)로만 쓸 수 있습니다.',
  bad_pass: '이용권 코드가 맞지 않습니다. 다시 확인해 주세요.', pass_used: '이미 이 계정에 넣은 이용권입니다.', pass_late: '코드를 넣을 수 있는 기간이 지났습니다. 코드를 준 곳에 물어봐 주세요.', pass_active: '평생 이용권을 쓰고 있어서 다른 이용권을 넣을 필요가 없습니다.', bad_google: '구글 로그인을 확인하지 못했습니다. 다시 로그인해 주세요.', maintenance: '나도 AI 서버를 점검하고 있습니다. 잠시 뒤 다시 해 주세요. 크레딧은 빠지지 않았습니다.', held: '나도 운영팀이 이 계정의 그림·영상 기능을 잠시 멈췄습니다. 고객센터로 문의해 주세요. 크레딧은 빠지지 않았습니다.',
  pay_failed: '결제가 되지 않았습니다. 카드 한도·잔액을 확인하거나 다른 카드로 해 주세요. 돈은 빠지지 않았습니다.', pay_pending: '결제가 아직 끝나지 않았습니다. 결제창을 마친 뒤 다시 확인해 주세요.',
  pay_mismatch: '결제 금액이 맞지 않아 반영하지 않았습니다. 고객센터가 확인한 뒤 돌려드립니다.', refund_late: '결제하고 7일이 지나 환불 대신 해지만 할 수 있습니다. 이번 기간은 끝까지 쓸 수 있습니다.', refund_order: '요금제를 바꾼 뒤에는 마지막 요금제 결제부터 환불할 수 있습니다.',
  same_plan: '이미 쓰고 있는 요금제입니다.', bad_sig: '서명이 맞지 않습니다.',
  refund_nothing: '돌려드릴 금액이 없습니다. 이 결제로 받은 크레딧 값만큼 이미 쓰셨어요. 더 결제하지 않으려면 [해지하기]를 눌러 주세요. 이번 기간은 끝까지 쓸 수 있습니다.',
  stale_order: '다른 창에서 요금제가 바뀌어 이 결제는 멈췄습니다. 돈은 나가지 않았습니다. 요금표를 새로 보고 다시 골라 주세요.',
  card_bad: '새 카드를 확인하지 못했습니다. 카드 등록을 다시 해 주세요. 지금 카드는 그대로입니다.',
  points_used: '이미 쓴 포인트가 있는 충전은 환불할 수 없습니다. 작품 오류는 고객센터에 알려 주세요.',
};
const STATUS = { no_auth: 401, bad_code: 401, bad_request: 400, no_plan: 402, no_model: 403, no_credits: 402, too_big: 413, rate_limited: 429, wait: 429, daily_limit: 429, convert_failed: 502, ai_failed: 502, ai_empty: 502, refused: 422, not_found: 404, not_ready: 501, forbidden: 403, no_rights: 400, rejected_policy: 422, suspended: 403, no_space: 507, bad_hash: 400, bad_path: 400, missing_blob: 409, https_only: 403, bad_pass: 400, pass_used: 409, pass_late: 410, pass_active: 409, bad_google: 401, pay_failed: 402, pay_pending: 409, pay_closed: 503, pay_mismatch: 409, refund_late: 410, refund_order: 409, refund_nothing: 409, stale_order: 409, card_bad: 400, points_used: 409, same_plan: 409, bad_sig: 401, maintenance: 503, held: 403 };

// why: 거절 때 나도보드에 보여 줄 '누가·왜' { by: 'provider'|'nado'|'claude', provider?, reason, refund: 'refunded'|'not_charged' } (프롬프트 원문·개인정보 없음)
class ApiError extends Error { constructor(code, why) { super(MSG[code] || code); this.code = code; if (why) this.why = why; } }
const fail = (code, why) => { throw new ApiError(code, why); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const SCOPES = ['ai', 'cloud', 'cloud:read', 'points', 'pub', 'pay']; // pub: 나도보드 → 나도컷 게시, points: 나도컷 독자(포인트 충전·환불만), pay: 웹 결제 페이지(요금제 결제·해지·환불만, AI는 못 씀)
// 주소마다 필요한 권한 (최소 권한: 읽기 전용 기기는 cloud:read만 받는다)
const scopeFor = p => /^\/v1\/pay\b/.test(p) ? 'pay' : /^\/v1\/(ai|ikhim|jobs|loras|assets)\b/.test(p) ? 'ai' : /^\/v1\/points\b/.test(p) ? 'points' : null;
// ai 권한(나도보드)은 결제 창도 쓴다 (앱 안 [요금제·결제]의 확인·해지·환불)
const hasScope = (scopes, need) => scopes.includes(need) || (need === 'pay' && scopes.includes('ai'));
// 컷 그림 크기: 'WxH' 문자열 또는 { width, height }. 범위 밖이면 bad_request (pricing.IMAGE_SIZE)
function sizeOf(v) {
  const m = typeof v === 'string' ? /^(\d{2,4})\s*[xX×]\s*(\d{2,4})$/.exec(v.trim()) : null;
  const width = m ? +m[1] : v && typeof v === 'object' ? v.width : NaN, height = m ? +m[2] : v && typeof v === 'object' ? v.height : NaN;
  const L = pricing.IMAGE_SIZE;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < L.minSide || height < L.minSide || width > L.maxWidth || height > L.maxSide) fail('bad_request');
  if (Math.max(width / height, height / width) > L.maxRatio + 1e-9) fail('bad_request');
  return { width, height };
}
const isEmail = s => typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// policy: 그림·영상 사전 검사 (policy.js). alert: 운영자 알림 (미성년 관련은 1번에도, 일시 정지 때도). 실제는 메일·메신저
// cloud: 나도 클라우드(cloud/server.js). httpsOnly: 실제 서버는 켠다 (평문 HTTP 거절 + HSTS)
// adminKey: 이용권 발행용 관리자 키 (비밀값 NADO_ADMIN_KEY). 없으면 관리자 주소가 꺼진다
// google: 구글 로그인 확인기(google.js). 실제 서버는 구글 로그인만 받는다. emailLogin: 이메일 확인 코드 로그인(개발·시험용, 기본은 dev일 때만)
// payProvider: 결제 대행사 어댑터(payments/mock.js·portone.js). 없으면 결제 주소가 꺼진다
// 계정 키(u.email 칸)는 구글 계정이면 'g:<구글 sub>'. 화면에 보여 줄 이메일은 u.shownEmail
// balances: 공급사 잔액 API { wavespeed: async () => 달러 } (funds.js)
function createApp({ balances = {}, store, providers, now = () => Date.now(), dev = false, origins = [], sendCode = null, policy = createPolicy(), cloud = null, httpsOnly = false, adminKey = '', google = null, emailLogin = dev, payProvider = null, paySealer = null, payNotify = undefined,
  admins = '', payGate = null, pub = null, downloads = null, version = '', resizeImage = null, // resizeImage: 컷 그림 크기로 줄이기·자르기 async ({type,data}, {width,height}) → {type,data} (worker.mjs: Cloudflare Images). 없으면 받은 그대로
  // version: 배포 버전 ID (worker.mjs가 CF_VERSION에서 넘김)
  // payGate: 시험에서만 true/false로 덮어씀 (기본: 시험 채널 + 실제 서버면 관리자 말고는 결제 닫음)
  // admins: 관리자 명단(비밀값 NADO_ADMINS, server/admin.js). pub: 나도컷 게시(pub/server.js) — 관리자 화면의 게시 막기용
  alert = ev => console.warn('[나도 AI 정책 알림]', JSON.stringify(ev)) }) {
  const busy = new Map(), recent = new Map();

  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
  const cors = req => {
    const o = req.headers.get('origin');
    // 시험판: 파일로 연 편집기(출처 null)와 아무 포트의 localhost도 허락. 실제 서버는 목록(nadotool.com)만.
    // 쿠키 없이 Bearer 토큰만 쓰므로 null 출처를 열어도 다른 페이지가 내 토큰을 얻지는 못한다.
    const devOk = dev && (o === 'null' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || ''));
    // max-age: 미리 묻기(OPTIONS) 답을 2시간 기억 → 요청마다 왕복 한 번 줄어듦 (한국에서 약 0.5초). expose: 결과물의 x-nado-* 머리를 화면이 읽게
    return o && (origins.includes(o) || devOk) ? { 'access-control-allow-origin': o, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'access-control-max-age': '7200', 'access-control-expose-headers': 'x-nado-model, x-nado-request, x-nado-rating, x-nado-created, x-nado-version', vary: 'origin' } : {};
  };
  const body = async req => { try { const b = await req.json(); if (b && typeof b === 'object') return b; } catch (e) { if (isTooBig(e)) fail('too_big'); } fail('bad_request'); };
  const isTooBig = e => !!e && (e.code === 'too_big' || isTooBig(e.cause)); // limits.js가 끊은 본문

  // 기기 토큰 확인. 쓸 때마다 기한을 30일로 늘리되 처음 로그인부터 90일은 넘지 않는다
  function session(req) {
    const m = /^Bearer (\S+)$/.exec(req.headers.get('authorization') || '');
    const hash = m && sha(m[1]), s = hash && store.getSession(hash);
    if (!s || s.expires < now()) fail('no_auth');
    adm.seen(s.email); // 지금 접속자 수 (관리자 화면, 메모리에만)
    const need = scopeFor(new URL(req.url).pathname);
    if (need && s.scopes && !hasScope(s.scopes, need)) fail('forbidden');
    const t = now();
    if (t - (s.lastUsed || 0) > 3600000) { // 한 시간에 한 번만 기록 (날짜만 보여 준다)
      const cap = (s.created || t) + LIMITS.sessionMax;
      store.setSession(hash, { ...s, lastUsed: t, expires: Math.max(s.expires, Math.min(t + LIMITS.sessionTtl, cap)) });
    }
    return { u: fresh(store.getUser(s.email)), s, hash };
  }
  const auth = req => session(req).u;
  const audit = (email, ev) => store.addAudit && store.addAudit({ at: now(), email, ...ev });
  const credits = email => store.balance(email);
  const book = createPriceBook({ store, fail }), prices = book.get; // 관리자가 고친 요금표 (없으면 pricing.js 기본값)
  if (cloud && cloud.usePlans) cloud.usePlans(() => prices().PLANS); // 클라우드 용량도 고친 요금표로
  const passes = createPasses({ store, now, fail, audit, adminKey, alert });
  // 실제 대행사는 빌링키를 잠글 키(paySealer, payments/seal.js)가 있어야 결제를 켠다. 시험(모의) 대행사는 없어도 됨
  if (payProvider && payProvider.name !== 'mock' && !paySealer) { console.warn('[나도 결제] NADO_PAY_KEY/NADO_CLOUD_KEY가 없어 결제를 끕니다 (빌링키를 잠글 수 없음)'); payProvider = null; }
  // 실결제 심사 전(시험 채널)의 실제 서버: 관리자 명단(NADO_ADMINS)만 결제해 볼 수 있다. dev(시험·내 PC)에서는 열어 둔다
  const payTesters = payProvider && (payGate ?? (payProvider.test && !dev)) ? new Set(parseAdmins(admins).map(a => String(a.email || '').toLowerCase()).filter(Boolean)) : null;
  const pay = payProvider ? createPayments({ store, now, fail, audit, alert, prices, testers: payTesters, provider: payProvider, ...(paySealer ? { sealer: paySealer } : {}), ...(payNotify ? { notify: payNotify } : {}) }) : null;
  const funds = store.getMeta ? createFunds({ store, now, alert, balances }) : null;
  // 작업 → 공급사 (원가 기록·잔액 알림용)
  const providerOf = task => /^(image|ikhim-sheet|ikhim-cut|ikhim-train)$/.test(task) ? 'fal' : task === 'video' ? 'wavespeed' : 'anthropic';
  // 헤비 업로더 한도: 하루(한국 시각 자정) 또는 주(가입한 때부터 7일) 단위로 allowance까지 채운다.
  // 남은 몫은 넘기지 않는다: 기간이 바뀌면 지난 기간 한도에서 남은 것을 거두고 새로 준다.
  // 한도를 먼저 쓴 것으로 셈한다 (기간 중에 산 추가 크레딧은 거두지 않음). 이용권을 쓰는 동안은 이용권이 크레딧을 준다
  function allowance(u) {
    const p = u && prices().PLANS[u.plan];
    if (!p || !p.allowance || u.pass || !(u.periodEnd > now())) return u;
    const len = p.period === 'week' ? 7 * DAY : DAY, origin = p.period === 'week' ? (u.subStart || 0) : -9 * 3600000;
    const key = Math.floor((now() - origin) / len);
    const a = u.allow;
    if (a && a.key === key && a.plan === u.plan) return u;
    let bal = store.balance(u.email);
    if (a) {
      const left = Math.max(0, Math.min(a.cap - (a.base - bal), a.cap, freeBalance(store, u.email, now()))); // 산 추가 크레딧은 거두지 않음
      if (left) { store.addLedger({ at: now(), email: u.email, kind: 'allowance_end', amount: -left, task: a.plan }); bal -= left; }
    }
    store.addLedger({ at: now(), email: u.email, kind: 'allowance', amount: p.allowance, task: u.plan });
    return store.upsertUser(u.email, { allow: { key, plan: u.plan, cap: p.allowance, base: bal + p.allowance } });
  }
  const fresh = u => allowance(passes.refresh(pay ? pay.sweepDue(u) : u)); // 추가 크레딧 기한 정리 → 이용권 → 헤비 한도
  const meOf = u => ({ email: u.shownEmail || u.email, plan: u.plan, periodEnd: u.periodEnd, credits: credits(u.email), pass: passes.status(u), limit: limitOf(u) });
  // 헤비 업로더: 이번 기간 한도와 다음에 채워지는 때
  function limitOf(u) {
    const p = prices().PLANS[u.plan];
    if (!p || !p.allowance || u.pass || !u.allow) return null;
    const len = p.period === 'week' ? 7 * DAY : DAY, origin = p.period === 'week' ? (u.subStart || 0) : -9 * 3600000;
    return { period: p.period, cap: p.allowance, episodes: p.episodes, kind: p.kind, next: (u.allow.key + 1) * len + origin };
  }

  // 유료 요금제는 기간 안에서만. 무료는 가입 체험 크레딧이 있는 만큼 (크레딧 검사가 막는다)
  function requirePlan(u) { if (u.plan !== 'free' && !(u.periodEnd > now())) fail('no_plan'); }

  // 사용자별 동시 요청·분당 요청 한도
  // 자리 하나를 잡고 놓는 함수를 돌려준다 (영상 작업은 끝날 때까지 자리를 잡고 있다)
  function takeSlot(email) {
    const t = now(), list = (recent.get(email) || []).filter(x => t - x < 60000);
    if (list.length >= LIMITS.perMinute || (busy.get(email) || 0) >= LIMITS.concurrent) fail('rate_limited');
    list.push(t); recent.set(email, list); busy.set(email, (busy.get(email) || 0) + 1);
    let done = false;
    return () => { if (!done) { done = true; busy.set(email, busy.get(email) - 1); } };
  }
  async function limited(email, fn) {
    const release = takeSlot(email);
    try { return await fn(); } finally { release(); }
  }
  // 내 결과물 중 그림만 (인물 기준 그림, 영상 첫 장면)
  // 편집기의 컷 그림처럼 서버에 없는 그림은 { type, data(base64) }로 바로 보내도 된다 (10MB까지)
  async function ownImage(u, id) {
    if (id && typeof id === 'object') {
      if (!/^image\/(png|jpeg|webp)$/.test(id.type) || typeof id.data !== 'string' || !id.data) fail('bad_request');
      if (id.data.length > 14e6) fail('too_big');
      return { type: id.type, data: id.data };
    }
    const a = typeof id === 'string' && await store.getAsset(id);
    if (!a || a.email !== u.email || !/^image\//.test(a.type)) fail('bad_request');
    return { type: a.type, data: a.data };
  }
  const running = new Set(); // 진행 중인 오래 걸리는 작업 (시험·종료 때 기다리기용)
  // 결과물에 메타데이터(모델·날짜·요청 ID·등급)를 함께 둔다. 내려받을 때 x-nado-* 머리로 준다
  // 실제 서버는 결과 파일을 R2에 두고 kv에는 메타데이터만 (store-kv.js). 보관 기간(LIMITS.assetDays)이 지난 결과는 저장할 때 함께 지운다
  const saveAsset = async (u, r, ctx = {}) => {
    const id = crypto.randomUUID();
    await store.putAsset(id, { email: u.email, type: r.type, data: r.data, at: now(), meta: { model: ctx.model || '', requestId: ctx.requestId || '', rating: ctx.rating || 'all' } });
    if (store.assetsOf && store.delAsset) {
      for (const old of store.assetsOf(u.email)) if (old.at < now() - LIMITS.assetDays * DAY) await store.delAsset(old.id);
    }
    return id;
  };
  // 정책: 등급(rating)은 기록·검수용이고 생성 상한은 늘 15세 수준. 걸리면 예약(hold) 전에 거절 → 크레딧 안 빠짐
  // 멈춤 횟수는 나도 정책 위반만 센다 (2026-12-01 대표 결정 "필터 거절은 빼": 공급사 안전 필터·Claude 거절(provider_filter)은 기록만, 크레딧은 어차피 돌려줌)
  // 관리자가 풀어 준(cleared) 거절도 세지 않는다
  const recentOf = email => store.policyLogOf(email).filter(r => r.at > now() - POLICY.window && !r.cleared && r.reason !== 'provider_filter');
  const recentRejects = email => recentOf(email).length;
  // 멈춤이 풀리는 때: 최근 거절이 한도 아래로 내려가는 시각
  const suspendedUntil = email => { const a = recentOf(email).map(r => r.at).sort((x, y) => x - y); return a.length >= POLICY.dailyLimit ? a[a.length - POLICY.dailyLimit] + POLICY.window : 0; };
  function reject(u, ctx, reason, why) {
    // 프롬프트 원문은 남기지 않는다 (요청 ID·계정·사유만). why: 누가 막았나·이유 코드
    store.addPolicyLog({ at: now(), email: u.email, task: ctx.task, requestId: ctx.requestId, rating: ctx.rating, reason, ...(why ? { by: why.by, provider: why.provider, code: why.reason } : {}) });
    const n = recentRejects(u.email);
    if (reason === 'minor' || n >= POLICY.dailyLimit) alert({ at: now(), email: u.email, task: ctx.task, requestId: ctx.requestId, rating: ctx.rating, reason, count: n, suspended: n >= POLICY.dailyLimit });
  }
  function gate(u, task, b, texts) {
    const rating = b.rating === undefined ? 'all' : b.rating;
    if (!RATINGS.includes(rating)) fail('bad_request');
    const ctx = { task, rating, requestId: typeof b.requestId === 'string' ? b.requestId.slice(0, 64) : '' };
    if (recentRejects(u.email) >= POLICY.dailyLimit) fail('suspended', { by: 'nado', reason: 'too_many_rejects', refund: 'not_charged', until: suspendedUntil(u.email), blocked: ['image', 'video'] });
    const held = adm.heldUntil(u.email); if (held) fail('held', { by: 'nado', reason: 'admin_hold', refund: 'not_charged', until: held, blocked: ['image', 'video'] }); // 관리자가 멈춤 (server/admin.js)
    for (const t of texts) { const hit = policy.check(t); if (hit) { const why = { by: 'nado', reason: hit.reason, refund: 'not_charged' }; reject(u, ctx, hit.reason, why); fail('rejected_policy', why); } }
    return ctx;
  }
  // 오래 걸리는 작업 (영상·익히기): 예약하고 바로 202. 끝나면 finish(결과)가 작업에 붙일 값을 돌려준다
  function startJob(u, task, price, run, finish, ctx) {
    if (credits(u.email) < price) fail('no_credits');
    const release = takeSlot(u.email);
    const id = crypto.randomUUID(), job = { email: u.email, task, status: 'running', at: now(), hold: price };
    store.putJob(id, job);
    const work = charge(u, task, price, async () => ({ ...(await run()), cost: price }), ctx, id)
      .then(async r => {
        // 결과를 저장하다 실패하면(예: 너무 큼) 쓴 크레딧을 돌려주고 실패로 둔다 (작업이 '진행 중'으로 멈추지 않게)
        let extra;
        try { extra = await finish(r); }
        catch (e) {
          console.error('[작업 결과 저장 실패]', task, e && e.message);
          store.addLedger({ at: now(), email: u.email, kind: 'refund', amount: r.cost, task, ref: id });
          return store.putJob(id, { ...job, status: 'failed', error: 'ai_failed', doneAt: now() });
        }
        return store.putJob(id, { ...job, status: 'done', cost: r.cost, doneAt: now(), ...extra });
      },
        e => store.putJob(id, { ...job, status: 'failed', error: e.code || 'ai_failed', doneAt: now(), ...(e.why ? { why: e.why } : {}) }))
      .finally(() => { release(); running.delete(work); });
    running.add(work);
    return { jobId: id, status: 'running', url: '/v1/jobs/' + id, hold: price };
  }
  // 학습 그림 한 장: 내 assetId | { id, caption } | { type, data, caption }
  async function trainImage(u, x) {
    const caption = x && typeof x === 'object' && x.caption !== undefined ? x.caption : '';
    if (typeof caption !== 'string' || caption.length > 500) fail('bad_request');
    const img = await ownImage(u, x && typeof x === 'object' && typeof x.id === 'string' ? x.id : x);
    return { ...img, caption };
  }

  // 같은 requestId는 한 번만 차감하고, 다시 오면 처음 결과를 그대로 돌려준다
  async function once(u, requestId, fn) {
    if (typeof requestId !== 'string' || !/^[\w-]{8,64}$/.test(requestId)) fail('bad_request');
    const key = u.email + ':' + requestId, prev = store.getRequest(key);
    if (prev) {
      if (!prev.pending) return prev.result;
      // 처리 중이면 '조금 뒤에'. 서버가 도중에 멈춰 15분 넘게 처리 중으로 남은 것은 실패로 끝내 준다
      // (안 그러면 같은 ID 재시도가 끝없이 wait. 저절로 다시 돌리지는 않는다: 이미 빠졌을 수도 있으니 사용자가 새로 누르게)
      if (now() - (prev.at || 0) < 15 * 60000) fail('wait');
      store.setRequest(key, null); fail('ai_failed');
    }
    store.setRequest(key, { pending: true, at: now() });
    try { const result = await fn(); store.setRequest(key, { result }); return result; }
    catch (e) { store.setRequest(key, null); throw e; } // 실패는 크레딧을 돌려줬으므로 같은 ID로 다시 보낼 수 있다
  }

  // 예약 → 호출 → 확정 / 돌려줌
  // 진행 중 예약 표시('hold:<ref>'): 서버(DO)가 도중에 다시 켜지면(배포·메모리 초과) 확정도 돌려줌도 못 한 예약이 남는다 → recover()가 돌려준다
  async function charge(u, task, hold, call, ctx, jobId) {
    if (credits(u.email) < hold) fail('no_credits');
    const ref = crypto.randomUUID();
    store.addLedger({ at: now(), email: u.email, kind: 'hold', amount: -hold, task, ref });
    store.setRequest('hold:' + ref, { email: u.email, task, hold, at: now(), ...(jobId ? { job: jobId } : {}) });
    let out;
    try { out = await call(); }
    catch (e) {
      store.addLedger({ at: now(), email: u.email, kind: 'refund', amount: hold, task, ref });
      store.setRequest('hold:' + ref, null);
      const prov = providerOf(task), why = e.code === 'refused' ? { by: prov === 'anthropic' ? 'claude' : 'provider', provider: prov, reason: e.reason || (prov === 'anthropic' ? 'REFUSAL' : 'SAFETY_FILTER'), refund: 'refunded' } : null;
      if (why && ctx) reject(u, ctx, 'provider_filter', why); // 공급사 안전 필터(예: IMAGE_SAFETY)·Claude 거절은 기록만 (멈춤 횟수에는 세지 않음)
      // 공급사 잔액 바닥: 사용자에게는 '점검 중'(환불됨), 관리자에게는 바로 알림
      if (e.code === 'no_funds') { if (funds) funds.outOfFunds(providerOf(task)); else alert({ at: now(), task, reason: 'out_of_funds' }); fail('maintenance'); }
      if (why) console.warn('[거절]', task, why.by, why.reason);
      else console.warn('[AI 실패]', task, e.code || '', String(e.message || '').slice(0, 300)); // 실패 이유를 운영 기록에 (원인 찾기용, 사용자 글은 남기지 않음)
      fail(e.code === 'refused' ? 'refused' : e.code === 'rate_limited' ? 'rate_limited' : e.code === 'ai_empty' ? 'ai_empty' : 'ai_failed', why || undefined);
    }
    if (funds && out.usd > 0) funds.record(providerOf(task), out.usd, u.email);
    const cost = Math.min(out.cost, hold); // 예약보다 더 빼지 않는다
    store.addLedger({ at: now(), email: u.email, kind: 'settle', amount: hold - cost, task, ref, cost });
    store.setRequest('hold:' + ref, null);
    return { ...out, cost };
  }
  // 남은 예약 돌려주기: 이 서버가 켜지기 전(bootAt)에 만든 예약은 모두(처리하던 서버가 없음), 켜진 뒤 것은 2시간 넘게 남은 것만.
  // 영상·익히기 작업이면 작업도 실패로 끝낸다(크레딧 돌려드림). DO가 켜질 때·1시간 알람 때 부른다
  const bootAt = now(), STUCK_MS = 2 * 3600000;
  function recover() {
    const out = { refunded: 0, credits: 0, jobs: 0 };
    for (const [ref, m] of store.requestsWith('hold:')) {
      if (!m || !(m.at < bootAt || now() - m.at > STUCK_MS)) continue;
      const done = store.ledgerOf(m.email, 5000).some(r => r.ref === ref && (r.kind === 'settle' || r.kind === 'refund'));
      if (!done && m.hold > 0) { store.addLedger({ at: now(), email: m.email, kind: 'refund', amount: m.hold, task: m.task, ref, why: 'server_restart' }); out.refunded++; out.credits += m.hold; }
      if (m.job) { const j = store.getJob(m.job); if (j && j.status === 'running') { store.putJob(m.job, { ...j, status: 'failed', error: 'ai_failed', doneAt: now(), why: { by: 'nado', reason: 'server_restart', refund: 'refunded' } }); out.jobs++; } }
      store.setRequest('hold:' + ref, null);
    }
    if (out.refunded || out.jobs) { console.warn('[남은 예약 돌려줌]', JSON.stringify(out)); alert({ at: now(), task: 'recover', reason: 'server_restart', ...out }); }
    return out;
  }

  // 로그인 한 번 = 기기 하나 = 토큰 하나. 기기 이름은 사용자가 보는 이름일 뿐 (기기 고유번호는 받지 않는다)
  function openSession(key, shownEmail, b) {
    const device = typeof b.device === 'string' && b.device.trim() ? b.device.trim().slice(0, 40) : '이름 없는 기기';
    const scopes = Array.isArray(b.scopes) && b.scopes.length ? b.scopes : ['ai', 'cloud'];
    if (!scopes.every(x => SCOPES.includes(x))) fail('bad_request');
    let u = fresh(store.getUser(key));
    if (!u) { // 처음 가입: 체험 크레딧 한 번
      u = store.upsertUser(key, shownEmail ? { shownEmail } : {});
      const trial = prices().PLANS.free.trialCredits;
      if (trial) store.addLedger({ at: now(), email: key, kind: 'trial', amount: trial, task: 'free' });
    } else if (shownEmail && u.shownEmail !== shownEmail) u = store.upsertUser(key, { shownEmail }); // 구글 이메일이 바뀌면 보여 주는 이메일만 바꾼다
    const token = crypto.randomBytes(32).toString('base64url'), deviceId = crypto.randomUUID();
    store.setSession(sha(token), { email: key, expires: now() + LIMITS.sessionTtl, created: now(), lastUsed: now(), deviceId, device, scopes });
    audit(key, { kind: 'login', device });
    return json({ token, user: meOf(u), deviceId });
  }

  const routes = {
    'POST /v1/auth/start': async req => {
      if (!emailLogin) fail('not_found'); // 실제 서버는 구글 로그인만
      const { email: raw } = await body(req), email = String(raw || '').trim().toLowerCase();
      if (!isEmail(email)) fail('bad_request');
      const old = store.getCode(email);
      if (old && now() - old.sentAt < LIMITS.codeGap) fail('wait');
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      store.setCode(email, { hash: sha(email + ':' + code), sentAt: now(), tries: 0 });
      if (sendCode) await sendCode(email, code);
      return json(dev ? { ok: true, devCode: code } : { ok: true });
    },
    'POST /v1/auth/verify': async req => {
      if (!emailLogin) fail('not_found');
      const b = await body(req), email = String(b.email || '').trim().toLowerCase(), rec = store.getCode(email);
      if (!rec || now() - rec.sentAt > LIMITS.codeTtl) fail('bad_code');
      if (sha(email + ':' + String(b.code)) !== rec.hash) {
        rec.tries++;
        if (rec.tries >= LIMITS.codeTries) store.delCode(email); else store.setCode(email, rec);
        fail('bad_code');
      }
      store.delCode(email);
      return openSession(email, '', b);
    },
    // 구글 로그인: 웹·안드로이드는 { idToken }, 데스크톱은 { code, verifier, redirectUri } (시스템 브라우저 + PKCE + 루프백)
    'POST /v1/auth/google': async req => {
      if (!google) fail('not_ready');
      const b = await body(req);
      let g;
      try { g = b.idToken ? await google.verifyIdToken(b.idToken) : await google.exchangeDesktop(b); }
      catch (e) { if (e.code === 'bad_google') fail('bad_google'); throw e; }
      return openSession('g:' + g.sub, g.email, b);
    },
    'POST /v1/auth/logout': async req => {
      store.delSession(session(req).hash);
      return json({ ok: true });
    },
    // 모든 기기에서 로그아웃 (이 기기 포함)
    'POST /v1/auth/logout-all': async req => {
      const { u } = session(req);
      for (const [h] of store.sessionsOf(u.email)) store.delSession(h);
      audit(u.email, { kind: 'logout_all' });
      return json({ ok: true });
    },
    // 내 기기 목록: 이름·마지막 사용 날짜만
    'GET /v1/devices': async req => {
      const { u, s } = session(req);
      return json({ items: store.sessionsOf(u.email).filter(([, x]) => x.expires >= now())
        .map(([, x]) => ({ id: x.deviceId || '', name: x.device || '이름 없는 기기', lastUsed: x.lastUsed || x.created || 0, scopes: x.scopes || ['ai', 'cloud'], current: x.deviceId === s.deviceId })) });
    },
    // 보안 기록: 로그인·기기 해제·작품 지우기·되살리기
    'GET /v1/audit': async req => {
      const { u } = session(req);
      return json({ items: store.auditOf(u.email, 100).map(({ email, ...r }) => r) });
    },
    // sessionEnds: 이 기기 로그인이 끝나는 때 (쓰면 30일씩 늘지만 처음 로그인부터 90일 상한). 편집기가 7일 전에 알림
    'GET /v1/me': async req => { const { u, hash } = session(req), s = store.getSession(hash); return json({ ...meOf(u), sessionEnds: s.created ? Math.min(s.expires, s.created + LIMITS.sessionMax) : s.expires }); },
    // 상태 확인 (로그인 없이, 돈·개인정보 없음): 감시·배포 확인용. version = Cloudflare 배포 버전 ID(server/OPS.md)
    // 앱 새 판 알림 (2026-12-04 대표님: 시험 사용자들에게 업데이트 알리기). 로그인 없이 읽음, 1분 캐시. 태블릿 tablet-shim.js checkUpdate가 code를 비교한다
    // ?app=tablet|pc → { version, code, url, notes, notesEn, force } · app 없이 → { tablet, pc }. 관리자가 정하기 전에는 code 0(알림 없음), url은 내려받기 주소(NADO_DOWNLOADS)
    'GET /v1/app/latest': async (req, url) => {
      const app = url.searchParams.get('app'), all = appLatest();
      if (app !== null && !APPS.includes(app)) fail('bad_request');
      return json(app ? all[app] : all, 200, { 'cache-control': 'public, max-age=60' });
    },
    'GET /v1/admin/app-latest': async req => { passes.admin(req); return json(appLatest()); },
    // 바꾸기는 대표(owner)·관리자 키만: 모든 사용자에게 '꼭 받아야 하는 판'을 띄울 수 있으므로
    'POST /v1/admin/app-latest': async req => {
      const w = passes.admin(req);
      if (w && w.role !== 'owner') fail('forbidden');
      const b = await body(req), app = b.app;
      if (!APPS.includes(app)) fail('bad_request');
      const s = (v, n) => v === undefined || v === null ? '' : typeof v === 'string' && v.length <= n ? v.trim() : fail('bad_request');
      const rec = { version: s(b.version, 20), code: Number(b.code), url: s(b.url, 300), notes: s(b.notes, 500), notesEn: s(b.notesEn, 500), force: b.force === true, at: now() };
      if (rec.version && !/^[\w.+-]+$/.test(rec.version)) fail('bad_request');
      if (!Number.isInteger(rec.code) || rec.code < 0 || rec.code > 2e9) fail('bad_request');
      if (rec.url && !APP_URL_OK.test(rec.url)) fail('bad_request'); // https·나도·GitHub 주소만 (태블릿도 같은 규칙으로 거름)
      store.setMeta('app:latest:' + app, rec);
      audit(w ? w.actor || 'admin' : 'admin-key', { kind: 'app_latest', app, version: rec.version, code: rec.code, force: rec.force });
      return json(appLatest()[app]);
    },
    'GET /v1/health': async () => json({ ok: true, version: version || 'local', at: now() }, 200, { 'cache-control': 'no-store', 'x-nado-version': version || 'local' }),
    // 내 AI 결과물 목록 (최신순, 보관 180일). 앱이 꺼지거나 다시 깔려 저장 전 그림을 잃었을 때 다시 받기. 내 계정 것만
    'GET /v1/assets': async (req, url) => {
      const u = auth(req), since = +url.searchParams.get('since') || 0, limit = Math.min(500, Math.max(1, +url.searchParams.get('limit') || 200));
      const list = store.assetsOf(u.email).filter(a => a.at >= since).sort((a, b) => b.at - a.at).slice(0, limit);
      return json({ items: list.map(a => { const m = (store.assetMeta && store.assetMeta(a.id)) || {}; return m.email && m.email !== u.email ? null : { id: a.id, at: a.at, type: m.type || '', size: m.size ?? null, model: (m.meta || {}).model || '', url: '/v1/assets/' + a.id }; }).filter(Boolean), keepDays: LIMITS.assetDays });
    },
    'GET /v1/pricing': async () => { const P = prices(); return json({ payClosed: !!payTesters, plans: P.PLANS, episode: P.EPISODE, packs: P.PACKS, text: pricing.TEXT, textModels: pricing.TEXT_MODELS, imageTiers: pricing.IMAGE_TIERS, imageSized: pricing.IMAGE_SIZED, imageSize: pricing.IMAGE_SIZE, imageProviders: pricing.IMAGE_PROVIDERS, videoTiers: pricing.VIDEO_TIERS, video: pricing.VIDEO, videoOnHold: pricing.VIDEO_ON_HOLD, ikhim: pricing.IKHIM, ratings: RATINGS }); },
    'GET /v1/usage': async (req, url) => {
      const u = auth(req), limit = Math.min(200, Math.max(1, +url.searchParams.get('limit') || 50));
      return json({ items: store.ledgerOf(u.email, limit).map(({ at, kind, amount, task, cost }) => ({ at, kind, amount, task, cost })) });
    },
    'POST /v1/ai/text': async req => {
      const u = auth(req); requirePlan(u);
      const b = await body(req);
      const task = SYSTEM[b.task] ? b.task : 'free', model = b.model || pricing.TEXT.defaultModel;
      if (!pricing.TEXT_MODELS[model]) fail('bad_request');
      if (!(pricing.PLANS[u.plan]?.models || []).includes(model)) fail('no_model');
      if (typeof b.input !== 'string' || !b.input) fail('bad_request');
      const images = Array.isArray(b.images) ? b.images : [];
      if (b.input.length > LIMITS.inputChars || images.length > LIMITS.images) fail('too_big');
      if (images.some(im => !/^image\/(png|jpeg|webp|gif)$/.test(im?.type) || typeof im.data !== 'string')) fail('bad_request');
      const maxTokens = Math.min(pricing.TEXT.maxMaxTokens, Math.max(1, +b.maxTokens || pricing.TEXT.defaultMaxTokens)) + (pricing.TEXT.thinkRoom || 0); // 글 몫 + 생각 몫
      const result = await once(u, b.requestId, () => limited(u.email, async () => {
        const r = await charge(u, task, pricing.textHold(model, SYSTEM[task].length + b.input.length, maxTokens, images.length), async () => {
          const out = await providers.text.text({ model: pricing.TEXT_MODELS[model].id, system: SYSTEM[task], input: b.input, images, maxTokens });
          // 빈 답(생각만 하고 글이 없음 등)은 성공으로 치지 않는다 → 크레딧을 돌려주고 ai_empty (화면이 '다 됐어요'로 끝나지 않게)
          if (!String(out.text || '').trim()) { console.warn('[빈 답]', task, model, JSON.stringify(out.usage || {}), out.stop || ''); throw Object.assign(new Error('empty'), { code: 'ai_empty' }); }
          return { ...out, cost: pricing.textCost(model, out.usage), usd: pricing.textUsd(model, out.usage) };
        });
        return { text: r.text, truncated: !!r.truncated, model, cost: r.cost, credits: credits(u.email) };
      }));
      return json(result);
    },
    'POST /v1/ai/image': async req => {
      const u = auth(req); requirePlan(u);
      const b = await body(req), tier = b.tier || 'standard', ctx = gate(u, 'image', b, [b.prompt]);
      if (!pricing.imageCost(tier) || typeof b.prompt !== 'string' || !b.prompt) fail('bad_request');
      if (b.prompt.length > 20000) fail('too_big');
      // lora: 익힌 캐릭터·화풍 [{ id, scale? }] → Klein LoRA 모델, 익힌 컷 값. 내 LoRA만 쓸 수 있다
      let loras = null;
      if (b.lora !== undefined) {
        if (!Array.isArray(b.lora) || !b.lora.length || b.lora.length > pricing.IKHIM.maxLoras) fail('bad_request');
        loras = b.lora.map(x => {
          const l = x && typeof x.id === 'string' && store.getLora(x.id), scale = x?.scale ?? 1;
          if (!l) fail('not_found');
          if (l.email !== u.email) fail('forbidden');
          if (typeof scale !== 'number' || !(scale >= 0 && scale <= 2)) fail('bad_request');
          return { type: l.file.type, data: l.file.data, scale, trigger: l.trigger };
        });
      }
      // size: 컷 그림 크기 'WxH'(예 800x2844) → 공급사에 비율 맞춰 크게 요청하고 받은 뒤 그 크기로 줄이기·가운데 자르기
      const want = b.size === undefined || b.size === null || b.size === '' ? null : sizeOf(b.size);
      // 공급사를 안 고르면 등급의 기본 공급사. 기본 공급사가 아직 연결 안 됐으면 not_ready
      // 고른 공급사(b.provider)는 어느 등급의 기본 공급사여야 하고, 값은 고른 등급 값과 그 공급사를 쓰는 가장 싼 등급 값 중 비싼 쪽 (보안 점검 12-04: 미리보기 값에 Nano Banana 2 막기). 시험판(dev)만 모의 공급사 허용
      const model = loras ? pricing.IKHIM.cutProvider : b.provider || pricing.IMAGE_PROVIDERS[tier];
      const tierOf = Object.keys(pricing.IMAGE_PROVIDERS).filter(t => pricing.IMAGE_PROVIDERS[t] === model);
      if (b.provider !== undefined && !loras && (typeof b.provider !== 'string' || (!tierOf.length && !dev))) fail('bad_request');
      const price = loras ? pricing.IKHIM.cut : Math.max(pricing.imageCost(tier, !!want), tierOf.length ? Math.min(...tierOf.map(t => pricing.imageCost(t, !!want))) : 0);
      const prov = providers.image && Object.hasOwn(providers.image, model) ? providers.image[model] : null;
      if (!prov || typeof prov.image !== 'function') fail(b.provider && !loras ? 'bad_request' : 'not_ready');
      // refs: 인물 기준 그림 (내 결과물 assetId, 최대 4장) → 공급사 edit 방식으로 인물 일관성
      if (b.refs !== undefined && (!Array.isArray(b.refs) || b.refs.length > 4)) fail('bad_request');
      const refs = await Promise.all((b.refs || []).map(id => ownImage(u, id)));
      // 트리거 단어는 서버가 정해 두었다가 프롬프트 앞에 붙인다 (작가는 몰라도 됨)
      const prompt = loras ? loras.map(l => l.trigger).join(', ') + ', ' + b.prompt : b.prompt;
      const result = await once(u, b.requestId, () => limited(u.email, async () => {
        const mctx = { ...ctx, model };
        const usdKey = want && mctx.model === 'nano-banana-2' ? 'nano-banana-2@2K' : mctx.model; // 크기를 고르면 Nano Banana 2는 2K
        let resized = false;
        const r = await charge(u, loras ? 'ikhim-cut' : 'image', price, async () => {
          let img = await prov.image({ prompt, tier, refs, ...(want ? { want } : {}), ...(loras ? { loras } : {}) });
          // 줄이기가 실패해도 그림은 이미 만들어졌으므로 받은 그대로 준다 (크레딧은 정상 차감)
          if (want && resizeImage) { try { const x = await resizeImage(img, want); if (x && x.data) { img = { ...img, type: x.type, data: x.data }; resized = true; } } catch (e) { console.warn('[그림 크기 맞추기 실패]', e && e.message); } }
          return { ...img, cost: price, usd: pricing.PROVIDER_USD[usdKey] || 0 };
        }, mctx);
        const id = await saveAsset(u, r, mctx);
        return { assetId: id, url: '/v1/assets/' + id, cost: r.cost, credits: credits(u.email), ...(want ? { size: want.width + 'x' + want.height, resized } : {}) };
      }));
      return json(result);
    },
    // 영상은 오래 걸린다 (MAGI-2 5초 영상에 약 3분). 바로 작업 ID를 돌려주고(202), 결과는 GET /v1/jobs/<id>로 받는다.
    'POST /v1/ai/video': async req => {
      const u = auth(req); requirePlan(u);
      const b = await body(req), tier = b.tier || 'fast', seconds = Math.round(+b.seconds || 5), ctx = gate(u, 'video', b, [b.prompt]);
      if (pricing.VIDEO_ON_HOLD.includes(tier)) fail('not_ready');
      if (!pricing.VIDEO_TIERS[tier] || typeof b.prompt !== 'string' || !b.prompt || seconds < pricing.VIDEO.minSeconds || seconds > pricing.VIDEO.maxSeconds) fail('bad_request');
      if (!pricing.PLANS[u.plan]?.video) fail('no_model');
      const vmodel = b.provider || 'magi-2';
      if (typeof vmodel !== 'string') fail('bad_request');
      const prov = providers.video && Object.hasOwn(providers.video, vmodel) ? providers.video[vmodel] : null;
      if (!prov || typeof prov.video !== 'function') fail('not_ready'); // 공급사 연결 전
      if (b.prompt.length > 15000) fail('too_big');
      // 그림 입력은 둘 중 하나: image(첫 장면 1장) 또는 refs(인물 기준 그림 최대 10장)
      if ((b.image === undefined) === (b.refs === undefined)) fail('bad_request');
      if (b.refs !== undefined && (!Array.isArray(b.refs) || !b.refs.length || b.refs.length > pricing.VIDEO.maxRefs)) fail('bad_request');
      const pics = await Promise.all((b.refs || [b.image]).map(id => ownImage(u, id)));
      const price = pricing.videoCost(tier, seconds);
      const input = { prompt: b.prompt, tier, seconds, audio: b.audio !== false, ...(b.refs ? { refs: pics } : { image: pics[0] }) };
      const mctx = { ...ctx, model: vmodel };
      const result = await once(u, b.requestId, async () => startJob(u, 'video', price, () => prov.video(input).then(r => ({ ...r, usd: seconds * pricing.PROVIDER_USD['magi-2'] })), async r => ({ assetId: await saveAsset(u, r, mctx), seconds }), mctx));
      return json(result, 202);
    },
    // 영상 형식 바꾸기 (영상편집기 [영상 내보내기]). 무료(크레딧 안 받음) — 대신 계정당 하루 CONVERT.perDay번·dayBytes까지
    // 보내는 법 ① JSON { format, video: { type, data(base64) }, requestId } — 작은 영상 (base64 28MB까지)
    //         ② 큰 영상 — 본문에 영상 파일 그대로(content-type: video/mp4·video/webm·video/quicktime), 주소에 ?format=webm&requestId=… (40MB까지)
    // → 202 { jobId, status: 'running', url: '/v1/jobs/<id>' } → 끝나면 GET /v1/jobs/<id> 가 { url: '/v1/assets/<id>' }. 결과는 결과물 보관 규칙(180일)
    'POST /v1/convert': async (req, url) => {
      const u = auth(req);
      const conv = Object.values(providers.video || {}).find(p => p && typeof p.convert === 'function');
      if (!conv) fail('not_ready');
      const ct = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      let format, type, bytes, requestId;
      if (ct === 'application/json') {
        const b = await body(req), v = b.video;
        format = b.format; requestId = b.requestId;
        if (!v || typeof v !== 'object' || typeof v.data !== 'string' || !v.data) fail('bad_request');
        if (v.data.length > CONVERT.jsonMax) fail('too_big');
        type = v.type; bytes = Buffer.from(v.data, 'base64');
      } else {
        format = url.searchParams.get('format'); requestId = url.searchParams.get('requestId'); type = ct;
        if ((+req.headers.get('content-length') || 0) > CONVERT.maxBytes) fail('too_big');
        if (!CONVERT.inputs.includes(type)) fail('bad_request');
        bytes = new Uint8Array(await req.arrayBuffer());
      }
      if (!CONVERT.formats.includes(format) || !CONVERT.inputs.includes(type) || !bytes.length) fail('bad_request');
      if (bytes.length > CONVERT.maxBytes) fail('too_big');
      const result = await once(u, requestId, async () => {
        // 하루 한도 (한국 날짜 기준). 실패하면 센 것을 돌려놓는다
        const key = 'conv:' + u.email + ':' + new Date(now() + 9 * 3600000).toISOString().slice(0, 10);
        const day = store.getMeta(key) || { n: 0, bytes: 0 };
        if (day.n + 1 > CONVERT.perDay || day.bytes + bytes.length > CONVERT.dayBytes) fail('daily_limit');
        const release = takeSlot(u.email);
        store.setMeta(key, { n: day.n + 1, bytes: day.bytes + bytes.length });
        const undo = () => { const d = store.getMeta(key) || { n: 1, bytes: bytes.length }; store.setMeta(key, { n: Math.max(0, d.n - 1), bytes: Math.max(0, d.bytes - bytes.length) }); };
        const id = crypto.randomUUID(), job = { email: u.email, task: 'convert', status: 'running', at: now(), hold: 0, format };
        store.putJob(id, job);
        store.setRequest('hold:conv-' + id, { email: u.email, task: 'convert', hold: 0, at: now(), job: id }); // 서버가 다시 켜지면 recover()가 실패로 끝냄
        const work = conv.convert({ bytes, type, format })
          .then(async r => {
            const assetId = await saveAsset(u, r, { model: 'video-converter', requestId });
            store.putJob(id, { ...job, status: 'done', cost: 0, doneAt: now(), assetId });
          })
          .catch(e => { console.error('[형식 바꾸기 실패]', e && e.message); undo(); store.putJob(id, { ...job, status: 'failed', error: 'convert_failed', doneAt: now() }); })
          .finally(() => { release(); running.delete(work); store.setRequest('hold:conv-' + id, null); });
        running.add(work);
        return { jobId: id, status: 'running', url: '/v1/jobs/' + id };
      });
      return json(result, 202);
    },
    // 나도 익힘 1: 기준 그림 1장 → 같은 인물 시트 12장 (학습 재료). 동시에 그리고, 한 장이라도 실패하면 전액 돌려줌
    'POST /v1/ikhim/sheet': async req => {
      const u = auth(req); requirePlan(u);
      const b = await body(req), ref = await ownImage(u, b.ref), desc = b.desc === undefined ? '' : b.desc, ctx = { ...gate(u, 'ikhim-sheet', b, [desc]), model: pricing.IKHIM.sheetProvider };
      if (typeof desc !== 'string' || desc.length > 2000) fail('bad_request');
      const prov = providers.image?.[pricing.IKHIM.sheetProvider];
      if (!prov) fail('not_ready');
      const lead = 'The same character as in the reference image, keep the face, hair and outfit identical. ' + (desc ? desc + '. ' : '');
      const result = await once(u, b.requestId, () => limited(u.email, async () => {
        const r = await charge(u, 'ikhim-sheet', pricing.IKHIM.sheet, async () => ({
          pics: await Promise.all(SHEET_VIEWS.slice(0, pricing.IKHIM.sheetImages).map(([p]) => prov.image({ prompt: lead + p, tier: 'standard', refs: [ref] }))),
          cost: pricing.IKHIM.sheet, usd: pricing.PROVIDER_USD[pricing.IKHIM.sheetProvider] * pricing.IKHIM.sheetImages,
        }), ctx);
        const images = await Promise.all(r.pics.map(async (p, i) => { const id = await saveAsset(u, p, ctx); return { assetId: id, url: '/v1/assets/' + id, caption: SHEET_VIEWS[i][1] }; }));
        return { images, cost: r.cost, credits: credits(u.email) };
      }));
      return json(result);
    },
    // 나도 익힘 2: 고른 그림 10~20장으로 LoRA 익히기 (약 6분 → 작업 방식). 끝나면 LoRA를 계정에 묶는다
    'POST /v1/ikhim/train': async req => {
      const u = auth(req); requirePlan(u);
      const b = await body(req), kind = b.kind || 'character', name = b.name === undefined ? '' : b.name, T = pricing.IKHIM;
      if (b.ownWork !== true) fail('no_rights'); // 남의 그림으로 학습 금지 (권리 확인)
      if (!T.kinds.includes(kind) || typeof name !== 'string' || name.length > 100) fail('bad_request');
      if (!Array.isArray(b.images) || b.images.length < T.trainImages.min || b.images.length > T.trainImages.max) fail('bad_request');
      const images = await Promise.all(b.images.map(x => trainImage(u, x)));
      const ctx = { ...gate(u, 'ikhim-train', b, [name, ...images.map(x => x.caption)]), model: T.trainProvider };
      if (images.reduce((n, x) => n + x.data.length, 0) > 80e6) fail('too_big');
      const prov = providers.train?.[T.trainProvider];
      if (!prov) fail('not_ready');
      const first = !store.ledgerOf(u.email, 1e9).some(r => r.task === 'ikhim-train' && r.kind === 'settle');
      const price = T.train - (first ? T.firstTrainDiscount : 0);
      const trigger = 'nado_' + crypto.randomBytes(3).toString('hex');
      const result = await once(u, b.requestId, async () => startJob(u, 'ikhim-train', price,
        () => prov.train({ images, trigger, kind, steps: 1000 }),
        r => { const id = crypto.randomUUID(); store.putLora(id, { email: u.email, kind, name, trigger, file: { type: r.type, data: r.data }, trainSet: images, at: now() }); return { loraId: id }; }, ctx));
      return json(result, 202);
    },
    // 이용권 코드 넣기 (AI를 쓸 수 있는 기기만)
    'POST /v1/pass/redeem': async req => {
      const { u, s } = session(req), b = await body(req);
      if (s.scopes && !s.scopes.includes('ai')) fail('forbidden');
      return json(meOf(passes.redeem(u, b.code)));
    },
    // 관리자: 이용권 발행(코드 원문은 이 응답에 한 번만)·목록·취소
    'POST /v1/admin/passes': async req => { passes.admin(req); return json(passes.issue(await body(req))); },
    // 쓴 사람 이메일은 대표(owner)만 그대로, 직원(staff)에게는 가린다 (보안 점검 12-04). 관리자 키(명령줄 도구)는 owner
    'GET /v1/admin/passes': async req => { const w = passes.admin(req), items = passes.list(); return json({ items: !w || w.role === 'owner' ? items : items.map(p => ({ ...p, usedBy: p.usedBy ? maskEmail(p.usedBy) : '' })) }); },
    // 관리자: 발행한 코드를 계정(보여 주는 구글 이메일)에 바로 붙이기. 화면에 코드 칸이 없는 앱을 쓰는 사람용
    'POST /v1/admin/passes/assign': async req => {
      passes.admin(req);
      const b = await body(req), email = String(b.email || '').trim().toLowerCase();
      const hits = store.users().filter(x => (x.shownEmail || x.email) === email);
      if (hits.length !== 1) fail('not_found'); // 그 이메일로 한 번이라도 로그인한 계정만
      const u = passes.redeem(fresh(hits[0]), b.code);
      audit(u.email, { kind: 'pass_assign' });
      return json(meOf(u));
    },
    // 관리자: 공급사 잔액·알림 보기, 충전한 뒤 잔액 적어 두기 (잔액 API가 없는 fal·Anthropic)
    // 관리자: 한 계정의 최근 거절 기록 (원문 없음: 때·작업·요청 ID·누가·이유)
    'GET /v1/admin/rejects': async (req, url) => { passes.admin(req); const email = String(url.searchParams.get('email') || '').toLowerCase(); if (!email) fail('bad_request'); const keys = [email, ...store.users().filter(x => (x.shownEmail || '').toLowerCase() === email).map(x => x.email)]; return json({ items: [...new Set(keys)].flatMap(k => store.policyLogOf(k)).sort((a, b) => b.at - a.at).slice(0, 50) }); },
    // 관리자: 멈춤 풀기 — 그 계정의 지금 거절 횟수를 0으로 (기록은 남기고 '풀어 줌' 표시)
    'POST /v1/admin/rejects/clear': async req => {
      passes.admin(req);
      const email = String((await body(req)).email || '').toLowerCase(); if (!email) fail('bad_request');
      const keys = [...new Set([email, ...store.users().filter(x => (x.shownEmail || '').toLowerCase() === email).map(x => x.email)])];
      for (const k of keys) store.clearPolicyLog(k, now());
      for (const k of keys) audit(k, { kind: 'admin_clear_rejects' });
      return json({ ok: true, accounts: keys.length, recent: keys.reduce((s, k) => s + recentRejects(k), 0) });
    },
    'GET /v1/admin/funds': async req => { passes.admin(req); if (!funds) fail('not_ready'); return json(await funds.status()); },
    'POST /v1/admin/funds': async req => {
      passes.admin(req); if (!funds) fail('not_ready');
      const b = await body(req);
      try { funds.setBalance(String(b.provider || ''), +b.usd, b.expiring ? { usd: +b.expiring.usd, at: +b.expiring.at } : null); } catch { fail('bad_request'); }
      return json(await funds.status());
    },
    'POST /v1/admin/passes/revoke': async req => { passes.admin(req); const b = await body(req); return json(passes.revoke(String(b.id || ''))); },
    'GET /v1/loras': async req => {
      const u = auth(req);
      return json({ loras: store.lorasOf(u.email).map(({ id, kind, name, at }) => ({ id, kind, name, at })) });
    },
  };

  // 관리자 화면 (server/admin.js): 관리자 명단 + OTP 세션·역할·감사 기록. 예전 관리자 주소도 관리자 세션을 받는다
  const adm = createAdmin({ admins, store, now, fail, json, body, audit, session, fresh, meOf, credits, recentRejects, suspendedUntil, pay, funds, keyAdmin: passes.admin, passes, book, pub, downloads, cloud });
  passes.admin = adm.check; Object.assign(routes, adm.routes);

  // 결제 (server/PAYMENT.md). 금액은 서버 값만, 결제 확인은 대행사에 다시 물어서, 같은 결제는 한 번만
  if (pay) Object.assign(routes, {
    'GET /v1/pay/status': async req => { const u = auth(req); return json({ ...pay.status(u), me: meOf(u) }); },
    'POST /v1/pay/quote': async req => { const u = auth(req), b = await body(req); return json(pay.quote(u, String(b.product || ''))); },
    'POST /v1/pay/checkout': async req => { const u = auth(req), b = await body(req); return json(pay.checkout(u, String(b.product || ''))); },
    'POST /v1/pay/confirm': async req => { const u = auth(req), b = await body(req); const r = await pay.confirm(u, b); return json({ ...r, me: meOf(fresh(store.getUser(u.email))) }); },
    'POST /v1/pay/cancel': async req => { const u = auth(req); pay.cancel(u); return json(pay.status(store.getUser(u.email))); },
    'POST /v1/pay/resume': async req => { const u = auth(req); pay.resume(u); return json(pay.status(store.getUser(u.email))); },
    'POST /v1/pay/price-ok': async req => { const u = auth(req); pay.priceOk(u); return json(pay.status(store.getUser(u.email))); }, // 올린 요금 동의 (30일 전 안내 뒤)
    'POST /v1/pay/refund-quote': async req => { const u = auth(req), b = await body(req); return json(pay.refundQuote(u, b.orderId)); }, // 환불 금액 미리보기 (확인 창에 금액)
    'POST /v1/pay/card/start': async req => { const u = auth(req); return json(pay.cardStart(u)); }, // 카드 바꾸기 ①: 카드 등록창 값 (돈 안 나감)
    'POST /v1/pay/card': async req => { const u = auth(req), b = await body(req); const r = await pay.cardChange(u, b); return json({ ...r, ...pay.status(store.getUser(u.email)), me: meOf(fresh(store.getUser(u.email))) }); }, // 카드 바꾸기 ②: 새 빌링키 확인·저장 (밀린 결제는 바로 다시)
    'POST /v1/pay/refund': async req => { const u = auth(req), b = await body(req); const r = await pay.refund(u, b.orderId); return json({ ...r, me: meOf(fresh(store.getUser(u.email))) }); },
    // 대행사 → 서버. 로그인 없이 서명으로 확인 (본문은 서명 확인을 위해 글자 그대로 읽는다)
    'POST /v1/pay/webhook': async req => json(await pay.webhook(await req.text(), req.headers)),
    // 정기결제 갱신: 예약 실행(Workers cron)이 관리자 키로 부른다
    'POST /v1/admin/pay/renew': async req => { passes.admin(req); return json(await pay.renew()); },
    // 나도컷 독자 포인트 충전 (권한 points). 같은 주문·확인·환불 흐름, 상품은 points:* 만
    'GET /v1/points/status': async req => { const u = auth(req); return json(pay.pointsStatus(u)); },
    'POST /v1/points/checkout': async req => { const u = auth(req), b = await body(req), id = String(b.product || ''); if (!/^points:/.test(id)) fail('bad_request'); return json(pay.checkout(u, id)); },
    'POST /v1/points/confirm': async req => { const u = auth(req), b = await body(req), o = store.getOrder(String(b.orderId || '')); if (!o || !/^points:/.test(o.product)) fail('not_found'); await pay.confirm(u, { orderId: o.id }); return json(pay.pointsStatus(store.getUser(u.email))); },
    'POST /v1/points/refund': async req => { const u = auth(req), b = await body(req), o = store.getOrder(String(b.orderId || '')); if (!o || !/^points:/.test(o.product)) fail('not_found'); const r = await pay.refund(u, o.id); return json({ ...r, ...pay.pointsStatus(store.getUser(u.email)) }); },
  });

  // 시험판 + 모의 대행사 전용: 화면의 '시험 결제'가 결제창 대신 부른다 (자동결제는 카드 등록 흉내 → 빌링키, 일회 결제는 결제됨 표시)
  if (pay && dev && payProvider.name === 'mock') routes['POST /v1/dev/pay-test'] = async req => {
    const u = auth(req), b = await body(req);
    if (b.issueId) { const r = store.getRequest('card:' + String(b.issueId)); if (!r || r.email !== u.email) fail('not_found'); return json({ billingKey: payProvider.issueBillingKey(u.email) }); } // 카드 바꾸기 흉내
    const o = store.getOrder(String(b.orderId || ''));
    if (!o || o.email !== u.email) fail('not_found');
    if (pay.products()[o.product]?.recurring) return json({ billingKey: payProvider.issueBillingKey() });
    payProvider.pay(o.id, o.amount);
    return json({ ok: true });
  };

  // 시험판 전용: 구독 흉내 (실제는 결제사 웹훅이 한다)
  if (dev) routes['POST /v1/dev/subscribe'] = async req => {
    const u = auth(req), b = await body(req), plan = pricing.PLANS[b.plan] && b.plan !== 'free' ? b.plan : 'creator';
    store.upsertUser(u.email, { plan, periodEnd: now() + 30 * DAY, subStart: now() });
    const grant = pricing.PLANS[plan].monthlyCredits;
    if (grant) store.addLedger({ at: now(), email: u.email, kind: 'grant', amount: grant, task: plan });
    return json(meOf(fresh(store.getUser(u.email))));
  };

  // 내려받기 HEAD: 주소는 admin.js와 같은 규칙(DOWNLOADS 위에 downloads 옵션)으로. GET 주소가 열린 제품만 여기로 온다
  const dlTargets = (() => { const m = { ...DOWNLOADS }; try { Object.assign(m, typeof downloads === 'string' && downloads ? JSON.parse(downloads) : downloads || {}); } catch { } return m; })();
  const APPS = ['tablet', 'pc'], APP_URL_OK = /^https:\/\/([a-z0-9-]+\.)*(nadotool\.com|nadocut\.com|github\.com|githubusercontent\.com|workers\.dev)(\/|$)/i;
  function appLatest() {
    const out = {};
    for (const a of APPS) {
      const r = store.getMeta('app:latest:' + a) || {}, dl = /^https:\/\//.test(dlTargets[a] || '') ? dlTargets[a] : '';
      out[a] = { version: r.version || '', code: r.code || 0, url: r.url || dl, notes: r.notes || '', notesEn: r.notesEn || '', force: !!r.force };
    }
    return out;
  }
  const dlHead = (req, url) => { const t = dlTargets[url.pathname.slice(7)]; if (!t || !/^https:\/\//.test(t)) fail('not_found'); return new Response(null, { status: 302, headers: { location: t, 'cache-control': 'no-store' } }); };

  handle.recover = recover; // 남은 예약 돌려주기 (worker.mjs: DO가 켜질 때·알람)
  handle.renew = () => pay ? pay.renew() : null; // 정기결제 갱신 (예약 실행)
  handle.funds = funds; // Durable Object 알람이 1시간마다 funds.check()
  handle.idle = () => Promise.all([...running]); // 진행 중인 영상 작업이 모두 끝날 때까지
  return handle;
  async function handle(req) {
    const url = new URL(req.url), extra = cors(req);
    if (httpsOnly) extra['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: extra });
    { const lim = limitRequest(req, extra); if (lim.res) return lim.res; req = lim.req; } // 본문 크기 한도 (limits.js)
    // 실제 서버: 평문 HTTP 거절 (앞단 프록시가 붙인 x-forwarded-proto도 본다)
    if (httpsOnly && url.protocol !== 'https:' && req.headers.get('x-forwarded-proto') !== 'https') return json({ error: 'https_only', message: MSG.https_only }, 403, extra);
    try {
      let res;
      const asset = req.method === 'GET' && /^\/v1\/assets\/([\w-]+)$/.exec(url.pathname);
      const jobm = req.method === 'GET' && /^\/v1\/jobs\/([\w-]+)$/.exec(url.pathname);
      if (jobm) {
        const u = auth(req), j = store.getJob(jobm[1]);
        if (!j || j.email !== u.email) fail('not_found');
        const out = { jobId: jobm[1], status: j.status, credits: credits(u.email) };
        if (j.status === 'done') Object.assign(out, { cost: j.cost }, j.assetId ? { assetId: j.assetId, url: '/v1/assets/' + j.assetId } : {}, j.loraId ? { loraId: j.loraId } : {});
        if (j.status === 'failed') Object.assign(out, { error: j.error, message: MSG[j.error] || MSG.ai_failed }, j.why ? { why: j.why } : {});
        res = json(out);
      } else if (req.method === 'DELETE' && /^\/v1\/devices\/[\w-]+$/.test(url.pathname)) {
        // 기기 해제: 잃어버린 태블릿의 토큰을 바로 무효로
        const { u } = session(req), id = url.pathname.slice(12);
        const hit = store.sessionsOf(u.email).find(([, x]) => x.deviceId === id);
        if (!hit) fail('not_found');
        store.delSession(hit[0]);
        audit(u.email, { kind: 'device_revoke', device: hit[1].device });
        res = json({ ok: true });
      } else if (pub && /^\/v1\/pub\//.test(url.pathname)) {
        // 나도컷 게시 (pub/server.js): 공개 목록·화는 로그인 없이, 게시·작가 통계는 로그인. 조회수의 사람 구분은 pub 안에서 그날만 쓰는 해시로
        let ses; const tryS = () => { if (ses === undefined) { try { ses = session(req); } catch { ses = null; } } return ses; };
        res = await pub.handle(req, url, { json,
          auth: () => { const x = tryS(); if (!x) fail('no_auth'); return x.u; },
          can: need => { const x = tryS(); return !!x && (!x.s.scopes || x.s.scopes.includes(need)); },
          viewer: () => { const x = req.headers.get('authorization') ? tryS() : null; return x ? 'u:' + x.u.email : 'ip:' + (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || ''); } });
      } else if (cloud && /^\/v1\/cloud(\/|$)/.test(url.pathname)) {
        const { u, s } = session(req);
        res = await cloud.handle(req, url, { user: u, device: { id: s.deviceId || '', name: s.device || '이름 없는 기기' },
          can: need => !s.scopes || s.scopes.includes(need) || (need === 'cloud:read' && s.scopes.includes('cloud')),
          fail, json, body, audit: ev => audit(u.email, ev) });
      } else if (req.method === 'DELETE' && /^\/v1\/loras\/[\w-]+$/.test(url.pathname)) {
        // LoRA와 학습 그림을 함께 지운다
        const u = auth(req), id = url.pathname.slice(10), l = store.getLora(id);
        if (!l) fail('not_found');
        if (l.email !== u.email) fail('forbidden');
        store.delLora(id);
        res = json({ ok: true });
      } else if (asset) {
        const u = auth(req), a = await store.getAsset(asset[1]);
        if (!a || a.email !== u.email) fail('not_found');
        const m = a.meta || {};
        res = new Response(Buffer.from(a.data, 'base64'), { headers: { 'content-type': a.type, 'x-nado-model': m.model || '', 'x-nado-request': m.requestId || '', 'x-nado-rating': m.rating || 'all', 'x-nado-created': new Date(a.at).toISOString() } });
      } else {
        // HEAD /v1/dl/<제품>: GET처럼 302로 넘기되 나라는 세지 않는다 (링크 검사·미리 읽기가 내려받기 수를 부풀리지 않게)
        const fn = req.method === 'HEAD' && /^\/v1\/dl\/[a-z0-9-]{1,20}$/.test(url.pathname) && routes['GET ' + url.pathname] ? dlHead : routes[req.method + ' ' + url.pathname];
        if (!fn) fail('not_found');
        res = await fn(req, url);
      }
      for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
      return res;
    } catch (e) {
      if (!(e instanceof ApiError)) { console.error(e); adm.error(req, e); return json({ error: 'server', message: '서버 오류' }, 500, extra); }
      return json({ error: e.code, message: e.message, ...(e.why ? { why: e.why } : {}) }, STATUS[e.code] || 400, extra);
    }
  }
}

module.exports = { createApp, LIMITS, SYSTEM, CONVERT };
