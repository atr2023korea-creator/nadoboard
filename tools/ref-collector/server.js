// 나도보드 레퍼런스 수집기 서버 (내 컴퓨터에서만 열림)
// 실행: npm run refs  → 브라우저에서 http://localhost:4317
// API 키: 환경 변수 ANTHROPIC_API_KEY, 또는 화면에서 넣으면 내 컴퓨터의 ~/.nadoboard/api-key 에만 저장 (저장소에 올라가지 않음)
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('./lib');

const PORT = +process.env.NADO_REFS_PORT || 4317;
const KEY_FILE = path.join(os.homedir(), '.nadoboard', 'api-key');
const PAGE = path.join(__dirname, 'page.html');

function savedKey() { try { return fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; } }
function client() {
  const A = require('@anthropic-ai/sdk');
  const Anthropic = A.default || A;
  const key = savedKey();
  // 화면에서 넣은 키는 Anthropic 공식 주소로만 보낸다
  return key ? new Anthropic({ apiKey: key, baseURL: 'https://api.anthropic.com' }) : new Anthropic();
}
const hasKey = () => !!(savedKey() || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((ok, no) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 1e6) { no(new Error('요청이 너무 커요')); req.destroy(); } });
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
  'GET /api/state': (req, res) => send(res, 200, { hasKey: hasKey(), model: lib.MODEL, genres: lib.loadGenres(), items: lib.readLibrary() }),
  'POST /api/key': async (req, res) => {
    const { key } = await readBody(req);
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
    if (key && String(key).trim()) fs.writeFileSync(KEY_FILE, String(key).trim(), { mode: 0o600 });
    else fs.rmSync(KEY_FILE, { force: true });
    send(res, 200, { hasKey: hasKey() });
  },
  'POST /api/classify': async (req, res) => {
    const { url } = await readBody(req);
    send(res, 200, { item: await lib.collect(url, { client: client() }) });
  },
  'POST /api/save': async (req, res) => {
    const { item } = await readBody(req);
    if (!item || !item.url) throw new Error('저장할 항목이 없어요');
    send(res, 200, { items: lib.saveItem(item) });
  },
  'POST /api/remove': async (req, res) => {
    const { id } = await readBody(req);
    send(res, 200, { items: lib.removeItem(id) });
  },
};

function createServer() {
  return http.createServer(async (req, res) => {
    const route = routes[`${req.method} ${req.url.split('?')[0]}`];
    if (!route) return send(res, 404, { error: '없는 주소예요' });
    // 다른 사이트가 이 서버에 요청하지 못하게 (내 컴퓨터 화면에서만)
    const origin = req.headers.origin;
    if (req.method === 'POST' && origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(res, 403, { error: '허용하지 않는 요청이에요' });
    try { await route(req, res); } catch (e) { send(res, 400, { error: errMsg(e) }); }
  });
}

if (require.main === module) {
  createServer().listen(PORT, '127.0.0.1', () => {
    console.log(`나도보드 레퍼런스 수집기: http://localhost:${PORT}`);
    console.log(hasKey() ? 'Claude API 키: 있음' : 'Claude API 키: 없음 (화면에서 넣을 수 있어요)');
  });
}

module.exports = { createServer, routes };
