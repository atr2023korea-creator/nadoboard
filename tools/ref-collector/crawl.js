// 사이트 둘러보기: 사용자가 정한 범위 안에서만 페이지를 읽고 그림 주소를 모은다
// - HTML 글자만 받는다. 사이트의 스크립트(팝업·광고)는 실행하지 않는다.
// - robots.txt 를 지키고, 요청 사이에 쉬어 사이트에 부담을 주지 않는다.
// - 그림은 내려받아 저장하지 않는다. 주소만 모은다.
'use strict';

const UA = 'Mozilla/5.0 NadoBoard-RefCollector';
const MAX_PAGE = 2 * 1024 * 1024;
const DEFAULT_EXCLUDE = ['ad', 'ads', 'banner', 'logo', 'icon', 'sprite', 'avatar', 'emoji', 'button', 'pixel', 'tracking'];
const IMG_EXT = /\.(jpe?g|png|gif|webp)(?:$|[?#])/i;

// 범위 기본값과 한도 (사용자가 너무 크게 잡아도 이 안에서만)
const LIMITS = { depth: [0, 3], maxPages: [1, 200], maxImages: [1, 1000], delaySec: [0.5, 30] };
function normScope(s = {}) {
  const clamp = (v, [lo, hi], d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const words = v => (Array.isArray(v) ? v : String(v || '').split(/[,\s]+/)).map(w => w.trim().toLowerCase()).filter(Boolean);
  let start;
  try { start = new URL(String(s.start || '').trim()); } catch { throw new Error('시작 주소가 올바르지 않아요'); }
  if (!/^https?:$/.test(start.protocol)) throw new Error('http, https 주소만 둘러볼 수 있어요');
  start.hash = '';
  return {
    start: start.href,
    within: s.within === 'site' ? 'site' : 'path', // path: 시작 주소 아래만, site: 같은 사이트 전체
    depth: clamp(s.depth, LIMITS.depth, 1),
    maxPages: clamp(s.maxPages, LIMITS.maxPages, 20),
    maxImages: clamp(s.maxImages, LIMITS.maxImages, 100),
    delaySec: clamp(s.delaySec, LIMITS.delaySec, 1.5),
    include: words(s.include),
    exclude: s.exclude == null ? DEFAULT_EXCLUDE.slice() : words(s.exclude),
  };
}

// 이 주소가 범위 안인가
function inScope(url, scope) {
  let u, st;
  try { u = new URL(url); st = new URL(scope.start); } catch { return false; }
  if (u.host !== st.host || !/^https?:$/.test(u.protocol)) return false;
  if (scope.within === 'path') {
    const dir = st.pathname.endsWith('/') ? st.pathname : st.pathname.replace(/[^/]*$/, '');
    if (!u.pathname.startsWith(dir)) return false;
  }
  return true;
}

const tokens = url => decodeURIComponent(String(url).toLowerCase()).split(/[^a-z0-9가-힣]+/).filter(Boolean);
// 그림 주소 거르기: 제외 낱말(광고·아이콘…)이 들어 있으면 빼고, 포함 낱말이 있으면 그중 하나는 들어 있어야
function wantImage(url, scope) {
  const tk = tokens(url);
  if (scope.exclude.some(w => tk.includes(w))) return false;
  if (scope.include.length && !scope.include.some(w => String(url).toLowerCase().includes(w))) return false;
  return true;
}

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[1] ?? m[2] ?? m[3]) : null; };
const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const abs = (u, base) => { try { const x = new URL(decode(u.trim()), base); x.hash = ''; return x.href; } catch { return null; } };

// 페이지 HTML → 제목, 링크, 그림 (작은 그림·데이터 그림은 뺀다)
function parsePage(html, base) {
  const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const title = ((body.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '').trim().slice(0, 200);
  const links = [], images = [];
  for (const tag of body.match(/<a\b[^>]*>/gi) || []) { const h = attr(tag, 'href'); const u = h && !/^(javascript|mailto|tel|data):/i.test(h) && abs(h, base); if (u) links.push(u); }
  for (const tag of body.match(/<img\b[^>]*>/gi) || []) {
    const w = +attr(tag, 'width'), h = +attr(tag, 'height');
    if ((w && w < 120) || (h && h < 120)) continue; // 아이콘·광고 조각
    const srcset = attr(tag, 'srcset') || attr(tag, 'data-srcset');
    const fromSet = srcset ? srcset.split(',').map(s => s.trim().split(/\s+/)[0]).pop() : null;
    const src = attr(tag, 'data-src') || attr(tag, 'data-original') || attr(tag, 'data-lazy-src') || fromSet || attr(tag, 'src');
    const u = src && !/^data:/i.test(src) && abs(src, base);
    if (u) images.push(u);
  }
  // 그림 파일로 바로 이어지는 링크도 그림으로 본다
  for (const l of links) if (IMG_EXT.test(new URL(l).pathname)) images.push(l);
  const og = (body.match(/<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*>/i) || [])[0];
  const ogu = og && attr(og, 'content') && abs(attr(og, 'content'), base);
  if (ogu) images.unshift(ogu);
  return { title, links: [...new Set(links)], images: [...new Set(images)] };
}

// robots.txt (User-agent: * 의 Disallow/Allow 만)
function parseRobots(txt) {
  const rules = []; let on = false, seenAgent = false;
  for (const raw of String(txt).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const [k, ...r] = line.split(':'); const key = k.trim().toLowerCase(), v = r.join(':').trim();
    if (key === 'user-agent') { if (seenAgent && !on) on = false; on = v === '*'; seenAgent = true; }
    else if (on && (key === 'disallow' || key === 'allow') && v) rules.push({ allow: key === 'allow', path: v });
  }
  return path => {
    let best = null;
    for (const r of rules) if (path.startsWith(r.path) && (!best || r.path.length > best.path.length)) best = r;
    return !best || best.allow;
  };
}

async function getText(url, fetchFn) {
  const res = await fetchFn(url, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok) throw new Error(`${res.status}`);
  if (!/text\/html|application\/xhtml/.test(type)) return { skip: true };
  const buf = Buffer.from(await res.arrayBuffer());
  return { html: buf.subarray(0, MAX_PAGE).toString('utf8'), url: res.url || url };
}

// 둘러보기: 너비 우선, 범위·깊이·페이지 수·그림 수를 지킨다
async function crawl(scopeIn, { fetchFn = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), onProgress = () => {}, signal } = {}) {
  const scope = normScope(scopeIn);
  const origin = new URL(scope.start).origin;
  let allowed = () => true;
  try {
    const r = await fetchFn(origin + '/robots.txt', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) });
    if (r.ok) allowed = parseRobots(await r.text());
  } catch { /* robots.txt 가 없으면 모두 허용 */ }

  const pages = [], seenPage = new Set([scope.start]), seenImg = new Set(), skipped = { robots: 0, errors: 0, firstError: '' };
  const queue = [{ url: scope.start, depth: 0 }];
  let imageCount = 0, first = true;
  while (queue.length && pages.length < scope.maxPages && imageCount < scope.maxImages) {
    if (signal && signal.aborted) break;
    const { url, depth } = queue.shift();
    if (!allowed(new URL(url).pathname)) { skipped.robots++; continue; }
    if (!first) await sleep(scope.delaySec * 1000);
    first = false;
    onProgress({ page: url, pages: pages.length, images: imageCount });
    let got;
    try { got = await getText(url, fetchFn); } catch (e) { skipped.errors++; if (!skipped.firstError) skipped.firstError = e.name === 'TimeoutError' ? '시간 초과' : e.message; continue; }
    if (got.skip) { skipped.errors++; if (!skipped.firstError) skipped.firstError = 'HTML 페이지가 아님'; continue; }
    const p = parsePage(got.html, got.url);
    const imgs = [];
    for (const im of p.images) {
      if (imageCount >= scope.maxImages) break;
      if (seenImg.has(im) || !wantImage(im, scope)) continue;
      seenImg.add(im); imgs.push(im); imageCount++;
    }
    pages.push({ url: got.url, title: p.title, depth, images: imgs });
    if (depth < scope.depth) for (const l of p.links) {
      if (seenPage.has(l) || !inScope(l, scope) || IMG_EXT.test(new URL(l).pathname)) continue;
      seenPage.add(l); queue.push({ url: l, depth: depth + 1 });
    }
  }
  return { scope, pages: pages.filter(p => p.images.length), visited: pages.length, images: imageCount, skipped, left: queue.length };
}

module.exports = { DEFAULT_EXCLUDE, LIMITS, normScope, inScope, wantImage, parsePage, parseRobots, crawl };
