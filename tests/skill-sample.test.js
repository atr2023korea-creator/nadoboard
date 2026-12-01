const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8'), dir = process.argv[3] || path.join(ROOT, 'samples', '나도웹툰');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window; w.Element.prototype.scrollIntoView = () => {}; w.URL.createObjectURL = () => 'blob:x';
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
setTimeout(() => {
  const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const o = w.parseOutline(w.stripFrontMatter(rd('_마스터.ndc')));
  const eps = o.parts.flatMap(p => p.eps);
  ok(o.parts.length === 3 && eps.length === 5 && eps.every(e => e.summary && e.hook) && o.foreshadow.length === 3, `_마스터.ndc: 부 ${o.parts.length}, 화 ${eps.length}, 복선 ${o.foreshadow.length}`);
  ok(/2화[^\n]*거둘 곳: 3화/.test(w.episodeContext(o, '2')) && w.episodeContext(o, '2').includes('앞 화: 1화 빈 원고'), '2화 맥락 (앞 화, 관련 복선)');
  const d = w.parseNdc(rd('나도웹툰_2화.ndc'));
  let cuts = 0; d.scenes.forEach(s => cuts += s.cuts.length);
  ok(d.episode === '2' && d.scenes.length === 3 && cuts === 7, `2화.ndc: 씬 ${d.scenes.length}, 컷 ${cuts}`);
  ok(d.scenes[2].cuts[3].dialogue === '팀장: 이거… 네가 그렸어?', '끝 컷 = 마스터의 끝 훅');
  // 편집기가 다시 저장해도 똑같은지 (형식을 정확히 지켰는지)
  w.eval('doc = parseNdc(' + JSON.stringify(rd('나도웹툰_2화.ndc')) + ')');
  ok(w.eval('serialize()') === rd('나도웹툰_2화.ndc'), '편집기 저장 결과와 글자 하나까지 같음 (형식 정확)');
  const st = w.parseSetting(rd('작품설정.md')).setting;
  ok(st.synopsis.includes('민수') && st.characters[0].name === '민수', '작품설정.md 읽기');
}, 300);
