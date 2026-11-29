// 레퍼런스 수집기: 링크 읽기, Claude 분류(가짜 Claude), 보관함, 화면(말풍선·번역 짝)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { JSDOM } = require('jsdom');
const lib = require('../tools/ref-collector/lib');
const { createServer } = require('../tools/ref-collector/server');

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
  let refused = '';
  try { await lib.classify(page, { client: fakeClient(ANSWER, 'refusal'), genres }); } catch (e) { refused = e.message; }
  ok(/분류하지 않았/.test(refused), 'Claude가 거절하면 한국어로 알린다');

  const item = await lib.collect('https://ex.com/p/1', { client: fakeClient(ANSWER), genres, now: new Date('2026-11-29T00:00:00Z'), fetch: fakeFetch({ 'https://ex.com/p/1': { type: 'text/html', body: PAGE } }) });
  ok(item.url === 'https://ex.com/p/1' && item.title === '네온 비 골목' && item.added === '2026-11-29' && item.id && !('imageData' in item), '보관함 항목: 그림 데이터는 저장하지 않고 주소만 남긴다');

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
  const noTip = [...doc.querySelectorAll('button, select, input, textarea, a')].filter(e => !e.closest('[data-tip]'));
  ok(noTip.length === 0, `모든 버튼·칸에 말풍선이 있다${noTip.length ? ' (없음: ' + noTip.map(e => e.outerHTML.slice(0, 60)).join(' | ') + ')' : ''}`);
  ok(!/\btitle=/.test(html), '브라우저 title 툴팁을 쓰지 않는다');
  w.document.querySelector('#p-lang').value = 'en';
  w.document.querySelector('#p-lang').dispatchEvent(new w.Event('change'));
  ok(doc.querySelector('h1').textContent === 'NadoBoard Reference Collector', '영어로 바꿀 수 있다');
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
