// 작품 폴더 지킴이: 데스크톱판이 디스크를 만지는 유일한 길 (Electron 없이 시험할 수 있게 순수 Node)
// 커넥터(connector/nado-mcp.js)와 같은 규칙:
// - 작품 폴더(루트) 밖은 읽지도 쓰지도 않는다. 루트는 운영체제 대화상자·최근 작품·파일 연결로만 정해진다(화면은 경로를 못 준다).
// - 덮어쓰기 전에 이전 내용을 .nado-backup/ 에 남긴다. .nado-backup/ 자체는 화면에서 보이지도, 쓰이지도 않는다.
// - 쓰기는 나도콘티 파일(.ndc .md), 그림, 영상(.mp4 .webm, 컷 영상 만들기)만.
'use strict';
const fs = require('fs');
const path = require('path');

const BACKUP = '.nado-backup';
const WRITE_EXT = /\.(ndc|md|png|jpe?g|webp|gif|mp4|webm)$/i;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ndc': 'text/markdown', '.md': 'text/markdown', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const MAX_FILE = 64 * 1024 * 1024, MAX_VIDEO = 512 * 1024 * 1024;
const maxFor = f => (/\.(mp4|webm)$/i.test(f) ? MAX_VIDEO : MAX_FILE);

class GuardError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

function createGuard() {
  const roots = new Map(); // id → 실제 경로(realpath)
  let next = 1;

  function addRoot(dir) {
    const real = fs.realpathSync(path.resolve(dir));
    if (!fs.statSync(real).isDirectory()) throw new GuardError('NotFound', '폴더가 아니에요.');
    for (const [id, r] of roots) if (r === real) return { id, name: path.basename(real), path: real };
    const id = 'r' + next++;
    roots.set(id, real);
    return { id, name: path.basename(real), path: real };
  }
  // 루트 안의 상대 경로 → 절대 경로. 밖으로 나가거나 백업 폴더를 가리키면 거절
  function resolve(id, rel) {
    const root = roots.get(id);
    if (!root) throw new GuardError('NotAllowed', '열린 작품 폴더가 아니에요.');
    if (typeof rel !== 'string') throw new GuardError('TypeError', '경로가 필요해요.');
    if (/^[\\/]|^[a-z]:/i.test(rel) || rel.includes('\0')) throw new GuardError('NotAllowed', '작품 폴더 밖의 파일은 쓸 수 없어요.');
    const parts = rel.split(/[\\/]+/).filter(Boolean);
    if (parts.some(p => p === '..' || p === '.')) throw new GuardError('NotAllowed', '작품 폴더 밖의 파일은 쓸 수 없어요.');
    if (parts[0] === BACKUP) throw new GuardError('NotAllowed', '백업 폴더는 건드릴 수 없어요.');
    const full = path.join(root, ...parts);
    if (full !== root && !full.startsWith(root + path.sep)) throw new GuardError('NotAllowed', '작품 폴더 밖의 파일은 쓸 수 없어요.');
    // 바로가기(심볼릭 링크)로 밖에 나가는 것도 막는다: 이미 있는 가장 깊은 조상의 실제 경로를 본다
    let probe = full;
    while (!fs.existsSync(probe)) probe = path.dirname(probe);
    const real = fs.realpathSync(probe);
    if (real !== root && !real.startsWith(root + path.sep)) throw new GuardError('NotAllowed', '작품 폴더 밖의 파일은 쓸 수 없어요.');
    return { root, full };
  }
  function stat(id, rel) {
    const { full } = resolve(id, rel);
    try { const s = fs.statSync(full); return { kind: s.isDirectory() ? 'directory' : 'file', size: s.size, mtime: s.mtimeMs }; }
    catch { return null; }
  }
  // 폴더 안 목록 (숨김 파일·백업 폴더는 뺀다)
  function list(id, rel = '') {
    const { full } = resolve(id, rel);
    return fs.readdirSync(full, { withFileTypes: true })
      .filter(d => !d.name.startsWith('.') && (d.isFile() || d.isDirectory()))
      .map(d => ({ name: d.name, kind: d.isDirectory() ? 'directory' : 'file' }));
  }
  function read(id, rel) {
    const { full } = resolve(id, rel);
    const s = fs.statSync(full);
    if (!s.isFile()) throw new GuardError('TypeMismatch', '파일이 아니에요.');
    if (s.size > maxFor(full)) throw new GuardError('NotAllowed', '파일이 너무 커요.');
    return { data: fs.readFileSync(full), mtime: s.mtimeMs, type: MIME[path.extname(full).toLowerCase()] || '' };
  }
  function mkdir(id, rel) {
    const { full } = resolve(id, rel);
    fs.mkdirSync(full, { recursive: true });
  }
  // 쓰기: 이미 있고 내용이 다르면 .nado-backup/<시각>_<이름> 으로 먼저 남긴다. 반환: 백업 상대 경로('' = 백업 없음)
  function write(id, rel, data, now = new Date()) {
    const { root, full } = resolve(id, rel);
    if (!WRITE_EXT.test(full)) throw new GuardError('NotAllowed', '나도콘티 파일(.ndc .md), 그림, 영상만 저장할 수 있어요.');
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
    if (buf.length > maxFor(full)) throw new GuardError('NotAllowed', '파일이 너무 커요.');
    let backup = '';
    if (fs.existsSync(full)) {
      const old = fs.readFileSync(full);
      if (old.equals(buf)) return { backup };
      const bdir = path.join(root, BACKUP);
      fs.mkdirSync(bdir, { recursive: true });
      const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
      const flat = path.relative(root, full).split(path.sep).join('_');
      let name = `${stamp}_${flat}`, k = 2;
      while (fs.existsSync(path.join(bdir, name))) name = `${stamp}_${k++}_${flat}`;
      fs.writeFileSync(path.join(bdir, name), old);
      backup = `${BACKUP}/${name}`;
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const tmp = full + '.nado-tmp';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, full); // 쓰다 끊겨도 원본이 반쯤 깨지지 않게
    return { backup };
  }
  return { addRoot, resolve, stat, list, read, write, mkdir, roots };
}

module.exports = { createGuard, GuardError, BACKUP, WRITE_EXT };
