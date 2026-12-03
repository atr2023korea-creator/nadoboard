// 그림체가 뒤 컷으로 갈수록 실사로 흔들리던 것, 같은 씬·같은 앵글인데 배경·인물 거리가 벌어지던 것 (2026-12-03 대표님, 거북이날다 1화)
// → 작품 그림체를 영어 한 구절로 한 번 정해 모든 컷 끝에 글자 그대로 + 실사 막음말, 사진 같은 낱말 빼기, 같은 씬 앞 컷 그림을 참고 그림 첫 장으로
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window, run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { }; let nU = 0; w.URL.createObjectURL = () => 'blob:' + (nU++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
(async () => {
  await wait(200);
  w.__autoAsk = true;
  run(`setting.style = '흑색 투박한 펜선에 단조로운 색감. 안개 낀 듯 그리다 만 회색 배경. 수채화풍';
    window.__claude = []; sampleFn = async (input) => { window.__claude.push(input); return { text: 'rough thick black pen lines, muted flat watercolor, foggy unfinished gray ink-wash background' }; };
    shrink = async b => b; blobB64 = async b => 'B64'; imgBlob = async img => img.blob;
    window.__sent = []; nadoImage = async (p, refs) => { window.__sent.push({ p, refs }); return imgFromBlob(new Blob(['n'], { type: 'image/png' })); };
    doc = parseNdc('---\\nformat: ndc\\n---\\n## 씬 1 · 골목 · 밤\\n### #1-1\\n#### 장면\\n골목에 선 하루\\n### #1-2\\n#### 장면\\n하루가 뒤돌아본다\\n## 씬 2 · 방\\n### #2-1\\n#### 장면\\n빈 방\\n');
    doc.scenes[0].cuts[0].results = [{ img: imgFromBlob(new Blob(['p1'], { type: 'image/png' })), role: '', note: '' }, { img: imgFromBlob(new Blob(['p1b'], { type: 'image/png' })), role: '채택', note: '' }];
    doc.scenes[0].cuts[0].prompt = 'Wide shot, eye level. A girl at frame-left in a foggy gray back alley at night, one streetlamp from upper left. no text, no watermark.';`);
  // 1. 그림체 고정
  await run(`drawCut('Close-up of a girl, realistic lighting, highly detailed, 8k, family photo charm in hand, no text, no watermark', doc.scenes[0].cuts[1])`);
  const a = w.__sent[0];
  ok(w.__claude.length === 1 && w.__claude[0].includes('Translate this webtoon art-style') && w.__claude[0].includes('수채화풍'), '작품 그림체(한국어)를 영어 한 구절로 한 번만 정함');
  ok(a.p.includes('Art style, identical in every panel of this work: rough thick black pen lines, muted flat watercolor, foggy unfinished gray ink-wash background.') && a.p.includes('not photorealistic, no photographic background, no 3D render'), '모든 컷 끝에 같은 그림체 문장 + 실사 막음말');
  ok(!/realistic lighting|highly detailed|8k/.test(a.p.split('Art style')[0]) && a.p.includes('family photo charm'), '사진 같은 낱말(realistic lighting·highly detailed·8k)은 빼고, 소품 "photo charm"은 그대로');
  await run(`drawCut('An empty room, no text, no watermark', doc.scenes[1].cuts[0])`);
  const b = w.__sent[1];
  ok(w.__claude.length === 1 && b.p.includes('Art style, identical in every panel of this work: rough thick black pen lines'), '다음 컷은 다시 묻지 않고 글자 그대로 같은 문장 (이 브라우저에 보관)');
  ok(Object.keys(w.localStorage).some(k => k.startsWith('nadoboard-style-en:')), '영어 그림체는 그림체 글의 해시로 보관 (그림체를 고치면 다시 정함)');
  // 2. 같은 씬 앞 컷 그림을 참고 그림 첫 장으로
  ok(a.refs.length === 1 && a.refs[0].type === 'image/png' && a.p.includes('The first attached image is the previous panel of the same scene') && a.p.includes("each character's position and scale"), '같은 씬 앞 컷의 쓰기로 한 그림을 참고 그림 첫 장으로 + 배경·구도·인물 위치 유지 안내');
  ok(!b.refs?.length && !b.p.includes('previous panel'), '씬의 첫 컷(앞 컷이 다른 씬)은 앞 컷 그림 없음');
  // 3. Claude에게 주는 규칙: 그림체 문장은 쓰지 않음, 앞 컷 프롬프트의 배경 구절을 글자 그대로
  const bp = run(`buildCutPrompt(doc.scenes[0].cuts[1], [])`);
  ok(bp.includes('그림체 문장은 쓰지 않는다') && bp.includes('배경 묘사 구절을 앞 컷 프롬프트에서 글자 그대로') && bp.includes('앞 컷 프롬프트(같은 씬') && bp.includes('foggy gray back alley at night'), 'Claude 요청: 그림체 문장은 편집기가 붙임, 같은 씬 앞 컷 프롬프트를 주고 배경·위치를 글자 그대로 이어받게');
  ok(!run(`buildCutPrompt(doc.scenes[1].cuts[0], [])`).includes('앞 컷 프롬프트(같은 씬'), '씬의 첫 컷에는 앞 컷 프롬프트를 주지 않음 (토큰 절약)');
  // 4. 다시 만들기도 같은 꼴
  run(`doc.scenes[0].cuts[1].results = [{ img: imgFromBlob(new Blob(['r'], { type: 'image/png' })), role: '', note: '', gen: { prompt: 'x' } }]; setCutPrompt(doc.scenes[0].cuts[1], 'A girl turns back, no text, no watermark.'); nado.token = 'tok'; nado.credits = 50; keepNewImgs = async () => {};`);
  await run(`regenImage({ kind: 'cut', cut: doc.scenes[0].cuts[1], si: 0, ci: 1, arr: doc.scenes[0].cuts[1].results, j: 0 }, false)`); await wait();
  const c = w.__sent[2];
  ok(c && c.p.startsWith('A girl turns back') && c.p.includes('Art style, identical in every panel') && c.p.includes('previous panel of the same scene') && c.refs.length === 1, '[AI 다시 만들기]도 그림체 고정 문장·앞 컷 그림');
})();
