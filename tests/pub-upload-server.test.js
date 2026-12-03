// 나도보드 [나도컷에 올리기] × 로컬 나도 서버(server/index.js, 게시는 메모리 저장소): 진짜 서버 코드와 끝까지 맞물리는지
// 예전 로그인(ai·cloud만)은 403 → 다시 로그인 안내, 새 로그인(pub 포함)은 굽기 → 그림 → 작품 → 화 → 공개 화 읽기까지
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), nodeCrypto = require('crypto');
const { start } = require('../server/index');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const POLY = 'if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsArrayBuffer(this); }); };';
// 서버가 webp 로 알아보는 머리(RIFF....WEBP) + 조각마다 다른 바이트
const VIEWER = `<!doctype html><html><head><script>${POLY}
const webp = k => new Blob(['RIFF\\0\\0\\0\\0WEBPVP8 ' + k], { type: 'image/webp' });
window.readDir = async () => new Map();
window.nadoViewerOpen = async () => true;
window.nadoViewerBake = async () => ({ slices: [{ blob: webp('one'), ext: 'webp', h: 900 }, { blob: webp('two'), ext: 'webp', h: 900 }], warn: { empty: 0, video: 0 }, label: '1화', text: '바다로 가자' });
</script></head><body></body></html>`;
class Loader extends ResourceLoader { fetch(url) { if (/viewer\.html/.test(url)) return Promise.resolve(Buffer.from(VIEWER)); return null; } }
(async () => {
  const server = await start({ port: 0 });
  const api = `http://127.0.0.1:${server.address().port}`;
  const call = async (m, p, body, tk) => { const r = await fetch(api + p, { method: m, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const login = async scopes => { const s = await call('POST', '/v1/auth/start', { email: 'sea@example.com' }); return (await call('POST', '/v1/auth/verify', { email: 'sea@example.com', code: s.j.devCode, device: '시험 PC', scopes })).j.token; };
  const oldTk = await login(['ai', 'cloud']), newTk = await login(['ai', 'cloud', 'pub']);
  ok(oldTk && newTk, '로컬 서버 로그인 (예전 권한 / pub 포함)');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://nadotool.com/app/nadoboard.html',
    beforeParse(w) {
      w.Element.prototype.scrollIntoView = () => { };
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.eval(POLY);
      const subtle = { digest: async (a, buf) => new Uint8Array(nodeCrypto.createHash('sha256').update(Buffer.from(new Uint8Array(buf))).digest()).buffer };
      try { Object.defineProperty(w, 'crypto', { configurable: true, value: { subtle, getRandomValues: a => nodeCrypto.getRandomValues(a), randomUUID: () => nodeCrypto.randomUUID() } }); } catch { }
    },
  });
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(30); } return false; };
  // 편집기의 fetch → 진짜 로컬 서버 (jsdom 의 Blob 은 바이트로 바꿔 보냄)
  w.fetch = async (url, o = {}) => {
    let body = o.body;
    if (body && typeof body !== 'string') body = Buffer.from(new Uint8Array(await body.arrayBuffer()));
    const r = await fetch(url, { method: o.method, headers: o.headers, body });
    const text = await r.text();
    return { ok: r.ok, status: r.status, json: async () => JSON.parse(text) };
  };
  await wait(300);
  run(`nado.api = '${api}'; doc.title = '거북이날다'; doc.episode = '1'; doc.scenes[0].cuts[0].scene = '바닷가'; dirty = false;`);
  // 예전 로그인: 403 → 다시 로그인
  run(`nado.token = '${oldTk}'`);
  run('pubOpen()'); await until(() => $('#prob-dlg').open);
  ok($('#prob-h').textContent === '나도컷에 올리려면 다시 로그인해 주세요', '예전 로그인(pub 없음) → 서버 403 → 다시 로그인 안내');
  $('#prob-close').click(); await wait();
  // 새 로그인: 끝까지
  run(`nado.token = '${newTk}'`);
  run('pubOpen()');
  ok(await until(() => $('#pub-dlg').open), '올리기 창');
  $('#pub-pen').value = '바다작가'; $('#pub-rights').checked = true;
  $('#pub-go').click();
  ok(await until(() => $('#prob-dlg').open, 15000), '올리기 끝');
  ok($('#prob-h').textContent === '올렸어요: 거북이날다 1화', '"올렸어요: 거북이날다 1화" — ' + $('#prob-h').textContent + ' / ' + $('#prob-why').textContent);
  const last = run('__pubLast');
  const mine = await call('GET', '/v1/pub/mine', null, newTk);
  const wk = mine.j.works?.[0];
  ok(wk && wk.id === last.id && wk.title === '거북이날다' && wk.pen === '바다작가' && wk.episodes.length === 1 && wk.episodes[0].n === 1, '서버에 작품·1화가 생김');
  const pubEp = await call('GET', `/v1/pub/works/${last.id}/1`);
  ok(pubEp.s === 200, '공개 화를 로그인 없이 읽을 수 있음 (나도컷 독자 화면이 읽는 주소)');
  // 같은 화를 다시 올리면 같은 작품의 새 판 (그림은 이미 있어 다시 안 올림)
  $('#prob-close').click(); await wait();
  run('pubOpen()'); await until(() => $('#pub-dlg').open);
  ok($('#pub-work').value === last.id && $('#pub-new').hidden, '다시 올릴 때는 같은 제목 작품을 고름');
  $('#pub-go').click(); await until(() => $('#prob-dlg').open, 15000);
  const mine2 = await call('GET', '/v1/pub/mine', null, newTk);
  ok($('#prob-h').textContent === '올렸어요: 거북이날다 1화' && mine2.j.works.length === 1 && mine2.j.works[0].episodes[0].rev === 2, '같은 화 다시 올리기 → 새 판(rev 2), 작품은 하나 그대로');
  w.close(); server.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; process.exit(1); });
