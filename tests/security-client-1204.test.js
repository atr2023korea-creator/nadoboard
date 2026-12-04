// 2026-12-04 보안 점검(공유 노트 보안점검-1204.md "편집기·PC·태블릿·커넥터") 고침 시험: 1 인쇄 XSS, 4 CSP, 5 링크, 6 서버 주소, 7 PDF 창, 8 커넥터 realpath, 10 토큰 암호화, 크롬 열기 버그
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const R = (...p) => path.join(__dirname, '..', ...p);
const html = fs.readFileSync(R('nadoboard.html'), 'utf8');
const main = fs.readFileSync(R('desktop/main.js'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s);
setTimeout(async () => {
  // 1) 인쇄: 작품 제목으로 </style><script> 를 넣어도 CSS 글자열을 못 벗어남, 미리보기 틀은 스크립트 금지
  w.__evil = 'X";}</style><script>parent.__pwn=1</script><style>a{b:"';
  const out = run(`printHtml([{ label: '1화', doc: { scenes: [], episode: 1 } }], 'script', { title: __evil })`);
  ok(!/<\/style><script>parent\.__pwn/.test(out) && !/<script/i.test(out.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, m => (m.includes('__pwn') ? m : ''))), '1 인쇄: 제목의 </style><script> 가 HTML 로 새지 않음');
  ok(run(`cssStr('a"b<c>\\\\d\\n')`) === 'a\\22 b\\3c c\\3e \\5c d\\a ', '1 인쇄: CSS 글자열 이스케이프 (따옴표·꺾쇠·역슬래시·줄바꿈)');
  ok($('#print-frame').getAttribute('sandbox') === 'allow-modals allow-same-origin', '1 인쇄 미리보기 틀: sandbox (스크립트 못 돎, 인쇄 창은 됨)');
  // 5) 링크는 http(s)만
  ok(run(`parseItem('- 참고: <javascript:alert(1)> 눌러')`) === null && run(`parseItem('- 참고: <https://ex.com/a> 메모')`).href === 'https://ex.com/a', '5 레퍼런스 링크: javascript: 는 버리고 http(s)만');
  ok(html.includes("href: /^https?:\\/\\//i.test(r.href || '') ? r.href : '#'"), '5 예전 파일에 남은 이상한 링크도 누를 수 없게');
  // 6) 나도 AI 서버 주소
  ok(run(`nadoApiOk('https://api.nadocut.com')`) && run(`nadoApiOk('http://localhost:8787')`) && !run(`nadoApiOk('http://evil.com')`) && !run(`nadoApiOk('javascript:1')`), '6 서버 주소: https만 (내 컴퓨터 시험 서버는 http 허용)');
  run(`nado.token = 'tok'; nado.api = 'https://a.example'; window.__out = 0; nadoLogout = q => { __out++; nado.token = ''; }; nadoRefresh = () => {};`);
  $('#nado-api').value = 'https://b.example'; $('#nado-api').dispatchEvent(new w.Event('change'));
  ok(run('__out') === 1 && run('nado.token') === '' && run('nado.api') === 'https://b.example', '6 서버 주소가 바뀌면 로그인(토큰)을 지움 — 예전 토큰을 다른 서버로 안 보냄');
  $('#nado-api').value = 'http://evil.com'; $('#nado-api').dispatchEvent(new w.Event('change'));
  ok(run('nado.api') === 'https://b.example', '6 http 남의 주소는 받지 않음');
  // 10) 토큰: PC판은 운영체제 암호화로, localStorage 에는 빈칸
  run(`window.__sec = {}; window.nadoDesktop = { secretGet: k => __sec[k] || '', secretSet: async (k, v) => { __sec[k] = v; return true; } }; nado.token = 'secret-tok'; saveNado();`);
  await new Promise(r => setTimeout(r, 30));
  ok(run(`__sec['nado-token']`) === 'secret-tok' && JSON.parse(w.localStorage.getItem('nadoboard-nado-ai')).token === '', '10 PC판: 토큰은 암호화 저장소로, localStorage 에는 남기지 않음');
  run(`nadoDesktop.secretSet = async () => false; nado.token = 'tok2'; saveNado();`); await new Promise(r => setTimeout(r, 30));
  ok(JSON.parse(w.localStorage.getItem('nadoboard-nado-ai')).token === 'tok2', '10 암호화를 못 쓰는 컴퓨터면 예전처럼 (로그인이 안 풀리게)');
  const { createSecrets } = require('../desktop/lib/secret.js');
  const f = path.join(os.tmpdir(), `nado-sec-${process.pid}.json`);
  const fake = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('enc:' + s), decryptString: b => b.toString().slice(4) };
  const sec = createSecrets(f, fake);
  ok(sec.set('nado-token', 'abc') && sec.get('nado-token') === 'abc' && !fs.readFileSync(f, 'utf8').includes('"abc"') && !sec.set('other', 'x') && sec.get('other') === '', '10 비밀 파일: 감싼 값만 저장, 정해진 이름만');
  ok(createSecrets(f, { isEncryptionAvailable: () => false }).set('nado-token', 'x') === false, '10 암호화를 못 쓰면 저장 안 함 (false)');
  fs.rmSync(f, { force: true });
  ok(/ipcMain\.on\('nado:secret-get', \(e, k\) => \{ e\.returnValue = fromEditor\(e\) && secrets/.test(main) && /secretGet: key =>/.test(fs.readFileSync(R('desktop/preload.js'), 'utf8')), '10 PC판 창구: 편집기 화면만 읽음');
  // 7) PDF 창: 이 파일과 data: 그림만
  const { allowUrl } = require('../desktop/lib/print.js');
  const self = 'file:///C:/tmp/nado-print-1.html';
  ok(allowUrl(self, self) && allowUrl('data:image/png;base64,xx', self) && !allowUrl('file:///C:/Users/pc/secret.txt', self) && !allowUrl('https://evil.com/x.png', self), '7 PDF 창: 다른 로컬 파일·인터넷 주소는 막음');
  ok(/partition: `nado-print-/.test(fs.readFileSync(R('desktop/lib/print.js'), 'utf8')), '7 PDF 창은 따로 떼어 낸 세션');
  // 4) CSP
  const { cspFor, scriptHashes } = require('../desktop/lib/csp.js');
  const pg = '<head><script src="x.js"></script><script>a()\r\n</script></head>';
  const c = cspFor(pg, 'nado://app');
  ok(scriptHashes(pg).length === 1 && c.includes(scriptHashes(pg)[0]) && !/unsafe-inline'[^;]*;\s*style/.test(c.split('style-src')[0]) && /object-src 'none'/.test(c) && /base-uri 'none'/.test(c), '4 CSP: 화면의 인라인 스크립트만 해시로 허락 (새로 끼운 스크립트는 막힘)');
  ok(scriptHashes('<script>a()\r\n</script>')[0] === scriptHashes('<script>a()\n</script>')[0], '4 CSP 해시는 줄바꿈을 LF 로 맞춰 잼 (HTML 파서와 같게)');
  ok(/const htmlRes = html => new Response\(html, \{ headers: \{ 'content-type': 'text\/html; charset=utf-8', 'content-security-policy': cspFor\(html, ORIGIN\) \} \}\);/.test(main) && (main.match(/return htmlRes\(/g) || []).length >= 3 && !/NADO_NO_CSP/.test(main), '4 PC판 화면(편집기·뷰어·그림 도구·영상편집기) 모두 CSP 와 함께');
  // 크롬 열기 버그
  ok(/ipcMain\.handle\('nado:open-chrome', wrap\(url => \{/.test(main) && !/open-chrome', wrap\(\(e, url\)/.test(main), '버그: 결제 페이지 크롬 열기가 늘 막히던 것 (wrap 이 e 를 넘기지 않음)');
  // 8) 커넥터: 바로가기로 작품 폴더 밖을 가리키면 거절
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-conn-')), outside = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-out-'));
  fs.mkdirSync(path.join(root, 'w')); fs.writeFileSync(path.join(outside, 'secret.txt'), 's');
  let linked = true; try { fs.symlinkSync(outside, path.join(root, 'w', 'link'), 'junction'); } catch { linked = false; }
  process.env.NADO_WORKS = root;
  const src = fs.readFileSync(R('connector/nado-mcp.js'), 'utf8');
  ok(/fs\.realpathSync\(base\)/.test(src) && /realIn\(real, realBase\)/.test(src), '8 커넥터: 실제 경로(realpath)로 작품 폴더 안인지 확인');
  if (linked) {
    const realIn = (p, r) => p === r || p.startsWith(r + path.sep);
    ok(!realIn(fs.realpathSync(path.join(root, 'w', 'link')), fs.realpathSync(path.join(root, 'w'))), '8 (확인) 정션은 실제로 밖을 가리킴 → 위 검사로 거절됨');
  }
  fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true });
  process.exit();
}, 150);
