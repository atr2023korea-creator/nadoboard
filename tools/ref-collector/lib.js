// 나도보드 레퍼런스 수집기: 링크를 읽고 Claude에게 장르·그림체·분위기·연출법을 분류하게 한다
// - 개발자용 도구다. 결과는 refs/library.json 에 모이고, 나중에 편집기 지식으로 심는다.
// - 그림 원본은 저장하지 않는다 (저작권, 토큰). 분류할 때만 잠깐 읽고, 보관함에는 출처 주소와 작은 미리보기(refs/thumbs)만 남긴다.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
// 보관함 폴더: 기본은 저장소의 refs/ (NADO_REFS_DIR 로 바꿀 수 있음). 미리보기 그림은 refs/thumbs/
const REFS_DIR = process.env.NADO_REFS_DIR || path.join(ROOT, 'refs');
const LIBRARY = path.join(REFS_DIR, 'library.json');
const THUMBS = path.join(REFS_DIR, 'thumbs');
const THUMB_MAX = 300 * 1024;
const MODEL = 'claude-opus-5-5';
const MAX_PAGE = 2 * 1024 * 1024;
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/* ---------- 장르·독자층 목록: 원본은 nadoboard.html 의 GENRES, AUDIENCES 하나뿐 ---------- */
function loadKnowledge(html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8')) {
  const start = html.indexOf('const STRUCTURES = {');
  const end = html.indexOf('let synGenres');
  if (start < 0 || end < 0) throw new Error('nadoboard.html 에서 GENRES 를 찾지 못했어요');
  const ctx = { prefs: { lang: 'ko' } };
  vm.runInNewContext(html.slice(start, end) + '\nthis.G = GENRES; this.A = typeof AUDIENCES === "undefined" ? {} : AUDIENCES; this.M = typeof MEDIA === "undefined" ? {} : MEDIA;', ctx);
  const pick = o => Object.entries(o).map(([key, g]) => ({ key, ko: g.name.ko, en: g.name.en, tip: g.tip.ko }));
  const media = pick(ctx.M).filter(m => m.key !== 'novel'); // 소설은 글 매체라 그림 레퍼런스 분야에 넣지 않는다
  return { genres: pick(ctx.G), audiences: pick(ctx.A), media: media.length ? media : DEFAULT_MEDIA, facets: FACETS.map(({ key, ko, en, max, open }) => ({ key, ko, en, max, open })), ratings: TAX.RATINGS.map(([key, ko, en]) => ({ key, ko, en })) };
}
// 편집기에 MEDIA 가 아직 없을 때 쓰는 같은 키 (원본은 편집기 MEDIA: 작품설정 머리말 medium: 과 같은 값)
const DEFAULT_MEDIA = [
  { key: 'webtoon', ko: '웹툰', en: 'Webtoon', tip: '세로로 스크롤하는 만화' },
  { key: 'comic', ko: '출판 만화', en: 'Print comic', tip: '페이지를 넘기는 만화책' },
  { key: 'anime', ko: '애니메이션', en: 'Animation', tip: '움직이는 그림' },
  { key: 'live', ko: '실사 영화·드라마', en: 'Live-action film/drama', tip: '배우가 연기하는 영상' },
  { key: 'short', ko: '숏폼', en: 'Short-form video', tip: '1분 안팎의 세로 영상' },
];
const loadGenres = html => loadKnowledge(html).genres;
const loadAudiences = html => loadKnowledge(html).audiences;
const loadMedia = html => loadKnowledge(html).media;

/* ---------- 분야(facets): 한 레퍼런스를 분야별로 따로 나눠 상황에 맞게 꺼내 쓴다 ----------
  - 값 목록의 원본은 레퍼런스 분류 기준 tools/ref-sort/taxonomy.js (REF-TAXONOMY.md). 여기에 다시 쓰지 않는다
  - Claude 에게는 값 키로만 받고(흩어지지 않게), 보관함에는 지금처럼 한국어 이름 배열로 둔다 (편집기 [🔎 추천]이 이 낱말을 찾음)
  - medium 은 편집기 MEDIA 키. place·costume·props 만 목록에 없는 짧은 낱말을 남길 수 있다. 장르·독자층·등급은 따로 둔다 */
