// 태블릿 실기기에서 찾은 편집기 문제 (2026-12-04): 터치 기기 문구(@t)·44px 누르는 칸·소설 글 칸 너비·영상편집기 탐색기 문구
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'nadoboard.html'), 'utf8');
const vhtml = fs.readFileSync(path.join(root, 'video', 'editor.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const open = (src, touch) => new JSDOM(src, { virtualConsole: new VirtualConsole(), // 영상편집기의 canvas 미구현 알림 숨김
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome',
  beforeParse(w) {
    w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder;
    w.matchMedia = q => ({ matches: touch && /pointer:\s*coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  },
}).window;
process.on('unhandledRejection', e => { ok(false, '실행 오류 ' + e); process.exit(); });
(async () => {
  const pc = open(html, false), tab = open(html, true);
  await new Promise(r => setTimeout(r, 120));
  const KEYS = ['prefs.t.app', 'tip.prefs.t.app', 'prefs.tips.desc', 'syn.genres.desc', 'ver.local', 'ver.none', 'tip.ver.menu'];
  ok(KEYS.every(k => tab.eval(`I18N.ko['${k}@t'] && I18N.en['${k}@t']`)), '터치 문구(@t)는 한국어·영어 짝');
  ok(pc.eval(`t('prefs.t.app')`) === '데스크톱판' && tab.eval(`t('prefs.t.app')`) === '태블릿판', '설정 탭 이름: 컴퓨터는 데스크톱판, 태블릿은 태블릿판');
  ok(!/마우스/.test(tab.eval(`t('prefs.tips.desc')`)) && /길게/.test(tab.eval(`t('prefs.tips.desc')`)) && /마우스/.test(pc.eval(`t('prefs.tips.desc')`)), '말풍선 설정 설명: 태블릿은 길게 누르기');
  ok(tab.eval(`t('ver.local')`) === '이 기기 백업' && !/컴퓨터/.test(tab.eval(`t('tip.ver.menu') + t('ver.none')`)) && pc.eval(`t('ver.local')`) === '이 컴퓨터 백업', '지난 글 보기: 태블릿은 이 기기 백업');
  ok(!/마우스/.test(tab.eval(`t('syn.genres.desc')`)), '장르 고르기 설명도 터치 말');
  const T2 = ['tip.th.cut', 'tip.deskConnect', 'tip.nadoGoogle', 'tip.cloudw', 'tip.view.in'];
  ok(T2.every(k => tab.eval(`I18N.en['${k}@t']`)) && !/마우스|이 컴퓨터|데스크톱판/.test(T2.map(k => tab.eval(`t('${k}')`)).join('')) && /마우스/.test(pc.eval(`t('tip.view.in') + t('tip.th.cut')`)), '태블릿 말풍선: 클라우드·Claude 연결·컷 머리·확대·Google 로그인에 마우스·이 컴퓨터·데스크톱판 말 없음 (영어판 짝)');
  // 누르는 칸 44px (터치)
  ok(/@media \(pointer:coarse\)\{[^\n]*\.ai-job-stop\{min-width:64px;min-height:44px/.test(html), '터치: AI 작업 [멈춤] 44px 이상');
  ok(/@media \(pointer:coarse\)\{[^\n]*\.nado-form:has\(>input\[type=checkbox\]\)\{[^}]*min-height:44px/.test(html) && /\.nado-form>input\[type=checkbox\]\{width:24px;height:24px/.test(html), '터치: 체크칸 줄(예: 이 기기에서 클라우드 쓰기) 44px, 체크칸 24px');
  ok(/body:not\(\.prev-on\) \.nv-main\{max-width:none\}/.test(html), '소설: 미리보기를 접으면 글 칸이 넓어짐');
  // 영상편집기: 태블릿에선 윈도우 탐색기 말 빼기
  const vpc = open(vhtml, false), vtab = open(vhtml, true);
  await new Promise(r => setTimeout(r, 80));
  ok(/탐색기/.test(vpc.eval(`t('start.p') + t('tip.addMedia')`)) && !/탐색기/.test(vtab.eval(`t('start.p') + t('tip.addMedia')`)), '영상편집기: 태블릿에선 윈도우 탐색기 끌어 놓기 문구 없음');
  ok(vtab.eval(`I18N.en['start.p@t'] && I18N.en['tip.addMedia@t']`) && !/Explorer/.test(vtab.eval(`I18N.en['start.p@t'] + I18N.en['tip.addMedia@t']`)), '영상편집기 터치 문구 영어판');
  process.exit();
})();
