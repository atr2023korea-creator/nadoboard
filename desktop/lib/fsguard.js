// 작품 폴더 지킴이: 데스크톱판이 디스크를 만지는 유일한 길 (Electron 없이 시험할 수 있게 순수 Node)
// 커넥터(connector/nado-mcp.js)와 같은 규칙:
// - 작품 폴더(루트) 밖은 읽지도 쓰지도 않는다. 루트는 운영체제 대화상자·최근 작품·파일 연결로만 정해진다(화면은 경로를 못 준다).
// - 덮어쓰기 전에 이전 내용을 .nado-backup/ 에 남긴다. .nado-backup/ 자체는 화면에서 보이지도, 쓰이지도 않는다.
// - 쓰기는 나도콘티 파일(.ndc .md), 그림, 영상(.mp4 .webm, 컷 영상 만들기)만.
'use strict';
const fs = require('fs');
const path = require('path');
// 마스터·백업 규칙(ndc-master.js): 저장소에서는 맨 위 폴더, 설치판에서는 editor/ 에 복사된 것 (tools/prepare.js)
const M = (() => { try { return require('../../ndc-master.js'); } catch { return require('../editor/ndc-master.js'); } })();

const BACKUP = '.nado-backup';
// 편집기가 assets/ 에 쓰는 것과 같게 (nadoboard.html extOf): 그림판 나도그림(.ndx), 말풍선(.svg), 가져온 그림·영상(.avif .mov .m4v)
const WRITE_EXT = /\.(ndc|md|png|jpe?g|webp|gif|svg|avif|ndx|mp4|webm|mov|m4v)$/i;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.ndx': 'application/x-ndx', '.ndc': 'text/markdown', '.md': 'text/markdown', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/x-m4v' };
const MAX_FILE = 64 * 1024 * 1024, MAX_VIDEO = 512 * 1024 * 1024;
const maxFor = f => (/\.(mp4|webm|mov|m4v)$/i.test(f) ? MAX_VIDEO : MAX_FILE);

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
  function backupOf(root, rel, old, note, now) {
    const bdir = path.join(root, BACKUP);
    fs.mkdirSync(bdir, { recursive: true });
    const name = M.backupName(rel, note, now, n => fs.existsSync(path.join(bdir, n)));
    fs.writeFileSync(path.join(bdir, name), old);
    return `${BACKUP}/${name}`;
  }
  // 쓰기: 이미 있고 내용이 다르면 .nado-backup/ 에 먼저 남긴다. 이름 규칙은 ndc-master.js (마스터: 시각_바꾼내용_마스터.ndc, 화: 시각_파일이름)
  // - note: 바꾼 내용(예: '3화를 1화 앞으로'). 마스터에서 비우면 예전 내용과 비교해 저절로 붙인다
  // - 마스터(_마스터.ndc)를 쓰면 예전 구성.md·outline.md 는 백업하고 치운다 (둘을 함께 두지 않음)
  // - 백업을 남기면 솎아 낸다: 최근 50개 + 30일 안은 하루 1개 + 그 뒤는 한 달 1개
  // 반환: { backup: 백업 상대 경로('' = 백업 없음), moved: 치운 예전 구성 파일들 }
  function write(id, rel, data, now = new Date(), note = '') {
    const { root, full } = resolve(id, rel);
    if (!WRITE_EXT.test(full)) throw new GuardError('NotAllowed', '나도콘티 파일(.ndc .md), 그림, 영상만 저장할 수 있어요.');
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
    if (buf.length > maxFor(full)) throw new GuardError('NotAllowed', '파일이 너무 커요.');
    const flat = path.relative(root, full).split(path.sep).join('_');
    const isMaster = M.isMasterName(flat);
    let backup = '';
    const moved = [];
    if (fs.existsSync(full)) {
      const old = fs.readFileSync(full);
      if (old.equals(buf)) return { backup, moved };
      if (isMaster && !note) { try { note = M.describeChange(old.toString('utf8'), buf.toString('utf8'), '', fs.readdirSync(root)); } catch { note = ''; } }
      backup = backupOf(root, flat, old, note, now);
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const tmp = full + '.nado-tmp';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, full); // 쓰다 끊겨도 원본이 반쯤 깨지지 않게
    if (isMaster) for (const l of M.LEGACY_FILES) {
      const lp = path.join(root, l);
      if (!fs.existsSync(lp)) continue;
      moved.push(backupOf(root, l, fs.readFileSync(lp), '', now));
      fs.unlinkSync(lp);
    }
    if (backup || moved.length) prune(root, now);
    return { backup, moved };
  }
  // 지우기 (클라우드에서 다른 기기가 지운 파일): 먼저 .nado-backup/ 에 남기고 지운다. 나도콘티 파일·그림·영상만, 폴더는 안 됨
  function remove(id, rel, now = new Date()) {
    const { root, full } = resolve(id, rel);
    if (!WRITE_EXT.test(full)) throw new GuardError('NotAllowed', '나도콘티 파일(.ndc .md), 그림, 영상만 지울 수 있어요.');
    if (!fs.existsSync(full)) return { backup: '' };
    if (!fs.statSync(full).isFile()) throw new GuardError('TypeMismatch', '파일이 아니에요.');
    const flat = path.relative(root, full).split(path.sep).join('_');
    const backup = backupOf(root, flat, fs.readFileSync(full), '', now);
    fs.unlinkSync(full);
    prune(root, now);
    return { backup };
  }
  function prune(root, now = new Date()) {
    const bdir = path.join(root, BACKUP);
    if (!fs.existsSync(bdir)) return [];
    const del = M.prune(fs.readdirSync(bdir), now);
    for (const n of del) { try { fs.unlinkSync(path.join(bdir, n)); } catch {} }
    return del;
  }
  // 되돌리기 메뉴용: 한 파일의 백업 목록 (새것부터) [{ name, time, note }]. 마스터는 두 언어 이름을 함께
  function backups(id, rel) {
    const { root } = resolve(id, '');
    const bdir = path.join(root, BACKUP);
    if (typeof rel !== 'string' || !rel || /[\\/]/.test(rel)) throw new GuardError('TypeError', '파일 이름 하나가 필요해요.');
    if (!fs.existsSync(bdir)) return [];
    return M.listBackups(fs.readdirSync(bdir), rel).map(b => ({ name: b.name, time: b.time, note: b.note }));
  }
  // 백업 하나 읽기 (이름만 받는다. 되돌리기는 이 내용을 write 로 다시 쓰면 지금 내용도 백업된다)
  function readBackup(id, name) {
    const { root } = resolve(id, '');
    if (typeof name !== 'string' || !M.parseBackupName(name) || /[\\/]|\.\./.test(name)) throw new GuardError('NotAllowed', '백업 이름이 아니에요.');
    const full = path.join(root, BACKUP, name);
    if (!fs.existsSync(full)) throw new GuardError('NotFound', '백업이 없어요.');
    return { data: fs.readFileSync(full), type: 'text/markdown' };
  }
  return { addRoot, resolve, stat, list, read, write, remove, mkdir, prune, backups, readBackup, roots };
}

module.exports = { createGuard, GuardError, BACKUP, WRITE_EXT };
