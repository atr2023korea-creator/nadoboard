// 철칙(2026-12-01 대표님): AI가 일해서 크레딧이 들 수 있는 버튼·메뉴 글자에는 'AI'가 꼭 들어간다 (ko·en, 말풍선 첫 줄도).
// AI를 부르는 함수에 이어진 버튼을 코드에서 찾아 검사하므로, 새 버튼도 저절로 걸린다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
// AI(내 Claude·나도 AI)를 부르는 함수
const AI_FNS = ['runClaude', 'claudeOrPaste', 'nadoImage', 'nadoServerSample', 'makeVideo', 'makeCutImage', 'makeCharImage', 'regenImage', 'genAll', 'videoAll', 'dirFillPlots', 'dirReflect', 'dirMakeScript', 'dirAskClaude', 'askClaude', 'fillLook', 'applyIssue', 'openGaps', 'openCheck'];
const FN_RE = new RegExp(`\\b(${AI_FNS.join('|')})\\(`);
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  await new Promise(r => setTimeout(r, 200));
  const ko = w.eval('I18N.ko'), en = w.eval('I18N.en');
  const keys = new Set(), ids = new Set();
  // 1) 코드로 만드는 버튼: btn(t('키'), 말풍선, () => AI함수(...)) — 같은 줄의 다음 btn( 앞까지
  for (const line of html.split(/\r?\n/)) {
    const segs = line.split(/\bbtn\(/).slice(1);
    for (const seg of segs) {
      const m = /^(?:[^,]*?\?\s*t\('[\w.]+'\)\s*:\s*)?t\('([\w.]+)'/.exec(seg) || /^[^,]*?:\s*t\('([\w.]+)'\)/.exec(seg);
      if (m && FN_RE.test(seg)) keys.add(m[1]);
    }
    // 2) 화면에 박힌 버튼: $('#id').onclick = … AI함수 / prog: $('#id')
    let m;
    if ((m = /\$\('#([\w-]+)'\)\.(?:onclick\s*=|addEventListener\('click',)(.*)$/.exec(line)) && (FN_RE.test(m[2]) || new RegExp(`=\\s*(${AI_FNS.join('|')})\\s*;`).test(m[2]))) ids.add(m[1]);
    for (const p of line.matchAll(/prog: \$\('#([\w-]+)'\)/g)) ids.add(p[1]);
  }
  keys.add('btn.dirMake'); // (대본 있음/없음에 따라 라벨이 바뀌는 버튼)
  for (const id of ids) { const e = w.document.getElementById(id); const k = e?.dataset.i18n; if (k) keys.add(k); }
  ok(keys.size >= 20, `AI 버튼 ${keys.size}개를 코드에서 찾음`);
  const bad = [...keys].filter(k => !/AI/.test(ko[k] || '') || !/AI/.test(en[k] || ''));
  ok(!bad.length, "AI 버튼 글자에 'AI' (ko·en) " + bad.map(k => `${k}=${ko[k]}`).join(', '));
  // 말풍선 첫 줄 (버튼에 붙은 말풍선 키)
  const tipBad = [];
  for (const id of ids) { const e = w.document.getElementById(id); const tk = e?.dataset.tipKey; if (tk && !(/AI/.test((ko[tk] || '').split('\n')[0]) && /AI/.test((en[tk] || '').split('\n')[0]))) tipBad.push(tk); }
  for (const line of html.split(/\r?\n/)) for (const seg of line.split(/\bbtn\(/).slice(1)) {
    const m = /^t\('([\w.]+)'[^)]*\),\s*t\('([\w.]+)'/.exec(seg);
    if (m && FN_RE.test(seg) && !(/AI/.test((ko[m[2]] || '').split('\n')[0]) && /AI/.test((en[m[2]] || '').split('\n')[0]))) tipBad.push(m[2]);
  }
  ok(!tipBad.length, "말풍선 첫 줄에도 'AI' " + tipBad.join(', '));
  // 크레딧이 들지 않는 것은 'AI'를 붙이지 않음 (예: 요청 글 복사·대본 틀)
  const free = ['btn.charsPrompt', 'btn.outlinePrompt', 'btn.epPrompt', 'btn.dirSkel', 'btn.pasteCopy', 'btn.print', 'view.webtoon'];
  ok(free.every(k => ko[k] && !/AI/.test(ko[k])), "크레딧이 들지 않는 버튼에는 'AI'가 없음");
  // 사용법 자료(말풍선에서 저절로)에도 반영됨
  const p = w.eval(`askcPrompt('그림은 어떻게 다시 만들어?')`);
  ok(/AI/.test(p) , '사용법 자료에도 AI 이름이 들어감');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
