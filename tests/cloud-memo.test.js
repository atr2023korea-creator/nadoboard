// 핸드폰 메모(메모/·메모/적용함/)가 클라우드로 빠짐없이 오가고, 여러 개를 한 번에 [✓ 다 씀](적용함으로 옮김)해도 대량 삭제 안전장치에 걸리지 않음 (2026-12-02)
const NadoCloud = require('../cloud/client.js');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const enc = s => new TextEncoder().encode(s);
function fakeServer() {
  const S = { rev: 0, files: {}, blobs: {} };
  return {
    S,
    missing: async hs => ({ missing: hs.filter(h => !S.blobs[h]) }),
    put: async (h, b) => { S.blobs[h] = b; return {}; },
    commit: async (id, base, changes) => { for (const c of changes) { if (c.h) S.files[c.path] = { h: c.h, n: S.blobs[c.h].length }; else delete S.files[c.path]; } S.rev++; return { rev: S.rev, conflicts: [], files: { ...S.files } }; },
    manifest: async (id, since) => since === S.rev ? { rev: S.rev, same: true } : { rev: S.rev, files: { ...S.files } },
    file: async (id, h) => S.blobs[h],
  };
}
const memo = n => `---\nformat: ndc-memo\nto: 거북이날다_1화.ndc #1-${n}\n---\n메모 ${n}\n`;
(async () => {
  ok(['메모/1화_1-1_메모1.md', '메모/적용함/1화_1-1_메모1.md', 'memo/applied/x.md', '메모/1화_2-3_메모1.jpg'].every(NadoCloud.safePath), '메모·적용함·사진 경로는 동기화 대상');
  const srv = fakeServer();
  const pc = NadoCloud.createMemoryFolder({ '거북이날다_1화.ndc': '---\nformat: ndc\n---\n', '작품설정.md': 'x' });
  await NadoCloud.syncWork(srv, 'w', pc);
  // 핸드폰이 메모 6개 + 사진 1장을 올림
  const phone = NadoCloud.createMemoryFolder({});
  await NadoCloud.syncWork(srv, 'w', phone);
  for (let i = 1; i <= 6; i++) phone.files.set(`메모/1화_1-${i}_메모1.md`, enc(memo(i)));
  phone.files.set('메모/1화_1-1_메모1.jpg', new Uint8Array([1, 2, 3]));
  let r = await NadoCloud.syncWork(srv, 'w', phone);
  ok(r.pushed === 7 && Object.keys(srv.S.files).filter(p => p.startsWith('메모/')).length === 7, '핸드폰 메모 6개·사진 1장이 모두 올라감');
  r = await NadoCloud.syncWork(srv, 'w', pc);
  ok(r.pulled === 7 && pc.text('메모/1화_1-3_메모1.md') === memo(3), 'PC 동기화로 메모가 모두 내려옴');
  // PC에서 6개를 한 번에 [✓ 다 씀]: 머리말에 done: 을 더해 메모/적용함/ 으로 옮김 (작품 파일 2개뿐인 작은 작품)
  for (let i = 1; i <= 6; i++) { const p = `메모/1화_1-${i}_메모1.md`; pc.files.set(`메모/적용함/1화_1-${i}_메모1.md`, enc(memo(i).replace('---\nformat', '---\ndone: field\nformat'))); pc.files.delete(p); }
  let err = null; try { r = await NadoCloud.syncWork(srv, 'w', pc); } catch (e) { err = e; }
  ok(!err && Object.keys(srv.S.files).filter(p => p.startsWith('메모/적용함/')).length === 6 && !srv.S.files['메모/1화_1-1_메모1.md'], '메모 6개를 한 번에 적용함으로 옮겨도 대량 삭제로 멈추지 않음');
  r = await NadoCloud.syncWork(srv, 'w', phone);
  ok(phone.text('메모/적용함/1화_1-2_메모1.md')?.includes('done: field') && !phone.files.has('메모/1화_1-2_메모1.md'), '핸드폰도 옮긴 모습을 받음 (적용됨)');
  // 진짜로 많이 지우면 그대로 멈춤
  for (const p of [...pc.files.keys()].filter(p => p.startsWith('메모/적용함/'))) pc.files.delete(p);
  err = null; try { await NadoCloud.syncWork(srv, 'w', pc); } catch (e) { err = e; }
  ok(err?.code === 'mass_delete', '옮기기가 아닌 한꺼번에 지우기는 여전히 멈춤');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
