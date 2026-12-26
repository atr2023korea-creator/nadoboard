// 나도보드 라이트: 작품을 나도콘티 파일(.ndc, NDC-SPEC)로 쓰기 + 작은 zip 묶기(압축 없음)
// PC 나도보드에서 그대로 열리게 작품설정.md · _마스터.ndc · 화 파일 · assets/ 그림을 만든다.
// 12-25 라이트는 화 대신 씬으로 나눈다(대표님 "화 말고 씬으로"): PC 형식(화 > 씬 > 컷)으로는 작품 전체를 '1화' 한 파일로, 라이트 씬 하나를 ## 씬 하나로 쓴다
'use strict';
(function (root) {
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').replace(/\s+/g, ' ').slice(0, 60) || '새 작품';
  const one = s => String(s || '').replace(/\s*\n+\s*/g, ' ').trim();
  const lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  const MEDIUM = { 0: 'webtoon', 1: 'novel', 2: 'short' };
  const extOf = type => /png/.test(type) ? 'png' : /jpe?g/.test(type) ? 'jpg' : /mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : 'webp';

  // 그림 파일 이름 (작품 안에서 하나)
  function assetNames(work) {
    const out = [];
    work.people.forEach(p => { if (p.sheet) out.push({ id: p.sheet.assetId, name: '캐릭터_' + safe(p.name), ref: p.sheet }); });
    // 12-26 교차 검수 11(대표님 "씬마다 다 남겨"): 영상도 만든 컷마다 '1화_씬-컷_결과.mp4'로 (NDC-SPEC 결과 칸 '- 영상:' 줄, PC가 그 컷 영상으로 읽음)
    work.scenes.forEach((s, si) => s.cuts.forEach((c, ci) => { if (c.img) out.push({ id: c.img.assetId, name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }); if (c.film && c.film.assetId) out.push({ id: c.film.assetId, name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.film }); }));
    if (work.film && work.film.assetId) out.push({ id: work.film.assetId, name: '1화_영상', ref: work.film }); // 예전 판(옮기기 전) 그대로
    return out;
  }
  const pathOf = a => 'assets/' + a.name + '.' + extOf(a.ref.type || '');

  function setting(work) {
    const t = one(work.title);
    let s = '---\nformat: ndc-setting\nversion: 0.2\ntitle: ' + t + '\nlang: ko\nmedium: ' + MEDIUM[work.mode] + '\n---\n\n<!-- 나도콘티 작품 설정: 모든 화가 따름. 그림체·캐릭터 외모를 지킬 것 -->\n\n## 시놉시스\n' + lines(work.synopsis).join('\n') + '\n';
    if (work.people.length) {
      s += '\n## 캐릭터\n';
      for (const p of work.people) {
        s += '\n### ' + one(p.name) + '\n';
        if (p.look) s += '- 외모: ' + one(p.look) + '\n';
        if (p.sheet) s += '- 정면: ![' + one(p.name) + '](' + pathOf({ name: '캐릭터_' + safe(p.name), ref: p.sheet }) + ')\n';
        if (p.bio) s += lines(p.bio).join('\n') + '\n';
      }
    }
    return s;
  }
  const epFile = work => safe(work.title) + '_1화.ndc';
  function master(work) {
    let s = '---\nformat: ndc-master\nversion: 0.3\ntitle: ' + one(work.title) + '\nlang: ko\n---\n\n<!-- 나도콘티 마스터: 먼저 읽기. 화 순서 = 이 차례. ### 화(요약, 파일) -->\n';
    s += '\n### 1화 · ' + one(work.title) + '\n- 요약: ' + one(work.scenes.map(e => e.summary).filter(Boolean).join(' ')) + '\n- 파일: ' + epFile(work) + '\n';
    return s;
  }
  function episode(work) {
    const head = '---\nformat: ndc\nversion: 0.2\ntitle: ' + one(work.title) + '\nepisode: 1\nsetting: 작품설정.md\nlang: ko\n' + (work.mode === 1 ? 'medium: novel\n' : work.mode === 2 ? 'medium: short\n' : '') + '---\n\n';
    if (work.mode === 1) return head + '<!-- 나도콘티 소설: 한 줄 = 한 문단. 구조는 _마스터.ndc -->\n\n' + work.scenes.flatMap(e => lines(e.novel)).join('\n') + '\n';
    let s = head + '<!-- 나도콘티 ' + (work.mode === 2 ? '영상' : '웹툰') + ' 대본: ## 씬 > ### #씬-컷 > #### 칸. 그림체·캐릭터는 작품설정.md. 대사는 그림에 글자로 그리지 않음 -->\n';
    work.scenes.forEach((sc, si) => {
      if (!sc.cuts.length) return;
      s += '\n## 씬 ' + (si + 1) + ' · ' + one(sc.heading || sc.title) + '\n';
      sc.cuts.forEach((c, ci) => {
        s += '\n### #' + (si + 1) + '-' + (ci + 1) + '\n';
        if (c.text) s += '#### 장면\n' + lines(c.text).join('\n') + '\n';
        // 12-26 L1 대본 표 → PC 나도보드와 같은 꼴(총괄25 대조): 영상은 '길이: N초', 카메라는 한 줄 '카메라: {샷 크기} → {무빙}'(웹툰은 샷 크기만). 라이트는 한국어 판만 쓴다
        const ko = window.I18N && window.I18N.ko || {}, shotN = c.shot && ko['shot.' + c.shot] || '', moveN = work.mode === 2 && c.move ? (c.move === 'custom' ? one(c.moveText) : ko['move.' + c.move] || '') : '';
        const cam = [...(work.mode === 2 && +c.sec > 0 ? ['길이: ' + (+c.sec) + '초'] : []), ...(shotN || moveN ? ['카메라: ' + [shotN, moveN].filter(Boolean).join(' → ')] : [])];
        if (c.dir || cam.length) s += '#### 연출 의도\n' + [...lines(c.dir), ...cam].join('\n') + '\n';
        if (c.line) s += '#### 대사\n' + lines(c.line).join('\n') + '\n';
        if (c.img || (c.film && c.film.assetId)) s += '#### 결과\n' + (c.img ? '- 채택: ![](' + pathOf({ name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }) + ')\n' : '') + (c.film && c.film.assetId ? '- 영상: ![](' + pathOf({ name: '1화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: { type: c.film.type || 'video/mp4' } }) + ')\n' : '');
      });
    });
    return s;
  }
  // 글 파일 목록 (그림 바이트는 부른 쪽이 붙임)
  function textFiles(work) {
    const enc = new TextEncoder(), out = [{ path: '작품설정.md', bytes: enc.encode(setting(work)) }, { path: '_마스터.ndc', bytes: enc.encode(master(work)) }];
    if (work.scenes.some(e => (work.mode === 1 && e.novel) || e.cuts.length)) out.push({ path: epFile(work), bytes: enc.encode(episode(work)) });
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

  root.LiteNdc = { safe, setting, master, episode, textFiles, assetNames, pathOf, extOf, zip };
})(window);
