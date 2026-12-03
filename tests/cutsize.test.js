// 커넥터: 작품설정 '- 컷 그림 크기:'를 nado_cast 가 알려 주고, 나도그림(.ndx, zip)은 nado_view_image 가 안의 mergedimage.png 로 보여 준다
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

// 작은 zip 만들기 (deflate=true 면 압축). 이름 → Buffer
function zip(files, deflate) {
  const locals = [], centrals = []; let off = 0;
  for (const [name, raw] of Object.entries(files)) {
    const n = Buffer.from(name), data = deflate ? zlib.deflateRawSync(raw) : raw, crc = zlib.crc32(raw), m = deflate ? 8 : 0;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(m, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(m, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, data); centrals.push(ch, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b40000000049454e44ae426082', 'hex');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-cutsize-'));
const work = path.join(root, '거북');
fs.mkdirSync(path.join(work, 'assets'), { recursive: true });
fs.writeFileSync(path.join(work, '작품설정.md'), '## 그림체\n흑백 펜선.\n- 컷 그림 크기: 800x2133\n\n## 캐릭터\n\n### 강하루\n- 외모: 10대 후반 여자\n');
fs.writeFileSync(path.join(work, '거북_1화.ndc'), '---\nformat: ndc\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 콘티\n![](assets/1화_1-1_콘티.ndx)\n#### 장면\n하루가 뛴다.\n');
fs.writeFileSync(path.join(work, 'assets', '1화_1-1_콘티.ndx'), zip({ 'mimetype': Buffer.from('image/openraster'), 'stack.xml': Buffer.from('<image/>'), 'mergedimage.png': PNG }, true));
fs.writeFileSync(path.join(work, 'assets', 'stored.ndx'), zip({ 'mergedimage.png': PNG }, false));
fs.writeFileSync(path.join(work, 'assets', 'empty.ndx'), zip({ 'stack.xml': Buffer.from('<image/>') }, false));

(async () => {
  const p = spawn(process.execPath, [path.join(ROOT, 'connector', 'nado-mcp.js'), root], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', next = 1; const waiters = {};
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const msg = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); waiters[msg.id]?.(msg); } });
  const rpc = (method, params) => new Promise(res => { const id = next++; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const cast = (await call('nado_cast', { work: '거북', file: '거북_1화.ndc', cut: '1-1' })).content[0].text;
  ok(cast.includes('컷 그림 800x2133') && cast.includes('강하루'), 'nado_cast 가 컷 그림 크기를 알려 줌 (' + cast.split('\n')[0] + ')');
  const v = await call('nado_view_image', { work: '거북', path: 'assets/1화_1-1_콘티.ndx' });
  ok(!v.isError && v.content[0].type === 'image' && v.content[0].mimeType === 'image/png' && Buffer.from(v.content[0].data, 'base64').equals(PNG), '.ndx(압축) → 안의 mergedimage.png');
  ok(v.content[1].text.includes('미리보기'), '미리보기라고 알림');
  const v2 = await call('nado_view_image', { work: '거북', path: 'assets/stored.ndx' });
  ok(!v2.isError && Buffer.from(v2.content[0].data, 'base64').equals(PNG), '.ndx(무압축)도');
  const v3 = await call('nado_view_image', { work: '거북', path: 'assets/empty.ndx' });
  ok(v3.isError && v3.content[0].text.includes('mergedimage.png'), '미리보기 없는 .ndx 는 알려 줌');
  p.stdin.end();
  fs.rmSync(root, { recursive: true, force: true });
})();
