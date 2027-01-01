// 나도보드 라이트: 작품을 나도콘티 파일(.ndc, NDC-SPEC)로 쓰기 + 작은 zip 묶기(압축 없음)
// PC 나도보드에서 그대로 열리게 작품설정.md · _마스터.ndc · 화 파일 · assets/ 그림을 만든다.
// 12-25 라이트는 화 대신 씬으로 나눈다(대표님 "화 말고 씬으로"): PC 형식(화 > 씬 > 컷)으로는 작품 전체를 '1화' 한 파일로, 라이트 씬 하나를 ## 씬 하나로 쓴다
'use strict';
(function (root) {
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').replace(/\s+/g, ' ').slice(0, 60) || '새 작품';
  const one = s => String(s || '').replace(/\s*\n+\s*/g, ' ').trim();
  const lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  const MEDIUM = { 0: 'webtoon', 1: 'novel', 2: 'short' };
  const hasRef = r => !!r && !!(r.assetId || r.ch); // ch: 클라우드에서 받아 이어 쓰는 작품의 그림(서버 자산 번호 없이 클라우드 지문만)
  const extOf = type => /png/.test(type) ? 'png' : /jpe?g/.test(type) ? 'jpg' : /mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : 'webp';

  // 그림 파일 이름 (작품 안에서 하나)
  function assetNames(work, skip) {
    const out = [];
    for (const xs of sheetRows(work, skip).values()) xs.forEach(x => out.push({ id: x.ref.assetId, name: x.name, ref: x.ref }));
    // 12-26 교차 검수 11(대표님 "씬마다 다 남겨"): 영상도 만든 컷마다 '1화_씬-컷_결과.mp4'로 (NDC-SPEC 결과 칸 '- 영상:' 줄, PC가 그 컷 영상으로 읽음)
    work.scenes.forEach((s, si) => s.cuts.forEach((c, ci) => { if (c.img) out.push({ id: c.img.assetId, name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }); if (hasRef(c.film)) out.push({ id: c.film.assetId, name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.film }); }));
    if (work.film && work.film.assetId) out.push({ id: work.film.assetId, name: '1화_영상', ref: work.film }); // 예전 판(옮기기 전) 그대로
    return out;
  }
  /* 12-31 이음 검수 "저장했다가 다시 열면 예전 시트로 돌아가거나 비어 버림": 인물의 시트 줄 — 클라우드에서 고른 시트를 '- 시트:'로 먼저, 만들어 둔 시트('- 정면:')는 예전 그대로 뒤에(NDC-SPEC ## 캐릭터 예와 같은 차례).
     나도보드는 '시트' 줄만 시트로 읽고 '정면' 줄은 참고 그림으로 읽음. 고른 시트는 바이트 없이 지문만 실음(같은 계정 덩어리), 서버에 덩어리가 없으면(skip) 그 줄만 뺌. 파일 이름은 PC formSheetName과 같은 꼴 */
  const dash = s => safe(s).replace(/[\s_()<>[\]%#]+/g, '-');
  function sheetRows(work, skip) {
    // 지난 시트(p.past: 새로 만들거나 바꾸거나 뺀 것)는 '- 정면: ![이름 · nado-ref=none](…_지난N…)'으로 맨 뒤에: 저장이 만든 그림을 덮거나 휴지통으로 보내지 않게. nado-ref=none = 나도보드의 '참고 안 함' 표시 (12-31 총괄31)
    const rows = new Map(), used = new Set(), uniq = b => { let n = b, k = 2; while (used.has(n)) n = b + '_' + k++; used.add(n); return n; };
    const main = new Map(work.people.filter(p => p.sheet).map(p => [p, uniq('캐릭터_' + safe(p.name))]));
    for (const p of work.people) {
      const xs = [], c = p.cloud, now = c && c.work && okRef(c, skip) && !(p.sheet && p.sheet.ch === c.h) ? c : null, b = '캐릭터_' + dash(p.name); rows.set(p, xs);
      if (now) xs.push({ key: '시트', name: uniq(b + '_시트'), ref: { ch: now.h, cw: now.work, type: typeOf(now.path) } });
      if (p.sheet) xs.push({ key: '정면', name: main.get(p), ref: p.sheet });
      for (const r of p.past || []) if (!(skip && (skip.has(r) || skip.has(r.ch))) && !(r.ch && (now && now.h === r.ch || p.sheet && p.sheet.ch === r.ch))) xs.push({ key: '정면', old: true, name: uniq(b + '_지난' + r.n), ref: r });
    }
    return rows;
  }
  const pathOf = a => 'assets/' + a.name + '.' + extOf(a.ref.type || '');
  /* 12-30 총괄29 (다): 탐색기로 놓은 클라우드 그림(컷 c.cref·씬 배경 s.cplace)을 이 작품의 assets/ 경로로 — 바이트 없이 지문만 실어 올리고(같은 계정 덩어리),
     .ndc에는 규격 그대로 작품 안 경로로 적는다(PC가 그대로 읽음). 컷: 대본 '#### 레퍼런스' 칸 '- 소품: ![이름](assets/1화_씬-컷_소품[N].확장자)',
     씬 배경: 작품설정 '## 참고 자료'의 '- 공간 <장소>: ![이름](assets/공간_<장소>.확장자)'(PC 공간 카드 꼴, 장소 = 씬 머리의 첫 조각).
     같은 장소의 씬이 모두 같은 그림일 때만 한 줄, 아니면 '<장소> (씬 N)'으로 씬마다. skip: 서버에 덩어리가 없어 싣지 못하는 지문(이 기기 자리만 남음) */
  const imgExt = p => { const m = /\.(png|jpe?g|webp)$/i.exec(p || ''); return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : ''; };
  const HEX = /^[0-9a-f]{64}$/, typeOf = p => TYPE[imgExt(p)];
  const alt = s => one(s).replace(/[[\]()\\]/g, ' ').replace(/\s+/g, ' ').trim();
  const lab = s => one(s).replace(/[:[\]()\\]/g, ' ').replace(/\s+/g, ' ').trim();
  const placeOf = (sc, si) => lab(one(sc.heading || sc.title).split(' · ')[0]) || '씬 ' + (si + 1);
  const okRef = (r, skip) => !!r && HEX.test(r.h || '') && !!imgExt(r.path) && !(skip && (skip.has(r.h) || skip.has(r))); // skip: 지문이면 그 그림 모두, 줄이면 그 줄만
  function placed(work, skip) {
    const cut = new Map(), space = [], list = [], used = new Set();
    const uniq = p => { if (!used.has(p)) { used.add(p); return p; } const i = p.lastIndexOf('.'); let k = 2; while (used.has(p.slice(0, i) + '_' + k + p.slice(i))) k++; const q = p.slice(0, i) + '_' + k + p.slice(i); used.add(q); return q; };
    if (work.mode === 1) return { cut, space, list };
    const sc = work.scenes.map((s, si) => ({ s, si })).filter(x => x.s.cuts.length);
    sc.forEach(({ s, si }) => s.cuts.forEach((c, ci) => { let k = 0; const xs = [];
      for (const r of c.cref || []) { if (!okRef(r, skip)) continue; k++; const path = uniq('assets/1화_' + (si + 1) + '-' + (ci + 1) + '_소품' + (k > 1 ? k : '') + '.' + imgExt(r.path)); xs.push({ path, r }); list.push({ path, h: r.h, r }); }
      if (xs.length) cut.set(c, xs); }));
    const groups = new Map(); for (const x of sc) { const L = placeOf(x.s, x.si); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(x); }
    for (const [L, xs] of groups) {
      const a = xs[0].s.cplace, one1 = xs.every(x => okRef(x.s.cplace, skip) && x.s.cplace.h === a.h && alt(x.s.cplace.name) === alt(a.name) && imgExt(x.s.cplace.path) === imgExt(a.path));
      if (one1) { const path = uniq('assets/공간_' + safe(L) + '.' + imgExt(a.path)); space.push({ label: L, name: alt(a.name), path }); xs.forEach(x => list.push({ path, h: a.h, r: x.s.cplace })); continue; }
      for (const x of xs) { const r = x.s.cplace; if (!okRef(r, skip)) continue; const path = uniq('assets/공간_' + safe(L) + '_씬' + (x.si + 1) + '.' + imgExt(r.path)); space.push({ label: L + ' (씬 ' + (x.si + 1) + ')', name: alt(r.name), path }); list.push({ path, h: r.h, r }); }
    }
    return { cut, space, list };
  }

  function setting(work, skip) {
    const t = one(work.title);
    let s = '---\nformat: ndc-setting\nversion: 0.2\ntitle: ' + t + '\nlang: ko\nmedium: ' + MEDIUM[work.mode] + '\n---\n\n<!-- 나도콘티 작품 설정: 모든 화가 따름. 그림체·캐릭터 외모를 지킬 것 -->\n\n## 시놉시스\n' + lines(work.synopsis).join('\n') + '\n';
    if (work.people.length) {
      const rows = sheetRows(work, skip); s += '\n## 캐릭터\n';
      for (const p of work.people) {
        s += '\n### ' + one(p.name) + '\n';
        if (p.look) s += '- 외모: ' + one(p.look) + '\n';
        for (const x of rows.get(p)) s += '- ' + x.key + ': ![' + (x.old ? [one(p.name), 'nado-ref=none'].filter(Boolean).join(' · ') : one(p.name)) + '](' + pathOf(x) + ')\n';
        if (p.bio) s += lines(p.bio).join('\n') + '\n';
      }
    }
    const sp = placed(work, skip).space; if (sp.length) s += '\n## 참고 자료\n' + sp.map(x => '- 공간 ' + x.label + ': ![' + x.name + '](' + x.path + ')').join('\n') + '\n'; // 12-30 (다) 씬 배경
    return s;
  }
  const epFile = work => safe(work.title) + '_1화.ndc';
  function master(work) {
    let s = '---\nformat: ndc-master\nversion: 0.3\ntitle: ' + one(work.title) + '\nlang: ko\n---\n\n<!-- 나도콘티 마스터: 먼저 읽기. 화 순서 = 이 차례. ### 화(요약, 파일) -->\n';
    s += '\n### 1화 · ' + one(work.title) + '\n- 요약: ' + one(work.scenes.map(e => e.summary).filter(Boolean).join(' ')) + '\n- 파일: ' + epFile(work) + '\n';
    return s;
  }
  function episode(work, skip) {
    const pl = placed(work, skip).cut;
    const head = '---\nformat: ndc\nversion: 0.2\ntitle: ' + one(work.title) + '\nepisode: 1\nsetting: 작품설정.md\nlang: ko\n' + (work.mode === 1 ? 'medium: novel\n' : work.mode === 2 ? 'medium: short\n' : '') + '---\n\n';
    if (work.mode === 1) return head + '<!-- 나도콘티 소설: 한 줄 = 한 문단. 구조는 _마스터.ndc -->\n\n' + work.scenes.flatMap(e => lines(e.novel)).join('\n') + '\n';
    let s = head + '<!-- 나도콘티 ' + (work.mode === 2 ? '영상' : '웹툰') + ' 대본: ## 씬 > ### #씬-컷 > #### 칸. 그림체·캐릭터는 작품설정.md. 대사는 그림에 글자로 그리지 않음 -->\n';
    work.scenes.forEach((sc, si) => {
      if (!sc.cuts.length) return;
      s += '\n## 씬 ' + (si + 1) + ' · ' + one(sc.heading || sc.title) + '\n';
      sc.cuts.forEach((c, ci) => {
        s += '\n### #' + (si + 1) + '-' + (ci + 1) + '\n';
        if (c.text) s += '#### 장면\n' + lines(c.text).join('\n') + '\n';
        // 12-26 L1 대본 표 → PC 나도보드와 같은 꼴(총괄25 대조): 영상은 '길이: N초', 카메라는 한 줄 '카메라: {샷 크기}, 배경 초점[키] → {무빙}'(웹툰은 무빙 없이). 라이트는 한국어 판만 쓴다
        const ko = window.I18N && window.I18N.ko || {}, camL = window.LiteScript ? window.LiteScript.camLine(c, work.mode === 2, ko) : '';
        const cam = [...(work.mode === 2 && +c.sec > 0 ? ['길이: ' + (+c.sec) + '초'] : []), ...(camL ? [camL] : [])];
        if (c.dir || cam.length) s += '#### 연출 의도\n' + [...lines(c.dir), ...cam].join('\n') + '\n';
        if (c.line) s += '#### 대사\n' + lines(c.line).join('\n') + '\n';
        if (pl.has(c)) s += '#### 레퍼런스\n' + pl.get(c).map(x => '- 소품: ![' + alt(x.r.name) + '](' + x.path + ')').join('\n') + '\n'; // 12-30 (다) 탐색기로 놓은 클라우드 그림
        if (c.img || hasRef(c.film)) s += '#### 결과\n' + (c.img ? '- 채택: ![](' + pathOf({ name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }) + ')\n' : '') + (hasRef(c.film) ? '- 영상: ![](' + pathOf({ name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: { type: c.film.type || 'video/mp4' } }) + ')\n' : '');
      });
    });
    return s;
  }
  // 글 파일 목록 (그림 바이트는 부른 쪽이 붙임)
  function textFiles(work, skip) {
    const enc = new TextEncoder(), out = [{ path: '작품설정.md', bytes: enc.encode(setting(work, skip)) }, { path: '_마스터.ndc', bytes: enc.encode(master(work)) }];
    if (work.scenes.some(e => (work.mode === 1 && e.novel) || e.cuts.length)) out.push({ path: epFile(work), bytes: enc.encode(episode(work, skip)) });
    const pr = proc(work); if (pr) out.push({ path: '.nado-process/' + epFile(work).replace(/\.ndc$/i, '') + '.md', bytes: enc.encode(pr) });
    return out;
  }
  // 제작 기록 (12-25 총괄24, PC 70fe06a6과 같은 꼴): PC가 읽는 '- #' 줄 + 바로 밑에 그림 AI에 실제로 보낸 글(첨부 안내 포함)
  function proc(work) {
    const out = [], time = at => { const d = new Date(at || Date.now()), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); };
    work.scenes.forEach((s, si) => s.cuts.forEach((c, ci) => { if (!c.img || !c.img.sent) return; const id = (si + 1) + '-' + (ci + 1), snt = one(c.img.sent);
      out.push('- #' + id + ' · ' + time(c.img.at) + ' · 새로 그림' + (c.img.refs ? ' · 첨부 ' + c.img.refs + '장' : '') + ' · 그림: ' + pathOf({ name: '1화_' + id + '_결과', ref: c.img }) + ' · 프롬프트: ' + snt, '  - 그림 AI에 보낸 글(첨부 안내 포함): ' + snt); }));
    return out.length ? out.join('\n') + '\n' : '';
  }

  // zip (압축 없음, 이름은 UTF-8 표시)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    for (const f of files) {
      const name = enc.encode(f.path), data = f.bytes, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }

  // 12-30 총괄29 [2] 클라우드 작품 이어 받기: 위 글쓰기를 거꾸로 읽는다. 모르는 꼴이면 null.
  //   이것만 믿지 않는다 — 부른 쪽(lite.js clRead)이 다시 써 보아 모든 글 파일이 글자 하나까지 같고 그림 경로·지문이 모두 맞을 때만 연다
  const TYPE = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm' };
  function parse(tx, assets, cw, ko) {
    const head = s => { const m = /^---\n([\s\S]*?)\n---\n/.exec(String(s || '')); if (!m) return null; const o = {}; m[1].split('\n').forEach(l => { const i = l.indexOf(': '); if (i > 0) o[l.slice(0, i)] = l.slice(i + 2); }); return { o, rest: s.slice(m[0].length) }; };
    const ref = (path, kind) => { const h = assets[path], m = /\.(\w+)$/.exec(path); if (!h || !m || !TYPE[m[1]]) return null; return { ch: h, cw, type: TYPE[m[1]], ...(kind === 'film' ? { at: 0 } : {}) }; };
    const st = head(tx['작품설정.md']); if (!st || st.o.format !== 'ndc-setting') return null;
    const mode = { webtoon: 0, novel: 1, short: 2 }[st.o.medium]; if (mode === undefined) return null;
    const work = { mode, title: st.o.title || '', style: '', synopsis: '', multi: false, scenes: [], people: [], film: null };
    const RI = '\n## 참고 자료\n', ri = st.rest.indexOf(RI), body0 = ri >= 0 ? st.rest.slice(0, ri) : st.rest, spaces = new Map(); // 12-30 (다) 씬 배경 줄
    if (ri >= 0) for (const l of st.rest.slice(ri + RI.length).replace(/\n$/, '').split('\n')) {
      const m = /^- 공간 ([^:]+): !\[([^\]]*)\]\((assets\/[^)]+)\)$/.exec(l); if (!m || spaces.has(m[1]) || !assets[m[3]] || !imgExt(m[3])) return null;
      spaces.set(m[1], { work: cw, path: m[3], h: assets[m[3]], n: 0, name: m[2] });
    }
    const si = body0.indexOf('## 시놉시스\n'); if (si < 0) return null;
    const after = body0.slice(si + '## 시놉시스\n'.length), ci = after.indexOf('\n## 캐릭터\n');
    work.synopsis = (ci >= 0 ? after.slice(0, ci) : after).replace(/\n$/, '');
    if (ci >= 0) {
      const parts = after.slice(ci + '\n## 캐릭터\n'.length).split('\n### '); if (parts[0] !== '') return null;
      for (const chunk of parts.slice(1)) {
        const ls = chunk.replace(/\n$/, '').split('\n'), p = { name: ls[0], bio: '', look: '', sheet: null }; let i = 1;
        if (ls[i] && ls[i].startsWith('- 외모: ')) p.look = ls[i++].slice('- 외모: '.length);
        const c = /^- 시트: !\[.*\]\((assets\/[^)]+)\)$/.exec(ls[i] || ''), now = c && assets[c[1]] && imgExt(c[1]) ? { path: c[1], h: assets[c[1]] } : null; if (now) i++; // 12-31 고른 시트
        const NO = /^- 정면: !\[.*nado-ref=none\]\((assets\/[^)]+)\)$/, m = ls[i] && !NO.test(ls[i]) && /^- 정면: !\[.*\]\((assets\/[^)]+)\)$/.exec(ls[i]); if (m) { p.sheet = ref(m[1]); if (!p.sheet) return null; p.sheet.path = m[1]; i++; }
        for (let q; (q = NO.exec(ls[i] || '')); i++) { const r = ref(q[1]), n = /_지난(\d+)(?:_\d+)?\.\w+$/.exec(q[1]); if (!r || !n) return null; (p.past = p.past || []).push({ ...r, n: +n[1] }); } // 지난 시트: 보이거나 쓰이지 않고 파일에만 그대로
        p.bio = ls.slice(i).join('\n');
        const at = now || (p.sheet ? { path: m[1], h: p.sheet.ch } : null);
        if (at) p.cloud = { work: cw, ...at, name: p.name, look: p.look }; // 그림 AI·화면은 지금 클라우드 시트 길로(p.cloud 먼저), 파일은 두 줄 그대로 씀
        work.people.push(p);
      }
    }
    const ms = head(tx['_마스터.ndc']); if (!ms || ms.o.format !== 'ndc-master') return null;
    const sum = (/\n- 요약: (.*)\n/.exec(ms.rest) || [])[1] || '';
    const epName = safe(work.title) + '_1화.ndc', ep = tx[epName];
    if (ep !== undefined) {
      const e = head(ep); if (!e || e.o.format !== 'ndc') return null;
      const k = e.rest.indexOf('-->\n'); if (k < 0) return null;
      let body = e.rest.slice(k + 4);
      if (mode === 1) work.scenes.push({ title: '', summary: '', heading: '', novel: body.replace(/^\n/, '').replace(/\n$/, ''), cuts: [] });
      else {
        const scs = body.split('\n## 씬 '); if (scs[0] !== '') return null;
        for (const sc of scs.slice(1)) {
          const n = parseInt(sc, 10), hl = sc.slice(0, sc.indexOf('\n')), heading = hl.replace(/^\d+ · /, ''); if (!(n > work.scenes.length)) return null;
          while (work.scenes.length < n - 1) work.scenes.push({ title: '', summary: '', heading: '', novel: '', cuts: [] }); // 컷 없는 씬은 글에 안 남음(번호만 비어 있음)
          const S = { title: '', summary: '', heading, novel: '', cuts: [] }; work.scenes.push(S);
          { const L = placeOf(S, n - 1), q = spaces.get(L + ' (씬 ' + n + ')') || spaces.get(L); if (q) S.cplace = { ...q }; }
          const cs = sc.slice(hl.length).split('\n### #'); if (cs[0] !== '\n' && cs[0] !== '') return null;
          for (const cut of cs.slice(1)) {
            const c = {}, ls = cut.replace(/\n$/, '').split('\n'); let sec = '';
            const box = { 장면: [], '연출 의도': [], 대사: [], 레퍼런스: [], 결과: [] };
            for (const l of ls.slice(1)) { const h = /^#### (.+)$/.exec(l); if (h && box[h[1]]) { sec = h[1]; continue; } if (!sec) return null; box[sec].push(l); }
            if (box.장면.length) c.text = box.장면.join('\n');
            const dir = box['연출 의도'].slice();
            if (dir.length && dir[dir.length - 1].startsWith('카메라: ')) { if (!camBack(c, dir.pop().slice('카메라: '.length), mode === 2, ko)) return null; }
            if (mode === 2 && dir.length) { const m = /^길이: (\d+(?:\.\d+)?)초$/.exec(dir[dir.length - 1]); if (m) { c.sec = +m[1]; dir.pop(); } }
            if (dir.length) c.dir = dir.join('\n');
            if (box.대사.length) c.line = box.대사.join('\n');
            for (const l of box.레퍼런스) { const m = /^- 소품: !\[([^\]]*)\]\((assets\/[^)]+)\)$/.exec(l); if (!m || !assets[m[2]] || !imgExt(m[2])) return null; (c.cref = c.cref || []).push({ work: cw, path: m[2], h: assets[m[2]], n: 0, name: m[1] }); }
            for (const l of box.결과) {
              const m = /^- (채택|영상): !\[\]\((assets\/[^)]+)\)$/.exec(l); if (!m) return null;
              const r = ref(m[2], m[1] === '영상' ? 'film' : ''); if (!r) return null; if (m[1] === '영상') c.film = r; else c.img = r;
            }
            S.cuts.push(c);
          }
        }
      }
    }
    if (sum) { if (!work.scenes.length) return null; work.scenes[0].summary = sum; }
    const pr = tx['.nado-process/' + epName.replace(/\.ndc$/i, '') + '.md'];
    if (pr !== undefined) {
      const ls = pr.replace(/\n$/, '').split('\n'); if (ls.length % 2) return null;
      for (let i = 0; i < ls.length; i += 2) {
        const m = /^- #(\d+)-(\d+) · (\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d) · 새로 그림(?: · 첨부 (\d+)장)? · 그림: /.exec(ls[i]), sent = ls[i + 1].startsWith('  - 그림 AI에 보낸 글(첨부 안내 포함): ') ? ls[i + 1].slice('  - 그림 AI에 보낸 글(첨부 안내 포함): '.length) : null;
        if (!m || sent === null) return null;
        const c = work.scenes[m[1] - 1] && work.scenes[m[1] - 1].cuts[m[2] - 1]; if (!c || !c.img) return null;
        c.img.sent = sent; c.img.at = new Date(+m[3], m[4] - 1, +m[5], +m[6], +m[7], +m[8]).getTime(); if (m[9]) c.img.refs = +m[9];
      }
    }
    return work;
  }
  // 카메라 줄 '카메라: {고른 이름들, 배경 초점[x]} → {무빙}'을 칸으로 되돌림 (script.js camLine의 거꾸로)
  function camBack(c, s, video, ko) {
    const L = window.LiteScript; if (!L) return false;
    const shotOf = n => L.GROUPS.flatMap(G => G.keys).find(k => ko['shot.' + k] === n);
    const shots = x => { const out = []; for (const n of x.split(', ')) { const f = /^배경 초점\[(\w+)\]$/.exec(n); if (f && L.FOCUS.includes(f[1])) out.push(['f', f[1]]); else { const k = shotOf(n); if (!k) return null; out.push(['s', k]); } } return out; };
    const put = list => list.forEach(([t, k]) => { if (t === 'f') c.focus = k; else L.setPick(c, k); });
    const move = x => { const k = Object.keys(ko).find(q => q.startsWith('move.') && ko[q] === x); if (k) c.move = k.slice(5); else { c.move = 'custom'; c.moveText = x; } };
    const parts = s.split(' → ');
    if (parts.length === 2) { if (!video) return false; const a = shots(parts[0]); if (!a) return false; put(a); move(parts[1]); return true; }
    const a = shots(s); if (a) { put(a); return true; }
    if (!video) return false; move(s); return true;
  }
  root.LiteNdc = { safe, setting, master, episode, textFiles, assetNames, pathOf, extOf, typeOf, zip, parse, placed };
})(window);