const TAX = require('../ref-sort/taxonomy');
const FACETS = [
  { key: 'medium', ko: '매체', en: 'Medium', max: 2, hint: '이 그림을 레퍼런스로 쓰기 좋은 매체 (한 장짜리 일러스트도 그림체·연출이 가장 가까운 매체로)' },
  ...TAX.FACETS.map(f => ({ key: f.key, ko: f.ko, en: f.en, max: f.max, open: !!f.open, hint: f.hint })),
];
const RATING_KEYS = TAX.RATINGS.map(r => r[0]);
const valueKeys = f => TAX.values(f).map(v => v[0]);

/* ---------- 링크 읽기 ---------- */
function youtubeId(url) {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const decodeEntities = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));

// 페이지 HTML 에서 제목·설명·대표 그림만 뽑는다 (본문 전체는 Claude에게 보내지 않음: 토큰 최소)
function extractMeta(html, baseUrl) {
  const metas = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = (tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const val = (tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i) || [])[1];
    if (key && val != null && !(key.toLowerCase() in metas)) metas[key.toLowerCase()] = decodeEntities(val.trim());
  }
  const titleTag = (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1];
  let image = metas['og:image'] || metas['og:image:url'] || metas['twitter:image'] || metas['twitter:image:src'] || '';
  if (image) { try { image = new URL(image, baseUrl).href; } catch { image = ''; } }
  return {
    title: (metas['og:title'] || metas['twitter:title'] || decodeEntities((titleTag || '').trim())).slice(0, 200),
    description: (metas['og:description'] || metas['description'] || metas['twitter:description'] || '').slice(0, 500),
    image,
  };
}

async function readLimited(res, limit) {
  const len = +res.headers.get('content-length');
  if (len && len > limit) throw new Error('파일이 너무 커요');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > limit) throw new Error('파일이 너무 커요');
  return buf;
}

