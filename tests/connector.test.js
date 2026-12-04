// 나도콘티 커넥터를 실제 MCP 대화(stdio JSON-RPC)로 시험한다. 예시 작품의 임시 복사본에서만.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const server = process.argv[2] || path.join(ROOT, 'connector', 'nado-mcp.js'), sample = process.argv[3] || path.join(ROOT, 'samples', '나도웹툰');
const root = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'nado-mcp-'));
fs.cpSync(sample, path.join(root, '나도웹툰'), { recursive: true });
// 1x1 png
fs.writeFileSync(path.join(root, '나도웹툰', 'assets', 'test.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const p = spawn(process.execPath, [server, root], { stdio: ['pipe', 'pipe', 'pipe'] });
let out = '', stderr = '', next = 1; const waiters = {};
p.stdout.setEncoding('utf8'); p.stderr.on('data', d => stderr += d);
p.stdout.on('data', d => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const m = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); waiters[m.id]?.(m); } });
const rpc = (method, params) => new Promise(res => { const id = next++; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const txt = r => r.content.map(c => c.text || '').join('');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
(async () => {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  ok(init.result.protocolVersion === '2025-06-18' && init.result.capabilities.tools && init.result.instructions.includes('트리 방식'), '연결(initialize)과 사용 안내');
  p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const list = await rpc('tools/list', {});
  ok(list.result.tools.length === 8 && list.result.tools.every(t => t.inputSchema && t.description), '도구 8개: ' + list.result.tools.map(t => t.name).join(', '));
  ok(/나도웹툰: 화 2개, 작품설정\.md, _마스터\.ndc/.test(txt(await call('nado_list_works', {}))), '작품 목록');
  const w = txt(await call('nado_read_work', { work: '나도웹툰' }));
  ok(w.includes('나도웹툰_2화.ndc (씬 3, 컷 7)') && w.includes('## 시놉시스') && w.includes('### 2화 · 두 번째 컷'), '작품 맥락 한 번에 (화 목록·작품설정·구성)');
  ok(txt(await call('nado_read_file', { work: '나도웹툰', file: '나도웹툰_2화.ndc' })).includes('이거… 네가 그렸어?'), '화 파일 읽기');
  // 매체 판(꼬리 파일): 같은 화에 묶어 보이고, 화 수는 웹툰 판만 센다 (NDC-SPEC 5절)
  const wd = path.join(root, '나도웹툰');
  fs.writeFileSync(path.join(wd, '나도웹툰_1화_소설.ndc'), '---\nformat: ndc\nversion: 0.4\nmedium: novel\n---\n\n불 꺼진 방.\n"나도…"\n');
  fs.writeFileSync(path.join(wd, '나도웹툰_9화_novel.ndc'), '---\nformat: ndc\nmedium: novel\n---\n\nOnly a novel.\n');
  const lw = txt(await call('nado_list_works', {})), rw = txt(await call('nado_read_work', { work: '나도웹툰' }));
  ok(/나도웹툰: 화 2개 \(소설 판 2\)/.test(lw), '작품 목록: 화 수는 웹툰 판만, 판 수는 따로');
  ok(/- 나도웹툰_1화\.ndc \(씬 \d+, 컷 \d+\) · 소설 판 나도웹툰_1화_소설\.ndc \(소설, \d+자\)/.test(rw) && rw.includes('- (웹툰 판 없음) 소설 판 나도웹툰_9화_novel.ndc'), '작품 맥락: 화마다 판을 묶어서');
  fs.rmSync(path.join(wd, '나도웹툰_1화_소설.ndc')); fs.rmSync(path.join(wd, '나도웹툰_9화_novel.ndc'));
  // 소설 판은 컷 없이 통 글로 쓸 수 있고(판 가리기: 컷 없이 본문이면 소설), 영상 판·빈 화는 거절
  const nv = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_1화_소설.ndc', text: '---\nformat: ndc\nversion: 0.5\nepisode: 1\nmedium: novel\nlang: ko\n---\n\n새벽 두 시.\n"나도 할 수 있을까."\n' });
  const vd = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_1화_영상.ndc', text: '---\nformat: ndc\nmedium: video\n---\n\n글만 있음\n' });
  const em = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_8화.ndc', text: '---\nformat: ndc\n---\n\n<!-- 주석만 -->\n' });
  ok(!nv.isError && fs.existsSync(path.join(wd, '나도웹툰_1화_소설.ndc')) && vd.isError && em.isError && !fs.existsSync(path.join(wd, '나도웹툰_8화.ndc')), '소설 판 통 글 쓰기, 샷 없는 영상 판·빈 화는 거절: ' + [nv, vd, em].map(txt).join(' / '));
  fs.rmSync(path.join(wd, '나도웹툰_1화_소설.ndc'));
  ok(init.result.instructions.includes("'프로젝트(파일)'"), '안내: 화면의 프로젝트 = _마스터.ndc');
  // 씬 그림 크기(씬 제목 다음 줄 주석)가 작품설정의 컷 그림 크기보다 먼저
  fs.writeFileSync(path.join(wd, '작품설정.md'), fs.readFileSync(path.join(wd, '작품설정.md'), 'utf8').replace('## 그림체\n', '## 그림체\n- 컷 그림 크기: 800x1422\n'));
  fs.writeFileSync(path.join(wd, '나도웹툰_7화.ndc'), '---\nformat: ndc\nepisode: 7\n---\n\n## 씬 1 · 방\n\n### #1-1\n#### 장면\n민수가 앉아 있다.\n\n## 씬 2 · 옥상 · 밤 2시\n<!-- 그림 크기: 800x5688 -->\n\n### #2-1\n#### 장면\n민수가 하늘을 본다.\n<!-- 그림 크기: 1x1 -->\n');
  const cs1 = txt(await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_7화.ndc', cut: '1-1' })), cs2 = txt(await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_7화.ndc', cut: '2-1' })), csa = txt(await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_7화.ndc' }));
  ok(cs1.includes('컷 그림 800x1422') && !cs1.includes('이 씬') && cs2.includes('컷 그림 800x5688 (이 씬 크기)') && csa.includes('#2-1 [그림 800x5688]') && !csa.includes('#1-1 [그림'), '컷 그림 크기: 씬 크기 > 작품 크기 (컷 안 주석은 무시)');
  fs.rmSync(path.join(wd, '나도웹툰_7화.ndc'));
  // 안전장치
  const r1 = await call('nado_read_file', { work: '나도웹툰', file: '../../secret.md' });
  const r2 = await call('nado_read_work', { work: '..' });
  const r3 = await call('nado_read_file', { work: '나도웹툰', file: 'C:\\Windows\\win.ini' });
  const r4 = await call('nado_write_file', { work: '나도웹툰', file: 'assets/x.md', text: '# x' });
  ok(r1.isError && r2.isError && r3.isError && r4.isError, '작품 폴더 밖·경로·assets 쓰기 거절: ' + [r1, r2, r3, r4].map(txt).join(' / '));
  const bad = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_3화.ndc', text: '그냥 글' });
  ok(bad.isError && !fs.existsSync(path.join(root, '나도웹툰', '나도웹툰_3화.ndc')), '형식이 틀리면 저장 안 함: ' + txt(bad));
  const ep3 = '---\nformat: ndc\nversion: 0.2\ntitle: 나도 웹툰 작가\nepisode: 3\n---\n\n## 씬 1 · 회사\n\n### #1-1\n#### 장면\n팀장이 웃는다.\n';
  const w3 = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_3화.ndc', text: '```markdown\n' + ep3 + '```' });
  ok(!w3.isError && fs.readFileSync(path.join(root, '나도웹툰', '나도웹툰_3화.ndc'), 'utf8') === ep3, '새 화 저장 (코드 블록 표시는 떼어 냄): ' + txt(w3));
  const w3b = await call('nado_write_file', { work: '나도웹툰', file: '나도웹툰_3화.ndc', text: ep3.replace('웃는다', '놀란다') });
  const bdir = path.join(root, '나도웹툰', '.nado-backup');
  ok(fs.existsSync(bdir) && fs.readdirSync(bdir).length === 1 && fs.readFileSync(path.join(bdir, fs.readdirSync(bdir)[0]), 'utf8') === ep3, '덮어쓰기 전 이전 내용 백업: ' + txt(w3b));
  ok(txt(await call('nado_list_works', {})).includes('화 3개') && !txt(await call('nado_list_works', {})).includes('.nado-backup'), '백업 폴더는 작품 목록에 안 보임');
  const nw = await call('nado_write_file', { work: '새작품', file: '작품설정.md', text: '---\nformat: ndc-setting\nversion: 0.2\ntitle: 새작품\n---\n\n## 시놉시스\n테스트\n' });
  ok(!nw.isError && fs.existsSync(path.join(root, '새작품', '작품설정.md')), '새 작품 폴더 만들기');
  // 그림 보기
  const img = await call('nado_view_image', { work: '나도웹툰', path: 'assets/test.png' });
  ok(img.content[0].type === 'image' && img.content[0].mimeType === 'image/png' && img.content[0].data.length > 10, '그림 보기 (콘티를 보고 프롬프트 쓰기용)');
  ok((await call('nado_view_image', { work: '나도웹툰', path: 'assets/캐릭터_민수.svg' })).isError, 'svg 등 다른 형식은 거절');
  ok(txt(await call('nado_list_assets', { work: '나도웹툰' })).includes('assets/1화_1-1_콘티.svg'), '그림 목록');
  // 규칙 읽기 (필요한 만큼만)
  const g0 = txt(await call('nado_guide', { topic: 'genres' }));
  const g1 = txt(await call('nado_guide', { topic: 'genres', names: ['공포', '웹툰 한 화'] }));
  ok(g0.includes('공포, ') && !g0.includes('(horror)') && g0.length < 600, '장르: 이름만 먼저 (' + g0.length + '자)');
  ok(g1.includes('캐럴') && g1.includes('훅') && !g1.includes('레지스') && g1.includes('세로 스크롤 공통'), '장르: 고른 절만 (' + g1.length + '자)');
  const d0 = txt(await call('nado_guide', { topic: 'directing' }));
  const d1 = txt(await call('nado_guide', { topic: 'directing', names: ['공포'] }));
  ok(d0.includes('## 화(씬·컷) 단계') && !d0.includes('## 장르별'), '연출법: 장르를 안 주면 장르별 줄은 뺌 (' + d0.length + '자)');
  ok(d1.includes('- 공포·') && !d1.includes('- 로맨스') && d1.length < d0.length + 300, '연출법: 고른 장르 줄만');
  ok(txt(await call('nado_guide', { topic: 'prompt' })).includes('## 순서'), '그림 프롬프트 규칙');
  ok(txt(await call('nado_guide', { topic: 'prompt' })).includes('not looking at the camera') && init.result.instructions.includes('클로즈업이어도 카메라를 보게 하지 않는다'), '클로즈업 ≠ 카메라 응시 (대표님 지시 12-04)');
  { const g = txt(await call('nado_guide', { topic: 'prompt' })); ok(g.includes('no background music') && g.includes('character reference sheet') && init.result.instructions.includes('영상 절'), '영상 프롬프트 절·시트 프롬프트'); }
  ok(txt(await call('nado_guide', { topic: 'review' })).includes('## 일관성 검사'), '빈 칸 질문·일관성 검사 안내');
  ok(txt(await call('nado_guide', { topic: 'format' })).includes('## 작품설정.md'), '형식 규칙');
  ok(txt(await call('nado_guide', { topic: 'novel' })).includes('한 줄 = 한 문단'), '소설 화 쓰기 안내 (topic=novel)');
  const unk = await rpc('foo/bar', {});
  ok(unk.error?.code === -32601, '모르는 요청은 오류로 답함');
  ok(stderr.includes('작품 루트') && !out.trim(), '로그는 stderr 로만');
  p.stdin.end();
  fs.rmSync(root, { recursive: true, force: true });
})();
