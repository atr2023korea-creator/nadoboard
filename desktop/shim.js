// 데스크톱판 연결 코드: 편집기(nadoboard.html)를 한 글자도 고치지 않고 데스크톱에서 돌게 한다.
// 편집기는 크롬·엣지의 "폴더에 직접 저장"(showDirectoryPicker와 폴더·파일 핸들)을 쓴다.
// 여기서는 그 함수를 같은 모양으로 다시 만들어, 실제 읽기·쓰기는 preload가 좁혀 연 창구(window.nadoDesktop)로만 보낸다.
// → 작품 폴더 밖 금지, 덮어쓰기 전 .nado-backup/ 백업은 메인 프로세스(lib/fsguard.js)가 지킨다.
// 이 파일은 편집기보다 먼저 페이지에 들어간다 (main.js가 nadoboard.html을 내보낼 때 <head> 바로 뒤에 넣는다).
(function (global) {
  'use strict';
  const D = global.nadoDesktop;
  if (!D) return;
  const ERR = { NotFound: 'NotFoundError', NotAllowed: 'NotAllowedError', TypeMismatch: 'TypeMismatchError', Abort: 'AbortError' };
  const fail = r => new DOMException(r.error.message, ERR[r.error.code] || 'InvalidStateError');
  const call = async p => { const r = await p; if (r && r.error) throw fail(r); return r ? r.value : undefined; };
  const join = (a, b) => (a ? a + '/' + b : b);
  const plainName = n => { if (typeof n !== 'string' || !n || /[\\/]|^\.\.?$/.test(n)) throw new TypeError('이름이 올바르지 않아요: ' + n); return n; };

  class FileHandle {
    constructor(root, rel, name) { this.kind = 'file'; this.name = name; this._root = root; this._rel = rel; }
    async getFile() {
      const v = await call(D.read(this._root, this._rel));
      return new File([v.data], this.name, { type: v.type, lastModified: Math.round(v.mtime) });
    }
    async createWritable() {
      const chunks = [], root = this._root, rel = this._rel;
      let done = false;
      const toBytes = async d => {
        if (d && typeof d === 'object' && d.type === 'write') d = d.data;
        if (typeof d === 'string') return new TextEncoder().encode(d);
        // 웹툰뷰어(다른 창 iframe)의 Blob·ArrayBuffer 는 instanceof 가 안 맞으므로 모양으로 본다
        if (d && typeof d.arrayBuffer === 'function') return new Uint8Array(await d.arrayBuffer());
        if (d instanceof ArrayBuffer || Object.prototype.toString.call(d) === '[object ArrayBuffer]') return new Uint8Array(d);
        if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
        throw new TypeError('쓸 수 없는 내용이에요.');
      };
      return {
        async write(d) { if (done) throw new DOMException('이미 닫혔어요.', 'InvalidStateError'); chunks.push(await toBytes(d)); },
        async close() {
          if (done) return; done = true;
          const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
          let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
          await call(D.write(root, rel, all));
        },
        async abort() { done = true; chunks.length = 0; },
      };
    }
    async isSameEntry(h) { return !!h && h.kind === this.kind && h._root === this._root && h._rel === this._rel; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }

  class DirHandle {
    // only: 파일 연결로 .ndc 하나를 열 때, 처음 한 번은 그 화만 보이게 해서 편집기가 바로 연다
    constructor(root, rel, name, only) { this.kind = 'directory'; this.name = name; this._root = root; this._rel = rel; this._only = only || ''; }
    async getFileHandle(name, opt = {}) {
      const rel = join(this._rel, plainName(name));
      const s = await call(D.stat(this._root, rel));
      if (s && s.kind !== 'file') throw new DOMException(name + ' 은(는) 폴더예요.', 'TypeMismatchError');
      if (!s && !opt.create) throw new DOMException(name + ' 이(가) 없어요.', 'NotFoundError');
      return new FileHandle(this._root, rel, name);
    }
    async getDirectoryHandle(name, opt = {}) {
      const rel = join(this._rel, plainName(name));
      const s = await call(D.stat(this._root, rel));
      if (s && s.kind !== 'directory') throw new DOMException(name + ' 은(는) 파일이에요.', 'TypeMismatchError');
      if (!s) { if (!opt.create) throw new DOMException(name + ' 이(가) 없어요.', 'NotFoundError'); await call(D.mkdir(this._root, rel)); }
      return new DirHandle(this._root, rel, name);
    }
    // 지우기: 데스크톱판이 먼저 .nado-backup/ 에 남기고 지운다 (클라우드에서 다른 기기가 지운 파일)
    async removeEntry(name) { if (!D.remove) throw new DOMException('지울 수 없어요.', 'NotAllowedError'); await call(D.remove(this._root, join(this._rel, plainName(name)))); }
    async *entries() {
      const only = this._only; this._only = '';
      for (const e of await call(D.list(this._root, this._rel))) {
        if (only && e.kind === 'file' && /\.ndc$/i.test(e.name) && e.name !== only) continue;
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

  // 메뉴의 "최근 작품"·파일 두 번 누르기로 열 때: 다음 폴더 고르기 한 번은 대화상자 없이 이 폴더를 준다 (30초 안에만)
  let pending = null;
  global.showDirectoryPicker = async function () {
    if (pending && Date.now() - pending.at < 30000) { const h = pending.handle; pending = null; return h; }
    pending = null;
    const r = await call(D.pickFolder());
    if (!r) throw new DOMException('고르기를 취소했어요.', 'AbortError');
    return new DirHandle(r.id, '', r.name);
  };
  D.onOpen(({ id, name, file }) => {
    // 새 편집기: 그 화를 바로 여는 함수(저장 안 한 내용은 편집기가 묻는다)
    if (typeof global.nadoOpenDir === 'function') { global.nadoOpenDir(new DirHandle(id, '', name), file || ''); return; }
    // 예전 편집기: 열기 버튼을 대신 누르고, 다음 폴더 고르기 한 번을 이 폴더로 바꾼다
    pending = { at: Date.now(), handle: new DirHandle(id, '', name, file) };
    const b = document.getElementById('b-open');
    if (b) b.click();
  });
  // 바깥(커넥터·다른 프로그램)에서 작품 폴더의 파일이 바뀌면 편집기에 알린다 (편집기가 지금 연 파일인지 보고 묻는다)
  if (D.onExternal) D.onExternal(names => { if (typeof global.nadoExternalChange === 'function') global.nadoExternalChange(names); });

  // 화면 언어가 바뀌면 메뉴·대화상자 언어도 바꾼다 (편집기는 설정을 localStorage 'nadoboard-prefs'에 둔다)
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    setItem.call(this, k, v);
    if (k === 'nadoboard-prefs') { try { D.setLang(JSON.parse(v).lang || 'ko'); } catch { /* 무시 */ } }
  };

  global.__nadoShim = { FileHandle, DirHandle }; // 시험용
})(typeof window !== 'undefined' ? window : globalThis);