// 파일 첫 바이트로 진짜 그림인지 본다 (그림인 척하는 웹페이지·실행 파일을 막기 위해)
function sniff(buf) {
  if (buf.length < 12) return buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'image/png' : null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (buf.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

// 그림 받기: { media_type, buf } (진짜 그림만)
async function getImage(url, fetchFn = fetch, referer) {
  const headers = { 'user-agent': 'Mozilla/5.0 NadoBoard-RefCollector', accept: 'image/*' };
  if (referer) headers.referer = referer;
  const res = await fetchFn(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`그림을 못 받았어요 (${res.status})`);
  const buf = await readLimited(res, MAX_IMAGE);
  const type = sniff(buf);
  if (!type) throw new Error('그림 파일이 아니에요');
  return { media_type: type, buf };
}
async function fetchImage(url, fetchFn, referer) {
  const { media_type, buf } = await getImage(url, fetchFn, referer);
  return { media_type, data: buf.toString('base64') };
}

// 링크 하나 → { url, kind, title, description, image(주소), imageData(분류용, 저장 안 함) }
async function readLink(url, fetchFn = fetch) {
  let u;
  try { u = new URL(String(url).trim()); } catch { throw new Error('링크 주소가 올바르지 않아요'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('http, https 링크만 읽을 수 있어요');
  const out = { url: u.href, kind: 'page', title: '', description: '', image: '' };
  const yt = youtubeId(u.href);
  if (yt) { out.kind = 'video'; out.image = `https://img.youtube.com/vi/${yt}/hqdefault.jpg`; }
  try {
    const res = await fetchFn(u.href, { headers: { 'user-agent': 'Mozilla/5.0 NadoBoard-RefCollector', accept: 'text/html,image/*' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`페이지를 못 읽었어요 (${res.status})`);
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (IMAGE_TYPES.includes(type)) {
      out.kind = 'image'; out.image = u.href;
      const buf = await readLimited(res, MAX_IMAGE);
      if (!sniff(buf)) throw new Error('그림 파일이 아니에요');
      out.imageData = { media_type: sniff(buf), data: buf.toString('base64') };
      return out;
    }
    const meta = extractMeta((await readLimited(res, MAX_PAGE)).toString('utf8'), u.href);
    out.title = meta.title; out.description = meta.description;
    if (!out.image) out.image = meta.image;
  } catch (e) {
    if (!out.image) throw e; // 유튜브는 페이지를 못 읽어도 미리보기 그림으로 분류할 수 있다
  }
  if (out.image) { try { out.imageData = await fetchImage(out.image, fetchFn); } catch { /* 그림 없이 글만으로 분류 */ } }
  return out;
}

/* ---------- Claude 에게 분류 맡기기 ---------- */
function schema(genreKeys, audKeys = [], mediaKeys = []) {
  const str = { type: 'string' };
  const strs = { type: 'array', items: str };
  const keysOf = keys => ({ type: 'array', items: { type: 'string', enum: keys } });
  const facets = {
    type: 'object', additionalProperties: false,
    required: FACETS.map(f => f.key),
    properties: Object.fromEntries(FACETS.map(f => [f.key, f.key === 'medium' ? (mediaKeys.length ? keysOf(mediaKeys) : strs) : keysOf(valueKeys(TAX.facetOf(f.key)))])),
  };
  const openKeys = FACETS.filter(f => f.open).map(f => f.key);
  const free = { type: 'object', additionalProperties: false, required: openKeys, properties: Object.fromEntries(openKeys.map(k => [k, strs])) };
  return {
    type: 'object', additionalProperties: false,
    required: ['title', 'genres', ...(audKeys.length ? ['audience'] : []), 'rating', 'facets', 'free', 'lineZoom', 'style', 'mood', 'directing', 'tags'],
    properties: {
      title: str,
      genres: keysOf(genreKeys),
      ...(audKeys.length ? { audience: { type: 'string', enum: ['', ...audKeys] } } : {}),
      rating: { type: 'string', enum: RATING_KEYS },
      facets,
      free,
      lineZoom: { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'], properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } } },
      style: {
        type: 'object', additionalProperties: false,
        required: ['summary', 'line', 'color', 'shading', 'prompt'],
        properties: { summary: str, line: str, color: str, shading: str, prompt: str },
      },
      mood: strs,
      directing: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'how'], properties: { name: str, how: str } } },
      tags: strs,
    },
  };
}

// 시스템 프롬프트는 장르 목록만 바뀌므로 고정된 순서로 두어 캐시가 되게 한다 (철칙 3)
function systemPrompt(genres, audiences = [], media = []) {
  return [
    '너는 웹툰 편집기 "나도보드"의 레퍼런스 분류가다. 링크(그림·영상·페이지) 하나를 보고 웹툰 작가가 참고할 점을 분류한다.',
    '모든 글은 한국어로 짧게 쓴다. 단, style.prompt 만 그림 AI에 넣을 영어 낱말 묶음(쉼표로 구분, 15단어 안팎)으로 쓴다.',
    '- title: 이 레퍼런스를 부를 짧은 이름 (원래 제목을 그대로 베끼지 말고 무엇인지 알 수 있게)',
    '- genres: 아래 장르 중 가장 어울리는 1~3개를 어울리는 순서대로 (그림만으로 알 수 없으면 빈 배열). 조금이라도 닮은 장르를 다 넣지 않는다',
    ...(audiences.length ? ['- audience: 그림체와 내용으로 보아 어울리는 독자층을 꼭 하나 고른다. 정말 판단할 수 없을 때만 빈 글자'] : []),
    `- rating: 노출·폭력·공포 정도로 본 등급 ${RATING_KEYS.join(' ')} 중 하나`,
    '- facets: 분야별로 따로 나눈다. 나중에 "이 자세만", "이 배경만"처럼 꺼내 쓰므로 그림에 실제로 보이는 것만, 아래 분야별 값 키로만 답한다. 분야마다 (최대 개수)를 넘기지 않는다. 안 보이면 빈 배열',
    ...(media.length ? [`  medium(최대 2, ${FACETS[0].hint}): ${media.map(m => m.key).join(' ')}`] : []),
    ...TAX.FACETS.map(f => `  ${f.key}(최대 ${f.max}, ${f.hint}): ${TAX.values(f).map(v => `${v[0]}=${v[1]}`).join(' ')}`),
    `  샷 크기·앵글·방향은 camera 에서 각각 하나만`,
    `- free: ${FACETS.filter(f => f.open).map(f => f.key).join('·')} 에서 위 목록에 꼭 없는 것만 짧은 한국어 낱말 (목록에 있으면 facets 에)`,
    '- lineZoom: 첫 그림에서 선의 질감이 가장 잘 보이는 곳(눈·머리카락 끝·손·옷 주름)을 그림 너비·높이 대비 0~1 비율로. x,y 왼쪽 위, w,h 크기(그림의 1/5~1/3, 정사각형에 가깝게). 그림이 없으면 모두 0',
    '- style: summary 한 줄 요약, line 선, color 색, shading 명암·질감, prompt 영어 그림체 낱말',
    '- mood: 분위기 낱말 2~4개',
    '- directing: 웹툰 연출에 쓸 만한 기법 0~3개 (name 기법 이름, how 어떻게 쓰나 한 줄). 구도·샷 크기·앵글·빛·칸 리듬 등',
    '- tags: 찾기용 낱말 3~6개. facets.style 에 고른 그림체가 있으면 그 이름을 맨 앞에 (SD 는 2~3등신, 머리 크고 팔다리 짧은 그림)',
    '그림이 없으면 제목과 설명만으로 판단하고, 알 수 없는 칸은 빈 글자로 둔다. 작가·작품 이름을 지어내지 않는다.',
    '',
    '장르:',
    ...genres.map(g => `- ${g.key}: ${g.ko} — ${g.tip}`),
    ...(audiences.length ? ['', '독자층:', ...audiences.map(a => `- ${a.key}: ${a.ko} — ${a.tip}`)] : []),
    ...(media.length ? ['', '매체:', ...media.map(m => `- ${m.key}: ${m.ko} — ${m.tip}`)] : []),
  ].join('\n');
}

function userContent(link) {
  const lines = link.kind === 'file' ? [`종류: 내 그림 파일`] : [`링크: ${link.url}`, `종류: ${{ image: '그림', video: '영상', page: '페이지' }[link.kind]}`];
  if (link.title) lines.push(`제목: ${link.title}`);
  if (link.description) lines.push(`설명: ${link.description}`);
  const imgs = link.imagesData || (link.imageData ? [link.imageData] : []);
  if (!imgs.length) lines.push('(그림을 받지 못함)');
  else if (imgs.length > 1) lines.push(`(같은 페이지의 그림 ${imgs.length}장: 공통된 그림체·분위기·연출을 하나로 정리)`);
  const content = imgs.map(d => ({ type: 'image', source: { type: 'base64', ...d } }));
  content.push({ type: 'text', text: lines.join('\n') });
  return content;
}

// Claude 답을 다시 확인한다 (장르는 아는 것만, 글자는 다듬기)
const GENRE_MAX = 3; // 장르는 가장 어울리는 것 몇 개만 (많으면 장르로 거를 때 쓸모가 없다)
// 값 키 → 한국어 이름 (보관함 형식). 모르는 키는 버리고, 하나만 고르는 묶음(샷 크기 등)·최대 개수를 지킨다.
// 목록 밖 낱말(free)은 열린 분야(place·costume·props)에만, 자리가 남을 때. 빈 분야는 적지 않는다
const FREE_LEN = 20;
function normFacets(f, mediaKeys = [], free = {}) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  const list = v => (Array.isArray(v) ? [...new Set(v.map(s).filter(Boolean))] : []);
  const src = f && typeof f === 'object' ? f : {}, fr = free && typeof free === 'object' ? free : {};
  const out = {};
  for (const fc of FACETS) {
    let v;
    if (fc.key === 'medium') v = list(src.medium).filter(k => !mediaKeys.length || mediaKeys.includes(k)).slice(0, fc.max);
    else {
      const tf = TAX.facetOf(fc.key), ok = new Set(valueKeys(tf));
      v = TAX.limitGroups(tf, list(src[fc.key]).filter(k => ok.has(k))).slice(0, fc.max).map(k => TAX.valueOf(fc.key, k)[1]);
      if (fc.open) v = [...new Set([...v, ...list(fr[fc.key]).map(w => w.slice(0, FREE_LEN))])].slice(0, fc.max);
    }
    if (v.length) out[fc.key] = v;
  }
  return out;
}
// 선 확대 자리: 0~1 비율. 너무 작거나(그림의 1/20 미만) 없으면 버린다. 소수 셋째 자리까지만 (보관함을 짧게)
function normZoom(z) {
  if (!z || typeof z !== 'object') return null;
  const n = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0), r = v => Math.round(v * 1000) / 1000;
  let { x, y, w, h } = { x: n(z.x), y: n(z.y), w: n(z.w), h: n(z.h) };
  if (w < 0.05 || h < 0.05) return null;
  w = Math.min(w, 1 - x); h = Math.min(h, 1 - y);
  if (w < 0.05 || h < 0.05) return null;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}
function normalize(raw, genreKeys, audKeys = [], mediaKeys = []) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  const list = v => (Array.isArray(v) ? [...new Set(v.map(s).filter(Boolean))] : []);
  const st = raw && typeof raw.style === 'object' && raw.style ? raw.style : {};
  return {
    title: s(raw && raw.title),
    genres: list(raw && raw.genres).filter(k => genreKeys.includes(k)).slice(0, GENRE_MAX),
    audience: audKeys.includes(s(raw && raw.audience)) ? s(raw.audience) : '',
    rating: RATING_KEYS.includes(s(raw && raw.rating)) ? s(raw.rating) : 'all',
    facets: normFacets(raw && raw.facets, mediaKeys, raw && raw.free),
    ...(normZoom(raw && raw.lineZoom) ? { lineZoom: normZoom(raw.lineZoom) } : {}),
    style: { summary: s(st.summary), line: s(st.line), color: s(st.color), shading: s(st.shading), prompt: s(st.prompt) },
    mood: list(raw && raw.mood),
    directing: (Array.isArray(raw && raw.directing) ? raw.directing : [])
      .map(d => ({ name: s(d && d.name), how: s(d && d.how) })).filter(d => d.name),
    tags: list(raw && raw.tags),
  };
}

function makeClient() {
  const A = require('@anthropic-ai/sdk');
  const Anthropic = A.default || A;
  return new Anthropic();
}

async function classify(link, { client = makeClient(), genres = loadGenres(), audiences = loadAudiences(), media = loadMedia(), model = MODEL } = {}) {
  const keys = genres.map(g => g.key), akeys = audiences.map(a => a.key), mkeys = media.map(m => m.key);
  const res = await client.beta.messages.create({
    model,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: schema(keys, akeys, mkeys) } },
    system: [{ type: 'text', text: systemPrompt(genres, audiences, media), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userContent(link) }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude가 이 링크는 분류하지 않았어요');
  if (res.stop_reason === 'max_tokens') throw new Error('Claude 답이 중간에 끊겼어요. 다시 해 보세요');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let raw;
  try { raw = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('Claude 답을 읽지 못했어요'); }
  const out = normalize(raw, keys, akeys, mkeys);
  // 선은 그림을 확대해 봐야 알 수 있다: 그림 없이 글만으로 고른 선·확대 자리는 버린다
  if (!(link.imagesData || (link.imageData ? [link.imageData] : [])).length) { delete out.facets.line; delete out.lineZoom; }
  return out;
}

// 링크 → 보관함에 넣을 항목 하나
async function collect(url, opts = {}) {
  const link = await readLink(url, opts.fetch || fetch);
  const c = await classify(link, opts);
  return { id: idOf(link.url), url: link.url, kind: link.kind, image: link.image, ...c, title: c.title || link.title, added: (opts.now || new Date()).toISOString().slice(0, 10) };
}

// 사이트 둘러보기에서 고른 한 페이지의 그림 여러 장 → 보관함 항목 하나 (한 번만 물어 토큰 절약)
const GROUP_MAX = 4;
async function collectGroup({ url, title, images }, opts = {}) {
  const fetchFn = opts.fetch || fetch;
  const picked = [], used = [];
  for (const im of images || []) {
    if (picked.length >= GROUP_MAX) break;
    try { picked.push(await fetchImage(im, fetchFn, url)); used.push(im); } catch { /* 못 받은 그림은 건너뜀 */ }
  }
  if (!picked.length) throw new Error('이 페이지의 그림을 하나도 받지 못했어요');
  const link = { url, kind: 'page', title: title || '', description: '', imagesData: picked };
  const c = await classify(link, opts);
  return { id: idOf(url), url, kind: 'page', image: used[0], images: used, ...c, title: c.title || title || url, added: (opts.now || new Date()).toISOString().slice(0, 10) };
}

// 내 컴퓨터의 그림 파일 (화면에서 base64 로 받음) → 보관함 항목 하나. 그림은 저장하지 않고 파일 이름만 남긴다
async function collectFiles({ names, images }, opts = {}) {
  const list = (images || []).slice(0, GROUP_MAX).map(d => {
    const buf = Buffer.from(String(d && d.data || ''), 'base64');
    if (buf.length > MAX_IMAGE) throw new Error('그림 파일이 너무 커요 (5MB까지)');
    const type = sniff(buf);
    if (!type) throw new Error('그림 파일이 아니에요 (jpg, png, gif, webp)');
    return { media_type: type, data: buf.toString('base64') };
  });
  if (!list.length) throw new Error('그림 파일을 골라 주세요');
  const label = (names || []).filter(Boolean).slice(0, GROUP_MAX).join(', ') || '내 그림';
  const link = { url: `내 파일: ${label}`, kind: 'file', title: label.replace(/\.[a-z0-9]+(?=,|$)/gi, ''), description: '', imagesData: list };
  const c = await classify(link, opts);
  return { id: idOf(link.url), url: link.url, kind: 'file', image: '', ...c, title: c.title || link.title, added: (opts.now || new Date()).toISOString().slice(0, 10) };
}

/* ---------- 보관함 (refs/library.json) ---------- */
function idOf(url) {
  let h = 0;
  for (const ch of String(url)) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}
function readLibrary(file = LIBRARY) {
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(d.items) ? d.items : []; } catch { return []; }
}
function writeLibrary(items, file = LIBRARY) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ about: '나도보드 레퍼런스 보관함. tools/ref-collector 로 모은다', items }, null, 1) + '\n');
}
// 같은 링크는 덮어쓴다 (다시 분류한 경우)
function saveItem(item, file = LIBRARY) {
  const items = readLibrary(file).filter(x => x.url !== item.url);
  items.push(item);
  writeLibrary(items, file);
  return items;
}
function removeItem(id, file = LIBRARY) {
  const items = readLibrary(file).filter(x => x.id !== id);
  writeLibrary(items, file);
  return items;
}

