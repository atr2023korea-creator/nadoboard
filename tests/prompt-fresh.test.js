// 장면을 고쳐 저장하고 다시 열어도 '예전 프롬프트'를 안다 (파일의 <!-- src:해시 -->), 그리기·다시 만들기 전 자동으로 새로 씀,
// 흉터는 오래된 것·대본에 없는 피는 막음, 발·신발 규칙, 결과 그림 [이 그림 쓰기] 체크, 표 머리·씬 줄 고정 (2026-12-03 거북이날다 #1-2)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const posts = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.Blob = globalThis.Blob;
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => ({ ok: status < 400, status, json: async () => j, blob: async () => new Blob(['png2'], { type: 'image/png' }) });
      if (p === '/v1/ai/image') { posts.push(JSON.parse(o.body)); return res(200, { assetId: 'a' + posts.length, credits: 90 }); }
      if (p.startsWith('/v1/assets/')) return res(200, {});
      return res(404, { error: 'not_found' });
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
let n = 0; w.URL.createObjectURL = () => 'blob:' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const SETF = s => `setting = parseSetting(${JSON.stringify('---\nformat: ndc-setting\nversion: 0.2\ntitle: 거북\n---\n\n## 캐릭터\n\n### 하루\n- 외모: ' + s + '\n')}).setting`;
(async () => {
  await wait(200);
  w.__autoAsk = true;
  // 1. 파일에 기준 해시를 남기고, 다시 열어도 예전 프롬프트를 안다
  run(SETF('20대 남자, 짧은 검은 머리, 왼쪽 눈썹 위 흉터, 흰 운동화'));
  run(`const c = doc.scenes[0].cuts[0]; c.scene = '하루가 운동화를 신고 서 있다'; setCutPrompt(c, 'a young man in sneakers');`);
  const t1 = run('serialize()');
  const h = /<!-- src:([0-9a-f]{8}) -->/.exec(t1);
  ok(h && t1.includes('a young man in sneakers\n<!-- src:' + h[1] + ' -->'), '저장: 프롬프트 칸 끝에 기준 해시 한 줄 (' + h?.[1] + ')');
  const d1 = run(`JSON.stringify((d => ({ h: d.scenes[0].cuts[0].promptSrcH, st: promptStale(d.scenes[0].cuts[0]), lg: !!d.scenes[0].cuts[0].promptLegacy, p: d.scenes[0].cuts[0].prompt }))(parseNdc(${JSON.stringify(t1)})))`);
  ok(JSON.parse(d1).h === h[1] && !JSON.parse(d1).st && !JSON.parse(d1).lg && JSON.parse(d1).p === 'a young man in sneakers', '다시 열기: 해시를 읽고, 프롬프트 글에는 섞이지 않음, 예전 아님');
  const t2 = t1.replace('하루가 운동화를 신고 서 있다', '하루가 한쪽은 크록스, 한쪽은 운동화를 신고 서 있다');
  ok(run(`promptStale(parseNdc(${JSON.stringify(t2)}).scenes[0].cuts[0])`) === true, '장면을 고친 파일을 다시 열면 예전 프롬프트로 앎 (크록스)');
  run(`doc.scenes[0].cuts[0].refs.push({ kind: 'link', href: 'https://x.test/a', role: '신발', note: '' })`);
  ok(run('promptStale(doc.scenes[0].cuts[0])') === true, '레퍼런스를 더해도 예전 프롬프트');
  run(`doc.scenes[0].cuts[0].refs.length = 0`);
  // 2. 해시 없는 예전 파일: '알 수 없음', 저장해도 해시를 지어내지 않음
  const old = '---\nformat: ndc\n---\n## 씬 1\n### #1-1\n#### 장면\n옥상.\n#### 프롬프트\na rooftop\n';
  ok(run(`(c => c.promptLegacy && !promptStale(c) && promptUnknown(c))(parseNdc(${JSON.stringify(old)}).scenes[0].cuts[0])`) === true, '해시 없는 예전 파일: 지금 대본의 것인지 모름으로 표시');
  // 3. 그리기 전: 예전이면 묻지 않고 새로 씀
  run(`const c = doc.scenes[0].cuts[0]; c.scene = '하루가 한쪽은 크록스, 한쪽은 운동화를 신고 서 있다'`);
  ok(run('promptStale(doc.scenes[0].cuts[0])') === true, '장면을 고치면 예전 프롬프트');
  w.__autoAsk = false; let asked = 0; const oldAsk = w.ask; w.eval('ask = async () => { window.__asked = (window.__asked || 0) + 1; return true; }');
  const p2 = await run(`freshCutPrompt(doc.scenes[0].cuts[0], 0, 0, null)`);
  asked = w.__asked || 0;
  ok(!asked && p2.includes('크록스') && !run('promptStale(doc.scenes[0].cuts[0])') && $('#toast').textContent.includes('새로 썼어요'), '그리기 전: 묻지 않고 지금 장면으로 새로 씀 + 알림 (' + p2.slice(0, 60) + '…)');
  // 예전 파일이면 한 번 묻고, 취소하면 그대로 받아들여 다음엔 안 물음
  run(`doc = parseNdc(${JSON.stringify(old)}); window.__asked = 0; ask = async () => { window.__asked++; return false; }`);
  const p3 = await run(`freshCutPrompt(doc.scenes[0].cuts[0], 0, 0, null)`);
  const p4 = await run(`freshCutPrompt(doc.scenes[0].cuts[0], 0, 0, null)`);
  ok(w.__asked === 1 && p3 === 'a rooftop' && p4 === 'a rooftop', '예전 파일: 한 번만 묻고, 취소면 지금 프롬프트 그대로');
  ok(run('serialize()').includes('a rooftop\n<!-- src:'), '받아들인 뒤 저장하면 해시를 남김');
  run(`doc = parseNdc(${JSON.stringify(old)}); ask = async () => true`);
  const p5 = await run(`freshCutPrompt(doc.scenes[0].cuts[0], 0, 0, null)`);
  ok(p5 !== 'a rooftop' && p5.includes('옥상'), '예전 파일에서 [확인]: 지금 대본으로 새로 씀');
  w.__autoAsk = true;
  // 4. 흉터·피·발 규칙
  ok(run(`scarSafe('왼쪽 눈썹 위 흉터')`).includes('old healed scar: thin pale line, no blood, no fresh wound') && run(`scarSafe('짧은 머리')`) === '짧은 머리' && run(`scarSafe('old healed scar on brow')`) === 'old healed scar on brow', '흉터 외모 낱말 → 오래된 흉터로 못 박음 (흉터 없으면 그대로)');
  ok(run(`promptGuard({ scene: '옥상에 서 있다', intent: '', dialogue: '' }, 'a man on a roof')`) === 'a man on a roof, no blood, no injury, not looking at the camera, eyes on someone or something within the scene.', '대본에 피·상처가 없으면 끝에 no blood, no injury');
  ok(run(`promptGuard({ scene: '이마에서 피가 흐른다', intent: '', dialogue: '' }, 'a man bleeding')`) === 'a man bleeding, not looking at the camera, eyes on someone or something within the scene.', '대본에 피가 있으면 막지 않음');
  ok(run(`promptGuard({ scene: '옥상', intent: '', dialogue: '' }, 'a roof, no blood, no injury, not looking at the camera, eyes on someone or something within the scene.')`) === 'a roof, no blood, no injury, not looking at the camera, eyes on someone or something within the scene.', '막음말을 두 번 쓰지 않음');
  run(`doc = parseNdc('---\\nformat: ndc\\n---\\n## 씬 1\\n### #1-1\\n#### 장면\\n하루가 한쪽은 크록스를 신었다.\\n')`); run(SETF('20대 남자, 왼쪽 눈썹 위 흉터, 흰 운동화'));
  const bp = run(`buildCutPrompt(doc.scenes[0].cuts[0], [])`);
  ok(bp.includes('anatomically correct feet') && bp.includes('Crocs clogs') && bp.includes('no blood, no injury') && bp.includes('old healed scar') && bp.includes('장면이 요구할 때만'), 'Claude에게 주는 규칙: 발 방향·장면의 신발 우선·흉터는 오래된 것·피 지어내지 않기');
  const base = run(`cutPromptBase(doc.scenes[0].cuts[0])`);
  ok(base.includes('old healed scar') , '기본 틀 프롬프트에도 흉터는 오래된 것');
  // 5. 다시 만들기: 지금 대본으로 (예전 그림의 프롬프트가 아니라)
  run(`nado.token = 'tok'; nado.credits = 100; nado.api = 'http://localhost:8787';
    const c = doc.scenes[0].cuts[0]; setCutPrompt(c, 'old sneaker prompt'); c.results.push({ img: imgFromBlob(new Blob(['p1'], { type: 'image/png' })), role: '', note: '', gen: { prompt: 'old sneaker prompt' } });
    c.scene = '하루가 한쪽은 크록스, 한쪽은 운동화를 신었다.'; render();`);
  await run(`regenImage({ kind: 'cut', cut: doc.scenes[0].cuts[0], si: 0, ci: 0, arr: doc.scenes[0].cuts[0].results, j: 0 }, false)`); await wait();
  ok(posts.length === 1 && !posts[0].prompt.includes('old sneaker') && posts[0].prompt.includes('크록스') && posts[0].prompt.includes('no blood, no injury, not looking at the camera, eyes on someone or something within the scene. ') && posts[0].prompt.includes('not photorealistic'), '[AI 다시 만들기]: 장면이 바뀌었으면 프롬프트를 새로 써서 그림 (' + posts.length + ' ' + posts[0]?.prompt + ')');
  ok(!run(`I18N.ko['btn.regen']`).includes('🔄') && !run(`I18N.en['btn.regen']`).includes('🔄') && !run(`I18N.ko['stale.note']`).includes('⚠'), '다시 만들기·예전 알림 글에 이모지 없음');
  // 6. 결과 그림: [이 그림 쓰기] 체크 (뜻 모를 '쓰기로 했으면 "채택"' 칸 없앰)
  run(`const c = doc.scenes[0].cuts[0]; c.open = true; c.results.push({ img: imgFromBlob(new Blob(['p2'], { type: 'image/png' })), role: '', note: '' }); render();`);
  const picks = $$('.gen-row .res-pick');
  ok(picks.length === run('doc.scenes[0].cuts[0].results.length') && picks.every(p => p.dataset.tip && p.textContent.includes('이 그림 쓰기')) && !$$('.gen-row input.ref-role').some(i => i.placeholder.includes('채택')), '결과 그림마다 [이 그림 쓰기] 체크 (말풍선), "채택" 글 칸 없음');
  picks[0].querySelector('input').click(); await wait();
  $$('.gen-row .res-pick')[1].querySelector('input').click(); await wait();
  ok(run(`doc.scenes[0].cuts[0].results.map(r => r.role).join('|')`) === '|채택|', '하나만 고름: 다른 그림을 고르면 앞의 것은 풀림, 파일에는 "채택" ' + run(`doc.scenes[0].cuts[0].results.map(r => r.role).join('|')`));
  ok($$('input.ref-role').every(i => i.dataset.tip), '메모 칸에도 말풍선');
  // 7. 표 머리·지금 씬 줄 고정
  ok(html.includes('.sheet thead th{position:sticky;top:0;z-index:4}') && !html.includes('.sheet thead th{position:relative}'), '표 머리 줄: 칸 너비 조절이 sticky를 덮지 않음 (예전엔 relative로 덮여 안 붙음)');
  ok(html.includes('.sheet tr.scene-row th{position:sticky;top:var(--thead-h,40px)') && html.includes("r.setProperty('--thead-h', th.offsetHeight + 'px')"), '지금 씬 줄: 표 머리 바로 밑에 붙고, 다음 씬 줄이 오면 바뀜');
  ok(html.includes('.sheet table{border-collapse:separate;border-spacing:0}'), '표 테두리를 떨어진 방식으로: 크롬에서 붙은 머리 줄 아래로 칸 속 그림·글이 비치지 않음 (크롬 실제 확인)');
})();
