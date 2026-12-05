// 2026-12-05 점검(오피스 언어 바꾸기와 비교): 설정에서 English로 바꿔도 맨 위 [로그인]·홈 카드·최근 작품·화면 읽기 이름이 한국어로 남았다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HAN = /[\uac00-\ud7a3]/;
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.localStorage.setItem('nadoboard-prefs', JSON.stringify({ tips: true, lang: 'ko', creditAsk: true, guideSeen: 1 })); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  await wait(400);
  const found = new Map();
  const scan = label => {
    const d = w.document;
    const walker = d.createTreeWalker(d.body, 4);
    let n; while ((n = walker.nextNode())) {
      const p = n.parentElement; if (!p || p.closest('script,style,textarea,option[value="ko"],#tip,[contenteditable]')) continue;
      const s = n.textContent.trim(); if (s && HAN.test(s)) { const k = 'text: ' + s.slice(0, 70); if (!found.has(k)) found.set(k, label + ' <' + p.tagName.toLowerCase() + (p.id ? '#' + p.id : '') + (p.className && typeof p.className === 'string' ? '.' + p.className.split(' ')[0] : '') + '>'); }
    }
    for (const e of d.querySelectorAll('[data-tip],[placeholder],[aria-label],[title]')) for (const a of ['data-tip', 'placeholder', 'aria-label', 'title']) { const v = e.getAttribute(a); if (v && HAN.test(v)) { const k = a + ': ' + v.slice(0, 70); if (!found.has(k)) found.set(k, label + ' <' + e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '>'); } }
  };
  const run = s => { try { return w.eval(s); } catch (e) { console.log('ERR', s, e.message); } };
  run('openHome(); renderHome(); closeHome(); showTab("syn"); showTab("set"); showTab("conti")'); await wait(50);
  run(`const s = document.querySelector('#p-lang'); s.value = 'en'; s.onchange({ target: s })`); await wait(80);
  run('render()'); scan('main');
  run('openHome()'); scan('home'); run('closeHome()');
  for (const tab of ['syn', 'set', 'dir', 'file', 'conti']) { run(`try { showTab('${tab}') } catch {}`); await wait(30); scan('tab:' + tab); }
  run(`addCut(); render()`); scan('cut');
  await run(`quickStart('novel')`); await wait(60); run(`showTab('dir')`); await wait(30); scan('novel');
  await run(`quickStart('video')`); await wait(60); run('addCut(); render()'); scan('video');
  run(`document.querySelector('#prefs').showModal(); document.querySelectorAll('#prefs [data-pt]').forEach(b => b.click && b.tagName==='BUTTON' && b.click())`); scan('prefs');
  // 일부러 남긴 것: 설정의 언어 이름(한국어), 문체 버튼의 한국어 어미 설명(-다·-습니다·-요)
  const left = [...found].filter(([k, v]) => !(v.includes('#b-prefs') || k.includes('Korean -')));
  for (const [k, v] of left) console.log('  남음', v, k.slice(0, 60));
  ok(left.length === 0, '실행 중에 English로 바꾸면 홈·탭·컷·소설·영상·설정에 한국어가 남지 않음 (남은 ' + left.length + ')');
  process.exit();
})();
