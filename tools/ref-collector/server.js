// 나도보드 레퍼런스 수집기 서버 (내 컴퓨터에서만 열림)
// 실행: npm run refs  → 브라우저에서 http://localhost:4317
// Claude 연결 (먼저 것부터):
//  1) 내 Claude 구독: 이 컴퓨터의 Claude Code 로그인 (claude auth login). API 키 필요 없음
//  2) API 키: 환경 변수 ANTHROPIC_API_KEY, 또는 화면에서 넣으면 내 컴퓨터의 ~/.nadoboard/api-key 에만 저장 (저장소에 올라가지 않음)
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('./lib');
const cc = require('./claude-code');
const crawler = require('./crawl');

// 사이트 둘러보기 작업 (한 번에 하나)
const job = { running: false, progress: null, result: null, error: '', ctrl: null };
// 그림 중계: 화면은 사이트에 직접 가지 않고, 이 서버가 진짜 그림인지 확인한 것만 보여 준다
const imgCache = new Map();
async function proxyImage(u, ref) {
  if (imgCache.has(u)) return imgCache.get(u);
  const im = await lib.getImage(u, fetch, ref);
  imgCache.set(u, im);
  if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
  return im;
}

const PORT = +process.env.NADO_REFS_PORT || 4317;
const KEY_FILE = path.join(os.homedir(), '.nadoboard', 'api-key');
const PAGE = path.join(__dirname, 'page.html');

function savedKey() { try { return fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; } }
let sub = { exe: undefined, loggedIn: false };
async function checkSub() {
  if (sub.exe === undefined) sub.exe = cc.findClaude();
  Object.assign(sub, await cc.authStatus(sub.exe));
  return sub;
}
function client() {
  if (sub.exe && sub.loggedIn) return cc.subscriptionClient(sub.exe);
  const A = require('@anthropic-ai/sdk');
  const Anthropic = A.default || A;
  const key = savedKey();
  // 화면에서 넣은 키는 Anthropic 공식 주소로만 보낸다
  return key ? new Anthropic({ apiKey: key, baseURL: 'https://api.anthropic.com' }) : new Anthropic();
}
const hasKey = () => !!(savedKey() || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const conn = () => ({ hasKey: hasKey(), claudeFound: !!sub.exe, loggedIn: !!sub.loggedIn, org: sub.org || '', via: sub.exe && sub.loggedIn ? 'subscription' : hasKey() ? 'api' : 'none' });

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
function readBody(req, limit = 1e6) {
  return new Promise((ok, no) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > limit) { no(new Error('요청이 너무 커요')); req.destroy(); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(new Error('요청을 읽지 못했어요')); } });
  });
}
function errMsg(e) {
  const A = require('@anthropic-ai/sdk');
  const Anthropic = A.default || A;
  if (e instanceof Anthropic.AuthenticationError) return 'API 키가 맞지 않아요. 키를 다시 넣어 주세요';
  if (e instanceof Anthropic.RateLimitError) return '요청이 너무 많아요. 잠시 뒤 다시 해 주세요';
  if (e instanceof Anthropic.APIError) return `Claude API 오류 (${e.status || '연결'}): ${e.message}`;
  return e.message || String(e);
}

