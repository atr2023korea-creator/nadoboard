// 태블릿판 연결 코드: 편집기(nadoboard.html)를 한 글자도 고치지 않고 안드로이드 앱(Capacitor)에서 돌게 한다.
// 편집기는 크롬·엣지의 "폴더에 직접 저장"(showDirectoryPicker와 폴더·파일 핸들)을 쓴다. 안드로이드 웹뷰에는 이 기능이 없으므로
// 같은 모양으로 다시 만들어, 실제 읽기·쓰기는 Capacitor Filesystem으로 태블릿의 "문서/NadoBoard/<작품>" 폴더에 한다.
// 지키는 것 (데스크톱판 lib/fsguard.js와 같음): 작품 폴더 밖 금지, 덮어쓰기 전 .nado-backup/ 에 이전 내용, 쓰기는 .ndc .md 그림 영상만.
// 이 파일은 편집기보다 먼저 페이지에 들어간다 (tools/prepare.js가 <head> 바로 뒤에 넣는다).
// 앱이 아닐 때(설치형 웹앱·일반 브라우저)는 아무것도 하지 않고, 설치형 웹앱용 서비스 워커만 등록한다.
(function (global) {
  'use strict';
  const C = global.Capacitor;
  const native = !!(C && C.isNativePlatform && C.isNativePlatform());
  if (!native) {
    // 설치형 웹앱(PWA): https 에서만 서비스 워커 (편집기는 브라우저 기능 그대로)
    if (global.location && global.location.protocol === 'https:' && global.navigator && navigator.serviceWorker) {
      global.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
    return;
  }
  const plugin = n => (C.Plugins && C.Plugins[n]) || C.registerPlugin(n);
  const FS = plugin('Filesystem'), App = plugin('App'), Share = plugin('Share');
  const DIR = 'DOCUMENTS', BASE = 'NadoBoard', BACKUP = '.nado-backup';
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ndc: 'text/markdown', md: 'text/markdown', mp4: 'video/mp4', webm: 'video/webm', ndx: 'application/x-ndx' };
  const READ_ONLY = { svg: 'image/svg+xml' }; // 예시 작품의 svg 콘티: 보이게만 하고 쓰지는 않는다 (데스크톱판과 같음)
  const ext = n => (/\.([a-z0-9]+)$/i.exec(n) || [])[1]?.toLowerCase() || '';

  /* ---------- 문구: 한국어 먼저, 영어는 번역 (편집기 설정의 화면 언어를 따른다) ---------- */
  const T = {
    ko: {
      title: '작품 폴더 고르기',
      hint: '태블릿의 문서/NadoBoard 폴더 안에 작품마다 폴더가 하나씩 있어요.',
      empty: '아직 작품이 없어요. 아래에 새 작품 이름을 넣고 [새 작품 만들기]를 누르세요.',
      workTip: '이 작품 열기\n이 작품 폴더의 화(.ndc)를 열거나, 여기에 저장해요.',
      newPh: '새 작품 이름',
      newBtn: '새 작품 만들기',
      newTip: '새 작품 만들기\n이름을 넣고 누르면 문서/NadoBoard 안에 새 작품 폴더를 만들고 골라요.',
      cancel: '취소',
      cancelTip: '취소\n작품 폴더를 고르지 않고 닫아요.',
      badName: '작품 이름을 넣어 주세요.',
      exists: '같은 이름의 작품이 있어요. 목록에서 골라 주세요.',
      cancelled: '고르기를 취소했어요.',
      outside: '작품 폴더 밖은 쓸 수 없어요.',
      badType: '이 종류의 파일은 쓸 수 없어요: ',
      isDir: ' 은(는) 폴더예요.', isFile: ' 은(는) 파일이에요.', missing: ' 이(가) 없어요.', badEntry: '이름이 올바르지 않아요: ',
    },
    en: {
      title: 'Choose a work folder',
      hint: 'Each work has its own folder inside Documents/NadoBoard on this tablet.',
      empty: 'No works yet. Type a name below and tap [Create new work].',
      workTip: 'Open this work\nOpen an episode (.ndc) in this work folder, or save here.',
      newPh: 'New work name',
      newBtn: 'Create new work',
      newTip: 'Create new work\nType a name and tap to create a new work folder in Documents/NadoBoard and choose it.',
      cancel: 'Cancel',
      cancelTip: 'Cancel\nClose without choosing a work folder.',
      badName: 'Please type a work name.',
      exists: 'A work with this name already exists. Choose it from the list.',
      cancelled: 'Choosing was cancelled.',
      outside: 'Cannot write outside the work folder.',
      badType: 'This file type cannot be written: ',
      isDir: ' is a folder.', isFile: ' is a file.', missing: ' does not exist.', badEntry: 'Invalid name: ',
    },
  };
  const lang = () => { try { return JSON.parse(localStorage.getItem('nadoboard-prefs') || '{}').lang === 'en' ? 'en' : 'ko'; } catch { return 'ko'; } };
  const t = k => T[lang()][k];

  /* ---------- 디스크 창구: 경로는 늘 "NadoBoard/<작품>/<상대 경로>" ---------- */
  const join = (a, b) => (a ? a + '/' + b : b);
  const plainName = n => { if (typeof n !== 'string' || !n || /[\\/]|^\.\.?$/.test(n) || n === BACKUP) throw new TypeError(t('badEntry') + n); return n; };
  const full = (root, rel) => {
    if (/(^|\/)\.\.?(\/|$)/.test(rel) || /(^|\/)\.\.?(\/|$)/.test(root) || root.includes('/')) throw new DOMException(t('outside'), 'NotAllowedError');
    return join(join(BASE, root), rel);
  };
  const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = b => { const s = atob(b), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8; };
  const stat = async path => { try { const s = await FS.stat({ path, directory: DIR }); return { kind: s.type === 'directory' ? 'directory' : 'file', mtime: Number(s.mtime) || Date.now() }; } catch { return null; } };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const pad2 = n => String(n).padStart(2, '0');
  const M_stamp = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`; // ndc-master.js 없을 때
  const backupNames = async root => { try { return (await FS.readdir({ path: join(join(BASE, root), BACKUP), directory: DIR })).files.map(f => f.name); } catch { return []; } };
  const disk = {
    stat: (root, rel) => stat(full(root, rel)),
    async list(root, rel) {
      const r = await FS.readdir({ path: full(root, rel), directory: DIR });
      return r.files.filter(f => f.name !== BACKUP).map(f => ({ name: f.name, kind: f.type === 'directory' ? 'directory' : 'file' }));
    },
    async read(root, rel) {
      const p = full(root, rel), s = await stat(p);
      const r = await FS.readFile({ path: p, directory: DIR });
      return { data: fromB64(r.data), mtime: s ? s.mtime : Date.now(), type: MIME[ext(rel)] || READ_ONLY[ext(rel)] || '' };
    },
    // 이미 있고 내용이 다르면 .nado-backup/ 에 먼저 남긴다. 이름·솎아 내기는 ndc-master.js(NDC-SPEC 4절, 데스크톱 fsguard와 같음):
    //   화: 시각_파일이름, 마스터: 시각_바꾼내용_마스터.ndc (note 가 비면 예전 내용과 비교해 저절로), 최근 50개 + 30일 하루 1개 + 그 뒤 한 달 1개
    //   마스터(_마스터.ndc)를 쓰면 예전 구성.md·outline.md 는 백업하고 치운다. ndc-master.js 가 없는 예전 판이면 시각_파일이름만.
    async write(root, rel, u8, note = '') {
      if (!MIME[ext(rel)]) throw new DOMException(t('badType') + rel, 'NotAllowedError');
      const p = full(root, rel), M = global.NadoMaster, now = new Date();
      const flat = rel.replace(/\//g, '_'), isMaster = !!(M && M.isMasterName(flat));
      const names = await backupNames(root);
      const backupOf = async (name, old, nt) => {
        const b = M ? M.backupName(name, nt, now, n => names.includes(n)) : `${M_stamp(now)}_${name}`;
        names.push(b);
        await FS.writeFile({ path: full(root, `${BACKUP}/${b}`), data: toB64(old), directory: DIR, recursive: true });
        return `${BACKUP}/${b}`;
      };
      let backup = '';
      const moved = [];
      if (await stat(p)) {
        const old = fromB64((await FS.readFile({ path: p, directory: DIR })).data);
        if (same(old, u8)) return { backup, moved };
        if (isMaster && !note) { try { note = M.describeChange(new TextDecoder().decode(old), new TextDecoder().decode(u8), lang(), (await disk.list(root, '')).map(f => f.name)); } catch { note = ''; } }
        backup = await backupOf(flat, old, note);
      }
      await FS.writeFile({ path: p, data: toB64(u8), directory: DIR, recursive: true });
      if (isMaster) for (const l of M.LEGACY_FILES) {
        const lp = full(root, l);
        if (!(await stat(lp))) continue;
        moved.push(await backupOf(l, fromB64((await FS.readFile({ path: lp, directory: DIR })).data), ''));
        await FS.deleteFile({ path: lp, directory: DIR });
      }
      if (M && (backup || moved.length)) for (const n of M.prune(names, now)) { try { await FS.deleteFile({ path: full(root, `${BACKUP}/${n}`), directory: DIR }); } catch { /* 이미 없음 */ } }
      return { backup, moved };
    },
    // 되돌리기 메뉴용 (데스크톱 nadoDesktop.backups·readBackup 과 같음): 한 파일의 백업 [{ name, time, note }] 새것부터
    async backups(root, file) {
      if (typeof file !== 'string' || !file || /[\\/]/.test(file)) throw new TypeError('file');
      const M = global.NadoMaster;
      if (!M) return [];
      return M.listBackups(await backupNames(root), file).map(b => ({ name: b.name, time: b.time, note: b.note }));
    },
    async readBackup(root, name) {
      const M = global.NadoMaster;
      if (typeof name !== 'string' || /[\\/]|\.\./.test(name) || (M && !M.parseBackupName(name))) throw new DOMException(t('outside'), 'NotAllowedError');
      const r = await FS.readFile({ path: full(root, `${BACKUP}/${name}`), directory: DIR });
      return { data: fromB64(r.data), type: 'text/markdown' };
    },
    mkdir: (root, rel) => FS.mkdir({ path: full(root, rel), directory: DIR, recursive: true }),
  };
  const mapErr = e => (e instanceof DOMException || e instanceof TypeError ? e : new DOMException((e && e.message) || String(e), /not exist|does not|No such/i.test((e && e.message) || '') ? 'NotFoundError' : 'InvalidStateError'));
  const call = async f => { try { return await f(); } catch (e) { throw mapErr(e); } };

  /* ---------- 폴더·파일 핸들 (브라우저와 같은 모양) ---------- */
  class FileHandle {
    constructor(root, rel, name) { this.kind = 'file'; this.name = name; this._root = root; this._rel = rel; }
    async getFile() { const v = await call(() => disk.read(this._root, this._rel)); return new File([v.data], this.name, { type: v.type, lastModified: Math.round(v.mtime) }); }
    async createWritable() {
      const chunks = [], root = this._root, rel = this._rel;
      let done = false;
      const toBytes = async d => {
        if (d && typeof d === 'object' && d.type === 'write') d = d.data;
        if (typeof d === 'string') return new TextEncoder().encode(d);
        if (d instanceof Blob) return new Uint8Array(await d.arrayBuffer());
        if (d instanceof ArrayBuffer) return new Uint8Array(d);
        if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
        throw new TypeError('write');
      };
      return {
        async write(d) { if (done) throw new DOMException('closed', 'InvalidStateError'); chunks.push(await toBytes(d)); },
        async close() {
          if (done) return; done = true;
          const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
          let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
          await call(() => disk.write(root, rel, all));
        },
        async abort() { done = true; chunks.length = 0; },
      };
    }
    async isSameEntry(h) { return !!h && h.kind === this.kind && h._root === this._root && h._rel === this._rel; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }
  class DirHandle {
    constructor(root, rel, name) { this.kind = 'directory'; this.name = name; this._root = root; this._rel = rel; }
    async getFileHandle(name, opt = {}) {
      const rel = join(this._rel, plainName(name));
      const s = await call(() => disk.stat(this._root, rel));
      if (s && s.kind !== 'file') throw new DOMException(name + t('isDir'), 'TypeMismatchError');
      if (!s && !opt.create) throw new DOMException(name + t('missing'), 'NotFoundError');
      return new FileHandle(this._root, rel, name);
    }
    async getDirectoryHandle(name, opt = {}) {
      const rel = join(this._rel, plainName(name));
      const s = await call(() => disk.stat(this._root, rel));
      if (s && s.kind !== 'directory') throw new DOMException(name + t('isFile'), 'TypeMismatchError');
      if (!s) { if (!opt.create) throw new DOMException(name + t('missing'), 'NotFoundError'); await call(() => disk.mkdir(this._root, rel)); }
      return new DirHandle(this._root, rel, name);
    }
    async *entries() {
      for (const e of await call(() => disk.list(this._root, this._rel))) {
        const rel = join(this._rel, e.name);
        yield [e.name, e.kind === 'directory' ? new DirHandle(this._root, rel, e.name) : new FileHandle(this._root, rel, e.name)];
      }
    }
    async *keys() { for await (const [n] of this.entries()) yield n; }
    async *values() { for await (const [, h] of this.entries()) yield h; }
    [Symbol.asyncIterator]() { return this.entries(); }
    async isSameEntry(h) { return !!h && h.kind === this.kind && h._root === this._root && h._rel === this._rel; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }

  /* ---------- 작품 폴더 고르기 창 (운영체제 폴더 고르기 대신) ---------- */
  const safeWork = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/^\.+/, '').trim().slice(0, 80);
  const el = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
  async function works() {
    try { await FS.mkdir({ path: BASE, directory: DIR, recursive: true }); } catch { /* 이미 있음 */ }
    try { return (await FS.readdir({ path: BASE, directory: DIR })).files.filter(f => f.type === 'directory' && !f.name.startsWith('.')).map(f => f.name).sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })); } catch { return []; }
  }
  async function ensurePermission() {
    try { const p = await FS.checkPermissions(); if (p.publicStorage !== 'granted') await FS.requestPermissions(); } catch { /* 안드로이드 11 이상은 필요 없음 */ }
  }
  function pickWork() {
    return new Promise(async (resolve, reject) => {
      await ensurePermission();
      const list = await works();
      const dlg = el('dialog', { id: 'nt-pick', class: 'nt-pick', 'aria-label': t('title') });
      const finish = (name, err) => { dlg.close(); dlg.remove(); err ? reject(err) : resolve(name); };
      const items = el('div', { class: 'nt-list' });
      if (!list.length) items.append(el('p', { class: 'nt-empty' }, t('empty')));
      for (const n of list) {
        const b = el('button', { type: 'button', class: 'nt-work', 'data-tip': t('workTip') }, '📁 ' + n);
        b.addEventListener('click', () => finish(n));
        items.append(b);
      }
      const input = el('input', { type: 'text', class: 'nt-new', placeholder: t('newPh'), 'aria-label': t('newPh'), enterkeyhint: 'done' });
      const msg = el('p', { class: 'nt-msg', role: 'status' });
      const make = el('button', { type: 'button', class: 'primary', 'data-tip': t('newTip') }, t('newBtn'));
      make.addEventListener('click', async () => {
        const n = safeWork(input.value);
        if (!n) { msg.textContent = t('badName'); return; }
        if (list.includes(n)) { msg.textContent = t('exists'); return; }
        try { await FS.mkdir({ path: join(BASE, n), directory: DIR, recursive: true }); finish(n); } catch (e) { msg.textContent = (e && e.message) || String(e); }
      });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); make.click(); } });
      const cancel = el('button', { type: 'button', 'data-tip': t('cancelTip') }, t('cancel'));
      cancel.addEventListener('click', () => finish(null, new DOMException(t('cancelled'), 'AbortError')));
      dlg.addEventListener('cancel', e => { e.preventDefault(); cancel.click(); });
      dlg.append(el('h3', {}, t('title')), el('p', { class: 'nt-hint' }, t('hint')), items, el('div', { class: 'nt-row' }, input, make), msg, el('div', { class: 'nt-row nt-end' }, cancel));
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  const css = `
dialog.nt-pick{max-width:min(560px,94vw);width:100%}
dialog.nt-pick::backdrop{background:rgba(0,0,0,.4)}
.nt-pick h3{margin:0 0 6px}.nt-hint,.nt-empty,.nt-msg{font-size:14px;color:var(--muted);margin:4px 0 10px}
.nt-list{display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow:auto;margin-bottom:10px}
.nt-work{text-align:left;min-height:48px;font-size:17px;padding:8px 12px}
.nt-row{display:flex;gap:8px;align-items:center}.nt-end{justify-content:flex-end;margin-top:6px}
.nt-new{flex:1;min-height:44px;font-size:17px;padding:6px 10px}.nt-pick button{min-height:44px}`;
  document.addEventListener('DOMContentLoaded', () => document.head.append(el('style', { id: 'nt-style' }, css)));

  global.showDirectoryPicker = async function () {
    const name = await pickWork();
    return new DirHandle(name, '', name);
  };

  /* ---------- 안드로이드 뒤로 가기: 열린 창을 닫고, 없으면 앱을 내린다 (끄지 않아 저장 안 한 내용이 남음) ---------- */
  App.addListener('backButton', () => {
    const open = [...document.querySelectorAll('dialog[open]')].pop();
    if (open) { open.dispatchEvent(new Event('cancel', { cancelable: true })) && open.close(); return; }
    const bar = document.querySelector('header.bar.menu-open');
    if (bar) { document.getElementById('b-menu')?.click(); return; }
    App.minimizeApp();
  });

  /* ---------- 내 Claude 연결: 태블릿에는 Claude Code가 없으므로 Anthropic API를 직접 부른다 ----------
     - 키는 사용자가 이 태블릿에서 직접 넣는다(앱·저장소에는 키가 없다). 키는 이 앱 안(localStorage)에만 두고 api.anthropic.com 에만 보낸다.
     - 작업별 고정 안내문·모델·최대 길이는 나도 AI 서버(server/core.js SYSTEM, pricing.js TEXT)와 같게. 안내문은 캐시(철칙 3).
     - 편집기에는 데스크톱판과 같은 창구 이름(sample·claudeStatus·connectClaude·cancelSample)으로 붙인다 → 편집기 수정 없음. */
  const KEY = 'nadoboard-tablet-claude';
  const API = 'https://api.anthropic.com/v1';
  const MODEL = 'claude-sonnet-5-5', MAX_TOKENS = 4000;
  const SYSTEM = {
    outline: '너는 웹툰 구성 작가다. 나도콘티(.ndc) 형식으로 목차·씬·컷 얼개를 쓴다. 빈 칸은 생략한다.',
    'cut-prompt': '너는 웹툰 컷을 그림 AI 프롬프트로 바꾸는 전문가다. 주어진 컷과 인물 정보만으로 한 문단 프롬프트를 쓴다.',
    review: '너는 웹툰 대본 검토자다. 인물 외모·말투가 어긋난 곳과 빈 칸을 짧게 짚는다.',
    free: '너는 나도보드의 웹툰 제작 도우미다. 짧고 정확하게 답한다.',
  };
  const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  Object.assign(T.ko, {
    keyTitle: 'Claude 연결 (API 키)',
    keyHint: '태블릿에는 Claude 프로그램이 없어서 Anthropic API 키로 연결해요. 키는 이 태블릿 안에만 저장되고 Anthropic(api.anthropic.com)에만 보내요. 키는 console.anthropic.com 의 API Keys에서 만들 수 있어요. 쓴 만큼 그 계정에 요금이 나가요.',
    keyPh: 'sk-ant-로 시작하는 키',
    keySave: '연결하기', keySaveTip: '연결하기\n넣은 키가 맞는지 Anthropic에 확인하고, 맞으면 이 태블릿에 저장해요.',
    keyDel: '연결 끊기', keyDelTip: '연결 끊기\n이 태블릿에 저장한 API 키를 지워요. 그 뒤로는 Claude를 부르지 않아요.',
    keyClose: '닫기', keyCloseTip: '닫기\n바꾸지 않고 창을 닫아요.',
    keyChecking: '확인하는 중…', keyBad: '키가 맞지 않아요. 다시 확인해 주세요.', keyNet: '인터넷에 연결되지 않았어요.', keyEmpty: '키를 넣어 주세요.',
    keyOn: '연결됨', how: 'Claude API · 이 태블릿',
    folderTitle: '작품 폴더', folderInfo: '이 작품은 태블릿의 문서/NadoBoard/{name} 폴더에 있어요. "내 파일" 앱에서 볼 수 있어요.', folderNone: '아직 연 작품이 없어요. 작품은 태블릿의 문서/NadoBoard 폴더에 저장돼요.',
  });
  Object.assign(T.en, {
    keyTitle: 'Connect Claude (API key)',
    keyHint: 'Claude apps are not available on tablets, so connect with an Anthropic API key. The key is stored only on this tablet and sent only to Anthropic (api.anthropic.com). Create a key under API Keys at console.anthropic.com. Usage is billed to that account.',
    keyPh: 'Key starting with sk-ant-',
    keySave: 'Connect', keySaveTip: 'Connect\nCheck the key with Anthropic and, if valid, save it on this tablet.',
    keyDel: 'Disconnect', keyDelTip: 'Disconnect\nDelete the API key saved on this tablet. Claude will no longer be called.',
    keyClose: 'Close', keyCloseTip: 'Close\nClose without changes.',
    keyChecking: 'Checking…', keyBad: 'The key is not valid. Please check it again.', keyNet: 'No internet connection.', keyEmpty: 'Please enter a key.',
    keyOn: 'Connected', how: 'Claude API · this tablet',
    folderTitle: 'Work folder', folderInfo: 'This work is in Documents/NadoBoard/{name} on this tablet. You can see it in the "My Files" app.', folderNone: 'No work is open yet. Works are saved in Documents/NadoBoard on this tablet.',
  });
  const getKey = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}').key || ''; } catch { return ''; } };
  const setKey = k => { try { if (k) localStorage.setItem(KEY, JSON.stringify({ key: k })); else localStorage.removeItem(KEY); } catch { /* 무시 */ } };
  const headers = key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' });
  const errOf = (status, body) => {
    const m = (body && body.error && body.error.message) || '';
    if (status === 401 || status === 403) return { code: 'login', message: m || t('keyBad') };
    if (status === 429 || status === 529) return { code: 'rate_limited', message: m };
    return { code: 'failed', message: m || ('HTTP ' + status) };
  };
  async function checkKey(key) {
    let r;
    try { r = await fetch(API + '/models?limit=1', { headers: headers(key) }); } catch { throw { code: 'network', message: t('keyNet') }; }
    if (!r.ok) { let b = null; try { b = await r.json(); } catch { /* 무시 */ } throw errOf(r.status, b); }
  }
  let busy = null; // 지금 요청의 AbortController
  async function sample(req) {
    const key = getKey();
    if (!key) throw { code: 'login', message: t('keyTitle') };
    if (busy) throw { code: 'busy', message: 'busy' };
    const input = String((req && req.input) || '');
    if (!input.trim()) throw { code: 'failed', message: 'empty' };
    const task = SYSTEM[req.task] ? req.task : 'free';
    const images = (Array.isArray(req.images) ? req.images : []).slice(0, 4).filter(i => i && IMG_TYPES.includes(i.type) && typeof i.data === 'string');
    const content = [...images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } })), { type: 'text', text: input }];
    busy = new AbortController();
    try {
      let r;
      try {
        r = await fetch(API + '/messages', { method: 'POST', signal: busy.signal, headers: headers(key), body: JSON.stringify({
          model: MODEL, max_tokens: MAX_TOKENS,
          system: [{ type: 'text', text: SYSTEM[task], cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content }],
        }) });
      } catch (e) { if (e && e.name === 'AbortError') throw { code: 'cancelled', message: '' }; throw { code: 'failed', message: t('keyNet') }; }
      let b = null; try { b = await r.json(); } catch { /* 무시 */ }
      if (!r.ok) throw errOf(r.status, b);
      if (b.stop_reason === 'refusal') throw { code: 'failed', message: 'refused' };
      return { text: (b.content || []).filter(x => x.type === 'text').map(x => x.text).join(''), truncated: b.stop_reason === 'max_tokens' };
    } finally { busy = null; }
  }
  // 키 넣기 창: 끝나면(연결·끊기·닫기) 돌아온다
  function keyDialog() {
    return new Promise(resolve => {
      const dlg = el('dialog', { id: 'nt-key', class: 'nt-pick', 'aria-label': t('keyTitle') });
      const done = () => { dlg.close(); dlg.remove(); resolve(); };
      const input = el('input', { type: 'password', class: 'nt-new', placeholder: t('keyPh'), 'aria-label': t('keyPh'), autocomplete: 'off', spellcheck: 'false' });
      const msg = el('p', { class: 'nt-msg', role: 'status' }, getKey() ? t('keyOn') + ' (…' + getKey().slice(-4) + ')' : '');
      const save = el('button', { type: 'button', class: 'primary', 'data-tip': t('keySaveTip') }, t('keySave'));
      save.addEventListener('click', async () => {
        const k = input.value.trim();
        if (!k) { msg.textContent = t('keyEmpty'); return; }
        msg.textContent = t('keyChecking'); save.disabled = true;
        try { await checkKey(k); setKey(k); input.value = ''; done(); }
        catch (e) { msg.textContent = e.code === 'login' ? t('keyBad') : (e.message || t('keyNet')); }
        finally { save.disabled = false; }
      });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
      const del = el('button', { type: 'button', 'data-tip': t('keyDelTip') }, t('keyDel'));
      del.hidden = !getKey();
      del.addEventListener('click', () => { setKey(''); done(); });
      const close = el('button', { type: 'button', 'data-tip': t('keyCloseTip') }, t('keyClose'));
      close.addEventListener('click', done);
      dlg.addEventListener('cancel', e => { e.preventDefault(); done(); });
      dlg.append(el('h3', {}, t('keyTitle')), el('p', { class: 'nt-hint' }, t('keyHint')), el('div', { class: 'nt-row' }, input, save), msg, el('div', { class: 'nt-row nt-end' }, del, close));
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  function infoDialog(title, text) {
    const dlg = el('dialog', { class: 'nt-pick', 'aria-label': title });
    const close = el('button', { type: 'button', 'data-tip': t('keyCloseTip') }, t('keyClose'));
    close.addEventListener('click', () => { dlg.close(); dlg.remove(); });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close.click(); });
    dlg.append(el('h3', {}, title), el('p', { class: 'nt-hint' }, text), el('div', { class: 'nt-row nt-end' }, close));
    document.body.append(dlg);
    dlg.showModal();
  }

  /* ---------- 레퍼런스 보관함 (그림체 고르기 📚): 문서/NadoBoard/.refs/ — tools/push-refs.js 로 PC에서 옮겨 둔다 ----------
     데스크톱판 lib/refs.js 와 같은 모양: { items } (작은 그림은 data: 주소). 읽기만 한다. */
  const REFS = BASE + '/.refs', MAX_REFS = 2000;
  let refsCache = null; // { mtime, value }
  async function loadRefs() {
    const lib = await stat(REFS + '/library.json');
    if (!lib) return { items: [] };
    if (refsCache && refsCache.mtime === lib.mtime) return refsCache.value;
    let raw = null;
    try { raw = JSON.parse(new TextDecoder().decode(fromB64((await FS.readFile({ path: REFS + '/library.json', directory: DIR })).data)).replace(/^﻿/, '')); } catch { return { items: [] }; }
    const list = Array.isArray(raw) ? raw : Array.isArray(raw && raw.items) ? raw.items : [];
    const jpg = async p => { try { return 'data:image/jpeg;base64,' + (await FS.readFile({ path: p, directory: DIR })).data; } catch { return ''; } };
    const items = [];
    for (const x of list.slice(0, MAX_REFS)) {
      if (!x || typeof x !== 'object') continue;
      const it = { ...x }; delete it.thumb; delete it.lineThumb;
      const id = typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x.id) ? x.id : '';
      if (id) {
        const th = await jpg(`${REFS}/thumbs/${id}.jpg`); if (th) it.thumb = th;
        if (x.lineImage) { const ln = await jpg(`${REFS}/lines/${id}.jpg`); if (ln) it.lineThumb = ln; }
      }
      items.push(it);
    }
    refsCache = { mtime: lib.mtime, value: { items } };
    return refsCache.value;
  }

  // 편집기가 아는 앱 창구 이름(데스크톱판과 같음). 설정의 앱 줄: 버전, Claude 연결 상태, [Claude 연결], [작품 폴더 보기]
  const appInfo = App.getInfo ? App.getInfo().catch(() => null) : Promise.resolve(null);
  global.nadoDesktop = {
    version: '',
    platform: C.getPlatform(),
    tablet: true,
    sample,
    claudeStatus: async () => (getKey() ? { connected: true, how: t('how') } : { connected: false, how: '', reason: 'login' }),
    connectClaude: () => keyDialog(),
    cancelSample: () => { if (busy) busy.abort(); },
    setSaver: () => {}, // 앱이 꺼질 때 저장은 아직 안 함 (태블릿-점검.md)
    setTheme: () => {},
    refs: () => loadRefs(),
    // 마스터 콘티 되돌리기 (데스크톱 preload 와 같은 이름): root 는 폴더 핸들의 _root(작품 이름)
    write: async (root, rel, data, note) => call(async () => disk.write(root, rel, typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof ArrayBuffer ? new Uint8Array(data) : data, note || '')),
    backups: (root, file) => call(() => disk.backups(root, file)),
    readBackup: (root, name) => call(() => disk.readBackup(root, name)),
    showFolder: name => infoDialog(t('folderTitle'), name ? t('folderInfo').replace('{name}', name) : t('folderNone')),
  };
  appInfo.then(i => { if (i && i.version) global.nadoDesktop.version = i.version + (i.build ? ' (' + i.build + ')' : ''); });

  // 태블릿판 창구 (편집기가 아직 부르지 않음. 설정의 "태블릿판" 줄·보내기 버튼을 넣을 때 쓴다)
  global.nadoTablet = {
    platform: C.getPlatform(),
    base: 'Documents/' + BASE,
    // 파일을 다른 앱(카카오톡·메일·드라이브)으로 보내기: { name, data: 문자열|Blob|Uint8Array }
    async share({ name, data }) {
      const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
      const r = await FS.writeFile({ path: 'share/' + plainName(name), data: toB64(u8), directory: 'CACHE', recursive: true });
      await Share.share({ title: name, files: [r.uri] });
    },
  };
  global.__nadoTabletShim = { FileHandle, DirHandle, disk, safeWork }; // 시험용
})(typeof window !== 'undefined' ? window : globalThis);
