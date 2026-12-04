// 나도 클라우드 실서버 시험 (설치판 편집기 페이지 안에서 돈다: window.NadoCloud·nado 로그인 그대로). run.mjs 가 부른다.
// 돈 드는 호출 없음. 시험 작품 2개를 만들고 끝에 휴지통으로 (휴지통 30일, 그동안 용량에 약 85MB 잡힘)
const C = window.NadoCloud, log = [], t0 = Date.now();
if (!C || !nado.token) return { log: ['FAIL 로그인 안 됨 또는 클라우드 모듈 없음'] };
const ok = (name, cond, extra) => log.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : ''));
const cl = C.createClient({ api: nado.api, token: nado.token });
const enc = s => new TextEncoder().encode(s);
const rnd = n => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(i + 65536, n))); return b; };
const stamp = new Date().toTimeString().slice(0, 5).replace(':', '');
const made = [];
try {
  const id = (await cl.createWork('클라우드시험-' + stamp)).id; made.push(id);
  // 1) 글·나도그림·40MB 영상(조각 3개)·mov 올리기
  const big = rnd(40 * 1024 * 1024 + 123), ndx = rnd(300000), mov = rnd(2_000_000);
  const A = C.createMemoryFolder({ '작품설정.md': '# 나도리\n', '1화.ndc': '# 1화\n나도리가 펜을 든다.\n', 'assets/나도리.ndx': ndx, 'assets/긴영상.mp4': big, 'assets/폰영상.mov': mov });
  let parts = 0;
  const ra = await C.syncWork(cl, id, A, { onProgress: p => { if (p && p.parts) parts = Math.max(parts, p.parts); } });
  ok('올리기 5개', ra.pushed === 5 && !ra.conflicts.length, { pushed: ra.pushed, rev: ra.rev });
  const m = await cl.manifest(id), fb = m.files['assets/긴영상.mp4'];
  ok('큰 영상 = 조각 3개', fb && Array.isArray(fb.p) && fb.p.length === 3 && fb.n === big.length, fb && { n: fb.n, p: fb.p && fb.p.length });
  ok('진행 알림 조각 수', parts === 3, parts);
  ok('나도그림·mov 올라감', !!m.files['assets/나도리.ndx'] && !!m.files['assets/폰영상.mov']);
  // 2) 새 기기로 받기
  const B = C.createMemoryFolder({});
  const rb = await C.syncWork(cl, id, B);
  ok('새 기기 받기 5개·큰 영상 같음', rb.pulled === 5 && (await C.sha256(B.files.get('assets/긴영상.mp4'))) === fb.h, { pulled: rb.pulled });
  ok('나도그림 같음', (await C.sha256(B.files.get('assets/나도리.ndx'))) === m.files['assets/나도리.ndx'].h);
  // 3) 서버가 조각을 이어 통째로 보내기 (예전 클라이언트·나중에 받기)
  const whole = await cl.file(id, fb.h);
  ok('통째로 받기 같음', (await C.sha256(whole)) === fb.h, whole.length);
  // 4) 가짜 충돌 없음: A가 13번 올려 지난 판이 솎인 뒤 B가 다른 파일 고침
  for (let i = 0; i < 13; i++) { A.files.set('1화.ndc', enc('# 1화\n나도리 ' + i + '\n')); await C.syncWork(cl, id, A); }
  B.files.set('작품설정.md', enc('# 나도리\n24살 신입 작가\n'));
  const rb2 = await C.syncWork(cl, id, B);
  ok('판 솎인 뒤 다른 파일 = 충돌 없음', !rb2.conflicts.length && rb2.pushed === 1, { conflicts: rb2.conflicts });
  ok('최신 1화 받음', B.text('1화.ndc') === '# 1화\n나도리 12\n');
  // 5) 진짜 충돌: 같은 파일을 둘 다 고침 → 둘 다 남김
  await C.syncWork(cl, id, A);
  A.files.set('1화.ndc', enc('# 1화\nA판\n')); B.files.set('1화.ndc', enc('# 1화\nB판\n'));
  await C.syncWork(cl, id, A);
  const rb3 = await C.syncWork(cl, id, B);
  ok('같은 파일 충돌 = 사본 남김', rb3.conflicts.length === 1 && [...B.files.keys()].filter(p => p.startsWith('1화')).length === 2, rb3.conflicts);
  // 6) 큰 영상 바꿔 올리기 → 다른 기기가 받음
  const big2 = big.slice(); big2[big2.length - 5] ^= 255;
  B.files.set('assets/긴영상.mp4', big2);
  await C.syncWork(cl, id, B); await C.syncWork(cl, id, A);
  ok('바꾼 큰 영상 받음', (await C.sha256(A.files.get('assets/긴영상.mp4'))) === (await C.sha256(big2)));
  // 7) 대량 지우기 안전장치
  for (const p of [...A.files.keys()]) A.files.delete(p);
  A.files.set('1화.ndc', enc('x'));
  let err = null; try { await C.syncWork(cl, id, A); } catch (e) { err = e.code; }
  ok('대량 지우기 멈춤', err === 'mass_delete', err);
  // 8) 지난 판·되돌리기·휴지통
  const id2 = (await cl.createWork('클라우드시험-' + stamp + '-판')).id; made.push(id2);
  const P = C.createMemoryFolder({ '1화.ndc': '# 1화\n처음\n' });
  await C.syncWork(cl, id2, P); P.files.set('1화.ndc', enc('# 1화\n두번째\n')); await C.syncWork(cl, id2, P);
  const h = await cl.history(id2);
  ok('지난 판 목록', Array.isArray(h.items) && h.items.length === 3, h.items && h.items.map(i => i.rev));
  await cl.restore(id2, 1); await C.syncWork(cl, id2, P);
  ok('1판으로 되돌림 → 기기가 받음', P.text('1화.ndc') === '# 1화\n처음\n');
  await cl.removeWork(id2);
  ok('휴지통에 있음', (await cl.overview()).trash.some(w => w.id === id2));
  await cl.undelete(id2);
  ok('휴지통에서 되살림', (await cl.overview()).works.some(w => w.id === id2));
  // 9) 영상 형식 바꾸기(/v1/convert): 공급사를 부르기 전에 거절되는 요청만 (돈 안 듦)
  const conv = async (q, headers, body) => { const r = await fetch(nado.api + '/v1/convert' + q, { method: 'POST', headers, body }); let j = {}; try { j = await r.json(); } catch { } return r.status + ' ' + (j.error || ''); };
  const H = { authorization: 'Bearer ' + nado.token };
  ok('변환: 로그인 없음 401', (await conv('?format=gif', { 'content-type': 'video/webm' }, new Uint8Array(10))) === '401 no_auth');
  ok('변환: 모르는 형식 400', (await conv('?format=exe', { ...H, 'content-type': 'video/webm' }, new Uint8Array(10))) === '400 bad_request');
  ok('변환: 영상 아님 400', (await conv('?format=gif', { ...H, 'content-type': 'image/png' }, new Uint8Array(10))) === '400 bad_request');
  ok('변환: 40MB 넘음 413', (await conv('?format=gif', { ...H, 'content-type': 'video/webm' }, new Uint8Array(41 * 1024 * 1024))) === '413 too_big');
} catch (e) { log.push('FAIL 멈춤 ' + (e.code || '') + ' ' + e.message); }
finally {
  for (const id of made) { try { await cl.removeWork(id); log.push('정리: 시험 작품 휴지통으로 ' + id); } catch (e) { if (e.code !== 'not_found') log.push('정리 실패 ' + e.message); } }
}
return { log, secs: Math.round((Date.now() - t0) / 1000) };
