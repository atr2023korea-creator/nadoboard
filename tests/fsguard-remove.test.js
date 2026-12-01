// 데스크톱판 지우기 (클라우드에서 다른 기기가 지운 파일): fsguard.remove 는 먼저 .nado-backup/ 에 남기고 지운다. 작품 폴더 밖·백업 폴더·다른 종류는 거절
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { createGuard, BACKUP } = require(path.join(ROOT, 'desktop', 'lib', 'fsguard'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-rm-'));
fs.writeFileSync(path.join(work, '나도_1화.ndc'), 'A');
fs.mkdirSync(path.join(work, 'assets')); fs.writeFileSync(path.join(work, 'assets', 'p.png'), 'P');
fs.writeFileSync(path.join(work, 'note.txt'), 'x');
const g = createGuard(), r = g.addRoot(work);
const now = new Date(2026, 11, 1, 10, 0);
const a = g.remove(r.id, '나도_1화.ndc', now);
ok(!fs.existsSync(path.join(work, '나도_1화.ndc')) && a.backup === `${BACKUP}/2026-12-01_1000_나도_1화.ndc` && fs.readFileSync(path.join(work, a.backup), 'utf8') === 'A', '지우기 전에 .nado-backup/시각_파일이름 으로 남김');
const b = g.remove(r.id, 'assets/p.png', now);
ok(!fs.existsSync(path.join(work, 'assets', 'p.png')) && /assets_p\.png$/.test(b.backup), '하위 폴더 그림도 (백업 이름은 assets_p.png)');
ok(g.remove(r.id, '없는_2화.ndc', now).backup === '', '없는 파일은 그냥 넘어감');
const bad = rel => { try { g.remove(r.id, rel, now); return false; } catch (e) { return e.name === 'NotAllowed' || e.code === 'NotAllowed' || /NotAllowed/.test(String(e.name || e.code)); } };
ok(bad('note.txt') && fs.existsSync(path.join(work, 'note.txt')), '나도콘티 파일·그림·영상이 아니면 거절');
ok(bad('../밖.ndc') && bad(`${BACKUP}/2026-12-01_1000_나도_1화.ndc`), '작품 폴더 밖·백업 폴더는 거절');
// 창구: preload·shim·main 에 연결됨
const src = f => fs.readFileSync(path.join(ROOT, 'desktop', f), 'utf8');
ok(/remove: \(root, rel\) => inv\('remove'/.test(src('preload.js')) && /async removeEntry\(name\)/.test(src('shim.js')) && /'nado:remove'/.test(src('main.js')), '데스크톱 창구 remove (preload → main → fsguard), 연결 코드 removeEntry');
fs.rmSync(work, { recursive: true, force: true });
