// 시험 작품 '하루의 길'(samples/하루의길)이 편집기 읽기 코드로 문제없이 읽히는지 본다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8'), dir = path.join(ROOT, 'samples', '하루의길');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window; w.Element.prototype.scrollIntoView = () => {}; w.URL.createObjectURL = () => 'blob:x';
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
setTimeout(() => {
  const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const st = w.parseSetting(rd('작품설정.md')).setting;
  ok(st.synopsis.includes('강하루') && st.style && st.world, '작품설정.md: 시놉시스·그림체·세계관');
  ok(st.characters.map(c => c.name).join(',') === '강하루,김인범,철민 (가칭)' && st.characters.every(c => c.look && c.voice), `작품설정.md: 캐릭터 ${st.characters.length}명, 외모·말투 모두 있음`);
  const o = w.parseOutline(w.stripFrontMatter(rd('_마스터.ndc')));
  const eps = o.parts.flatMap(p => p.eps);
  ok(o.parts.length === 4 && eps.length === 10 && eps.every(e => e.summary && e.hook) && o.foreshadow.length === 7, `_마스터.ndc: 부 ${o.parts.length}, 화 ${eps.length}, 복선 ${o.foreshadow.length}`);
  const ctx = w.episodeContext(o, '1');
  ok(ctx.includes('없음 (첫 화)') && ctx.includes('머리끈') && ctx.includes('명함') && !ctx.includes('1388'), '1화 맥락: 첫 화, 1화 복선만');
  const d = w.parseNdc(rd('하루의길_1화.ndc'));
  const cuts = d.scenes.flatMap(s => s.cuts);
  ok(d.episode === '1' && d.scenes.length === 5 && cuts.length >= 25 && cuts.length <= 30, `1화.ndc: 씬 ${d.scenes.length}, 컷 ${cuts.length}`);
  ok(cuts.every(c => c.scene && c.intent) && cuts.filter(c => c.prompt).length === 4, '모든 컷에 장면·연출 의도, 프롬프트 4컷');
  ok(cuts[cuts.length - 1].dialogue.includes('아빠한테 가 볼까?') && eps[0].hook.includes('아빠한테 가 볼까?'), '끝 컷 = 마스터의 1화 끝 훅');
  w.eval('doc = parseNdc(' + JSON.stringify(rd('하루의길_1화.ndc')) + ')');
  ok(w.eval('serialize()') === rd('하루의길_1화.ndc'), '편집기 저장 결과와 글자 하나까지 같음 (형식 정확)');
}, 300);
