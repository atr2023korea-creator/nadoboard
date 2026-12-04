// 영상 형식 바꾸기(/v1/convert) 실제 변환 1번 — WaveSpeed 유료(1초 영상 약 $0.0002). 대표님 허락이 있을 때만 돌린다.
// node cloud/live-test/run.mjs cloud/live-test/convert-paid.js
const log = [], t0 = Date.now();
const ok = (n, c, x) => log.push((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? ' — ' + JSON.stringify(x) : ''));
const H = { authorization: 'Bearer ' + nado.token };
// 1) 1초 시험 영상 (나도리 이름이 움직이는 캔버스를 녹화)
const cv = document.createElement('canvas'); cv.width = 320; cv.height = 240;
const g = cv.getContext('2d'), st = cv.captureStream(30);
const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
const rec = new MediaRecorder(st, { mimeType: type }), chunks = [];
rec.ondataavailable = e => e.data.size && chunks.push(e.data);
let f = 0; const tick = setInterval(() => { g.fillStyle = '#2d6a4f'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#fff'; g.font = '32px sans-serif'; g.fillText('나도리', 20 + f * 6, 130); f++; }, 33);
rec.start(100); await new Promise(r => setTimeout(r, 1500)); rec.requestData(); rec.stop(); await new Promise(r => rec.onstop = r); clearInterval(tick);
const blob = new Blob(chunks, { type: 'video/webm' });
ok('시험 영상 만듦', blob.size > 1000, blob.size);
if (blob.size <= 1000) return { log, note: '시험 영상이 비어 변환 요청을 보내지 않음 (돈 안 듦)' };
// 2) 변환 요청 (본문에 영상 그대로)
const rid = 'live-' + Date.now();
let r = await fetch(nado.api + '/v1/convert?format=mp4&requestId=' + rid, { method: 'POST', headers: { ...H, 'content-type': 'video/webm' }, body: blob });
let j = await r.json();
ok('변환 접수 202', r.status === 202 && j.status === 'running', { status: r.status, j });
// 3) 끝날 때까지 기다리기 (최대 3분)
const jobUrl = '/v1/jobs/' + j.jobId; // 도는 중 답에는 url이 없다 (끝나면 url = 결과 파일)
for (let i = 0; i < 90 && j.status === 'running'; i++) { await new Promise(s => setTimeout(s, 2000)); j = await (await fetch(nado.api + jobUrl, { headers: H })).json(); }
ok('변환 끝남', j.status === 'done' && j.cost === 0, { status: j.status, cost: j.cost, error: j.error });
// 4) 결과 받기 → mp4 머리(ftyp) 확인
if (j.status === 'done') {
  const a = await fetch(nado.api + j.url, { headers: H });
  const b = new Uint8Array(await a.arrayBuffer());
  const ftyp = new TextDecoder().decode(b.subarray(4, 8));
  ok('결과 = mp4', ftyp === 'ftyp', { type: a.headers.get('content-type'), bytes: b.length, ftyp });
  // 5) 같은 requestId 다시 → 같은 작업 (돈 다시 안 듦)
  const r2 = await fetch(nado.api + '/v1/convert?format=mp4&requestId=' + rid, { method: 'POST', headers: { ...H, 'content-type': 'video/webm' }, body: blob });
  const j2 = await r2.json();
  ok('같은 requestId = 같은 작업', j2.jobId && j2.url, { status: r2.status, url: j2.url });
}
return { log, secs: Math.round((Date.now() - t0) / 1000) };
