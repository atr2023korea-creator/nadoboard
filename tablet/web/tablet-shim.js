// 태블릿판 연결 코드: 편집기(nadoboard.html)를 한 글자도 고치지 않고 안드로이드 앱(Capacitor)에서 돌게 한다.
// 편집기는 크롬·엣지의 "폴더에 직접 저장"(showDirectoryPicker와 폴더·파일 핸들)을 쓴다. 안드로이드 웹뷰에는 이 기능이 없으므로
// 같은 모양으로 다시 만들어, 실제 읽기·쓰기는 Capacitor Filesystem으로 태블릿의 "문서/NadoBoard/<작품>" 폴더에 한다.
// 지키는 것 (데스크톱판 lib/fsguard.js와 같음): 작품 폴더 밖 금지, 덮어쓰기 전 .nado-backup/ 에 이전 내용, 쓰기는 .ndc .md 그림 영상만.
// 이 파일은 편집기보다 먼저 페이지에 들어간다 (tools/prepare.js가 <head> 바로 뒤에 넣는다).
// 앱이 아닐 때(설치형 웹앱·일반 브라우저)는 아무것도 하지 않고, 설치형 웹앱용 서비스 워커만 등록한다.
(function (global) {
  'use strict';
  // 작품 탭(2026-12-05): 두 번째 탭부터는 같은 편집기를 iframe(?doctab=)으로 띄운다. iframe 안에도 Capacitor 가 생기지만
  // 그쪽으로 부르면 앱의 대답이 맨 위 창으로만 가서 영원히 기다린다(실기기 R54W701P9GW 확인). 그래서 iframe 은 맨 위 창의 Capacitor 를 빌려 쓴다
  const sub = (() => { try { return global.top !== global && !!global.top.Capacitor; } catch (e) { return false; } })();
  const C = sub ? global.top.Capacitor : global.Capacitor;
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
      badName: '작품 이름을 넣어 주세요.', badUrl: '열 수 없는 주소예요.',
      exists: '같은 이름의 작품이 있어요. 목록에서 골라 주세요.',
      cancelled: '고르기를 취소했어요.',
      outside: '작품 폴더 밖은 쓸 수 없어요.',
      badType: '이 종류의 파일은 쓸 수 없어요: ', badDel: '나도콘티 파일(.ndc .md), 그림, 영상만 지울 수 있어요: ',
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
      badName: 'Please type a work name.', badUrl: 'This address cannot be opened.',
      exists: 'A work with this name already exists. Choose it from the list.',
      cancelled: 'Choosing was cancelled.',
      outside: 'Cannot write outside the work folder.',
      badType: 'This file type cannot be written: ', badDel: 'Only NadoConti files (.ndc .md), pictures and videos can be deleted: ',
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
  // 클라우드(나도 클라우드)가 끼어드는 자리: 저장 뒤 맞추기, 나중에 받을 그림 받기, 작품 열기 (클라우드가 없으면 아무것도 안 함)
  const hooks = { wrote() {}, fetchLazy: async () => false, lazyDir: async () => false, opened() {}, pickerExtra: null };
  const disk = {
    stat: (root, rel) => stat(full(root, rel)),
    async list(root, rel) {
      const r = await FS.readdir({ path: full(root, rel), directory: DIR });
      return r.files.filter(f => !f.name.startsWith('.')).map(f => ({ name: f.name, kind: f.type === 'directory' ? 'directory' : 'file' }));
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
      hooks.wrote(root, rel);
      return { backup, moved };
    },
    // 지우기 (데스크톱 fsguard.remove와 같음): 먼저 .nado-backup/ 에 남기고 지운다. 나도콘티 파일·그림·영상만, 폴더는 안 됨
    async remove(root, rel) {
      if (!MIME[ext(rel)]) throw new DOMException(t('badDel') + rel, 'NotAllowedError');
      const p = full(root, rel), s = await stat(p), M = global.NadoMaster, now = new Date();
      if (!s) return { backup: '' };
      if (s.kind !== 'file') throw new DOMException(rel + t('isDir'), 'TypeMismatchError');
      const names = await backupNames(root), flat = rel.replace(/\//g, '_');
      const b = M ? M.backupName(flat, '', now, n => names.includes(n)) : `${M_stamp(now)}_${flat}`;
      names.push(b);
      await FS.writeFile({ path: full(root, `${BACKUP}/${b}`), data: (await FS.readFile({ path: p, directory: DIR })).data, directory: DIR, recursive: true });
      await FS.deleteFile({ path: p, directory: DIR });
      if (M) for (const n of M.prune(names, now)) { try { await FS.deleteFile({ path: full(root, `${BACKUP}/${n}`), directory: DIR }); } catch { /* 이미 없음 */ } }
      return { backup: `${BACKUP}/${b}` };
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
        // 웹툰뷰어(같은 출처 iframe)가 넘기는 Blob·ArrayBuffer는 다른 창의 것이라 instanceof로는 못 알아본다
        if (d && typeof d.arrayBuffer === 'function') return new Uint8Array(await d.arrayBuffer());
        if (Object.prototype.toString.call(d) === '[object ArrayBuffer]') return new Uint8Array(d);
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
      if (!s && !opt.create && !(await hooks.fetchLazy(this._root, rel))) throw new DOMException(name + t('missing'), 'NotFoundError');
      return new FileHandle(this._root, rel, name);
    }
    async getDirectoryHandle(name, opt = {}) {
      const rel = join(this._rel, plainName(name));
      const s = await call(() => disk.stat(this._root, rel));
      if (s && s.kind !== 'directory') throw new DOMException(name + t('isFile'), 'TypeMismatchError');
      if (!s) { if (!opt.create && !(await hooks.lazyDir(this._root, rel))) throw new DOMException(name + t('missing'), 'NotFoundError'); await call(() => disk.mkdir(this._root, rel)); }
      return new DirHandle(this._root, rel, name);
    }
    async *entries() {
      if (!this._rel) hooks.opened(this._root);
      for (const e of await call(() => disk.list(this._root, this._rel))) {
        const rel = join(this._rel, e.name);
        yield [e.name, e.kind === 'directory' ? new DirHandle(this._root, rel, e.name) : new FileHandle(this._root, rel, e.name)];
      }
    }
    async *keys() { for await (const [n] of this.entries()) yield n; }
    async *values() { for await (const [, h] of this.entries()) yield h; }
    [Symbol.asyncIterator]() { return this.entries(); }
    // 지우기 전 .nado-backup/ 에 남긴다 (결과 그림 ⓧ로 폴더에서도 지우기, 메모 옮기기, 클라우드 충돌 고르기)
    async removeEntry(name) { await call(() => disk.remove(this._root, join(this._rel, plainName(name)))); }
    async isSameEntry(h) { return !!h && h.kind === this.kind && h._root === this._root && h._rel === this._rel; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }

  /* ---------- 작품 폴더 고르기 창 (운영체제 폴더 고르기 대신) ---------- */
  const safeWork = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/^\.+/, '').trim().slice(0, 80);
  const FOLDER_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>';
  const el = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
  // 오류·안 되는 일은 화면 가운데 창으로 크게 알린다 (2026-12-01 사용자 지시: 작은 글씨로만 두지 않음)
  Object.assign(T.ko, {
    errTitle: '⚠ 안 됐어요', errOk: '확인', errOkTip: '확인\n이 알림 창을 닫아요.',
  });
  Object.assign(T.en, {
    errTitle: '⚠ It did not work', errOk: 'OK', errOkTip: 'OK\nClose this message.',
  });
  function errorBox(text) {
    document.getElementById('nt-err')?.remove();
    const ok = el('button', { type: 'button', class: 'primary', 'data-tip': t('errOkTip') }, t('errOk'));
    const d = el('dialog', { id: 'nt-err', class: 'nt-pick', role: 'alertdialog', 'aria-label': t('errTitle') }, el('h3', {}, t('errTitle')), el('p', { class: 'nt-err-text', style: 'font-size:18px;line-height:1.6;margin:10px 0 18px;white-space:pre-wrap' }, String(text || '')), el('div', { class: 'nt-row nt-end' }, ok));
    ok.addEventListener('click', () => { d.close(); d.remove(); });
    d.addEventListener('cancel', e => { e.preventDefault(); ok.click(); });
    document.body.append(d);
    try { d.showModal(); } catch { d.setAttribute('open', ''); }
    ok.focus();
  }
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
        const b = el('button', { type: 'button', class: 'nt-work', 'data-tip': t('workTip') }, n);
        b.insertAdjacentHTML('afterbegin', FOLDER_ICO); // 색 이모지 대신 선 아이콘 (이모지 아이콘 금지)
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
        try { await FS.mkdir({ path: join(BASE, n), directory: DIR, recursive: true }); finish(n); } catch (e) { msg.textContent = (e && e.message) || String(e); errorBox(msg.textContent); }
      });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); make.click(); } });
      const cancel = el('button', { type: 'button', 'data-tip': t('cancelTip') }, t('cancel'));
      cancel.addEventListener('click', () => finish(null, new DOMException(t('cancelled'), 'AbortError')));
      dlg.addEventListener('cancel', e => { e.preventDefault(); cancel.click(); });
      const end = el('div', { class: 'nt-row nt-end' }, cancel);
      if (hooks.pickerExtra) end.prepend(hooks.pickerExtra(finish));
      dlg.append(el('h3', {}, t('title')), el('p', { class: 'nt-hint' }, t('hint')), items, el('div', { class: 'nt-row' }, input, make), msg, end);
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  const css = `
dialog.nt-pick{max-width:min(560px,94vw);width:100%}
dialog.nt-pick::backdrop{background:rgba(0,0,0,.4)}
.nt-pick h3{margin:0 0 6px}.nt-hint,.nt-empty,.nt-msg{font-size:14px;color:var(--muted);margin:4px 0 10px}
.nt-list{display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow:auto;margin-bottom:10px}
.nt-work{text-align:left;min-height:48px;font-size:17px;padding:8px 12px;display:flex;align-items:center;gap:10px}.nt-work svg{flex:none;width:20px;height:20px;opacity:.8}
.nt-row{display:flex;gap:8px;align-items:center}.nt-end{justify-content:flex-end;margin-top:6px}
.nt-new{flex:1;min-height:44px;font-size:17px;padding:6px 10px}.nt-pick button{min-height:44px}`;
  document.addEventListener('DOMContentLoaded', () => document.head.append(el('style', { id: 'nt-style' }, css)));

  global.showDirectoryPicker = async function () {
    const name = await pickWork();
    return new DirHandle(name, '', name);
  };

  /* ---------- 안드로이드 뒤로 가기: 열린 창을 닫고, 없으면 앱을 내린다 (끄지 않아 저장 안 한 내용이 남음) ---------- */
  // 작품 탭: 뒤로 가기는 맨 위 창 하나만 받고, 지금 보이는 탭(iframe)의 창부터 닫는다 (iframe 마다 받으면 숨은 탭이 앱을 내려 버림)
  const backIn = doc => {
    const all = [...doc.querySelectorAll('dialog[open]')];
    const modal = all.filter(d => { try { return d.matches(':modal'); } catch { return false; } });
    const open = (modal.length ? modal : all).pop();
    if (open) { open.dispatchEvent(new Event('cancel', { cancelable: true })) && open.close(); return true; }
    const bar = doc.querySelector('header.bar.menu-open');
    if (bar) { doc.getElementById('b-menu')?.click(); return true; }
    return false;
  };
  const tabDoc = () => { try { const h = global.__nadoHub, s = h && h.slots.find(x => x.id === h.active); return s && s.win && s.win !== global ? s.win.document : null; } catch (e) { return null; } };
  if (!sub) App.addListener('backButton', () => {
    // 맨 위 창부터: 모달(showModal) 창이 문서 순서상 앞에 있어도 먼저 닫는다 (예: 웹툰뷰어 창 아래의 시놉시스 칸)
    const d = tabDoc();
    if (d && backIn(d)) return;
    if (backIn(document)) return;
    App.minimizeApp();
  });

  /* ---------- 내 Claude 연결: 태블릿에는 Claude Code가 없으므로 Anthropic API를 직접 부른다 ----------
     - 키는 사용자가 이 태블릿에서 직접 넣는다(앱·저장소에는 키가 없다). 키는 이 앱 안(localStorage)에만 두고 api.anthropic.com 에만 보낸다.
     - 작업별 고정 안내문·모델·최대 길이는 나도 AI 서버(server/core.js SYSTEM, pricing.js TEXT)와 같게. 안내문은 캐시(철칙 3).
     - 편집기에는 데스크톱판과 같은 창구 이름(sample·claudeStatus·connectClaude·cancelSample)으로 붙인다 → 편집기 수정 없음. */
  const KEY = 'nadoboard-tablet-claude';
  const API = 'https://api.anthropic.com/v1';
  const MODEL = 'claude-sonnet-5-5', MAX_TOKENS = 4000, MAX_MAX_TOKENS = 16000; // 서버 pricing.js TEXT(defaultMaxTokens·maxMaxTokens)와 같게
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
  // 키 보관 (2026-12-04 보안 점검): 앱의 NadoSecret(안드로이드 Keystore로 암호화)이 있으면 거기에, 없는 예전 앱이면 localStorage.
  //   예전에 localStorage에 넣은 키는 처음 켤 때 보안 저장소로 옮기고 localStorage에서 지운다 (옮기기에 성공했을 때만).
  const lsKey = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}').key || ''; } catch { return ''; } };
  const lsSet = k => { try { if (k) localStorage.setItem(KEY, JSON.stringify({ key: k })); else localStorage.removeItem(KEY); } catch { /* 무시 */ } };
  const Secret = C.isPluginAvailable && C.isPluginAvailable('NadoSecret') ? plugin('NadoSecret') : null;
  let keyMem = null; // 보안 저장소에서 읽은 키 (null = 보안 저장소를 못 씀 → localStorage)
  const keyReady = (async () => {
    if (!Secret) return;
    try {
      let v = (await Secret.get({ name: 'claude' })).value || '';
      const old = lsKey();
      if (old) { if (!v) { await Secret.set({ name: 'claude', value: old }); v = old; } lsSet(''); }
      keyMem = v;
    } catch { keyMem = null; }
  })();
  const getKey = () => (keyMem !== null ? keyMem : lsKey());
  const setKey = async k => {
    k = k || '';
    if (keyMem !== null) { try { await Secret.set({ name: 'claude', value: k }); keyMem = k; return; } catch { keyMem = null; } }
    lsSet(k);
  };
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
    await keyReady;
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
          model: MODEL, max_tokens: Math.min(MAX_MAX_TOKENS, Math.max(1, Math.floor(+req.maxTokens) || MAX_TOKENS)), // 편집기가 긴 글(소설 한 화)에 더 큰 한도를 보낸다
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
        try { await checkKey(k); await setKey(k); input.value = ''; done(); }
        catch (e) { msg.textContent = e.code === 'login' ? t('keyBad') : (e.message || t('keyNet')); errorBox(msg.textContent); }
        finally { save.disabled = false; }
      });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
      const del = el('button', { type: 'button', 'data-tip': t('keyDelTip') }, t('keyDel'));
      del.hidden = !getKey();
      del.addEventListener('click', async () => { await setKey(''); done(); });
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
    claudeStatus: async () => (await keyReady, getKey() ? { connected: true, how: t('how') } : { connected: false, how: '', reason: 'login' }),
    connectClaude: async () => { await keyReady; return keyDialog(); },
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
    // 나도보드 클라우드 창용: 태블릿 작품 폴더(문서/NadoBoard/<작품>) 목록과 폴더 핸들. 핸들은 showDirectoryPicker 것과 같아서 folderKey 는 'd:'+name
    works: () => works(),
    async workDir(name, { create = false } = {}) {
      const n = safeWork(name);
      if (!n) throw new DOMException(t('badName'), 'TypeError');
      if (!(await works()).includes(n)) {
        if (!create) throw new DOMException(n + t('missing'), 'NotFoundError');
        await FS.mkdir({ path: join(BASE, n), directory: DIR, recursive: true });
      }
      return new DirHandle(n, '', n);
    },
    // [파일 → 인쇄·PDF로 저장]: 편집기가 만든 인쇄용 HTML을 안드로이드 인쇄 창으로 (거기서 'PDF로 저장'도 됨). 앱 안 플러그인 NadoPrint
    // 용지: A4, @page 에 landscape 가 있으면(콘티 표) 가로
    async print(html, name) {
      const P = plugin('NadoPrint');
      const title = String(name || 'NadoBoard').replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|]/g, '').trim() || 'NadoBoard';
      await P.print({ html: String(html || ''), name: title, landscape: /@page[^{]*\{[^}]*landscape/i.test(String(html || '')) });
    },
    // 결제(https://nadotool.com/pay.html) 등 바깥 주소를 크롬 앱으로 연다. 크롬이 없으면 기본 브라우저. 데스크톱의 nadoDesktop.openChrome 과 같은 쓰임
    // http·https 주소만. 돌려주는 값: { app: 'chrome' | 'browser', chrome: true | false } (나도보드 payOpen 은 chrome === false 면 '크롬 없음' 안내)
    async openChrome(url) {
      const u = String(url || '').trim();
      if (!/^https?:\/\/\S+$/i.test(u)) throw new DOMException(t('badUrl'), 'TypeError');
      const r = (await plugin('NadoBrowser').openChrome({ url: u })) || {};
      return { ...r, chrome: r.app === 'chrome' };
    },
    // 파일을 다른 앱(카카오톡·메일·드라이브)으로 보내기: { name, data: 문자열|Blob|Uint8Array }
    async share({ name, data }) {
      const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
      const r = await FS.writeFile({ path: 'share/' + plainName(name), data: toB64(u8), directory: 'CACHE', recursive: true });
      await Share.share({ title: name, files: [r.uri] });
    },
  };
  /* ---------- 나도 클라우드: PC에서 하던 작품을 태블릿에서 이어 하기 (cloud/client.js = window.NadoCloud 가 있을 때만) ----------
     - 작품은 이미 태블릿의 문서/NadoBoard/<작품>/ 에 파일로 있으므로, 그 폴더를 그대로 쓰는 어댑터를 만든다(데스크톱 folder-node.js 와 같은 모양).
       맞춘 모습은 작품 폴더 안 .nado-cloud.json (점 파일이라 동기화·작품 목록에서 빠짐).
     - 로그인·토큰은 나도 AI와 같은 것(localStorage 'nadoboard-nado-ai')을 함께 쓴다. 로그인 때 기기 이름을 보낸다.
     - 그림 원본(assets/)은 컷을 열 때 받는다(데이터 아끼기). 설정 "그림 모두 미리 받기"를 켜면 한 번에.
     - 저장하면 몇 초 모아서 맞춘다. 인터넷이 없으면 기기에 먼저 저장하고 연결되면 맞춘다. 상태: ☁✓ ↑ ⚠ ✕
     - 충돌: 서버가 둘 다 남긴다(savedAs). 알리고 [두 판 비교]. 19세 작품은 그림을 기본으로 흐리게(설정에서 켬). */
  const CloudLib = global.NadoCloud;
  const CLOUD_PREF = 'nadoboard-tablet-cloud', NADO_KEY = 'nadoboard-nado-ai', STATE = '.nado-cloud.json';
  Object.assign(T.ko, {
    cloud: '☁ 클라우드', cloudTip: '나도 클라우드\nPC에서 하던 작품을 이 태블릿으로 받거나, 지금 작품을 올려서 다른 기기에서 이어 해요.',
    cTitle: '나도 클라우드', cHint: 'PC·태블릿에서 같은 작품을 이어서 써요. 나도 AI와 같은 구글 계정으로 로그인해요.',
    gLogin: 'G 구글로 로그인', gLoginTip: '구글로 로그인\n이 태블릿에 등록된 구글 계정으로 나도 클라우드·나도 AI에 로그인해요. 기기 목록에 이 태블릿 이름이 남아요. 구글 비밀번호는 나도가 받지 않아요.',
    gNotReady: '구글 로그인을 아직 준비 중이에요. (앱에 구글 클라이언트 ID가 아직 없어요)', gCancel: '구글 로그인을 취소했어요.', gBad: '구글 로그인을 확인하지 못했어요. 다시 로그인해 주세요.',
    cWorks: '클라우드의 작품', cNone: '클라우드에 올린 작품이 아직 없어요.', cGet: '받기', cGetTip: '이 작품 받기\n클라우드의 이 작품을 태블릿의 문서/NadoBoard 에 받아요. 글을 먼저 받고 그림은 컷을 열 때 받아요.',
    cUp: '지금 작품 올리기', cUpTip: '지금 작품 올리기\n지금 연 작품을 클라우드에 올려요. 그 뒤로는 저장할 때마다 저절로 동기화해요.',
    cSync: '☁ 지금 동기화', cSyncTip: '지금 동기화\n지금 연 작품을 클라우드와 바로 동기화해요 (올리고 받기).',
    cPrefetch: '그림 모두 미리 받기', cPrefetchTip: '그림 모두 미리 받기\n켜면 작품을 받을 때 그림 원본까지 한 번에 받아요 (데이터를 많이 써요). 끄면 컷을 열 때 받아요.',
    cShow19: '19세 작품 그림 보이기', cShow19Tip: '19세 작품 그림 보이기\n끄면(기본) 19세 작품의 그림을 흐리게 가려요. 작가가 직접 켜요.',
    cLogout: '로그아웃', cLogoutTip: '로그아웃\n이 태블릿의 클라우드·나도 AI 연결을 끊어요. 태블릿에 받은 작품은 그대로 남아요.',
    cClose: '닫기', cCloseTip: '닫기\n클라우드 창을 닫아요.',
    cDone: '동기화했어요: 올림 {up}, 받음 {down}', cGot: '"{name}"을(를) 받았어요. 열까요?', cOpen: '열기', cOpenTip: '열기\n받은 작품을 바로 열어요.',
    cExists: '태블릿에 같은 이름의 다른 작품이 있어요.', cNoWork: '먼저 작품을 열어 주세요.', cOffline: '인터넷이 없어요. 태블릿에 저장해 두고, 연결되면 동기화할게요.',
    cConflict: '다른 기기에서도 같은 파일을 고쳤어요. 둘 다 남겼어요:', cCompare: '두 판 비교', cCompareTip: '두 판 비교\n이 파일의 지금 판과 따로 남긴 판을 나란히 보여 줘요.',
    cMine: '따로 남긴 판', cTheirs: '지금 판', cErr: '클라우드 오류: ',
    st_ok: '☁✓ 동기화됨', st_up: '☁↑ 동기화 중', st_warn: '☁⚠ 충돌 있음', st_off: '☁✕ 동기화하지 못했어요',
    stTip: '클라우드 상태\n☁✓ 동기화됨, ↑ 동기화 중·기다림, ⚠ 충돌(눌러서 보기), ✕ 인터넷 없음·오류. 누르면 클라우드 창이 열려요.',
  });
  Object.assign(T.en, {
    cloud: '☁ Cloud', cloudTip: 'Nado Cloud\nGet a work you started on your PC onto this tablet, or upload the current work to continue on other devices.',
    cTitle: 'Nado Cloud', cHint: 'Continue the same work on PC and tablet. Sign in with the same Google account as Nado AI.',
    gLogin: 'G Sign in with Google', gLoginTip: 'Sign in with Google\nSign in to Nado Cloud and Nado AI with a Google account on this tablet. This tablet\'s name is shown in your device list. Nado never receives your Google password.',
    gNotReady: 'Google sign-in is not ready yet. (The app has no Google client ID yet)', gCancel: 'Google sign-in was cancelled.', gBad: 'Could not verify the Google sign-in. Please sign in again.',
    cWorks: 'Works in the cloud', cNone: 'No works in the cloud yet.', cGet: 'Get', cGetTip: 'Get this work\nDownload this work into Documents/NadoBoard on this tablet. Text first; images when you open a cut.',
    cUp: 'Upload current work', cUpTip: 'Upload current work\nUpload the open work to the cloud. After that it syncs every time you save.',
    cSync: 'Sync now', cSyncTip: 'Sync now\nSync the open work with the cloud right away (upload and download).',
    cPrefetch: 'Download all images', cPrefetchTip: 'Download all images\nWhen on, original images are downloaded together with the work (uses more data). When off, they download when you open a cut.',
    cShow19: 'Show images of 19+ works', cShow19Tip: 'Show images of 19+ works\nWhen off (default), images of 19+ works are blurred. The author turns it on.',
    cLogout: 'Sign out', cLogoutTip: 'Sign out\nDisconnect this tablet from the cloud and Nado AI. Works already on this tablet stay.',
    cClose: 'Close', cCloseTip: 'Close\nClose the cloud window.',
    cDone: 'Synced: {up} up, {down} down', cGot: 'Got "{name}". Open it?', cOpen: 'Open', cOpenTip: 'Open\nOpen the downloaded work now.',
    cExists: 'A different work with this name is already on this tablet.', cNoWork: 'Please open a work first.', cOffline: 'No internet. Saved on this tablet; it will sync when you are online.',
    cConflict: 'The same file was also edited on another device. Both were kept:', cCompare: 'Compare', cCompareTip: 'Compare\nShow the current version and the separately kept version side by side.',
    cMine: 'Kept separately', cTheirs: 'Current', cErr: 'Cloud error: ',
    st_ok: '☁✓ Synced', st_up: '☁↑ Uploading', st_warn: '☁⚠ Conflict', st_off: '☁✕ Offline',
    stTip: 'Cloud status\n☁✓ synced, ↑ uploading or waiting, ⚠ conflict (tap to see), ✕ offline or error. Tap to open the cloud window.',
  });
  const cloud = { current: '', timer: 0, busy: null, again: false, conflicts: [], rating: {} };
  const cPref = () => { try { return JSON.parse(localStorage.getItem(CLOUD_PREF) || '{}'); } catch { return {}; } };
  const setCPref = o => { try { localStorage.setItem(CLOUD_PREF, JSON.stringify({ ...cPref(), ...o })); } catch { /* 무시 */ } };
  const nadoAuth = () => { try { return JSON.parse(localStorage.getItem(NADO_KEY) || '{}'); } catch { return {}; } };
  // 서버 주소를 따로 정하지 않았으면(빈칸) 나도보드와 같이 실제 서버로. 예전엔 localhost(시험 서버)로 가서 클라우드 그림 받기가 실패했다
  const apiOf = () => nadoAuth().api || NADO_API_REAL;
  const deviceName = () => { const m = /;\s*([A-Z]{2,}-[A-Z0-9]+)\s*(?:Build|\))/.exec(navigator.userAgent || ''); return (lang() === 'en' ? 'Tablet' : '태블릿') + (m ? ' · ' + m[1] : ''); };
  /* ---------- 구글 로그인 (나도 클라우드·나도 AI 공통, 실제 서버는 구글 로그인만) ----------
     - 앱 안 웹뷰에서 구글 로그인 화면을 열면 안 된다(구글 정책). 안드로이드 Credential Manager(Sign in with Google)를 쓰는
       @capgo/capacitor-social-login 플러그인으로 ID 토큰만 받아 서버 POST /v1/auth/google {idToken, device, scopes}에 보낸다.
     - serverClientId(=토큰의 aud)는 **웹 클라이언트 ID**. 안드로이드 클라이언트 ID는 구글 콘솔에만 등록(패키지 이름 + SHA-1)하고 앱에는 넣지 않는다.
     - 편집기의 나도 AI 로그인(웹용 구글 버튼)은 태블릿에서 nadoTablet.googleLogin() 을 대신 부른다. */
  const GOOGLE_WEB_CLIENT_ID = '1041882452629-r4kpfshkd73p7ggqmsu2u0f36e2ia9j5.apps.googleusercontent.com'; // 구글 콘솔 "나도 웹" 클라이언트 ID (….apps.googleusercontent.com, 공개 값). 비어 있으면 구글 로그인은 '준비 중'
  // 구글 로그인은 진짜 서버에서만 된다: 주소가 비었거나 이 기기(localhost, 시험 서버)면 이 주소로 로그인하고, 그 뒤로 나도 AI·클라우드도 이 주소를 쓴다
  const NADO_API_REAL = 'https://nado-api.atr2023korea.workers.dev'; // 정식 주소(api.nadotool.com)가 정해지면 바꾼다
  const googleApi = () => { const a = nadoAuth().api || ''; return !a || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(a) ? NADO_API_REAL : a; };
  const googleId = () => (typeof global.NADO_GOOGLE_CLIENT_ID === 'string' ? global.NADO_GOOGLE_CLIENT_ID : GOOGLE_WEB_CLIENT_ID); // 시험·임시 확인용으로 바깥에서 줄 수도 있음
  const Social = (() => { try { return plugin('SocialLogin'); } catch { return null; } })();
  let socialReady = null;
  async function googleLogin({ scopes = ['ai', 'cloud'], clientId = googleId() } = {}) {
    if (!clientId || !Social) throw { code: 'not_ready', message: t('gNotReady') };
    socialReady = socialReady || Social.initialize({ google: { webClientId: clientId, skipAuthOnlyAuthorizationAfterSignIn: true } });
    try { await socialReady; } catch (e) { socialReady = null; throw e; }
    let r;
    try { r = await Social.login({ provider: 'google', options: {} }); }
    catch (e) { throw { code: 'cancel', message: /cancel/i.test(String((e && (e.message || e.code)) || e)) ? t('gCancel') : t('gBad') }; }
    const idToken = r && r.result && r.result.idToken;
    if (!idToken) throw { code: 'bad_google', message: t('gBad') };
    let res, j = {};
    try { res = await fetch(googleApi().replace(/\/+$/, '') + '/v1/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken, device: deviceName(), scopes }) }); }
    catch { throw { code: 'network', message: t('cOffline') }; }
    try { j = await res.json(); } catch { /* 빈 응답 */ }
    if (!res.ok) throw { code: j.error || 'server', message: j.error === 'not_ready' ? t('gNotReady') : j.error === 'bad_google' ? t('gBad') : (j.message || String(res.status)) };
    const email = (j.user && j.user.email) || '';
    try { localStorage.setItem(NADO_KEY, JSON.stringify({ ...nadoAuth(), api: googleApi(), token: j.token, email, deviceId: j.deviceId || '' })); } catch { /* 무시 */ }
    return j; // { token, user, deviceId } (서버 verify 와 같은 모양)
  }
  async function googleLogout() { try { if (Social) await Social.logout({ provider: 'google' }); } catch { /* 이미 끊김 */ } }
  // 작품 폴더 어댑터 (cloud/client.js 의 폴더 모양): 경로는 작품 폴더 안 상대 경로
  function cloudFolder(work) {
    const P = rel => { if (!CloudLib.safePath(rel) && rel !== STATE) throw new Error('path'); return full(work, rel); };
    async function walk(rel, depth, out) {
      if (depth > 4) return out;
      let r; try { r = await FS.readdir({ path: full(work, rel), directory: DIR }); } catch { return out; }
      for (const f of r.files) {
        if (f.name.startsWith('.')) continue;
        const sub = rel ? rel + '/' + f.name : f.name;
        if (f.type === 'directory') await walk(sub, depth + 1, out); else if (CloudLib.safePath(sub.normalize('NFC'))) out.push(sub.normalize('NFC'));
      }
      return out;
    }
    return {
      // 보통 파일 + .nado-backup/ 안의 마스터 백업 (몇 개 올릴지는 client.pickPaths 가 고름)
      async list() { const out = await walk('', 1, []); for (const n of await backupNames(work)) if (CloudLib.safePath(BACKUP + '/' + n)) out.push(BACKUP + '/' + n); return out; },
      read: async rel => fromB64((await FS.readFile({ path: P(rel), directory: DIR })).data),
      mtime: async rel => { try { return Number((await FS.stat({ path: P(rel), directory: DIR })).mtime) || 0; } catch { return 0; } }, // 충돌 때 더 최근 판이 원래 이름
      write: async (rel, bytes) => { await FS.writeFile({ path: P(rel), data: toB64(bytes), directory: DIR, recursive: true }); },
      remove: async rel => { try { await FS.deleteFile({ path: P(rel), directory: DIR }); } catch { /* 이미 없음 */ } },
      // 받은 내용으로 바꾸기 전: .nado-backup/시각_클라우드받기_파일이름 (마스터 규격과 같은 이름)
      async backup(rel) {
        const p = P(rel);
        if (!(await stat(p))) return '';
        const names = await backupNames(work), M = global.NadoMaster, now = new Date();
        const tail = rel.replace(/\//g, '_');
        const name = M ? M.backupName(tail, '클라우드받기', now, n => names.includes(n)) : `${M_stamp(now)}_클라우드받기_${tail}`;
        await FS.writeFile({ path: full(work, `${BACKUP}/${name}`), data: (await FS.readFile({ path: p, directory: DIR })).data, directory: DIR, recursive: true });
        return `${BACKUP}/${name}`;
      },
      async loadState() {
        if (editorCloud()) { const e = edScope().sc, wid = (e.works || {})['d:' + work]; return wid ? ((e.state || {})[wid] || { work: wid, rev: 0, files: {}, remote: {} }) : null; }
        try { return JSON.parse(new TextDecoder().decode(fromB64((await FS.readFile({ path: full(work, STATE), directory: DIR })).data))); } catch { return null; }
      },
      async saveState(o) {
        // 나도보드에 클라우드가 있으면 그 기록(localStorage 'nadoboard-cloud')에 같은 모양으로 남겨, 그다음 맞추기는 나도보드가 한다
        if (editorCloud()) { const { o: all, sc } = edScope(); all.on = true; sc.works = { ...(sc.works || {}), ['d:' + work]: o.work }; sc.state = { ...(sc.state || {}), [o.work]: o }; edKeep(all); return; }
        await FS.writeFile({ path: full(work, STATE), data: toB64(new TextEncoder().encode(JSON.stringify(o))), directory: DIR, recursive: true }); },
    };
  }
  // 나도보드(편집기)에 클라우드 화면이 들어 있으면(2026-12 이후) 맞추기·상태 표시·올리기는 나도보드가 맡는다 → 둘이 따로 맞춰 가짜 충돌이 나지 않게.
  // 태블릿은 나도보드에 없는 것만: 클라우드 작품을 새 폴더로 [받기], 그림은 열 때 받기, 19세 그림 가림.
  const editorCloud = () => typeof global.cloudSync === 'function' && typeof global.folderAdapter === 'function';
  const edStore = () => { try { return JSON.parse(localStorage.getItem('nadoboard-cloud') || '{}') || {}; } catch { return {}; } };
  const edKeep = o => { try { localStorage.setItem('nadoboard-cloud', JSON.stringify(o)); } catch { /* 무시 */ } };
  // 나도보드는 연결·맞춘 상태를 서버 주소·계정마다 나눠 둔다(o.acct[`${api}|${email}`]). 그 함수(cloudScope)가 있으면 지금 계정 몫을 쓴다
  const edScope = () => { const o = edStore(); return { o, sc: typeof global.cloudScope === 'function' ? global.cloudScope(o) : o }; };
  const client = () => CloudLib.createClient({ api: apiOf(), token: nadoAuth().token || '' });
  const linked = async work => { try { return (await cloudFolder(work).loadState()) || null; } catch { return null; } };
  // 상태 표시 (오른쪽 아래, 누르면 클라우드 창)
  let badge = null;
  function setStatus(k) {
    if (editorCloud()) { if (badge) badge.hidden = true; return; } // 나도보드의 상태 표시를 쓴다
    if (!badge) { badge = el('button', { type: 'button', id: 'nt-cloud-st', class: 'nt-cloud-st', 'data-tip': t('stTip') }); badge.addEventListener('click', () => cloudDialog()); document.body.append(badge); }
    badge.hidden = !k; if (!k) return;
    badge.dataset.st = k; badge.textContent = t('st_' + k);
  }
  // 19세 작품 그림 가리기: 지금 연 작품이 클라우드에서 19세면 (설정에서 켜지 않았을 때)
  const apply19 = () => document.body && document.body.classList.toggle('nt-hide19', cloud.rating[cloud.current] === '19' && !cPref().show19);
  async function syncNow(work, { prefetch = cPref().prefetch } = {}) {
    if (cloud.busy) { cloud.again = true; return cloud.busy; }
    const st = await linked(work);
    if (!st || !st.work || !nadoAuth().token) return null;
    setStatus('up');
    cloud.busy = (async () => {
      try {
        const r = await CloudLib.syncWork(client(), st.work, cloudFolder(work), { lazy: p => !prefetch && p.startsWith('assets/') });
        if (r.conflicts && r.conflicts.some(c => c.savedAs)) { cloud.conflicts = r.conflicts.filter(c => c.savedAs).map(c => ({ ...c, work })); setStatus('warn'); }
        else setStatus('ok');
        return r;
      } catch (e) { setStatus('off'); throw e; }
      finally { cloud.busy = null; if (cloud.again) { cloud.again = false; setTimeout(() => syncNow(work).catch(() => {}), 0); } }
    })();
    return cloud.busy;
  }
  if (CloudLib) {
    hooks.opened = work => { cloud.current = work; if (editorCloud()) { apply19(); return; } linked(work).then(st => { if (st && st.work) setStatus(navigator.onLine === false ? 'off' : 'ok'); else setStatus(''); apply19(); }); };
    hooks.wrote = (work, rel) => {
      if (editorCloud() || rel === STATE || rel.startsWith(BACKUP + '/')) return;
      // 자동 동기화는 하지 않는다 (2026-12-03 대표님 결정: 작가가 [동기화]를 누를 때 한 번만, 모든 프로그램)
    };
    // 나중에 받기로 한 그림: 편집기가 열려고 할 때 받는다
    hooks.fetchLazy = async (work, rel) => {
      const st = await linked(work);
      if (!st || !st.remote || !st.remote[rel]) return false;
      try { await CloudLib.fetchFile(client(), st.work, cloudFolder(work), rel); return true; } catch { setStatus('off'); return false; }
    };
    hooks.lazyDir = async (work, rel) => {
      const st = await linked(work);
      if (!st || !st.remote || !Object.keys(st.remote).some(p => p.startsWith(rel + '/'))) return false;
      await FS.mkdir({ path: full(work, rel), directory: DIR, recursive: true }); return true;
    };
    // 나도보드에 클라우드 창(openCloudWindow)이 있으면 그 창 하나로: 고르기 창은 닫고(취소) 나도보드 창을 연다
    hooks.pickerExtra = finish => { const b = el('button', { type: 'button', 'data-tip': t('cloudTip') }, t('cloud')); b.addEventListener('click', () => { const ed = typeof global.openCloudWindow === 'function' ? global.openCloudWindow : global.nadoCloudWindow; if (typeof ed === 'function') { finish(null, new DOMException(t('cancelled'), 'AbortError')); ed(); } else cloudDialog(finish); }); return b; };
    // 나도보드 클라우드 창의 [이 기기로 받기]: 받을 폴더 = 문서/NadoBoard/<작품 이름> (없으면 만듦). 19세 표시는 여기서 기억해 그림을 가린다
    global.nadoCloudTarget = async (name, w) => { const d = await global.nadoTablet.workDir(name, { create: true }); if (w && w.rating) cloud.rating[d.name] = w.rating; return d; };
    // 나도보드가 syncWork 에 넘길 설정: 그림 원본은 컷을 열 때 받기(설정 '그림 모두 미리 받기'를 켜면 한 번에)
    global.nadoCloudSyncOpts = () => ({ lazy: !cPref().prefetch });
    global.addEventListener('online', () => { if (badge && !badge.hidden && badge.dataset.st === 'off') setStatus('ok'); });
    global.addEventListener('offline', () => { if (badge && !badge.hidden) setStatus('off'); });
  }
  function errText(e) { return e && (e.code === 'network' || /fetch|network/i.test(e.message || '')) ? t('cOffline') : t('cErr') + ((e && (e.message || e.code)) || e); }
  // 클라우드 창. finish: 작품 고르기 창에서 열었으면, 받은 작품을 바로 고르게
  async function cloudDialog(finish) {
    const dlg = el('dialog', { id: 'nt-cloud', class: 'nt-pick', 'aria-label': t('cTitle') });
    const msg = el('p', { class: 'nt-msg', role: 'status' });
    const body = el('div', {});
    const close = el('button', { type: 'button', 'data-tip': t('cCloseTip') }, t('cClose'));
    close.addEventListener('click', () => { dlg.close(); dlg.remove(); });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close.click(); });
    const btn = (label, tip, fn, cls) => { const b = el('button', { type: 'button', 'data-tip': tip, ...(cls ? { class: cls } : {}) }, label); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { msg.textContent = errText(e); errorBox(msg.textContent); } finally { b.disabled = false; } }); return b; };
    const check = (label, tip, key) => { const c = el('input', { type: 'checkbox' }); c.checked = !!cPref()[key]; c.addEventListener('change', () => { setCPref({ [key]: c.checked }); apply19(); }); return el('label', { class: 'nt-check', 'data-tip': tip }, c, ' ' + label); };
    async function render() {
      body.replaceChildren();
      if (!nadoAuth().token) { // 로그인: 구글 하나 (나도 AI와 같은 토큰)
        body.append(el('div', { class: 'nt-row' }, btn(t('gLogin'), t('gLoginTip'), async () => { await googleLogin(); out.hidden = false; await render(); }, 'primary')));
        return;
      }
      const list = el('div', { class: 'nt-list' });
      body.append(el('h4', {}, t('cWorks')), list);
      try {
        const { works: ws = [] } = await client().overview();
        const mine = await works();
        if (!ws.length) list.append(el('p', { class: 'nt-empty' }, t('cNone')));
        for (const w of ws) {
          cloud.rating[safeWork(w.name)] = w.rating;
          const label = `☁ ${w.name}${w.rating === '19' ? ' · 19' : ''} · ${Math.max(1, Math.round((w.size || 0) / 1024))}KB`;
          list.append(el('div', { class: 'nt-row' }, el('span', { class: 'nt-grow' }, label), btn(t('cGet'), t('cGetTip'), async () => {
            const name = safeWork(w.name);
            if (mine.includes(name)) { const st = await linked(name); if (!st || st.work !== w.id) { msg.textContent = t('cExists'); errorBox(msg.textContent); return; } }
            await FS.mkdir({ path: join(BASE, name), directory: DIR, recursive: true });
            await cloudFolder(name).saveState((await linked(name)) || { work: w.id, rev: 0, files: {}, remote: {} });
            const r = await syncNow(name);
            msg.textContent = t('cDone').replace('{up}', r ? r.pushed : 0).replace('{down}', r ? r.pulled : 0);
            const open = btn(t('cOpen'), t('cOpenTip'), async () => {
              dlg.close(); dlg.remove();
              if (finish) finish(name); else if (typeof global.nadoOpenDir === 'function') await global.nadoOpenDir(new DirHandle(name, '', name), '');
            }, 'primary');
            list.after(el('div', { class: 'nt-row' }, el('span', { class: 'nt-grow' }, t('cGot').replace('{name}', name)), open));
          })));
        }
      } catch (e) { msg.textContent = errText(e); errorBox(msg.textContent); }
      const cur = cloud.current;
      if (!editorCloud()) body.append(el('div', { class: 'nt-row nt-wrap' },
        btn(t('cUp'), t('cUpTip'), async () => {
          if (!cur) { msg.textContent = t('cNoWork'); errorBox(msg.textContent); return; }
          const st = await linked(cur);
          if (!st || !st.work) {
            let rating = 'all';
            try { for (const f of await disk.list(cur, '')) if (/\.ndc$/i.test(f.name)) { if (/^rating:\s*19/m.test(new TextDecoder().decode((await disk.read(cur, f.name)).data))) rating = '19'; break; } } catch { /* 모름 */ }
            const w = await client().createWork(cur, rating);
            cloud.rating[cur] = rating;
            await cloudFolder(cur).saveState({ work: w.id, rev: 0, files: {}, remote: {} });
          }
          const r = await syncNow(cur);
          msg.textContent = t('cDone').replace('{up}', r ? r.pushed : 0).replace('{down}', r ? r.pulled : 0);
          await render();
        }),
        btn(t('cSync'), t('cSyncTip'), async () => { if (!cur) { msg.textContent = t('cNoWork'); errorBox(msg.textContent); return; } const r = await syncNow(cur); msg.textContent = r ? t('cDone').replace('{up}', r.pushed).replace('{down}', r.pulled) : t('cNoWork'); renderConflicts(); })));
      body.append(check(t('cPrefetch'), t('cPrefetchTip'), 'prefetch'), check(t('cShow19'), t('cShow19Tip'), 'show19'));
      renderConflicts();
    }
    // 충돌: 서버가 둘 다 남긴 파일(savedAs) — 알리고 두 판 비교
    function renderConflicts() {
      body.querySelector('.nt-conflicts')?.remove();
      if (!cloud.conflicts.length) return;
      const box = el('div', { class: 'nt-conflicts' }, el('p', {}, '⚠ ' + t('cConflict')));
      for (const c of cloud.conflicts) box.append(el('div', { class: 'nt-row' }, el('span', { class: 'nt-grow' }, `${c.path} → ${c.savedAs}`), btn(t('cCompare'), t('cCompareTip'), async () => {
        const read = async p => { try { return new TextDecoder().decode((await disk.read(c.work, p)).data); } catch { return ''; } };
        const [a, b] = await Promise.all([read(c.path), read(c.savedAs)]);
        box.append(el('div', { class: 'nt-compare' }, el('div', {}, el('b', {}, t('cTheirs')), el('pre', {}, a)), el('div', {}, el('b', {}, t('cMine')), el('pre', {}, b))));
      })));
      body.append(box);
    }
    const out = btn(t('cLogout'), t('cLogoutTip'), async () => {
      try { await client().logout(); } catch { /* 이미 끊김 */ }
      await googleLogout();
      try { localStorage.setItem(NADO_KEY, JSON.stringify({ ...nadoAuth(), token: '' })); } catch { /* 무시 */ }
      out.hidden = true; setStatus(''); await render();
    });
    dlg.append(el('h3', {}, t('cTitle')), el('p', { class: 'nt-hint' }, t('cHint')), body, msg, el('div', { class: 'nt-row nt-end' }, out, close));
    document.body.append(dlg);
    dlg.showModal();
    await render();
    out.hidden = !nadoAuth().token;
  }
  if (CloudLib) document.addEventListener('DOMContentLoaded', () => document.head.append(el('style', { id: 'nt-cloud-style' }, `
.nt-cloud-st{position:fixed;right:14px;bottom:14px;z-index:30;min-height:44px;border-radius:999px;padding:6px 14px;box-shadow:0 4px 14px var(--shadow-strong)}
.nt-cloud-st[data-st=warn]{border-color:var(--danger);color:var(--danger)}
.nt-grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.nt-wrap{flex-wrap:wrap;margin:10px 0}.nt-check{display:flex;align-items:center;gap:6px;min-height:40px}
.nt-compare{display:grid;grid-template-columns:1fr 1fr;gap:8px}.nt-compare pre{white-space:pre-wrap;max-height:40vh;overflow:auto;font-size:12px;background:var(--sub);padding:8px;border-radius:8px}
body.nt-hide19 #rows img,body.nt-hide19 dialog img{filter:blur(22px)}`)));
  // googleLogin: 편집기의 구글 버튼이 태블릿에서는 이것을 부른다 → { token, user, deviceId } (토큰은 'nadoboard-nado-ai'에도 저장됨)
  if (global.nadoTablet) Object.assign(global.nadoTablet, { cloudDialog: CloudLib ? () => cloudDialog() : null, googleLogin, googleLogout, googleReady: () => !!(googleId() && Social) });

  /* ---------- 새 버전 알림 (2026-12-04 대표님 지시: 이용권 시험 사용자들이 버그를 알려 주는 중) ----------
     - 켤 때 한 번 나도 서버에 최신 태블릿판을 묻고(GET /v1/app/latest?app=tablet&v=<판>), 이 앱보다 새 판(code가 큼)이면 아래에 알림 카드.
     - [받기] (2026-12-05 대표님: "홈페이지 안 들어가고 바로 업데이트"): 앱 안에서 APK를 받고(진행 %) 안드로이드 설치 창을 띄운다(NadoUpdate 플러그인).
       설치 전에 저장 안 한 고침은 먼저 저장. "이 출처의 앱 설치 허용"이 꺼져 있으면 가운데 창으로 알리고 [설정 열기] → 돌아오면 이어서 설치.
       받기·설치가 안 되면 가운데 창으로 알리고, 그때만 예전처럼 [크롬으로 받기]. 설치 자체는 사용자가 설치 창에서 누른다(앱이 몰래 깔 수 없음). https 주소만.
     - [나중에]: 이번 실행 동안만 숨김. force(꼭 받아야 하는 판)면 [나중에] 없음. 인터넷이 없거나 서버가 모르면 조용히 넘어간다. */
  Object.assign(T.ko, {
    updTitle: '새 버전이 있어요', updGet: '받기', updGetTip: '받기\n새 버전을 앱 안에서 바로 받아 설치 창을 띄워요. 저장 안 한 고침은 먼저 저장하고, 작품은 그대로 남아요.',
    updGetting: '새 버전 받는 중… {p}', updCancel: '멈추기', updCancelTip: '멈추기\n새 버전 받기를 멈춰요. 나중에 다시 받을 수 있어요.',
    updSaving: '저장 안 한 고침을 저장하는 중…', updOpening: '설치 창을 여는 중… 설치 창에서 [업데이트]를 눌러 주세요.',
    updAllowH: '앱 설치 허용을 켜 주세요', updAllow: '새 버전을 설치하려면 "이 출처의 앱 설치 허용"을 한 번 켜야 해요.\n1. 아래 [설정 열기]를 눌러요.\n2. 나도보드 아래의 스위치(권한 허용)를 켜요.\n3. 뒤로 가기로 돌아오면 설치가 이어져요.',
    updAllowStill: '아직 꺼져 있어요. [설정 열기]를 눌러 나도보드 아래 스위치를 켜 주세요.',
    updSettings: '설정 열기', updSettingsTip: '설정 열기\n안드로이드의 "이 출처의 앱 설치 허용" 화면을 열어요. 나도보드 아래 스위치를 켜고 돌아오세요.',
    updClose: '닫기', updCloseTip: '닫기\n이 창을 닫아요. 새 버전 알림의 [받기]로 언제든 다시 할 수 있어요.',
    updFailH: '새 버전을 받지 못했어요', updFail: '{why}\n잠시 뒤 다시 해 보거나, [크롬으로 받기]로 받아 설치해 주세요.',
    updChrome: '크롬으로 받기', updChromeTip: '크롬으로 받기\n새 버전 앱 파일을 크롬으로 내려받아요. 받은 파일을 열어 설치하면 작품은 그대로 남아요.',
    updSaveH: '저장하지 못했어요', updSave: '저장 안 한 고침을 저장하지 못해서 설치를 멈췄어요. 직접 저장한 뒤 다시 [받기]를 눌러 주세요.',
    updAiH: 'AI가 일하는 중이에요', updAi: '설치하면 앱이 다시 켜져서 AI 작업이 멈춰요. AI 작업이 끝난 뒤 다시 [받기]를 눌러 주세요.',
    updOld: '받은 파일이 지금 앱보다 새 버전이 아니에요.',
    updLater: '나중에', updLaterTip: '나중에\n이번에는 알림을 닫아요. 앱을 다시 켜면 또 알려 줘요.', updForce: '이 버전은 꼭 받아야 해요. 받지 않으면 일부 기능이 안 될 수 있어요.',
  });
  Object.assign(T.en, {
    updTitle: 'A new version is available', updGet: 'Get', updGetTip: 'Get\nDownload the new version right in the app and open the installer. Unsaved changes are saved first; your works stay as they are.',
    updGetting: 'Downloading the new version… {p}', updCancel: 'Stop', updCancelTip: 'Stop\nStop downloading the new version. You can download it again later.',
    updSaving: 'Saving unsaved changes…', updOpening: 'Opening the installer… Tap [Update] in the installer.',
    updAllowH: 'Please allow app installs', updAllow: 'To install the new version, turn on "Allow from this source" once.\n1. Tap [Open settings] below.\n2. Turn on the switch (Allow permission) under NadoBoard.\n3. Go back, and the install continues.',
    updAllowStill: 'It is still off. Tap [Open settings] and turn on the switch under NadoBoard.',
    updSettings: 'Open settings', updSettingsTip: 'Open settings\nOpen the Android "Allow from this source" screen. Turn on the switch under NadoBoard and come back.',
    updClose: 'Close', updCloseTip: 'Close\nClose this window. You can try again anytime with [Get] on the update notice.',
    updFailH: 'Could not download the new version', updFail: '{why}\nTry again in a moment, or download it with [Download with Chrome] and install it.',
    updChrome: 'Download with Chrome', updChromeTip: 'Download with Chrome\nDownload the new app file with Chrome. Open it to install; your works stay as they are.',
    updSaveH: 'Could not save', updSave: 'Unsaved changes could not be saved, so the install was stopped. Save them yourself, then tap [Get] again.',
    updAiH: 'AI is working', updAi: 'Installing restarts the app and stops the AI job. Tap [Get] again after the AI job finishes.',
    updOld: 'The downloaded file is not newer than this app.',
    updLater: 'Later', updLaterTip: 'Later\nClose this notice for now. It shows again the next time you open the app.', updForce: 'This version is required. Some features may not work until you install it.',
  });
  const UPDATE_URL_OK = /^https:\/\/([a-z0-9-]+\.)*(nadotool\.com|nadocut\.com|github\.com|githubusercontent\.com|workers\.dev)(\/|$)/i;
  async function checkUpdate() {
    const i = await appInfo, code = +(i && i.build) || 0, ver = (i && i.version) || '';
    if (!code) return null;
    let r;
    try { r = await fetch(googleApi() + '/v1/app/latest?app=tablet&v=' + encodeURIComponent(ver), { cache: 'no-store' }); } catch { return null; }
    if (!r || !r.ok) return null;
    let j; try { j = await r.json(); } catch { return null; }
    const latest = j && (j.tablet || j); // { version, code, url, notes, notesEn, force }
    if (!latest || !(+latest.code > code) || !UPDATE_URL_OK.test(String(latest.url || ''))) return null;
    return { version: String(latest.version || '').slice(0, 20), code: +latest.code, url: String(latest.url), notes: String((lang() === 'en' && latest.notesEn) || latest.notes || '').slice(0, 500), force: !!latest.force, current: ver };
  }
  // 가운데 창 (오류·안내): 버튼 = [{ label, tip, primary, value }] → 누른 버튼의 value (뒤로 가기는 null)
  function centerAsk(title, text, buttons) {
    return new Promise(res => {
      const dlg = el('dialog', { class: 'nt-pick nt-center', 'aria-label': title });
      const done = v => { dlg.close(); dlg.remove(); res(v); };
      const row = el('div', { class: 'nt-row nt-end' }, ...buttons.map(b => { const x = el('button', { type: 'button', 'data-tip': b.tip, ...(b.primary ? { class: 'primary' } : {}) }, b.label); x.addEventListener('click', () => done(b.value)); return x; }));
      dlg.addEventListener('cancel', e => { e.preventDefault(); done(null); });
      dlg.append(el('h3', {}, title), el('p', { class: 'nt-hint nt-pre' }, text), row);
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  const Upd = (() => { try { return plugin('NadoUpdate'); } catch { return null; } })();
  // 실기기 시험용: adb reverse 로 PC의 시험 APK(http://127.0.0.1:포트/). 플러그인도 디버그 앱에서만 http 를 받아 준다
  const testUrl = u => global.__nadoUpdateTest === true && /^http:\/\/127\.0\.0\.1:\d+\//.test(u);
  let installing = null;
  // [받기]: 앱 안에서 받기 → (AI·저장 확인) → 설치 허용 확인 → 설치 창. 돌려주는 값: 'installer' | 'chrome' | 'cancelled' | 'failed' | 'saveFailed' | 'aiBusy'
  function installUpdate(u, card) { return installing || (installing = runInstall(u, card).finally(() => { installing = null; })); }
  async function runInstall(u, card) {
    const status = card ? card.querySelector('.nt-upd-st') : null, bar = card ? card.querySelector('.nt-upd-bar') : null;
    const buttons = card ? [...card.querySelectorAll('.nt-row button')] : [];
    const stop = card ? card.querySelector('.nt-upd-stop') : null;
    const say = (s, p) => { if (status) { status.hidden = !s; status.textContent = s || ''; } if (bar) { bar.hidden = p == null; if (p != null) bar.value = p; } };
    const busy = on => buttons.forEach(b => { if (b !== stop) b.disabled = on; });
    const fail = async why => {
      say('');
      const v = await centerAsk(t('updFailH'), t('updFail').replace('{why}', why || ''), [
        { label: t('updClose'), tip: t('updCloseTip'), value: 'close' },
        { label: t('updChrome'), tip: t('updChromeTip'), value: 'chrome', primary: true }]);
      if (v === 'chrome') { try { await global.nadoTablet.openChrome(u.url); return 'chrome'; } catch { /* 열 수 없음 */ } }
      return 'failed';
    };
    if (!Upd || !(UPDATE_URL_OK.test(u.url) || testUrl(u.url))) return fail('');
    busy(true);
    try {
      // 1. 받기 (진행 %)
      let lis = null;
      try { lis = await Upd.addListener('progress', e => { const p = e && e.total > 0 ? Math.min(100, Math.round(e.loaded / e.total * 100)) : null; say(t('updGetting').replace('{p}', p == null ? Math.round(((e && e.loaded) || 0) / 1048576) + 'MB' : p + '%'), p); }); } catch { /* 진행 없이 */ }
      if (stop) { stop.hidden = false; stop.onclick = () => { try { Upd.cancel(); } catch { /* 무시 */ } }; }
      say(t('updGetting').replace('{p}', '0%'), 0);
      let got;
      try { got = await Upd.download({ url: u.url }); }
      catch (e) { if (e && e.code === 'cancelled') { say(''); return 'cancelled'; } return fail(e && e.message); }
      finally { if (stop) stop.hidden = true; try { if (lis) lis.remove(); } catch { /* 무시 */ } }
      if (!got || !got.newer) return fail(t('updOld'));
      // 2. AI 작업·저장 안 한 고침 (설치하면 앱이 다시 켜진다)
      let ai = false; try { ai = !!(global.nadoAiBusy && global.nadoAiBusy()); } catch { /* 모름 */ }
      if (ai) { say(''); await centerAsk(t('updAiH'), t('updAi'), [{ label: t('updClose'), tip: t('updCloseTip'), value: 'close', primary: true }]); return 'aiBusy'; }
      let dirtyNow = false; try { dirtyNow = !!(global.nadoIsDirty && global.nadoIsDirty()); } catch { /* 모름 */ }
      if (dirtyNow) {
        say(t('updSaving'));
        let ok = false; try { ok = (await global.nadoSaveNow()) !== false && !global.nadoIsDirty(); } catch { ok = false; }
        if (!ok) { say(''); await centerAsk(t('updSaveH'), t('updSave'), [{ label: t('updClose'), tip: t('updCloseTip'), value: 'close', primary: true }]); return 'saveFailed'; }
      }
      // 3. 이 출처의 앱 설치 허용 (꺼져 있으면 설정 화면 → 돌아오면 다시 확인)
      let allowed = false; try { allowed = !!(await Upd.canInstall()).allowed; } catch { allowed = false; }
      let first = true;
      while (!allowed) {
        say('');
        const v = await centerAsk(t('updAllowH'), first ? t('updAllow') : t('updAllowStill'), [
          { label: t('updClose'), tip: t('updCloseTip'), value: 'close' },
          { label: t('updSettings'), tip: t('updSettingsTip'), value: 'open', primary: true }]);
        if (v !== 'open') return 'cancelled';
        first = false;
        try { allowed = !!(await Upd.openInstallSettings()).allowed; } catch (e) { return fail(e && e.message); }
      }
      // 4. 안드로이드 설치 창
      say(t('updOpening'));
      try { await Upd.install(); } catch (e) { return fail(e && e.message); }
      return 'installer';
    } finally { busy(false); }
  }
  function updateCard(u) {
    document.querySelector('#nt-update')?.remove();
    const get = el('button', { type: 'button', class: 'primary', 'data-tip': t('updGetTip') }, t('updGet'));
    get.addEventListener('click', () => installUpdate(u, card));
    const stop = el('button', { type: 'button', class: 'nt-upd-stop', 'data-tip': t('updCancelTip') }, t('updCancel'));
    stop.hidden = true;
    const row = el('div', { class: 'nt-row nt-end' }, stop, get);
    if (!u.force) { const later = el('button', { type: 'button', 'data-tip': t('updLaterTip') }, t('updLater')); later.addEventListener('click', () => card.remove()); row.prepend(later); }
    const card = el('div', { id: 'nt-update', role: 'status', class: 'nt-update' }, el('b', {}, `${t('updTitle')} (${u.current} → ${u.version})`), ...(u.notes ? [el('p', { class: 'nt-hint' }, u.notes)] : []), ...(u.force ? [el('p', { class: 'nt-hint nt-force' }, t('updForce'))] : []), el('progress', { class: 'nt-upd-bar', max: '100', value: '0', hidden: '' }), el('p', { class: 'nt-hint nt-upd-st', role: 'status', hidden: '' }), row);
    document.body.append(card);
    return card;
  }
  async function updateOnStart() {
    if (!document.querySelector('#nt-update-style')) document.head.append(el('style', { id: 'nt-update-style' }, `
.nt-update{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483600;width:min(520px,calc(100vw - 32px));background:var(--panel,#1c1a17);border:1px solid var(--accent,#e8a259);border-radius:14px;padding:14px 16px;box-shadow:0 8px 28px var(--shadow-strong,rgba(0,0,0,.45))}
.nt-update .nt-hint{margin:6px 0 4px;white-space:pre-line}.nt-update .nt-force{color:var(--danger,#e66)}.nt-update button{min-height:44px;min-width:88px}
.nt-update .nt-upd-bar{display:block;width:100%;height:10px;margin:8px 0 2px;accent-color:var(--accent,#e8a259)}.nt-update [hidden]{display:none}
dialog.nt-center{max-width:min(520px,calc(100vw - 32px))}.nt-pre{white-space:pre-line}.nt-center button{min-height:44px;min-width:88px}`));
    const u = await checkUpdate().catch(() => null);
    if (u) updateCard(u);
    return u;
  }
  global.nadoTablet.checkUpdate = checkUpdate; // 설정의 [업데이트 확인] 같은 데서 쓸 수 있게: 새 판이 없으면 null
  global.nadoTablet.showUpdate = async () => { const u = await checkUpdate().catch(() => null); if (u) updateCard(u); return u; };
  if (!sub) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(updateOnStart, 3000)); else setTimeout(updateOnStart, 3000); } // 새 버전 알림은 맨 위 창만 (탭마다 뜨지 않게)

  global.__nadoTabletShim = { FileHandle, DirHandle, disk, safeWork, cloudFolder: CloudLib ? cloudFolder : null, syncNow, hooks, googleLogin, apiOf, checkUpdate, updateOnStart, updateCard, installUpdate }; // 시험용
})(typeof window !== 'undefined' ? window : globalThis);
