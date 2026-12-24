// 나도보드 라이트: 작품을 나도콘티 파일(.ndc, NDC-SPEC)로 쓰기 + 작은 zip 묶기(압축 없음)
// PC 나도보드에서 그대로 열리게 작품설정.md · _마스터.ndc · 화 파일 · assets/ 그림을 만든다.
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
    work.episodes.forEach((e, ei) => (e.scenes || []).forEach((s, si) => s.cuts.forEach((c, ci) => { if (c.img) out.push({ id: c.img.assetId, name: (ei + 1) + '화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }); })));
    if (work.film) out.push({ id: work.film.assetId, name: (work.film.ep + 1) + '화_영상', ref: work.film });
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
  const epFile = (work, i) => safe(work.title) + '_' + (i + 1) + '화.ndc';
  function master(work) {
    let s = '---\nformat: ndc-master\nversion: 0.3\ntitle: ' + one(work.title) + '\nlang: ko\n---\n\n<!-- 나도콘티 마스터: 먼저 읽기. 화 순서 = 이 차례. ### 화(요약, 파일) -->\n';
    work.episodes.forEach((e, i) => { s += '\n### ' + (i + 1) + '화 · ' + one(e.title) + '\n- 요약: ' + one(e.summary) + '\n- 파일: ' + epFile(work, i) + '\n'; });
    return s;
  }
  function episode(work, i) {
    const e = work.episodes[i], head = '---\nformat: ndc\nversion: 0.2\ntitle: ' + one(work.title) + '\nepisode: ' + (i + 1) + '\nsetting: 작품설정.md\nlang: ko\n' + (work.mode === 1 ? 'medium: novel\n' : work.mode === 2 ? 'medium: short\n' : '') + '---\n\n';
    if (work.mode === 1) return head + '<!-- 나도콘티 소설: 한 줄 = 한 문단. 구조는 _마스터.ndc -->\n\n' + lines(e.novel).join('\n') + '\n';
    let s = head + '<!-- 나도콘티 ' + (work.mode === 2 ? '영상' : '웹툰') + ' 대본: ## 씬 > ### #씬-컷 > #### 칸. 그림체·캐릭터는 작품설정.md. 대사는 그림에 글자로 그리지 않음 -->\n';
    (e.scenes || []).forEach((sc, si) => {
      s += '\n## 씬 ' + (si + 1) + ' · ' + one(sc.heading) + '\n';
      sc.cuts.forEach((c, ci) => {
        s += '\n### #' + (si + 1) + '-' + (ci + 1) + '\n';
        if (c.text) s += '#### 장면\n' + lines(c.text).join('\n') + '\n';
        if (c.dir) s += '#### 연출 의도\n' + lines(c.dir).join('\n') + '\n';
        if (c.line) s += '#### 대사\n' + lines(c.line).join('\n') + '\n';
        if (c.img) s += '#### 결과\n- 채택: ![](' + pathOf({ name: (i + 1) + '화_' + (si + 1) + '-' + (ci + 1) + '_결과', ref: c.img }) + ')\n';
      });
    });
    return s;
  }
  // 글 파일 목록 (그림 바이트는 부른 쪽이 붙임)
  function textFiles(work) {
    const enc = new TextEncoder(), out = [{ path: '작품설정.md', bytes: enc.encode(setting(work)) }, { path: '_마스터.ndc', bytes: enc.encode(master(work)) }];
    work.episodes.forEach((e, i) => { if ((work.mode === 1 && e.novel) || (e.scenes && e.scenes.length)) out.push({ path: epFile(work, i), bytes: enc.encode(episode(work, i)) }); });
    return out;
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
