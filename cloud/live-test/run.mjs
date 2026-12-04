// 나도 클라우드 실서버 시험 돌리기 (README.md). 설치판(나도보드)을 --remote-debugging-port=9333 으로 띄운 뒤:
//   node cloud/live-test/run.mjs            → check.js (돈 안 듦, 시험 작품만 만들고 휴지통으로)
//   node cloud/live-test/run.mjs <js파일>    → 그 파일을 편집기 페이지에서 돌림
// 로그인 토큰은 앱 안에서만 쓴다 (이 스크립트는 토큰을 읽거나 출력하지 않는다)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const file = process.argv[2] || fileURLToPath(new URL('./check.js', import.meta.url));
let list;
try { list = await (await fetch('http://127.0.0.1:9333/json')).json(); } catch { console.log('설치판이 9333 포트로 떠 있지 않습니다 (README.md 1번).'); process.exit(1); }
const page = list.find(p => p.type === 'page' && p.url.includes('nadoboard'));
if (!page) { console.log('나도보드 편집기 화면을 찾지 못했습니다.'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async()=>{${readFileSync(file, 'utf8')}})()`, awaitPromise: true, returnByValue: true, timeout: 590000 } }));
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id !== 1) return;
  const r = m.result;
  let fail = true;
  if (r.exceptionDetails) console.log('오류:', r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails));
  else { const v = r.result.value; console.log(JSON.stringify(v, null, 1)); fail = !v || (Array.isArray(v.log) && v.log.some(l => !l.startsWith('PASS') && !l.startsWith('정리'))); }
  ws.close(); process.exit(fail ? 1 : 0);
};
