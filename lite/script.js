// 나도보드 라이트: 대본 표 기준(샷 크기 12·카메라 무빙 23 이름표, 컷 시간 나누기), 엑셀 표 만들기, 씬 영상 이어 붙이기
// 12-26 대표님 "라이트를 뉴테이크 수준으로"(총괄25, 계획 L1~L3). 프롬프트·스킬 규칙은 없다(AI 일은 모두 서버 /v1/lite/*).
// 이름표 키는 PC 나도보드와 같게 맞춘다(화면 글자는 i18n.js의 shot.*·move.*). 키를 바꾸면 PC 담당에 알리기
'use strict';
(function (root) {
  // 샷 크기 12 (첫 장면 그림의 시작 구도) — 12-26 PC 나도보드 낱말에 맞춤(bird 뺌, est 설정 샷 넣음)
  const SHOTS = ['est', 'els', 'ls', 'fs', 'mls', 'ms', 'mcu', 'cu', 'ecu', 'two', 'ots', 'insert'];
  // 카메라 무빙 23 (영상의 시간 변화) + 직접 쓰기(custom)
  // 12-26 PC에 맞춤: orbit → orbitL·orbitR. truck(움직이는 대상과 나란히 따라감)과 truckL·truckR(카메라만 옆으로)은 따로(총괄25 확정)
  const MOVES = ['static', 'panL', 'panR', 'tiltU', 'tiltD', 'dollyIn', 'dollyOut', 'truck', 'pedU', 'pedD', 'zoomIn', 'zoomOut', 'dollyZoom', 'craneU', 'craneD', 'orbitL', 'orbitR', 'follow', 'roll', 'handheld', 'pov', 'fpv', 'aerial',
    // Codex 카메라 레퍼런스 무빙 추가 13종 (camera-1226 전송가이드 키 그대로)
    'truckL', 'truckR', 'lead', 'whipL', 'whipR', 'arcRise', 'arcDrop', 'topDown', 'reveal', 'pushTilt', 'pullRise', 'snapZoom', 'reverseDollyZoom'];
  // 예전 키로 저장된 작품 고치기 (bird는 PC에 없어 비움). truckL·truckR은 지금도 있는 키라 그대로 읽음
  const OLD = { shot: { bird: '' }, move: { orbit: 'orbitL' } };
  function fixCam(w) { (w && w.scenes || []).forEach(sc => (sc.cuts || []).forEach(c => { if (c.shot in OLD.shot) c.shot = OLD.shot[c.shot]; if (c.move in OLD.move) c.move = OLD.move[c.move]; if (!c.shot) delete c.shot; })); return w; }
  // 샷·무빙 레퍼런스 그림·미리보기 자리 (Codex가 만드는 중). 나오면 'shot.ms': 'img/cam/shot-ms.webp'처럼 넣으면 고르기 칸 옆에 저절로 보인다. 비어 있으면 아무것도 안 보임
  const REFS = {};
  // 12-26 Codex 카메라 레퍼런스(camera-1226): 샷 12장 · 배경 초점 4장. 화면 견본으로만 쓰고 AI에는 보내지 않는다(전송가이드: 레퍼런스 카드는 전송하지 않음)
  ['est', 'els', 'ls', 'fs', 'mls', 'ms', 'mcu', 'cu', 'ecu', 'two', 'ots', 'insert'].forEach(k => { REFS['shot.' + k] = 'img/cam/shot-' + k + '.webp'; });
  // 배경 초점 4단계 (첫 장면 그림·영상 모두). 저장·전송은 연출 칸 '카메라:' 줄의 표지 '배경 초점[키]'로 (새 서버 칸 없이)
  const FOCUS = ['deep', 'mild', 'soft', 'bokeh'];
  FOCUS.forEach(k => { REFS['focus.' + k] = 'img/cam/focus-' + k + '.webp'; });
  // 무빙 36개 견본 영상(나도리 실사, 12-26 확정). 화면엔 고른 무빙 하나만 그려서 그것만 받고 재생한다(휴대폰 받는 양)
  MOVES.forEach(k => { REFS['move.' + k] = 'img/cam/move-' + k + '.webm'; });
  // 무빙 썸네일(Codex 나도리 실사 무빙 thumb/{키}.webp 36장, 12-26 확정): 영상이 받아지기 전에 보이는 정지 그림(poster). 영상은 고른 하나만
  MOVES.forEach(k => { REFS['mthumb.' + k] = 'img/cam/thumb/' + k + '.webp'; });
  // 서버·.ndc로 가는 카메라 한 줄(화면 말과 상관없이 한국어 이름표, PC와 같은 꼴): '카메라: 미디엄샷, 배경 초점[soft] → 달리 인'
  function camLine(c, video, ko) {
    const sh = [c.shot && ko['shot.' + c.shot] || '', FOCUS.includes(c.focus) ? '배경 초점[' + c.focus + ']' : ''].filter(Boolean).join(', ');
    const mv = video && c.move ? (c.move === 'custom' ? String(c.moveText || '').replace(/\s+/g, ' ').trim() : ko['move.' + c.move] || '') : '';
    return sh || mv ? '카메라: ' + [sh, mv].filter(Boolean).join(' → ') : '';
  }
  const TOTAL = { min: 1, max: 180 }, COUNT = { min: 1, max: 15 }, CUT_SEC = 5;

  const secOf = c => (c && +c.sec > 0 ? Math.round(+c.sec * 10) / 10 : CUT_SEC);
  const sumOf = cuts => Math.round(cuts.reduce((s, c) => s + secOf(c), 0) * 10) / 10;
  // 컷마다 [시작, 끝] (누적 초)
  function spans(cuts) { let at = 0; return cuts.map(c => { const a = at; at = Math.round((at + secOf(c)) * 10) / 10; return [a, at]; }); }
  // 잠근 컷은 그대로 두고 나머지 컷에 남은 시간을 고르게 (정수 초, 앞 컷부터 1초씩 더 줌). 돌려줌: { ok, over } over = 잠근 컷만으로 넘친 초
  function spread(cuts, total) {
    const free = cuts.filter(c => !c.lock), locked = cuts.filter(c => c.lock), fixed = sumOf(locked);
    if (!free.length) return { ok: false, over: Math.max(0, fixed - total), none: true };
    const remain = Math.round(total - fixed);
    if (remain < free.length) { free.forEach(c => { c.sec = 1; }); return { ok: false, over: free.length - remain }; }
    const base = Math.floor(remain / free.length); let extra = remain - base * free.length;
    free.forEach(c => { c.sec = base + (extra > 0 ? 1 : 0); extra--; });
    return { ok: true, over: 0 };
  }
  // 컷이 처음 생길 때 시간 채우기: 씬 총 시간을 정했으면 그 안에서 나누고, 아니면 한 컷 5초
  function fill(scene) {
    const cuts = scene.cuts || [];
    if (scene.total > 0 && cuts.length) return spread(cuts, scene.total);
    cuts.forEach(c => { if (!(+c.sec > 0)) c.sec = CUT_SEC; });
    return { ok: true, over: 0 };
  }
  // AI 콘티 다시: 잠근 컷은 원래 자리(번호)에 그대로 남기고, 나머지는 새 컷으로
  function keepLocked(oldCuts, fresh) {
    const out = fresh.slice();
    oldCuts.forEach((c, i) => { if (c.lock) out.splice(Math.min(i, out.length), 0, c); });
    return out;
  }

  // ---- 엑셀(.xlsx) — 글자만 든 표 한 장 (ndc.js의 zip으로 묶음) ----
  const xesc = s => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  function xlsx(sheetName, rows, zip) {
    const enc = new TextEncoder(), f = (path, text) => ({ path, bytes: enc.encode(text) });
    const cell = (v, r, c) => typeof v === 'number' && isFinite(v) ? '<c r="' + colName(c) + (r + 1) + '"><v>' + v + '</v></c>' : '<c r="' + colName(c) + (r + 1) + '" t="inlineStr"' + (r === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>';
    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>' +
      rows.map((row, r) => '<row r="' + (r + 1) + '">' + row.map((v, c) => cell(v, r, c)).join('') + '</row>').join('') + '</sheetData></worksheet>';
    const name = xesc(String(sheetName || 'Sheet1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1');
    return zip([
      f('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
      f('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      f('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + name + '" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      f('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
      f('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><name val="Malgun Gothic"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'),
      f('xl/worksheets/sheet1.xml', sheet)
    ]);
  }

  // ---- 씬 영상 이어 붙이기 (브라우저 안에서만: 컷 영상을 차례로 재생하며 그림·소리를 새 파일로 녹화, 서버·크레딧 없음) ----
  // urls: 컷 영상 주소(blob:) 차례. onTick(i, n): 지금 몇 번째. stop(): true면 그만. 돌려줌: { blob, type, ext }
  async function join(urls, onTick, stop) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { const e = new Error('join_unsupported'); e.code = 'join_unsupported'; throw e; }
    const types = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const type = types.find(x => MediaRecorder.isTypeSupported(x)) || '';
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    const load = u => new Promise((ok, no) => { v.onloadedmetadata = () => ok(); v.onerror = () => no(Object.assign(new Error('join_failed'), { code: 'join_failed' })); v.src = u; v.load(); });
    await load(urls[0]);
    const W = v.videoWidth || 1280, H = v.videoHeight || 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), ac = new (window.AudioContext || window.webkitAudioContext)(), dest = ac.createMediaStreamDestination();
    ac.createMediaElementSource(v).connect(dest);
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : undefined), parts = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    const done = new Promise(ok => { rec.onstop = ok; });
    const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const vw = v.videoWidth || W, vh = v.videoHeight || H, k = Math.min(W / vw, H / vh); g.drawImage(v, (W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k); };
    let raf = 0; const loop = () => { draw(); raf = requestAnimationFrame(loop); };
    try {
      await ac.resume(); rec.start(500); loop();
      for (let i = 0; i < urls.length; i++) {
        if (stop && stop()) break;
        if (onTick) onTick(i + 1, urls.length);
        if (i) await load(urls[i]);
        await new Promise((ok, no) => { v.onended = ok; v.onerror = () => no(Object.assign(new Error('join_failed'), { code: 'join_failed' })); v.play().catch(no); });
      }
    } finally { cancelAnimationFrame(raf); if (rec.state !== 'inactive') rec.stop(); await done; ac.close().catch(() => { }); v.removeAttribute('src'); }
    if (stop && stop()) return null;
    const t = (type || 'video/webm').split(';')[0];
    return { blob: new Blob(parts, { type: t }), type: t, ext: /mp4/.test(t) ? 'mp4' : 'webm' };
  }

  root.LiteScript = { SHOTS, MOVES, FOCUS, OLD, fixCam, REFS, camLine, TOTAL, COUNT, CUT_SEC, secOf, sumOf, spans, spread, fill, keepLocked, xlsx, join };
})(window);
