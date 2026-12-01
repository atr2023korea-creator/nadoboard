// 컷 → 영상 (나도 AI 유료, 작업 방식): 첫 장면·길이·프롬프트, 예상 크레딧 확인, 진행, 결과 칸에 영상. 서버는 흉내
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = [];
let plan = 'creator', polls = 0, failJob = false;
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.Blob = globalThis.Blob;
    w.fetch = async (url, o = {}) => {
      const body = o.body ? JSON.parse(o.body) : null, p = url.replace(/^https?:\/\/[^/]+/, '');
      calls.push({ p, method: o.method || 'GET', body });
      const res = (status, j) => ({ ok: status < 400, status, json: async () => j, blob: async () => new Blob(['vid'], { type: 'video/mp4' }) });
      if (p === '/v1/ai/video') return plan === 'creator' ? res(202, { jobId: 'j1', status: 'running', url: '/v1/jobs/j1', hold: 60 }) : res(403, { error: 'no_model' });
      if (p === '/v1/jobs/j1') return ++polls < 2 ? res(200, { jobId: 'j1', status: 'running', credits: 740 }) : failJob ? res(200, { jobId: 'j1', status: 'failed', error: 'ai_failed', credits: 800 }) : res(200, { jobId: 'j1', status: 'done', assetId: 'a1', credits: 740 });
      if (p === '/v1/assets/a1') return res(200, {});
      return res(404, { error: 'not_found' });
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
let n = 0; w.URL.createObjectURL = () => 'blob:' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
(async () => {
  await wait(200);
  w.__videoPollMs = 10;
  run(`doc.scenes[0].cuts[0].open = true; render();`);
  const vb = [...w.document.querySelectorAll('.gen-row button')].find(b => b.textContent === '🎬 AI 영상 만들기');
  ok(vb && !vb.hidden && vb.dataset.tip.startsWith('AI 영상 만들기 (나도 AI, 유료)\n'), '컷의 결과 칸 위에 [🎬 영상 만들기], 말풍선');
  // 로그인 전: 안내 (무료 애니매틱)
  w.__autoAsk = true;
  const st = w.document.createElement('div'), bb = w.document.createElement('button'); w.__st = st; w.__b = bb;
  await run('makeVideo(doc.scenes[0].cuts[0], 0, 0, __st, __b)');
  ok(!calls.length, '로그인 전에는 서버에 보내지 않고 안내 (무료 애니매틱 안내 포함)');
  ok(run(`t('video.needLogin')`).includes('애니매틱'), '안내 문구에 무료 길');
  run(`nado.token = 'tok'; nado.credits = 800; nado.pricing = { videoTiers: { fast: 12 } }`);
  await run('makeVideo(doc.scenes[0].cuts[0], 0, 0, __st, __b)');
  ok(st.textContent === '첫 장면 그림이 필요해요. 콘티를 그리거나 결과 그림을 넣어 주세요' && !calls.length, '첫 장면 그림이 없으면 안내');
  // 길이·프롬프트
  run(`Object.assign(doc.scenes[0].cuts[0], { scene: '민수가 옥상에서 돌아본다', intent: '천천히 줌인. 길이: 7초', prompt: 'webtoon, a man turns on a rooftop' }); doc.scenes[0].cuts[0].sketch = imgFromBlob(new Blob(['png'], { type: 'image/png' }));`);
  ok(run('videoSeconds(doc.scenes[0].cuts[0])') === 7 && run(`videoSeconds({ intent: 'Length: 30s' })`) === 10 && run(`videoSeconds({ intent: '' })`) === 5, '길이: 연출 의도의 "길이: N초"/"Length: Ns" (4~10초, 없으면 5초)');
  ok(run('videoPrompt(doc.scenes[0].cuts[0])') === 'webtoon, a man turns on a rooftop. 천천히 줌인.', '프롬프트: 컷 프롬프트(없으면 장면) + 연출(길이 표시는 뺌), Claude 요청 없이');
  // 확인 창에 예상 크레딧
  let asked = '';
  run(`ask = async m => { __asked = m; return true; }`); w.__asked = '';
  await run('makeVideo(doc.scenes[0].cuts[0], 0, 0, __st, __b)');
  ok(w.__asked === '#1-1 영상을 7초로 만들까요? 약 84크레딧이 들어요 (남은 크레딧 800). 보통 2~3분 걸려요.', '만들기 전 예상 크레딧 확인');
  const post = calls.find(c => c.p === '/v1/ai/video');
  ok(post && post.body.seconds === 7 && post.body.tier === 'fast' && post.body.image.type === 'image/png' && post.body.image.data === Buffer.from('png').toString('base64') && typeof post.body.requestId === 'string', '요청: 빠른 영상, 길이, 첫 장면(콘티), 요청 번호');
  ok(calls.filter(c => c.p === '/v1/jobs/j1').length === 2 && calls.some(c => c.p === '/v1/assets/a1'), '작업 상태를 보다가 다 되면 영상 받기');
  const r = run('doc.scenes[0].cuts[0].results');
  ok(r.length === 1 && r[0].role === '영상' && r[0].img.blob.type === 'video/mp4' && run('nado.credits') === 740, '결과 칸에 영상(용도 "영상"), 남은 크레딧 반영');
  ok(run('serialize()').includes('#### 결과\n- 영상: ![](assets/1화_1-1_결과.mp4)'), '저장: assets/…_결과.mp4, 결과 칸에 경로만');
  ok($('.gen-row video') && $('.gen-row video').hasAttribute('controls'), '결과 칸에서 영상으로 보여 줌');
  // 첫 장면 고르기: 채택 그림 우선 (영상은 빼고)
  run(`doc.scenes[0].cuts[0].results.push({ img: imgFromBlob(new Blob(['jpg'], { type: 'image/jpeg' })), role: '채택', note: '' })`);
  ok((await run('videoFrame(doc.scenes[0].cuts[0])')).type === 'image/jpeg', '첫 장면은 채택한 결과 그림 먼저 (영상은 건너뜀)');
  // 요금제 낮음 / 실패
  plan = 'basic';
  await run('makeVideo(doc.scenes[0].cuts[0], 0, 0, __st, __b)');
  ok(st.textContent.startsWith('영상은 영상 헤비 업로더 요금제 또는 이용권'), '요금제가 낮으면 안내');
  plan = 'creator'; polls = 0; failJob = true;
  await run('makeVideo(doc.scenes[0].cuts[0], 0, 0, __st, __b)');
  ok(st.textContent.startsWith('영상을 만들지 못했어요') && run('nado.credits') === 800 && run('doc.scenes[0].cuts[0].results.length') === 2, '실패하면 안내, 크레딧은 돌려받은 값으로, 결과는 그대로');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
