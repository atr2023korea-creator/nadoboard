// 시놉시스 칸: 글이 길면 저절로 늘어남(화면 절반까지), [⤢ 크게 보기]로 크게, 끌어서 바꾼 크기 기억(prefs.synH)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
// jsdom에는 화면 배치가 없어서 높이를 흉내: style.height 그대로, scrollHeight 는 줄 수 × 24
Object.defineProperty(w.HTMLElement.prototype, 'offsetHeight', { get() { return parseFloat(this.style.height) || 0; } });
Object.defineProperty(w.HTMLTextAreaElement.prototype, 'scrollHeight', { get() { return this.value.split('\n').length * 24; } });
w.innerHeight = 1000;
setTimeout(() => {
  $('#b-syn').click();
  run('fitSynText()');
  const ta = $('#syn-text'), b = $('#b-syn-big');
  ok(b.textContent === '⤢ 크게 보기' && b.dataset.tip.startsWith('시놉시스 칸 크기\n') && parseFloat(ta.style.height) === 160, '처음은 기본 높이, [⤢ 크게 보기] 버튼과 말풍선');
  ta.value = Array.from({ length: 12 }, (_, i) => `${i + 1}줄`).join('\n'); ta.dispatchEvent(new w.Event('input'));
  ok(parseFloat(ta.style.height) === 12 * 24 + 4 && run('setting.synopsis').startsWith('1줄'), '글이 길면 저절로 늘어남');
  ta.value = Array.from({ length: 80 }, () => '긴 줄').join('\n'); ta.dispatchEvent(new w.Event('input'));
  ok(parseFloat(ta.style.height) === 500, '저절로는 화면 절반까지 (그 뒤는 칸 안에서 스크롤)');
  b.click();
  ok(parseFloat(ta.style.height) === 600 && b.textContent === '⤡ 작게 보기' && JSON.parse(w.localStorage.getItem('nadoboard-prefs')).synH === 600, '[크게 보기]: 화면 60%로, 기억');
  b.click();
  ok(!run('prefs.synH') && b.textContent === '⤢ 크게 보기', '[작게 보기]: 다시 저절로');
  ta.style.height = '420px'; ta.dispatchEvent(new w.Event('pointerup'));
  ok(run('prefs.synH') === 420, '모서리를 끌어 바꾼 크기를 기억');
  run('fitSynText()');
  ok(parseFloat(ta.style.height) === 420, '다음에 열어도 그 크기');
  const css = html.replace(/\r/g, '');
  ok(/#syn-dlg\{[^}]*resize:both/.test(css) && /#syn-text\{min-height:160px;max-height:80vh;resize:vertical\}/.test(css), '창도 모서리를 끌어 키울 수 있음, 칸은 위아래로');
}, 200);
