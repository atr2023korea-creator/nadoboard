// 레퍼런스 분류 확인 화면의 작은 서버 (내 컴퓨터 127.0.0.1 에서만). 보관함 원본은 읽기만, 고친 것은 sort/review.json 에
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const T = require('./taxonomy');
const lib = require('./lib');

function knowledge() {
  try { const k = require('../ref-collector/lib').loadKnowledge(); return { genres: k.genres, audiences: k.audiences, media: k.media }; }
  catch { return { genres: [], audiences: [], media: [] }; }
}
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SAMPLE_DIR = path.join(__dirname, 'style-samples'), SAMPLES = path.join(SAMPLE_DIR, 'samples.json');

function createServer(dir) {
  const P = lib.paths(dir), page = path.join(__dirname, 'review.html'), know = knowledge();
  const send = (res, code, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'" });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  return http.createServer((req, res) => {
    // 다른 사이트가 이 서버로 요청하지 못하게 (주소 표시줄의 localhost 만)
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return send(res, 403, { error: 'host' });
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/') return send(res, 200, fs.readFileSync(page), 'text/html; charset=utf-8');
      if (req.method === 'GET' && url.pathname === '/api/data') {
        const { items } = lib.readLibrary(dir);
        const props = lib.readJson(P.proposals, null) || lib.proposeAll(items);
        for (const p of Object.values(props)) for (const f of T.FACETS) if (p.facets && p.facets[f.key]) p.facets[f.key] = T.limitGroups(f, p.facets[f.key]);
        const list = items.filter(x => x && ID.test(x.id || '')).map((x, n) => ({
          n, id: x.id, title: x.title || '', url: x.url || '', kind: x.kind || '', thumb: !!x.thumb, summary: (x.style && x.style.summary) || '',
          genres: x.genres || [], audience: x.audience || '', old: x.facets || null, tags: x.tags || [],
        }));
        return send(res, 200, { facets: T.FACETS, groupEn: T.GROUP_EN, ratings: T.RATINGS, ...know, items: list, proposals: props, review: lib.readJson(P.review, {}) });
      }
      // 그림체 견본 고르기 (tools/ref-sort/style-samples)
      if (req.method === 'GET' && url.pathname === '/styles') return send(res, 200, fs.readFileSync(path.join(__dirname, 'styles.html')), 'text/html; charset=utf-8');
      if (req.method === 'GET' && url.pathname === '/api/styles') return send(res, 200, lib.readJson(SAMPLES, { items: [] }));
      const sm = url.pathname.match(/^\/style-samples\/([a-z0-9]{1,20})\.webp$/);
      if (req.method === 'GET' && sm) {
        const f = path.join(SAMPLE_DIR, sm[1] + '.webp');
        return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'image/webp') : send(res, 404, { error: 'none' });
      }
      if (req.method === 'POST' && url.pathname === '/api/style-pick') {
        let body = '';
        req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
        req.on('end', () => {
          try {
            const { key, pick } = JSON.parse(body), s = lib.readJson(SAMPLES, { items: [] }), it = s.items.find(x => x.key === key);
            if (!it || !['', 'use', 'redo'].includes(pick)) return send(res, 400, { error: 'bad' });
            if (pick) it.pick = pick; else delete it.pick;
            fs.writeFileSync(SAMPLES, JSON.stringify(s, null, 1) + '\n');
            send(res, 200, { ok: true });
          } catch (e) { send(res, 400, { error: e.message }); }
        });
        return;
      }
      const m = url.pathname.match(/^\/thumb\/([A-Za-z0-9_-]{1,64})$/);
      if (req.method === 'GET' && m) {
        const f = path.join(P.thumbs, m[1] + '.jpg');
        return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), 'image/jpeg') : send(res, 404, { error: 'none' });
      }
      if (req.method === 'POST' && url.pathname === '/api/review') {
        let body = '';
        req.on('data', d => { body += d; if (body.length > 64 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const { id, data } = JSON.parse(body);
            if (!ID.test(id || '') || !data || typeof data !== 'object') return send(res, 400, { error: 'bad' });
            const rev = lib.readJson(P.review, {});
            rev[id] = clean(data);
            lib.writeJson(P.review, rev);
            send(res, 200, { ok: true });
          } catch (e) { send(res, 400, { error: e.message }); }
        });
        return;
      }
      send(res, 404, { error: 'none' });
    } catch (e) { send(res, 500, { error: e.message }); }
  });
}
// 화면에서 온 값 거르기: 기준에 있는 키만, 최대 개수까지
function clean(d) {
  const facets = {}, free = {};
  for (const f of T.FACETS) {
    const ok = new Set(T.values(f).map(v => v[0]));
    facets[f.key] = T.limitGroups(f, [...new Set((d.facets && d.facets[f.key]) || [])].filter(k => ok.has(k))).slice(0, f.max);
    if (f.open) { const w = ((d.free && d.free[f.key]) || []).map(s => String(s).trim().slice(0, 20)).filter(Boolean); if (w.length) free[f.key] = w.slice(0, f.max); }
  }
  const strs = (a, n) => (Array.isArray(a) ? a : []).map(String).filter(s => /^[a-z0-9]{1,20}$/.test(s)).slice(0, n);
  return {
    medium: strs(d.medium, 2).filter(m => lib.MEDIA.includes(m)), facets, free,
    rating: T.RATINGS.some(r => r[0] === d.rating) ? d.rating : 'all',
    genres: strs(d.genres, 3), audience: /^[a-z]{0,10}$/.test(d.audience || '') ? d.audience || '' : '',
    ok: !!d.ok, at: new Date().toISOString().slice(0, 16),
  };
}

module.exports = { createServer, clean };
