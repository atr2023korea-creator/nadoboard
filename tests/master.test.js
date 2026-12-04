// 마스터 파일(_마스터.ndc): 공용 엔진(ndc-master.js), 커넥터, 데스크톱 파일 지킴이의 마스터·백업 규칙. 예시 작품은 임시 복사본에서만.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const M = require(path.join(ROOT, 'ndc-master.js'));
const { createGuard, BACKUP } = require(path.join(ROOT, 'desktop', 'lib', 'fsguard'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');
const rd = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const master = rd(SAMPLE, '_마스터.ndc'), files = fs.readdirSync(SAMPLE);

// 1. 예시 작품: 마스터 하나, 구성.md 없음, 다시 써도 글자 하나까지 같음
for (const w of ['나도웹툰', '하루의길']) {
  const d = path.join(ROOT, 'samples', w), t = rd(d, '_마스터.ndc');
  ok(!fs.existsSync(path.join(d, '구성.md')) && /^---\nformat: ndc-master\nversion: 0\.3\n/.test(t), `${w}: _마스터.ndc 하나 (구성.md 와 함께 두지 않음)`);
  ok(M.serialize(M.parse(t)) === t, `${w}: 마스터 읽고 다시 쓰면 그대로`);
}
const m = M.parse(master), eps = M.episodes(M.resolveFiles(M.parse(master), files));
ok(m.parts.length === 3 && eps.length === 5 && m.foreshadow.length === 3 && eps[1].title === '두 번째 컷' && eps[1].order === 2, '부·화·복선 읽기');
ok(eps[0].file === '나도웹툰_1화.ndc' && eps[1].file === '나도웹툰_2화.ndc' && !eps[2].file, '- 파일: 이 없으면 *_N화.ndc 로 찾음 (아직 펼치지 않은 화는 파일 없음)');
ok(!/- 파일:/.test(master), '시간순 그대로면 - 파일: 줄을 쓰지 않음 (토큰 최소)');

// 2. 순서 바꾸기: 화 파일 이름은 그대로, 보이는 화 번호와 복선은 새 차례로
const moved = M.serialize(M.moveEpisode(m, 3, 1, files));
const me = M.episodes(M.resolveFiles(M.parse(moved), files));
ok(me.map(e => e.title).join() === '들킨 비밀,빈 원고,두 번째 컷,멈춘 손,나도', '3화를 1화 앞으로');
ok(me[1].file === '나도웹툰_1화.ndc' && me[2].file === '나도웹툰_2화.ndc' && /### 2화 · 빈 원고\n[^#]*- 파일: 나도웹툰_1화\.ndc/.test(moved), '옮긴 화는 - 파일: 로 원래 파일을 가리킴');
ok(!me[0].file && M.resolveFiles(M.parse(moved), files).parts[0].eps[0].file === '', '번호가 겹쳐도 다른 화가 가리킨 파일을 가져가지 않음');
ok(M.parse(moved).foreshadow.join('|') === '2화: 책상 구석의 오래된 펜 → 거둘 곳: 4화|3화: 팀장 책상의 만화책 → 거둘 곳: 1화|1화: 공모전 마감 날짜 → 거둘 곳: 5화', '복선의 화 번호가 따라감');
ok(M.parse(moved).parts[0].eps.length === 3 && M.parse(moved).parts[1].eps.length === 1, '앞으로 옮기면 그 자리의 부로 들어감');
const back = M.serialize(M.moveEpisode(M.parse(moved), 1, 3, files, 1));
ok(back === master, '되돌려 옮기면(부 지정) 처음과 똑같음');
ok(M.renumberLine('3: the pen → paid off in: 1, 2', { 1: 2, 2: 3, 3: 1 }) === '1: the pen → paid off in: 2, 3', '영어 복선 번호도 따라감');
ok(M.freeFileNo(files, 1) === 3 && M.freeFileNo(files, 4) === 4, '새 화 파일 번호는 폴더에 없는 번호');

// 3. 바뀐 점 / 백업 이름
ok(M.describeChange(master, moved, 'ko', files) === '3화를-1화-앞으로', '바뀐 점: 3화를-1화-앞으로');
ok(M.describeChange(master, M.serialize(M.moveEpisode(m, 1, 4, files)), 'ko', files) === '1화를-4화-뒤로', '바뀐 점: 뒤로');
const edited = master.replace('- 끝 훅: 공모전 마감까지 14일', '- 끝 훅: 공모전 마감까지 7일');
ok(M.describeChange(master, edited) === '3화-끝-훅-고침', '바뀐 점: 3화 끝 훅 고침');
ok(M.diff(master, edited.replace('### 5화 · 나도', '### 5화 · 나도\n- 때: 1년 뒤')).some(d => d.text === '5화 때 고침'), '바뀐 점: 때(이야기 속 시간)');
ok(M.describeChange(master, master) === '', '안 바뀌면 빈 말');
const at = new Date(2026, 11, 1, 14, 32, 5);
ok(M.backupName('_마스터.ndc', '3화를-1화-앞으로', at) === '2026-12-01_1432_3화를-1화-앞으로_마스터.ndc', '백업 이름: 시각_바꾼내용_마스터.ndc');
ok(M.backupName('_마스터.ndc', 'a_b/c', at, n => n === '2026-12-01_1432_a-b-c_마스터.ndc') === '2026-12-01_1432-2_a-b-c_마스터.ndc', '같은 분에 또 쓰면 -2, 바꾼 내용의 _ / 는 - 로');
ok(M.backupName('나도웹툰_1화.ndc', '', at) === '2026-12-01_1432_나도웹툰_1화.ndc', '화 파일 백업 이름: 시각_파일이름');
const pb = M.parseBackupName('2026-12-01_1432_3화를-1화-앞으로_마스터.ndc');
ok(pb.note === '3화를-1화-앞으로' && pb.target === '_마스터.ndc' && pb.time === new Date(2026, 11, 1, 14, 32).getTime(), '백업 이름 읽기');
ok(M.parseBackupName('20261130-010203_나도웹툰_1화.ndc').target === '나도웹툰_1화.ndc' && M.parseBackupName('2026-11-30T01-02-03-000Z_구성.md').target === '구성.md' && !M.parseBackupName('메모.txt'), '예전 백업 이름도 읽음');

// 4. 솎아 내기: 최근 50개 + 30일 안 하루 1개 + 그 뒤 한 달 1개
const now = new Date(2026, 11, 1, 12, 0), H = 3600e3;
const names = [];
for (let i = 0; i < 60; i++) names.push(M.backupName('_마스터.ndc', 'x', new Date(now - i * H), n => names.includes(n)));      // 최근 60시간 60개
for (let d = 5; d < 30; d++) for (const h of [1, 2]) names.push(M.backupName('_마스터.ndc', 'y', new Date(now - d * 24 * H - h * H)));   // 5~29일 전 하루 2개
names.push(M.backupName('_마스터.ndc', 'z', new Date(2026, 8, 3)), M.backupName('_마스터.ndc', 'z', new Date(2026, 8, 20)), M.backupName('_마스터.ndc', 'z', new Date(2026, 7, 9)));
for (let i = 0; i < 3; i++) names.push(M.backupName('나도웹툰_1화.ndc', '', new Date(now - i * 24 * H)));
names.push('20260101-010203_나도웹툰_1화.ndc', '메모.txt');
const del = new Set(M.prune(names, now)), kept = names.filter(n => !del.has(n));
const km = M.listBackups(kept, '_마스터.ndc');
ok(km.slice(0, 50).every((b, i) => b.name === M.listBackups(names, '_마스터.ndc')[i].name), '최근 50개는 모두 남김');
const old = km.slice(50), days = new Set(old.filter(b => now - b.time <= 30 * 24 * H).map(b => new Date(b.time).toDateString()));
ok(days.size === old.filter(b => now - b.time <= 30 * 24 * H).length && days.size >= 25, `30일 안은 하루 1개 (${days.size}일)`);
ok(kept.filter(n => /_z_/.test(n)).join() === '2026-09-20_0000_z_마스터.ndc,2026-08-09_0000_z_마스터.ndc', '30일보다 오래된 것은 한 달에 1개 (가장 새것)');
ok(kept.includes('메모.txt') && kept.filter(n => n.endsWith('나도웹툰_1화.ndc')).length === 4, '화 파일 백업은 따로 세고, 모르는 파일은 건드리지 않음');
ok(M.listBackups(['2026-12-01_1432_a_master.ndc', '2026-12-01_1433_b_마스터.ndc'], '_마스터.ndc').length === 2, '마스터 백업은 두 언어 이름을 함께 봄');

// 5. 예전 구성.md → 마스터
const legacy = '---\nformat: ndc-outline\nversion: 0.2\ntitle: 시험\nlang: ko\n---\n\n## 1부 · 시작\n### 1화 · 하나\n- 요약: 가\n- 끝 훅: 나\n### 2화 · 둘\n- 요약: 다\n\n## 복선\n- 1화: 펜 → 거둘 곳: 2화\n';
const conv = M.fromLegacy(legacy, ['시험_1화.ndc']);
ok(conv.name === '_마스터.ndc' && /format: ndc-master/.test(conv.text) && M.episodes(M.parse(conv.text)).length === 2 && M.parse(conv.text).foreshadow.length === 1, '예전 구성.md 를 마스터로 바꿈');
ok(M.fromLegacy(legacy.replace('lang: ko', 'lang: en')).name === '_master.ndc' && /\n### 1 · 하나\n- Summary: 가/.test(M.serialize(M.parse(legacy), { lang: 'en' })), '영어판 이름 _master.ndc, 칸 이름 영어');

// 6. 데스크톱 파일 지킴이
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-master-'));
  const work = path.join(tmp, '나도웹툰');
  fs.cpSync(SAMPLE, work, { recursive: true });
  fs.writeFileSync(path.join(work, '구성.md'), legacy);     // 예전 작품처럼 구성.md 도 남아 있을 때
  const g = createGuard(), r = g.addRoot(work);
  const w1 = g.write(r.id, '_마스터.ndc', moved, at);
  ok(w1.backup === `${BACKUP}/2026-12-01_1432_3화를-1화-앞으로_마스터.ndc` && rd(work, w1.backup) === master, '데스크톱: 마스터 백업 이름에 바꾼 내용이 저절로');
  ok(!fs.existsSync(path.join(work, '구성.md')) && w1.moved.length === 1 && rd(work, w1.moved[0]) === legacy, '데스크톱: 마스터를 쓰면 예전 구성.md 는 백업하고 치움');
  ok(g.write(r.id, '_마스터.ndc', master, at, '되돌리기').backup.endsWith('_되돌리기_마스터.ndc'), '데스크톱: 바꾼 내용을 직접 줄 수 있음 (되돌리기)');
  const list = g.backups(r.id, '_마스터.ndc');
  ok(list.length === 2 && list[0].note === '되돌리기' && list[1].note === '3화를-1화-앞으로', '데스크톱: 되돌리기 메뉴용 백업 목록 (새것부터)');
  ok(g.readBackup(r.id, list[1].name).data.toString('utf8') === master, '데스크톱: 백업 하나 읽기');
  let e1 = ''; try { g.readBackup(r.id, '../작품설정.md'); } catch (e) { e1 = e.code; }
  let e2 = ''; try { g.list(r.id, BACKUP); } catch (e) { e2 = e.code; }
  ok(e1 === 'NotAllowed' && e2 === 'NotAllowed', '데스크톱: 백업 읽기는 이름만, 백업 폴더 직접 접근은 여전히 막힘');
  const bdir = path.join(work, BACKUP);
  for (let i = 0; i < 60; i++) fs.writeFileSync(path.join(bdir, M.backupName('나도웹툰_1화.ndc', '', new Date(2026, 9, 1 + (i % 20), i % 24))), 'x');
  g.write(r.id, '나도웹툰_1화.ndc', rd(work, '나도웹툰_1화.ndc') + '\n', now);
  const ep1 = fs.readdirSync(bdir).filter(n => n.endsWith('_나도웹툰_1화.ndc'));
  ok(ep1.length === 50 + 1 && ep1.includes('2026-12-01_1200_나도웹툰_1화.ndc'), `데스크톱: 화 파일 백업도 솎아 냄 (61개 → ${ep1.length}개)`);

  // 7. 커넥터
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-master-mcp-'));
  fs.cpSync(SAMPLE, path.join(root, '나도웹툰'), { recursive: true });
  const cw = path.join(root, '옛작품');
  fs.mkdirSync(cw); fs.writeFileSync(path.join(cw, '구성.md'), legacy); fs.writeFileSync(path.join(cw, '시험_1화.ndc'), '---\nformat: ndc\ntitle: 시험\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n가\n');
  const p = spawn(process.execPath, [path.join(ROOT, 'connector', 'nado-mcp.js'), root], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', next = 1; const waiters = {};
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const msg = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); waiters[msg.id]?.(msg); } });
  const rpc = (method, params) => new Promise(res => { const id = next++; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result.content.map(c => c.text || '').join('');
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const rw = await call('nado_read_work', { work: '나도웹툰' });
  ok(rw.indexOf('## _마스터.ndc') > 0 && rw.indexOf('## _마스터.ndc') < rw.indexOf('## 작품설정.md') && !/_마스터\.ndc \(씬/.test(rw), '커넥터: 마스터를 가장 먼저, 화 목록에는 마스터를 넣지 않음');
  ok(/나도웹툰: 화 2개, 작품설정\.md, _마스터\.ndc/.test(await call('nado_list_works', {})), '커넥터: 작품 목록에 마스터');
  const oldRead = await call('nado_read_work', { work: '옛작품' });
  ok(oldRead.includes('구성.md (다음에 쓸 때 _마스터.ndc 로 바뀜)') && oldRead.includes('format: ndc-master'), '커넥터: 구성.md 만 있는 예전 작품도 열림 (마스터로 보여 줌)');
  const wr = await call('nado_write_file', { work: '옛작품', file: '구성.md', text: legacy.replace('- 요약: 가', '- 요약: 가가') });
  ok(/저장했어요: 옛작품\/_마스터\.ndc \(구성\.md 대신 프로젝트 파일로\)/.test(wr) && !fs.existsSync(path.join(cw, '구성.md')) && fs.readdirSync(path.join(cw, BACKUP)).some(n => n.endsWith('_구성.md') && fs.readFileSync(path.join(cw, BACKUP, n), 'utf8') === legacy), '커넥터: 구성.md 로 쓰면 마스터로 바꾸고 예전 것은 백업');
  const wm = await call('nado_write_file', { work: '나도웹툰', file: '_마스터.ndc', text: moved });
  ok(/_3화를-1화-앞으로_마스터\.ndc/.test(wm) && rd(path.join(root, '나도웹툰'), '_마스터.ndc') === moved, '커넥터: 마스터 백업 이름에 바꾼 내용');
  ok((await call('nado_write_file', { work: '나도웹툰', file: '_마스터.ndc', text: '---\nformat: ndc\n---\n' })).includes('format: ndc-master'), '커넥터: 마스터 형식 검사');
  p.stdin.end();
  ok(rd(SAMPLE, '_마스터.ndc') === master && !fs.existsSync(path.join(SAMPLE, BACKUP)), '예시 작품은 바뀌지 않음');
  fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(root, { recursive: true, force: true });
})();
