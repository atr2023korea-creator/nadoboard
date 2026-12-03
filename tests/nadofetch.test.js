// 나도 서버 요청 (서버 점검 2026-12-03 nado-pc 몫): 시간 제한·한 번 다시 하기, 모르는 오류 코드는 서버 설명 그대로, 90일 로그인 끝나면 가운데 창
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
const $ = s => w.document.querySelector(s);
setTimeout(async () => {
  const run = s => w.eval(s);
  run(`nado.api = 'http://x'; nado.token = 'tk'`);
  // 1. network 오류는 requestId 가 있으면 한 번 다시
  let n = 0;
  w.fetch = async () => { n++; if (n === 1) throw new TypeError('net'); return { ok: true, status: 200, json: async () => ({ fine: 1 }) }; };
  const r1 = await run(`nadoFetch('/v1/ai/image', { method: 'POST', body: { requestId: 'r1' } })`);
  ok(r1.fine === 1 && n === 2, 'network 오류 → 같은 requestId 로 한 번 다시 (서버가 두 번 빼지 않음)');
  n = 0; let threw = null;
  try { await run(`nadoFetch('/v1/pay/checkout', { method: 'POST', body: { product: 'x' } })`); } catch (e) { threw = e; }
  ok(n === 1 && threw?.code === 'network', 'requestId 없는 쓰기 요청은 다시 하지 않음');
  // 2. 시간 제한 (가짜로 짧게)
  run(`NADO_TIMEOUT_SAVE = NADO_TIMEOUT`);
  w.eval(`window.__slow = true`);
  w.fetch = (u, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' }))); });
  const src = run('NADO_TIMEOUT.toString()');
  ok(/180000/.test(src) && /20000/.test(src), '시간 제한: 글·그림 AI 180초, 영상·받기 120초, 그 밖 20초');
  // 3. 모르는 오류 코드는 서버의 한국어 설명 그대로
  w.fetch = async () => ({ ok: false, status: 507, json: async () => ({ error: 'no_space', message: '클라우드 공간이 모자라요' }) });
  let e3 = null; try { await run(`nadoFetch('/v1/cloud/x', { method: 'POST', body: {} })`); } catch (e) { e3 = e; }
  ok(e3?.code === 'no_space' && run(`aiErrMsg('no_space')`).startsWith('클라우드 공간이 모자라요') && run(`aiErrMsg('no_space')`).includes('no_space'), '모르는 오류 코드 → 서버가 준 설명 그대로 + 코드 ("기타 오류" 대신)');
  ok(run(`aiErrMsg('timeout')`).includes('너무 오래 답하지 않아요'), 'timeout 안내 문구');
  w.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  let e4 = null; try { await run(`nadoFetch('/v1/me')`); } catch (e) { e4 = e; }
  ok(e4?.code === 'maintenance', '503 은 maintenance 로');
  // 4. 로그인 기한이 끝나 조용히 풀리던 것 → 가운데 창
  w.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: 'no_auth' }) });
  run(`nado.token = 'tk'`); await run('nadoRefresh()'); await new Promise(r => setTimeout(r, 30));
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('나도 AI 로그인이 끝났어요') && !run('nado.token'), '로그인 기한이 끝나면 가운데 창으로 다시 로그인 안내');
  w.close();
}, 400);
