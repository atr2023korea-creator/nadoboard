// 레퍼런스 수집기: 링크 읽기, Claude 분류(가짜 Claude), 보관함, 화면(말풍선·번역 짝)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { JSDOM } = require('jsdom');
const lib = require('../tools/ref-collector/lib');
const { createServer } = require('../tools/ref-collector/server');

process.env.NADO_QUIET = '1';
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const ROOT = path.join(__dirname, '..');

// 가짜 인터넷: 주소 → { type, body }
function fakeFetch(map) {
  return async url => {
    const r = map[url];
    if (!r) return new Response('없음', { status: 404 });
    return new Response(r.body, { status: 200, headers: { 'content-type': r.type } });
  };
}
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const PAGE = `<html><head><title>예전 제목</title>
<meta property="og:title" content="비 오는 골목 &amp; 네온">
<meta name="description" content="어두운 밤 장면">
<meta property="og:image" content="/img/a.png"></head><body>본문은 보내지 않음</body></html>`;

// 가짜 Claude: 받은 요청을 기억하고 정해진 답을 준다
function fakeClient(answer, stop = 'end_turn') {
  const calls = [];
  return { calls, beta: { messages: { create: async req => { calls.push(req); return { stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(answer) }] }; } } } };
}
const ANSWER = {
  title: '네온 비 골목', genres: ['thriller', 'noir-없는장르'],
  style: { summary: ' 굵은 펜선과 네온 ', line: '굵은 펜선', color: '청록·자홍 네온', shading: '강한 명암', prompt: 'neon noir, heavy ink lines, rain' },
  mood: ['긴장', '긴장', '고독'], directing: [{ name: '로우 앵글', how: '인물을 크게 보이게' }, { name: '', how: '버림' }], tags: ['비', '밤'],
};