const routes = {
  'GET /': (req, res) => send(res, 200, fs.readFileSync(PAGE, 'utf8'), 'text/html; charset=utf-8'),
  'GET /api/state': async (req, res) => { await checkSub(); send(res, 200, { ...conn(), model: lib.MODEL, ...lib.loadKnowledge(), items: lib.readLibrary() }); },
  'GET /api/knowledge': (req, res) => send(res, 200, lib.loadKnowledge()),
  'POST /api/login': async (req, res) => {
    await checkSub();
    if (!sub.exe) throw new Error('이 컴퓨터에서 Claude Code 를 찾지 못했어요. Claude 데스크톱 앱이 있는지 확인해 주세요');
    cc.login(sub.exe);
    send(res, 200, conn());
  },
  'GET /api/conn': async (req, res) => { await checkSub(); send(res, 200, conn()); },
  'POST /api/key': async (req, res) => {
    const { key } = await readBody(req);
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
    if (key && String(key).trim()) fs.writeFileSync(KEY_FILE, String(key).trim(), { mode: 0o600 });
    else fs.rmSync(KEY_FILE, { force: true });
    send(res, 200, conn());
  },
  'POST /api/classify': async (req, res) => {
    const { url } = await readBody(req);
    send(res, 200, { item: await lib.collect(url, { client: client() }) });
  },
  'POST /api/classify-files': async (req, res) => {
    const body = await readBody(req, 30e6); // 그림 4장까지
    send(res, 200, { item: await lib.collectFiles(body, { client: client() }) });
  },
  'POST /api/classify-group': async (req, res) => {
    const { page } = await readBody(req);
    if (!page || !page.url || !Array.isArray(page.images) || !page.images.length) throw new Error('분류할 그림을 골라 주세요');
    send(res, 200, { item: await lib.collectGroup(page, { client: client() }) });
  },
  'POST /api/crawl': async (req, res) => {
    const { scope } = await readBody(req);
    if (job.running) throw new Error('이미 둘러보는 중이에요');
    const norm = crawler.normScope(scope); // 잘못된 주소는 여기서 바로 알림
    Object.assign(job, { running: true, progress: null, result: null, error: '', ctrl: new AbortController() });
    crawler.crawl(norm, { signal: job.ctrl.signal, onProgress: p => { job.progress = p; } })
      .then(r => { job.result = r; }, e => { job.error = e.message; })
      .finally(() => { job.running = false; });
    send(res, 200, { started: true, scope: norm });
  },
  'POST /api/crawl/stop': async (req, res) => { if (job.ctrl) job.ctrl.abort(); send(res, 200, { stopping: true }); },
  'GET /api/crawl': (req, res) => send(res, 200, { running: job.running, progress: job.progress, result: job.result, error: job.error }),
  'GET /api/img': async (req, res) => {
    const q = new URL(req.url, 'http://x').searchParams;
    const u = q.get('u') || '';
    if (!/^https?:\/\//i.test(u)) throw new Error('그림 주소가 올바르지 않아요');
    const im = await proxyImage(u, q.get('r') || undefined);
    res.writeHead(200, { 'content-type': im.media_type, 'cache-control': 'max-age=3600', 'x-content-type-options': 'nosniff' });
    res.end(im.buf);
  },
  'POST /api/save': async (req, res) => {
    const { item } = await readBody(req);
    if (!item || !item.url) throw new Error('저장할 항목이 없어요');
    send(res, 200, { items: lib.saveItem(item) });
  },
  // 작은 미리보기 그림 (화면이 줄여서 보냄 → refs/thumbs/<id>.jpg)
  'POST /api/thumb': async (req, res) => {
    const { id, data } = await readBody(req, 1e6);
    const thumb = lib.saveThumb(id, data);
    send(res, 200, { thumb, items: lib.setThumb(id, thumb) });
  },
  'GET /api/thumb': (req, res) => {
    const buf = lib.readThumb(new URL(req.url, 'http://x').searchParams.get('id'));
    if (!buf) return send(res, 404, { error: '미리보기가 없어요' });
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(buf);
  },
  // 레퍼런스 그림 (긴 변 1024px → refs/images/<id>.jpg): 그림 AI 에 넘기고 받은 그림과 대조할 때 쓴다
  'POST /api/image': async (req, res) => {
    const { id, data } = await readBody(req, 3e6);
    const refImage = lib.saveRefImage(id, data);
    send(res, 200, { refImage, items: lib.setThumb(id, refImage, undefined, 'refImage') });
  },
  // 선 확대 그림 (lineZoom 자리를 화면이 잘라 보냄 → refs/lines/<id>.jpg)
  'POST /api/line': async (req, res) => {
    const { id, data } = await readBody(req, 1e6);
    const lineImage = lib.saveLineImage(id, data);
    send(res, 200, { lineImage, items: lib.setThumb(id, lineImage, undefined, 'lineImage') });
  },
  'GET /api/line': (req, res) => {
    const buf = lib.readLineImage(new URL(req.url, 'http://x').searchParams.get('id'));
    if (!buf) return send(res, 404, { error: '선 확대 그림이 없어요' });
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(buf);
  },
  'GET /api/image': (req, res) => {
    const buf = lib.readRefImage(new URL(req.url, 'http://x').searchParams.get('id'));
    if (!buf) return send(res, 404, { error: '저장된 그림이 없어요' });
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(buf);
  },
  // 그림 AI 가 만든 그림을 레퍼런스와 대조한다
  'POST /api/compare': async (req, res) => {
    const { id, made, prompt } = await readBody(req, 8e6);
    const it = lib.readLibrary().find(x => x.id === id);
    if (!it) throw new Error('보관함에 없는 항목이에요');
    send(res, 200, { result: await lib.compareImages({ item: it, refJpeg: lib.readRefImage(id), made, prompt: String(prompt || '').slice(0, 2000) }, { client: client() }) });
  },
  // 이미 모은 링크를 다시 분류해 분야(facets)를 채운다
  'POST /api/refacet': async (req, res) => {
    const { id } = await readBody(req);
    const it = lib.readLibrary().find(x => x.id === id);
    if (!it) throw new Error('보관함에 없는 항목이에요');
    const item = await lib.refacet(it, { client: client() });
    send(res, 200, { item, items: lib.saveItem(item) });
  },
  'POST /api/remove': async (req, res) => {
    const { id } = await readBody(req);
    send(res, 200, { items: lib.removeItem(id) });
  },
};

const log = m => { if (!process.env.NADO_QUIET) console.log(`[수집기] ${new Date().toTimeString().slice(0, 8)} ${m}`); };
function createServer() {
  return http.createServer(async (req, res) => {
    const route = routes[`${req.method} ${req.url.split('?')[0]}`];
    if (!route) return send(res, 404, { error: '없는 주소예요' });
    // 다른 사이트가 이 서버에 요청하지 못하게 (내 컴퓨터 화면에서만)
    const origin = req.headers.origin;
    if (req.method === 'POST' && origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) { log(`거절 ${req.method} ${req.url} (origin ${origin})`); return send(res, 403, { error: '허용하지 않는 요청이에요' }); }
    if (req.method === 'POST') log(`${req.url}`);
    try { await route(req, res); } catch (e) { log(`오류 ${req.url}: ${e.message}`); send(res, 400, { error: errMsg(e) }); }
  });
}

// 프로그램 창(app.js)에서 부를 때: 빈 포트로 켜고 주소를 돌려준다
function start(port = 0) {
  return new Promise(ok => { const s = createServer().listen(port, '127.0.0.1', () => { checkSub(); ok({ server: s, url: `http://127.0.0.1:${s.address().port}/` }); }); });
}

if (require.main === module) {
  createServer().listen(PORT, '127.0.0.1', () => {
    console.log(`나도보드 레퍼런스 수집기: http://localhost:${PORT}`);
    checkSub().then(() => console.log({ subscription: '연결: 내 Claude 구독', api: '연결: Claude API 키', none: '연결: 아직 없음 (화면에서 "내 Claude로 로그인")' }[conn().via]));
  });
}

module.exports = { createServer, start, routes, _sub: sub, _job: job };
