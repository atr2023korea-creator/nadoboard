// 공급사 잔액 보기·적어 두기 (관리자). 관리자 키는 NADO_ADMIN_KEY 또는 잠근 예비본(secret.js)
//   node server/tools/funds.js status --api https://…            공급사별 잔액(실제/추정)·최근 3일 하루 평균·알림 기준·최근 알림
//   node server/tools/funds.js set fal 50 --api https://…        충전한 뒤 잔액(달러) 적어 두기 (잔액 API가 없는 fal·anthropic)
'use strict';
const secret = require('./secret');
const NAME = { fal: '그림(fal)', wavespeed: '영상(WaveSpeed)', anthropic: '글(Anthropic)' };
const SRC = { api: '실제', estimate: '추정', unknown: '모름(충전액을 적어 주세요)' };

async function main(argv, { fetch = globalThis.fetch, log = console.log, key = null } = {}) {
  const i = argv.indexOf('--api'), api = (i >= 0 ? argv[i + 1] : process.env.NADO_API || 'http://localhost:8787').replace(/\/$/, '');
  const FLAG = /^--(api|expire)$/, args = argv.filter((a, k) => !FLAG.test(a) && !FLAG.test(argv[k - 1] || ''));
  if (!/^https:\/\//.test(api) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)) throw new Error('보안 주소(https)만 쓸 수 있습니다: ' + api);
  const k = key || secret.read('NADO_ADMIN_KEY');
  if (!k) throw new Error('관리자 키가 없습니다.');
  const call = async (method, body) => {
    const r = await fetch(api + '/v1/admin/funds', { method, headers: { authorization: 'Admin ' + k, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || '서버 오류 ' + r.status);
    return j;
  };
  let r;
  if (args[0] === 'set') {
    if (!NAME[args[1]] || !(+args[2] >= 0)) throw new Error('쓰는 법: funds.js set fal|anthropic|wavespeed <달러>');
    // --expire 119.82@2026-12-22T15:49:00+09:00 : 그중 기한이 있는 몫
    const e = argv.indexOf('--expire'), ex = e >= 0 ? /^([0-9.]+)@(.+)$/.exec(argv[e + 1] || '') : null;
    if (e >= 0 && (!ex || !Date.parse(ex[2]))) throw new Error('--expire 금액@날짜 (예: 119.82@2026-12-22T15:49:00+09:00)');
    r = await call('POST', { provider: args[1], usd: +args[2], ...(ex ? { expiring: { usd: +ex[1], at: Date.parse(ex[2]) } } : {}) });
  } else if (args[0] === 'status' || !args[0]) r = await call('GET');
  else throw new Error('status | set 중 하나를 써 주세요.');
  for (const p of r.providers) log(`${p.low ? '⚠ ' : '  '}${NAME[p.provider]}: 잔액 ${p.usd === null ? '?' : '$' + p.usd} (${SRC[p.source]}) · 최근 3일 하루 평균 $${p.avg3} · 알림 기준 $${p.need}${p.expiring ? ` · 그중 $${p.expiring.usd}는 ${new Date(p.expiring.at).toLocaleString('ko-KR')}에 ${p.expiring.gone ? '사라짐' : '사라짐 예정'}` : ''}`);
  for (const a of r.alerts.slice(0, 5)) log(`  알림 ${new Date(a.at).toLocaleString('ko-KR')} ${NAME[a.provider]} ${a.reason === 'out_of_funds' ? '잔액 바닥(요청 거절됨)' : '잔액 적음'}`);
  return r;
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { main };