(async () => {
  /* 장르는 편집기 GENRES 에서 온다 */
  const genres = lib.loadGenres();
  ok(genres.length >= 8 && genres.some(g => g.key === 'thriller' && g.ko === '스릴러'), '장르 목록을 nadoboard.html 의 GENRES 에서 읽는다');

  /* 링크 읽기 */
  ok(lib.youtubeId('https://youtu.be/abcdefghijk') === 'abcdefghijk' && lib.youtubeId('https://www.youtube.com/watch?v=abcdefghijk&t=3') === 'abcdefghijk' && !lib.youtubeId('https://example.com'), '유튜브 주소에서 영상 번호를 찾는다');
  const meta = lib.extractMeta(PAGE, 'https://ex.com/p/1');
  ok(meta.title === '비 오는 골목 & 네온' && meta.description === '어두운 밤 장면' && meta.image === 'https://ex.com/img/a.png', '페이지에서 제목·설명·대표 그림만 뽑는다 (상대 주소 풀기)');

  const page = await lib.readLink('https://ex.com/p/1', fakeFetch({ 'https://ex.com/p/1': { type: 'text/html; charset=utf-8', body: PAGE }, 'https://ex.com/img/a.png': { type: 'image/png', body: PNG } }));
  ok(page.kind === 'page' && page.image === 'https://ex.com/img/a.png' && page.imageData && page.imageData.media_type === 'image/png', '페이지 링크: 대표 그림을 받아 분류에 쓴다');
  const img = await lib.readLink('https://ex.com/a.png', fakeFetch({ 'https://ex.com/a.png': { type: 'image/png', body: PNG } }));
  ok(img.kind === 'image' && img.image === 'https://ex.com/a.png' && img.imageData, '그림 링크: 그림 자체를 분류한다');
  const yt = await lib.readLink('https://youtu.be/abcdefghijk', fakeFetch({ 'https://img.youtube.com/vi/abcdefghijk/hqdefault.jpg': { type: 'image/jpeg', body: PNG } }));
  ok(yt.kind === 'video' && /hqdefault/.test(yt.image) && yt.imageData, '유튜브: 페이지를 못 읽어도 미리보기 그림으로 분류한다');
  const noimg = await lib.readLink('https://ex.com/p/1', fakeFetch({ 'https://ex.com/p/1': { type: 'text/html', body: PAGE } }));
  ok(noimg.title && !noimg.imageData, '그림을 못 받으면 글만으로 분류한다');
  let err = '';
  try { await lib.readLink('file:///C:/secret.txt', fakeFetch({})); } catch (e) { err = e.message; }
  ok(/http/.test(err), 'http, https 가 아닌 주소는 읽지 않는다');

  /* Claude 분류 */
  const client = fakeClient(ANSWER);
  const c = await lib.classify(page, { client, genres });
  const req = client.calls[0];
  ok(req.model === 'claude-opus-5-5' && req.output_config.format.type === 'json_schema', '구조화된 답(JSON 스키마)으로 Claude에게 묻는다');
  ok(JSON.stringify(req.output_config.format.schema.properties.genres.items.enum) === JSON.stringify(genres.map(g => g.key)), '장르는 편집기 장르 키 안에서만 고르게 한다');
  ok(req.system[0].cache_control && !/ex\.com/.test(req.system[0].text), '시스템 프롬프트는 고정(캐시)하고 링크 내용은 넣지 않는다');
  ok(req.messages[0].content[0].type === 'image' && !/본문은 보내지 않음/.test(JSON.stringify(req.messages)), '그림과 제목·설명만 보내고 페이지 본문은 보내지 않는다 (토큰 최소)');
  ok(c.genres.join() === 'thriller' && c.style.summary === '굵은 펜선과 네온' && c.mood.join() === '긴장,고독' && c.directing.length === 1, 'Claude 답을 다듬는다 (모르는 장르·빈 연출·겹친 낱말 빼기)');
  /* 독자층: 편집기 AUDIENCES 안에서 하나 (모르면 빈 글자) */
  const auds = lib.loadAudiences();
  ok(auds.map(x => x.key).join() === 'kids,shonen,shojo,seinen,josei', '독자층 목록을 nadoboard.html 의 AUDIENCES 에서 읽는다');
  ok(JSON.stringify(req.output_config.format.schema.properties.audience.enum) === JSON.stringify(['', ...auds.map(x => x.key)]) && /독자층:/.test(req.system[0].text), '독자층도 편집기 키 안에서 고르게 한다');
  ok(c.audience === '', '독자층을 안 주면 빈 글자');
  const ca = await lib.classify(page, { client: fakeClient({ ...ANSWER, audience: 'seinen' }), genres });
  const cb = await lib.classify(page, { client: fakeClient({ ...ANSWER, audience: 'adult' }), genres });
  ok(ca.audience === 'seinen' && cb.audience === '', '독자층: 아는 것만 받는다');
  /* 선: 그림을 보고 고르고, 선이 잘 보이는 자리(lineZoom)를 함께 받는다 */
  const lc = fakeClient({ ...ANSWER, facets: { line: ['gpen', 'pencil', 'taper', 'thin', 'hatch', 'nope'] }, lineZoom: { x: 0.9, y: -1, w: 0.4, h: 0.3 } });
  const cl = await lib.classify(page, { client: lc, genres });
  ok(lc.calls[0].output_config.format.schema.properties.lineZoom && /lineZoom/.test(lc.calls[0].system[0].text) && /line\(최대 5/.test(lc.calls[0].system[0].text), '선 분야와 선 확대 자리를 묻는다');
  ok(cl.facets.line.join() === 'G펜 잉크 선,강약 있는 선,빗금 명암', '선: 묶음마다 하나만(도구 질감·굵기), 모르는 키는 버림');
  ok(cl.lineZoom.x === 0.9 && cl.lineZoom.y === 0 && Math.abs(cl.lineZoom.w - 0.1) < 1e-9 && cl.lineZoom.h === 0.3, '선 확대 자리는 그림 안으로 맞춘다');
  ok(!lib.normZoom({ x: 0, y: 0, w: 0, h: 0 }) && !lib.normZoom({ x: 0.98, y: 0, w: 0.5, h: 0.5 }) && !lib.normZoom(null), '선 확대 자리: 없거나 너무 작으면 버린다');
  const cn = await lib.classify(noimg, { client: fakeClient({ ...ANSWER, facets: { line: ['gpen'] }, lineZoom: { x: 0.1, y: 0.1, w: 0.3, h: 0.3 } }), genres });
  ok(!cn.facets.line && !cn.lineZoom, '그림 없이 글만으로는 선·확대 자리를 적지 않는다');
  const many = await lib.classify(page, { client: fakeClient({ ...ANSWER, genres: ['cyberpunk', 'scifi', 'noir', 'action', 'mecha'] }), genres });
  ok(many.genres.join() === 'cyberpunk,scifi,noir' && /1~3개/.test(req.system[0].text), '장르는 가장 어울리는 3개까지만 (순서 유지)');
  ok(/sd=SD·치비/.test(req.system[0].text) && /facets\.style 에 고른 그림체가 있으면 그 이름을 맨 앞에/.test(req.system[0].text), '그림체 종류(SD·치비·낙서체…)를 분류 기준 값으로 고르고 꼬리표 맨 앞에 (캐시되는 고정 부분에)');
  let refused = '';
  try { await lib.classify(page, { client: fakeClient(ANSWER, 'refusal'), genres }); } catch (e) { refused = e.message; }
  ok(/분류하지 않았/.test(refused), 'Claude가 거절하면 한국어로 알린다');

  const item = await lib.collect('https://ex.com/p/1', { client: fakeClient(ANSWER), genres, now: new Date('2026-11-29T00:00:00Z'), fetch: fakeFetch({ 'https://ex.com/p/1': { type: 'text/html', body: PAGE } }) });
  ok(item.url === 'https://ex.com/p/1' && item.title === '네온 비 골목' && item.added === '2026-11-29' && item.id && !('imageData' in item), '보관함 항목: 그림 데이터는 저장하지 않고 주소만 남긴다');

  /* 분야(facets): 매체는 편집기 MEDIA 키 안에서, 나머지는 분야마다 짧은 낱말 */
  const media = lib.loadMedia();
  ok(media.map(m => m.key).join() === 'webtoon,comic,anime,live,short', '매체는 편집기 MEDIA 키 (작품설정 medium: 과 같은 값)');
  const fsch = req.output_config.format.schema.properties.facets;
  ok(fsch && JSON.stringify(fsch.required) === JSON.stringify(lib.FACETS.map(f => f.key)) && JSON.stringify(fsch.properties.medium.items.enum) === JSON.stringify(media.map(m => m.key)), '분야를 구조화된 답으로 받고, 매체는 MEDIA 키 안에서만');
  ok(/run=달리기/.test(req.system[0].text) && /time\(최대 2/.test(req.system[0].text) && /매체:/.test(req.system[0].text), '분야별 값 목록(키=이름)과 매체 목록은 캐시되는 고정 부분에');

  /* 분류 기준(tools/ref-sort/taxonomy.js) 값으로 받기: 흩어지지 않게 키로 받고, 보관함에는 한국어 이름 */
  const T = require('../tools/ref-sort/taxonomy');
  ok(JSON.stringify(fsch.properties.pose.items.enum) === JSON.stringify(T.values(T.facetOf('pose')).map(v => v[0])) && fsch.properties.time, '분야 값은 분류 기준의 키로만 받는다 (시간·날씨 칸 포함)');
  const rs = req.output_config.format.schema.properties;
  ok(JSON.stringify(rs.rating.enum) === '["all","12","15","19"]' && rs.required === undefined && req.output_config.format.schema.required.includes('rating') && Object.keys(rs.free.properties).join() === 'place,costume,props', '등급을 꼭 받고, 목록 밖 낱말은 배경·의상·소품에만');
  const fa = await lib.classify(page, { client: fakeClient({ ...ANSWER, rating: '15', facets: { medium: ['webtoon', 'tv', 'anime', 'illust'], pose: ['run', 'run', 'jump', 'sit', 'nope'], camera: ['cu', 'full', 'low', 'high', 'side'], place: ['school'], lighting: [] }, free: { place: ['옥상 물탱크'], costume: ['교복 넥타이'], props: [] } }), genres });
  ok(fa.facets.medium.join() === 'webtoon,anime' && fa.facets.pose.join() === '달리기,점프·도약,앉음', '분야 다듬기: 모르는 매체·키 빼고 최대 개수까지, 키는 한국어 이름으로');
  ok(fa.facets.camera.join() === '클로즈업,로우 앵글,측면', '구도: 샷 크기·앵글·방향은 하나씩만');
  ok(fa.facets.place.join() === '학교·교실,옥상 물탱크' && fa.facets.costume.join() === '교복 넥타이' && !('lighting' in fa.facets) && !('props' in fa.facets), '목록 밖 낱말은 열린 분야에 덧붙이고, 빈 분야는 적지 않는다');
  ok(fa.rating === '15' && c.rating === 'all', '등급: 아는 키만, 없으면 전체');
  ok(c.facets && !Object.keys(c.facets).length, '분야를 안 주면 빈 분야는 적지 않는다');

  /* 다시 분류: 사람이 고친 것은 두고 분야만 채운다 */
  const old = { ...item, title: '내가 고친 이름', genres: ['romance'], facets: undefined };
  const re = await lib.refacet(old, { client: fakeClient({ ...ANSWER, facets: { medium: ['webtoon'], pose: ['run'] } }), genres, fetch: fakeFetch({ 'https://ex.com/p/1': { type: 'text/html', body: PAGE } }) });
  ok(re.title === '내가 고친 이름' && re.genres.join() === 'romance' && re.facets.medium.join() === 'webtoon' && re.facets.pose.join() === '달리기', '다시 분류: 이름·장르는 그대로, 분야만 채운다');
  let reErr = '';
  try { await lib.refacet({ url: '내 파일: a.png' }, { client: fakeClient(ANSWER), genres }); } catch (e) { reErr = e.message; }
  ok(/다시 분류할 수 없어요/.test(reErr), '미리보기가 없는 내 그림 파일은 다시 분류할 수 없다고 알린다');
  {
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-rethumb-'));
    const jpg0 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
    lib.saveThumb('f1', jpg0, td);
    const fc = fakeClient({ ...ANSWER, rating: '12', facets: { pose: ['sit'] } });
    const rf = await lib.refacet({ id: 'f1', url: '내 파일: a.png', kind: 'file', title: '내 그림', thumb: 'thumbs/f1.jpg', genres: [] }, { client: fc, genres, thumbs: td });
    const sent = fc.calls[0].messages[0].content.find(b => b.type === 'image');
    ok(rf.facets.pose.join() === '앉음' && rf.rating === '12' && sent && sent.source.data === jpg0 && lib.canRefacet({ id: 'f1', url: '내 파일: a.png', kind: 'file', thumb: 'thumbs/f1.jpg' }, td), '미리보기를 남긴 내 그림 파일은 미리보기로 다시 분류한다');
  }

  /* 작은 미리보기 그림 */
  const tdir = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-thumb-'));
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
  ok(lib.saveThumb('abc1', jpg, tdir) === 'thumbs/abc1.jpg' && lib.readThumb('abc1', tdir).length === 44, '미리보기는 thumbs/<id>.jpg 로 저장하고 다시 읽는다');
  const bad = [];
  for (const [id, data] of [['../x', jpg], ['abc2', PNG.toString('base64')], ['abc3', Buffer.alloc(400 * 1024, 0xff).toString('base64')]]) { try { lib.saveThumb(id, data, tdir); } catch (e) { bad.push(e.message); } }
  ok(bad.length === 3 && !lib.readThumb('../x', tdir), '미리보기: 이상한 이름, JPEG 아닌 것, 너무 큰 것은 거절');

  /* 보관함 */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-refs-'));
  const file = path.join(tmp, 'library.json');
  ok(lib.readLibrary(file).length === 0, '보관함이 없으면 빈 목록');
  lib.saveItem(item, file); lib.saveItem({ ...item, title: '고친 이름' }, file);
  const items = lib.readLibrary(file);
  ok(items.length === 1 && items[0].title === '고친 이름', '같은 링크를 다시 넣으면 바꿔 쓴다');
  lib.removeItem(item.id, file);
  ok(lib.readLibrary(file).length === 0, '보관함에서 뺀다');

  /* 서버: 다른 사이트의 요청은 막는다 */
  const srv = createServer().listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const page1 = await fetch(base + '/');
  ok(page1.ok && /레퍼런스 수집기/.test(await page1.text()), '서버가 수집기 화면을 보여 준다');
  const st = await (await fetch(base + '/api/state')).json();
  ok(Array.isArray(st.genres) && Array.isArray(st.items) && typeof st.hasKey === 'boolean', '서버가 장르·보관함·키 상태를 알려 준다');
  const kn = await (await fetch(base + '/api/knowledge')).json();
  ok(kn.genres.length === st.genres.length && kn.genres.some(g => g.key === 'sword') && kn.audiences.length === 5, '장르·독자층만 가볍게 다시 받는다 (창으로 돌아올 때 편집기 변경을 따라감)');
  const evil = await fetch(base + '/api/remove', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{"id":"x"}' });
  ok(evil.status === 403, '다른 사이트에서 온 요청은 거절한다');
  srv.close();

  /* 화면: 모든 버튼 말풍선, 번역 짝 */
  const html = fs.readFileSync(path.join(ROOT, 'tools', 'ref-collector', 'page.html'), 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4317/',
    beforeParse(w) {
      w.fetch = async p => ({ ok: true, json: async () => (p === '/api/state' ? { hasKey: true, model: 'm', genres, items: [{ ...item, id: 'a' }] } : {}) });
      w.structuredClone = globalThis.structuredClone; w.scrollTo = () => {};
    },
  });
  const w = dom.window;
  await new Promise(r => setTimeout(r, 50));
  const I = w.eval('I18N');
  const ko = Object.keys(I.ko).sort(), en = Object.keys(I.en).sort();
  ok(ko.length === en.length && ko.every((k, i) => k === en[i]), `번역 짝이 맞는다 (ko ${ko.length}, en ${en.length})`);
  const doc = w.document;
  ok(doc.querySelectorAll('#library .card').length === 1, '보관함 카드를 그린다');
  doc.querySelector('#library .card .actions button:last-child').click();
  await new Promise(r => setTimeout(r, 10));
  ok(doc.querySelectorAll('#pending .card').length === 1 && !doc.querySelector('#pending-sec').hidden, '고치기를 누르면 확인할 것으로 꺼낸다');
  const noTip = [...doc.querySelectorAll('button, select, input, textarea, a, summary')].filter(e => !e.closest('[data-tip]'));
  ok(noTip.length === 0, `모든 버튼·칸에 말풍선이 있다${noTip.length ? ' (없음: ' + noTip.map(e => e.outerHTML.slice(0, 60)).join(' | ') + ')' : ''}`);
  ok(!/\btitle=/.test(html), '브라우저 title 툴팁을 쓰지 않는다');
  const cs = doc.querySelector('#crawl-sec');
  ok(cs.tagName === 'DETAILS' && !cs.open, '사이트에서 모으기는 처음에 접혀 있다');
  cs.open = true; cs.dispatchEvent(new w.Event('toggle'));
  ok(JSON.parse(w.localStorage.getItem('nado-refs-prefs')).crawlOpen === true, '접고 편 상태를 기억한다');
  w.document.querySelector('#p-lang').value = 'en';
  w.document.querySelector('#p-lang').dispatchEvent(new w.Event('change'));
  ok(doc.querySelector('h1').textContent === 'NadoBoard Reference Collector', '영어로 바꿀 수 있다');

  /* 화면: 분류하는 중에 더 넣은 링크도 이어서 분류한다 */
  const asked = [];
  const qd = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4317/',
    beforeParse(w2) {
      w2.fetch = async (p, o) => {
        if (p === '/api/classify') { const { url } = JSON.parse(o.body); asked.push(url); await new Promise(r => setTimeout(r, 30)); return { ok: true, json: async () => ({ item: { ...item, url } }) }; }
        return { ok: true, json: async () => (p === '/api/state' ? { via: 'subscription', genres, audiences: [], items: [] } : {}) };
      };
      w2.structuredClone = globalThis.structuredClone; w2.scrollTo = () => {};
    },
  });
  await new Promise(r => setTimeout(r, 50));
  const qdoc = qd.window.document, links = qdoc.querySelector('#links');
  links.value = 'https://a.ex/1';
  qdoc.querySelector('#b-run').click();
  await new Promise(r => setTimeout(r, 10));
  links.value += '\nhttps://a.ex/2\nhttps://a.ex/1'; // 도는 중에 하나 더 (겹친 것은 다시 하지 않음)
  qdoc.querySelector('#b-run').click(); // 도는 중에 또 눌러도 두 번 돌지 않는다
  await new Promise(r => setTimeout(r, 150));
  ok(asked.join() === 'https://a.ex/1,https://a.ex/2' && qdoc.querySelectorAll('#pending .card').length === 2 && links.value === '', '분류하는 중에 더 넣은 링크도 이어서 분류한다: ' + asked.join());

  /* 화면: 다른 브라우저에서 끌어온 그림·링크는 링크 칸에 주소로 들어간다 */
  const dropOn = (target, data) => {
    const ev = new qd.window.Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { files: [], getData: k => data[k] || '' } });
    target.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  links.value = '';
  const pin = '<img src="https://i.pinimg.com/236x/ab/c.jpg" srcset="https://i.pinimg.com/236x/ab/c.jpg 1x, https://i.pinimg.com/736x/ab/c.jpg 3x, https://i.pinimg.com/474x/ab/c.jpg 2x">';
  ok(dropOn(links, { 'text/html': pin, 'text/uri-list': 'https://www.pinterest.com/pin/1/' }) && links.value === 'https://i.pinimg.com/736x/ab/c.jpg', '끌어온 그림: 가장 큰 그림 주소가 링크 칸에 들어간다 (' + links.value + ')');
  dropOn(qdoc.querySelector('#drop'), { 'text/uri-list': '# 설명\nhttps://ex.com/page' });
  dropOn(links, { 'text/plain': 'https://i.pinimg.com/736x/ab/c.jpg' });
  ok(links.value === 'https://i.pinimg.com/736x/ab/c.jpg\nhttps://ex.com/page', '그림 칸에 끌어온 링크도 링크 칸으로, 같은 주소는 한 번만');
  dropOn(links, { 'text/plain': '그냥 글자' });
  ok(links.value.split('\n').length === 2, 'http 주소가 아니면 넣지 않는다');
  /* 화면: 바로 보관함에 넣기, 모두 보관함에 넣기 */
  const saved = [];
  const sd = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4317/',
    beforeParse(w3) {
      w3.fetch = async (p, o) => {
        const body = o && o.body ? JSON.parse(o.body) : {};
        if (p === '/api/classify') return { ok: true, json: async () => ({ item: { ...item, url: body.url } }) };
        if (p === '/api/save') { saved.push(body.item.url); return { ok: true, json: async () => ({ items: saved.map(u => ({ ...item, url: u, id: u })) }) }; }
        return { ok: true, json: async () => (p === '/api/state' ? { via: 'subscription', genres, audiences: [], items: [] } : {}) };
      };
      w3.structuredClone = globalThis.structuredClone; w3.scrollTo = () => {};
    },
  });
  await new Promise(r => setTimeout(r, 50));
  const sdoc = sd.window.document;
  ok(!sdoc.querySelector('#auto-save').checked, '바로 보관함에 넣기는 처음에 꺼져 있다');
  sdoc.querySelector('#links').value = 'https://b.ex/1\nhttps://b.ex/2';
  sdoc.querySelector('#b-run').click(); await new Promise(r => setTimeout(r, 50));
  ok(sdoc.querySelectorAll('#pending .card').length === 2 && !saved.length, '꺼져 있으면 확인할 것에 쌓인다');
  sdoc.querySelector('#b-save-all').click(); await new Promise(r => setTimeout(r, 50));
  ok(saved.join() === 'https://b.ex/1,https://b.ex/2' && !sdoc.querySelectorAll('#pending .card').length && sdoc.querySelectorAll('#library .card').length === 2, '모두 보관함에 넣기');
  const as = sdoc.querySelector('#auto-save'); as.checked = true; as.dispatchEvent(new sd.window.Event('change'));
  sdoc.querySelector('#links').value = 'https://b.ex/3';
  sdoc.querySelector('#b-run').click(); await new Promise(r => setTimeout(r, 50));
  ok(saved.includes('https://b.ex/3') && !sdoc.querySelectorAll('#pending .card').length && JSON.parse(sd.window.localStorage.getItem('nado-refs-prefs')).autoSave === true, '켜면 확인 없이 바로 보관함에 넣고, 켠 것을 기억한다');

  /* 레퍼런스 그림(1024px) 저장과 받은 그림 대조 */
  {
    const idir = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-refimg-'));
    const jpgR = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]);
    ok(lib.saveRefImage('r1', jpgR.toString('base64'), idir) === 'images/r1.jpg' && lib.readRefImage('r1', idir).length === 64, '레퍼런스 그림은 images/<id>.jpg 로 저장하고 다시 읽는다');
    let e1 = ''; try { lib.saveRefImage('r2', PNG.toString('base64'), idir); } catch (e) { e1 = e.message; }
    ok(/JPEG/.test(e1), '레퍼런스 그림: JPEG 이 아니면 거절');
    const cc = fakeClient({ score: 140, same: ['굵은 펜선', '굵은 펜선'], diff: ['네온이 약함'], add: ['neon rim light'], remove: [] });
    const r = await lib.compareImages({ item, refJpeg: jpgR, made: { data: PNG.toString('base64') }, prompt: 'neon noir' }, { client: cc });
    const imgs = cc.calls[0].messages[0].content.filter(b => b.type === 'image');
    ok(r.score === 100 && r.same.join() === '굵은 펜선' && r.add.join() === 'neon rim light' && imgs.length === 2 && imgs[0].source.media_type === 'image/jpeg' && imgs[1].source.media_type === 'image/png', '대조: 레퍼런스와 받은 그림을 나란히 보내고 답을 다듬는다');
    ok(cc.calls[0].system[0].text === lib.COMPARE_SYSTEM && cc.calls[0].system[0].cache_control && /쓴 프롬프트: neon noir/.test(cc.calls[0].messages[0].content[2].text), '대조: 고정 글은 캐시, 쓴 프롬프트는 사용자 글에');
    let e2 = ''; try { await lib.compareImages({ item, refJpeg: null, made: { data: PNG.toString('base64') } }, { client: cc }); } catch (e) { e2 = e.message; }
    ok(/저장된 그림이 없어요/.test(e2), '대조: 저장된 그림이 없으면 알린다');
    const cd = new JSDOM(html, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4317/',
      beforeParse(w3) { w3.fetch = async p => ({ ok: true, json: async () => (p === '/api/state' ? { via: 'subscription', genres, audiences: [], items: [{ ...item, id: 'r1', refImage: 'images/r1.jpg', style: { ...item.style, prompt: 'neon' } }, { ...item, id: 'r3', url: 'https://ex.com/3' }] } : {}) }); },
    });
    await new Promise(r2 => setTimeout(r2, 50));
    const cards = [...cd.window.document.querySelectorAll('#library .card')].map(c => [...c.querySelectorAll('.actions button')].map(b => b.textContent).join('|'));
    ok(cards.some(s => s.includes('그림 복사') && s.includes('프롬프트 복사') && s.includes('받은 그림과 대조')) && cards.some(s => !s.includes('그림 복사')), '보관함: 저장된 그림이 있으면 그림 복사·프롬프트 복사·대조 버튼');
  }

  const I2 = qd.window.eval('I18N');
  ok(I2.ko['tip.dropZone'] && I2.ko['tip.drop'].startsWith('버리기'), '버리기 버튼과 그림 칸의 말풍선이 따로 있다');
  ok(I2.ko['tip.lineZoom'].startsWith('선 확대') && I2.en['tip.lineZoom'].startsWith('Line close-up') && I2.ko['f.line'] !== '선', '선 확대 말풍선 (한·영), 선 설명 칸 이름은 선 분야와 겹치지 않게');
  {
    const ldir = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-line-'));
    const jpgL = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]);
    ok(lib.saveLineImage('l1', jpgL.toString('base64'), ldir) === 'lines/l1.jpg' && lib.readLineImage('l1', ldir).length === 44, '선 확대 그림은 lines/<id>.jpg 로 저장하고 다시 읽는다');
    let le = ''; try { lib.saveLineImage('../x', jpgL.toString('base64'), ldir); } catch (e) { le = e.message; }
    ok(/이름/.test(le), '선 확대 그림: 이상한 이름은 거절');
    fs.rmSync(ldir, { recursive: true, force: true });
  }
})().catch(e => { console.log('FAIL 실행 오류: ' + e.stack); process.exitCode = 1; });