/* ---------- 작은 미리보기 그림 (편집기 레퍼런스 칸에 보여 줄 것) ----------
  - 화면이 긴 변 320px JPEG 으로 줄여 보내면 refs/thumbs/<id>.jpg 로 둔다. 원본은 저장하지 않는다.
  - 저작권: 출처(item.url)와 함께 팀 안에서만 쓴다. 저장소·공개 페이지에 올리지 않는다. */
const okId = id => /^[a-z0-9]{1,16}$/.test(String(id));
const thumbPath = id => path.join(THUMBS, `${id}.jpg`);
function saveThumb(id, base64, dir = THUMBS) {
  if (!okId(id)) throw new Error('미리보기 이름이 올바르지 않아요');
  const buf = Buffer.from(String(base64 || ''), 'base64');
  if (sniff(buf) !== 'image/jpeg') throw new Error('미리보기는 JPEG 그림이어야 해요');
  if (buf.length > THUMB_MAX) throw new Error('미리보기가 너무 커요');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jpg`), buf);
  return `thumbs/${id}.jpg`;
}
function readThumb(id, dir = THUMBS) {
  if (!okId(id)) return null;
  try { return fs.readFileSync(path.join(dir, `${id}.jpg`)); } catch { return null; }
}
// 보관함 항목 하나에 미리보기 경로를 적는다
function setThumb(id, thumb, file = LIBRARY, key = 'thumb') {
  const items = readLibrary(file);
  const it = items.find(x => x.id === id);
  if (!it) return items;
  it[key] = thumb;
  writeLibrary(items, file);
  return items;
}

/* ---------- 레퍼런스 그림 (긴 변 1024px): 그림 AI 에 프롬프트와 함께 넘기고, 받은 그림과 대조할 때 쓴다 ----------
  - refs/images/<id>.jpg. 미리보기(320px)로는 세부를 대조하기 어려워 따로 둔다
  - 이 컴퓨터(팀) 안에서만 쓴다. refs/ 는 저장소·공개 페이지에 올리지 않는다. 출처(item.url)를 늘 함께 */
const IMAGES = path.join(REFS_DIR, 'images');
const REF_IMAGE_MAX = 1.5 * 1024 * 1024;
const REF_IMAGE_SIDE = 1024;
function saveRefImage(id, base64, dir = IMAGES) {
  if (!okId(id)) throw new Error('그림 이름이 올바르지 않아요');
  const buf = Buffer.from(String(base64 || ''), 'base64');
  if (sniff(buf) !== 'image/jpeg') throw new Error('레퍼런스 그림은 JPEG 이어야 해요');
  if (buf.length > REF_IMAGE_MAX) throw new Error('레퍼런스 그림이 너무 커요');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jpg`), buf);
  return `images/${id}.jpg`;
}
const readRefImage = (id, dir = IMAGES) => readThumb(id, dir);
// 선 확대 그림 (긴 변 512px): 분류 때 Claude가 고른 lineZoom 자리를 화면에서 잘라 보낸다 → refs/lines/<id>.jpg
// 작은 미리보기로는 선의 질감(펜·연필·붓, 강약)이 보이지 않아서 따로 둔다
const LINES = path.join(REFS_DIR, 'lines');
const LINE_IMAGE_SIDE = 512;
function saveLineImage(id, base64, dir = LINES) {
  if (!okId(id)) throw new Error('그림 이름이 올바르지 않아요');
  const buf = Buffer.from(String(base64 || ''), 'base64');
  if (sniff(buf) !== 'image/jpeg') throw new Error('선 확대 그림은 JPEG 이어야 해요');
  if (buf.length > THUMB_MAX * 2) throw new Error('선 확대 그림이 너무 커요');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jpg`), buf);
  return `lines/${id}.jpg`;
}
const readLineImage = (id, dir = LINES) => readThumb(id, dir);

// 그림 AI 가 만든 그림을 레퍼런스와 대조한다: 무엇이 닮았고 무엇이 다른지, 프롬프트에 무엇을 더하면 되는지
const COMPARE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['score', 'same', 'diff', 'add', 'remove'],
  properties: {
    score: { type: 'integer' },
    same: { type: 'array', items: { type: 'string' } },
    diff: { type: 'array', items: { type: 'string' } },
    add: { type: 'array', items: { type: 'string' } },
    remove: { type: 'array', items: { type: 'string' } },
  },
};
// 고정 글 (캐시). 레퍼런스 설명·프롬프트는 사용자 글 쪽에 둔다
const COMPARE_SYSTEM = [
  '너는 웹툰 편집기 "나도보드"의 그림 대조가다. 첫 그림은 레퍼런스, 둘째 그림은 그림 AI 가 만든 것이다.',
  '레퍼런스에서 따라 하려던 것(그림체·선·색·명암·구도·자세·표정·분위기)을 기준으로 둘을 비교한다. 인물·내용이 달라도 되고, 따라 할 점이 얼마나 살았는지만 본다.',
  '- score: 0~100 (레퍼런스의 특징이 얼마나 살았나)',
  '- same: 잘 살린 점, diff: 다른 점 (각각 짧은 한국어 0~5개, 중요한 것부터)',
  '- add: 프롬프트에 더하면 좋을 영어 낱말 0~6개, remove: 빼면 좋을 영어 낱말 0~4개 (주어진 프롬프트 안의 낱말만)',
].join('\n');
async function compareImages({ item, refJpeg, made, prompt = '' }, { client = makeClient(), model = MODEL } = {}) {
  if (!refJpeg) throw new Error('이 레퍼런스는 저장된 그림이 없어요');
  const buf = Buffer.from(String(made && made.data || ''), 'base64');
  const type = sniff(buf);
  if (!type) throw new Error('대조할 그림 파일이 아니에요 (jpg, png, gif, webp)');
  if (buf.length > MAX_IMAGE) throw new Error('그림 파일이 너무 커요 (5MB까지)');
  const st = (item && item.style) || {};
  const text = [`레퍼런스: ${(item && item.title) || ''}`, st.summary ? `그림체: ${st.summary}` : '', st.prompt ? `레퍼런스 그림체 낱말: ${st.prompt}` : '', prompt ? `쓴 프롬프트: ${prompt}` : '(쓴 프롬프트 없음: remove 는 빈 배열)'].filter(Boolean).join('\n');
  const res = await client.beta.messages.create({
    model, max_tokens: 1500,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: COMPARE_SCHEMA } },
    system: [{ type: 'text', text: COMPARE_SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(refJpeg).toString('base64') } },
      { type: 'image', source: { type: 'base64', media_type: type, data: buf.toString('base64') } },
      { type: 'text', text },
    ] }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude가 이 그림은 대조하지 않았어요');
  const out = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let raw;
  try { raw = JSON.parse(out.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('Claude 답을 읽지 못했어요'); }
  const list = (v, n) => (Array.isArray(v) ? [...new Set(v.map(x => String(x).trim()).filter(Boolean))].slice(0, n) : []);
  return { score: Math.max(0, Math.min(100, Math.round(Number(raw.score) || 0))), same: list(raw.same, 5), diff: list(raw.diff, 5), add: list(raw.add, 6), remove: list(raw.remove, 4) };
}

// 다시 분류할 수 있나: 링크이거나, 미리보기를 남긴 내 그림 파일 (예전 내 그림 파일은 그림이 없어 못 한다)
const canRefacet = (item, thumbs = THUMBS) => /^https?:\/\//i.test(item.url || '') || (item.kind === 'file' && !!item.thumb && !!readThumb(item.id, thumbs));
// 이미 모은 것을 다시 분류해 분야(facets)·등급을 채운다. 사람이 고친 이름·장르·그림체 글은 그대로 두고 비어 있던 것만 채운다
async function refacet(item, opts = {}) {
  let fresh;
  if (/^https?:\/\//i.test(item.url || '')) {
    fresh = item.kind === 'page' && Array.isArray(item.images) && item.images.length
      ? await collectGroup({ url: item.url, title: item.title, images: item.images }, opts)
      : await collect(item.url, opts);
  } else {
    const buf = item.kind === 'file' && item.thumb ? readThumb(item.id, opts.thumbs) : null;
    if (!buf) throw new Error('이 내 그림 파일은 미리보기가 없어 다시 분류할 수 없어요');
    fresh = await classify({ url: item.url, kind: 'file', title: item.title, description: '', imagesData: [{ media_type: 'image/jpeg', data: buf.toString('base64') }] }, opts);
  }
  return {
    ...item,
    facets: fresh.facets,
    rating: item.rating || fresh.rating,
    audience: item.audience || fresh.audience,
    genres: item.genres && item.genres.length ? item.genres : fresh.genres,
    image: item.image || fresh.image || '',
    ...(fresh.lineZoom || item.lineZoom ? { lineZoom: fresh.lineZoom || item.lineZoom } : {}),
  };
}

module.exports = { normZoom, LINES, LINE_IMAGE_SIDE, saveLineImage, readLineImage, FACETS, RATING_KEYS, canRefacet, IMAGES, REF_IMAGE_SIDE, saveRefImage, readRefImage, compareImages, COMPARE_SYSTEM, REFS_DIR, THUMBS, loadMedia, normFacets, saveThumb, readThumb, setThumb, thumbPath, refacet, loadKnowledge, loadAudiences, collectFiles, GROUP_MAX, sniff, getImage, collectGroup, LIBRARY, MODEL, loadGenres, youtubeId, extractMeta, readLink, schema, systemPrompt, userContent, normalize, classify, collect, idOf, readLibrary, writeLibrary, saveItem, removeItem };
