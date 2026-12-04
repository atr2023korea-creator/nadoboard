// 나도 AI 이용권 발행 도구 (관리자만). 관리자 키는 환경 변수 NADO_ADMIN_KEY 또는 이 컴퓨터의 잠근 예비본(secret.js)에서 읽는다.
//   node server/tools/pass.js issue --type lifetime --count 3 --note "회사 작가"     평생권 (기본: 이용권 요금제, 월 2700 크레딧)
//   node server/tools/pass.js issue --type days --count 10 --days 3 --credits 300     기간권 (기본: 이용권 요금제, 3일, 300 크레딧)
//   node server/tools/pass.js issue --type days --plan basic --days 365 --credits 250 --monthly    매달 채우는 기간권 (받을 때 250, 30일마다 250까지 다시 채움, 365일 뒤 끝)
//        공통 선택: --redeem-days 30 (코드를 넣어야 하는 기한, 일)  --plan creator  --api https://...
//   node server/tools/pass.js issue --type owner --note "대표"                        대표 무제한권 (하나만)
//   node server/tools/pass.js issue --type free --count 20 --days 14 --daily 300 --note "베타"   자유이용권 (크레딧 무제한, --days 0 = 끝 없음, --daily 0 = 하루 한도 없음)
//   node server/tools/pass.js assign --code NADO-… --email a@b.com   코드를 그 구글 계정에 바로 붙이기 (그 메일로 한 번 로그인한 뒤)
//   node server/tools/pass.js list                 발행한 이용권 목록 (코드 원문은 없음, 끝 4글자만)
//   node server/tools/pass.js extend <id> <id> … --redeem-days 1827 [--days 1827]   안 쓴 이용권의 넣는 기한을 발행일부터 N일로 (최대 1827일 = 5년). --days는 기간권의 쓸 수 있는 날
//        번호가 많으면 --ids a,b,c 로도. 이미 쓰는 기간권은 --days가 있으면 받은 날부터 다시 계산, 취소된 것은 그대로
//   node server/tools/pass.js revoke <id>          취소 (안 쓴 코드는 못 쓰게, 쓴 이용권은 바로 끝남)
// 코드 원문은 발행할 때 이 화면에 한 번만 나온다. 서버에는 해시만 있어 다시 볼 수 없다.
'use strict';
const secret = require('./secret');

const FLAGS = ['monthly']; // 값 없이 쓰는 스위치
function parse(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (FLAGS.includes(a.slice(2)) && a.startsWith('--')) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = argv[++i];
    else o._.push(a);
  }
  return o;
}
const day = t => new Date(t).toLocaleDateString('ko-KR');
const TYPE = { lifetime: '평생권', days: '기간권', owner: '대표 무제한권', free: '자유이용권' }, STATE = { ready: '안 씀', used: '사용 중', revoked: '취소됨', expired: '기한 지남' };

async function main(argv, { fetch = globalThis.fetch, log = console.log, key = null } = {}) {
  const o = parse(argv), [cmd, arg] = o._;
  const api = (o.api || process.env.NADO_API || 'http://localhost:8787').replace(/\/$/, '');
  if (!/^https:\/\//.test(api) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)) throw new Error('보안 주소(https)만 쓸 수 있습니다: ' + api);
  const k = key || secret.read('NADO_ADMIN_KEY');
  if (!k) throw new Error('관리자 키가 없습니다. node server/tools/secret.js make NADO_ADMIN_KEY 로 먼저 만들어 주세요.');
  const call = async (method, p, body) => {
    const r = await fetch(api + p, { method, headers: { authorization: 'Admin ' + k, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || ('서버 오류 ' + r.status));
    return j;
  };
  const num = v => v === undefined ? undefined : +v;
  if (cmd === 'issue') {
    const r = await call('POST', '/v1/admin/passes', { type: o.type, count: num(o.count), days: num(o.days), daily: num(o.daily), credits: num(o.credits), plan: o.plan, redeemDays: num(o.redeemDays), note: o.note, ...(o.monthly ? { monthly: true } : {}) });
    log(`${TYPE[r.type]} ${r.codes.length}개 (${r.plan}, ${r.type === 'owner' ? '크레딧 무제한' : r.type === 'free' ? (r.days ? r.days + '일' : '끝 없음') + ' · 크레딧 무제한' + (r.daily ? '(하루 ' + r.daily + ')' : '') : r.type === 'lifetime' ? '매달 ' + r.credits + ' 크레딧' : r.monthly ? r.days + '일 · 매달 ' + r.credits + ' 크레딧' : r.days + '일 · ' + r.credits + ' 크레딧'}) — ${day(r.redeemBy)}까지 넣어야 합니다.`);
    log('※ 코드는 지금 한 번만 보입니다. 받을 사람에게 바로 전해 주세요.');
    for (const c of r.codes) log(`  ${c.code}   (번호 ${c.id})`);
    return r;
  }
  if (cmd === 'list') {
    const r = await call('GET', '/v1/admin/passes');
    if (!r.items.length) log('발행한 이용권이 없습니다.');
    for (const p of r.items) log(`${p.id}  ${TYPE[p.type]}${p.type === 'days' ? '(' + p.days + '일 · ' + (p.monthly ? '매달 ' : '') + p.credits + ')' : ''}  …${p.tail}  ${STATE[p.status]}${p.usedBy ? '  ' + p.usedBy : ''}  ${p.note}  (발행 ${day(p.createdAt)})`);
    return r;
  }
  if (cmd === 'assign') {
    if (!o.code || !o.email) throw new Error('쓰는 법: pass.js assign --code NADO-… --email 구글메일');
    const r = await call('POST', '/v1/admin/passes/assign', { code: o.code, email: o.email });
    log(`${r.email} 계정에 이용권을 붙였습니다. (${r.pass && r.pass.unlimited ? '크레딧 무제한' : '크레딧 ' + r.credits})`);
    return r;
  }
  if (cmd === 'revoke') {
    if (!arg) throw new Error('취소할 번호를 써 주세요: pass.js revoke <번호>');
    const r = await call('POST', '/v1/admin/passes/revoke', { id: arg });
    log(`${r.id} 취소했습니다.${r.usedBy ? ' (' + r.usedBy + ' 계정의 이용권이 끝났습니다)' : ''}`);
    return r;
  }
  if (cmd === 'extend') {
    const ids = [...o._.slice(1), ...String(o.ids || '').split(/[\s,]+/)].filter(Boolean);
    if (!ids.length || !o.redeemDays) throw new Error('쓰는 법: pass.js extend <번호> <번호> … --redeem-days 1827 [--days 1827]');
    const r = await call('POST', '/v1/admin/passes/extend', { ids, redeemDays: num(o.redeemDays), ...(o.days ? { days: num(o.days) } : {}) });
    log(`${r.updated.length}개의 넣는 기한을 늘렸습니다.`);
    for (const p of r.updated) log(p.until ? `  ${p.id}  ${TYPE[p.type]}  쓰는 중 → 받은 날부터 ${p.days}일, ${day(p.until)}까지 사용` : `  ${p.id}  ${TYPE[p.type]}  ${day(p.redeemBy)}까지 넣기${p.type === 'days' ? '  (쓸 수 있는 날 ' + p.days + '일)' : ''}`);
    for (const s of r.skipped) log(`  ${s.id}  그대로 (${s.why === 'used' ? '이미 씀, --days 없음' : '취소됨'})`);
    for (const id of r.notFound) log(`  ${id}  없는 번호`);
    return r;
  }
  throw new Error('issue | assign | list | extend | revoke 중 하나를 써 주세요.');
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { main, parse };