/* 내 Claude 구독으로 연결 (Claude Code 에 맡기기) */
(async () => {
  const cc = require('../tools/ref-collector/claude-code');
  const { EventEmitter } = require('events');
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  // 가짜 claude.exe: 받은 인자·입력을 기억하고 정해진 줄들을 내보낸다
  const fakeSpawn = (lines, seen) => (exe, args, opts) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    p.stdin = { end: input => { seen.push({ exe, args, opts, input }); setTimeout(() => { p.stdout.emit('data', lines.join('\n')); p.emit('close', 0); }, 1); } };
    p.kill = () => {};
    return p;
  };
  const seen = [];
  const lines = [JSON.stringify({ type: 'system', subtype: 'init' }), JSON.stringify({ type: 'result', is_error: false, result: '', structured_output: { title: '구독 분류' } })];
  const client = cc.subscriptionClient('claude.exe', { spawnFn: fakeSpawn(lines, seen) });
  const req = { model: 'claude-opus-5-5', output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object' } } }, system: [{ type: 'text', text: '고정 안내' }], messages: [{ role: 'user', content: [{ type: 'text', text: '링크' }] }] };
  const res = await client.beta.messages.create(req);
  const a = seen[0].args;
  ok(a.includes('-p') && a[a.indexOf('--model') + 1] === 'claude-opus-5-5' && a[a.indexOf('--system-prompt') + 1] === '고정 안내' && a[a.indexOf('--json-schema') + 1] === '{"type":"object"}', '구독 연결: 모델·시스템 프롬프트·JSON 스키마를 Claude Code 에 넘긴다');
  ok(a[a.indexOf('--tools') + 1] === '' && a.includes('--no-session-persistence'), '구독 연결: 도구 없이, 대화 기록을 남기지 않고 묻는다');
  ok(JSON.parse(seen[0].input.trim()).message.content[0].text === '링크', '구독 연결: 그림·글을 표준 입력으로 보낸다 (긴 인자 없음)');
  ok(JSON.parse(res.content[0].text).title === '구독 분류', '구독 연결: Claude Code 결과를 API 답과 같은 모양으로 돌려준다');
  ok(!Object.keys(seen[0].opts.env).some(k => /^(ANTHROPIC_|CLAUDE_CODE_)/.test(k)), '구독 연결: 부모 세션의 연결 설정(환경 변수)을 넘기지 않는다');
  let msg = '';
  try { await cc.subscriptionClient('claude.exe', { spawnFn: fakeSpawn([JSON.stringify({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' })], []) }).beta.messages.create(req); } catch (e) { msg = e.message; }
  ok(/로그인이 필요/.test(msg), '구독 연결: 로그인 안 됐으면 한국어로 로그인을 안내한다');
  const exe = cc.findClaude({ env: { LOCALAPPDATA: 'L' }, which: () => null, exists: f => /claude\.exe$/.test(f),
    readdir: d => ({ [require('path').join('L', 'Claude-Data')]: ['u'], [require('path').join('L', 'Claude-Data', 'u', 'claude-code')]: ['2.1.9', '2.1.330'] }[d] || (/2\.1\./.test(d) ? ['h'] : [])) });
  ok(/2\.1\.330/.test(exe), '구독 연결: 데스크톱 앱의 Claude Code 중 가장 새 것을 찾는다');
})().catch(e => { console.log('FAIL 실행 오류: ' + e.stack); process.exitCode = 1; });

/* 사이트에서 모으기: 범위 지키기, robots.txt, 스크립트 무시, 진짜 그림만 */
(async () => {
  const crawler = require('../tools/ref-collector/crawl');
  const lib = require('../tools/ref-collector/lib');
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(30)]);
  const site = {
    'https://s.ex/robots.txt': ['text/plain', 'User-agent: *\nDisallow: /gallery/private'],
    'https://s.ex/gallery/': ['text/html', `<title>목록</title><script>window.open('https://evil.ex')</script>
      <a href="/gallery/1">1</a><a href="/gallery/2">2</a><a href="/gallery/private">비밀</a><a href="/other/x">밖</a><a href="javascript:alert(1)">x</a>
      <img src="/img/logo.png"><img src="/img/tiny.png" width="16" height="16"><img data-src="/up/cover.png" src="data:image/gif;base64,R0">`],
    'https://s.ex/gallery/1': ['text/html', '<title>첫 화</title><img src="/up/a1.png"><img src="/up/a2.png"><img src="/ads/banner1.png"><a href="/gallery/1/deeper">더</a>'],
    'https://s.ex/gallery/2': ['text/html', '<title>둘째 화</title><img src="/up/b1.png">'],
    'https://s.ex/gallery/1/deeper': ['text/html', '<img src="/up/deep.png">'],
    'https://s.ex/up/a1.png': ['image/png', PNG],
    'https://s.ex/up/fake.png': ['image/png', '<html>그림 아님</html>'],
  };
  const visited = [];
  const fetchFn = async url => { visited.push(url); const r = site[url]; return r ? new Response(r[1], { status: 200, headers: { 'content-type': r[0] } }) : new Response('x', { status: 404 }); };
  const slept = [];
  const r = await crawler.crawl({ start: 'https://s.ex/gallery/', depth: 1, maxPages: 10, maxImages: 50, delaySec: 2 }, { fetchFn, sleep: async ms => { slept.push(ms); } });
  const all = r.pages.flatMap(p => p.images);
  ok(all.includes('https://s.ex/up/cover.png') && all.includes('https://s.ex/up/a1.png') && all.includes('https://s.ex/up/b1.png'), '둘러보기: 범위 안 페이지들의 그림을 모은다 (늦게 뜨는 data-src 포함)');
  ok(!all.some(u => /logo|banner|tiny/.test(u)), '둘러보기: 광고·로고·작은 아이콘 그림은 뺀다');
  ok(!visited.includes('https://s.ex/other/x') && !visited.includes('https://s.ex/gallery/private'), '둘러보기: 범위 밖(시작 주소 아래가 아님)과 robots.txt 가 막은 곳은 가지 않는다');
  ok(!visited.includes('https://s.ex/gallery/1/deeper'), '둘러보기: 정한 깊이보다 더 들어가지 않는다');
  ok(!visited.some(u => /evil/.test(u)), '둘러보기: 사이트의 스크립트(팝업)는 실행하지 않는다');
  ok(slept.length >= 2 && slept.every(ms => ms === 2000), '둘러보기: 페이지마다 정한 시간만큼 쉰다');
  const small = await crawler.crawl({ start: 'https://s.ex/gallery/', depth: 1, maxPages: 1 }, { fetchFn, sleep: async () => {} });
  ok(small.visited === 1, '둘러보기: 최대 페이지 수를 지킨다');
  const fewImg = await crawler.crawl({ start: 'https://s.ex/gallery/', depth: 1, maxImages: 2 }, { fetchFn, sleep: async () => {} });
  ok(fewImg.images === 2, '둘러보기: 최대 그림 수를 지킨다');
  const only = await crawler.crawl({ start: 'https://s.ex/gallery/', depth: 1, include: 'a1' }, { fetchFn, sleep: async () => {} });
  ok(only.pages.flatMap(p => p.images).join() === 'https://s.ex/up/a1.png', '둘러보기: 꼭 들어갈 낱말로 거른다');
  const sc = crawler.normScope({ start: 'https://s.ex/', depth: 99, maxPages: 99999, delaySec: 0 });
  ok(sc.depth === 3 && sc.maxPages === 200 && sc.delaySec === 0.5, '둘러보기: 범위를 너무 크게 잡아도 한도 안에서만 (깊이 3, 페이지 200, 쉬는 시간 0.5초 이상)');
  let bad = '';
  try { crawler.normScope({ start: 'file:///C:/' }); } catch (e) { bad = e.message; }
  ok(/http/.test(bad), '둘러보기: http, https 가 아닌 시작 주소는 거절한다');

  ok(lib.sniff(PNG) === 'image/png' && lib.sniff(Buffer.from('<html>...........')) === null, '진짜 그림인지 파일 첫 바이트로 확인한다');
  let fake = '';
  try { await lib.getImage('https://s.ex/up/fake.png', fetchFn); } catch (e) { fake = e.message; }
  ok(/그림 파일이 아니/.test(fake), '그림인 척하는 파일은 받지 않는다');

  const calls = [];
  const client = { beta: { messages: { create: async req => { calls.push(req); return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ title: '첫 화 묶음', genres: [], style: {}, mood: [], directing: [], tags: [] }) }] }; } } } };
  const item = await lib.collectGroup({ url: 'https://s.ex/gallery/1', title: '첫 화', images: ['https://s.ex/up/a1.png', 'https://s.ex/up/fake.png', 'https://s.ex/up/a1.png?2'] }, { client, genres: lib.loadGenres(), fetch: async u => fetchFn(u.replace('?2', '')) });
  const content = calls[0].messages[0].content;
  ok(content.filter(b => b.type === 'image').length === 2 && /2장/.test(content.find(b => b.type === 'text').text), '페이지 묶음: 받은 그림만 한 번에 보내 하나로 분류한다');
  ok(item.url === 'https://s.ex/gallery/1' && item.images.length === 2 && item.image === 'https://s.ex/up/a1.png', '페이지 묶음: 보관함에는 페이지 주소와 그림 주소만 남긴다');
})().catch(e => { console.log('FAIL 실행 오류: ' + e.stack); process.exitCode = 1; });

/* 사이트가 막으면 이유를 알려 준다 */
(async () => {
  const crawler = require('../tools/ref-collector/crawl');
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  const r = await crawler.crawl({ start: 'https://blocked.ex/list' }, { fetchFn: async () => new Response('막힘', { status: 403 }), sleep: async () => {} });
  ok(r.visited === 0 && r.skipped.errors === 1 && r.skipped.firstError === '403', '사이트가 막으면 실패 수와 처음 이유(403)를 남긴다');
})();

/* 내 그림 파일로 분류 */
(async () => {
  const lib = require('../tools/ref-collector/lib');
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
  const calls = [];
  const client = { beta: { messages: { create: async req => { calls.push(req); return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ title: '', genres: [], style: {}, mood: [], directing: [], tags: [] }) }] }; } } } };
  const item = await lib.collectFiles({ names: ['주인공 얼굴.png', '배경.jpg'], images: [{ data: JPG }, { data: JPG }] }, { client, genres: lib.loadGenres() });
  const content = calls[0].messages[0].content;
  ok(content.filter(b => b.type === 'image').length === 2 && content.find(b => b.type === 'text').text.startsWith('종류: 내 그림 파일'), '내 그림 파일: 여러 장을 한 번에 보내 하나로 분류한다');
  ok(item.kind === 'file' && item.url === '내 파일: 주인공 얼굴.png, 배경.jpg' && item.image === '' && item.title === '주인공 얼굴, 배경', '내 그림 파일: 그림은 저장하지 않고 파일 이름만 남긴다');
  let bad = '';
  try { await lib.collectFiles({ names: ['x.png'], images: [{ data: Buffer.from('<html>…').toString('base64') }] }, { client, genres: lib.loadGenres() }); } catch (e) { bad = e.message; }
  ok(/그림 파일이 아니/.test(bad), '내 그림 파일: 그림이 아닌 파일은 거절한다');
})().catch(e => { console.log('FAIL 실행 오류: ' + e.stack); process.exitCode = 1; });
