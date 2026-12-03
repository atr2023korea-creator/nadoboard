// 나도그림(.ndx): 엔진(ndx-core.js), 벡터 펜 화면(pen.html), 편집기 연결
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const JSZip = require('jszip');
const NDX = require('../ndx-core.js');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
// 시험 환경 전용: Node용 JSZip이 브라우저 Blob을 다루게 (claude-artifact.test.js와 같은 방법)
function zipShim() {
  const Z = function () { return new JSZip(); };
  const z = Object.assign(Z, JSZip);
  z.loadAsync = async (data, o) => {
    if (data && typeof data.arrayBuffer === 'function') data = await data.arrayBuffer();
    const zip = await JSZip.loadAsync(data, o);
    for (const e of Object.values(zip.files)) { const a = e.async.bind(e); e.async = t => t === 'blob' ? a('arraybuffer').then(b => new Blob([b])) : a(t); }
    return zip;
  };
  return z;
}
function patchZip() {
  const P = JSZip.prototype, file = P.file, gen = P.generateAsync;
  P.file = function (name, data, o) { if (arguments.length < 2) return file.apply(this, arguments); if (data && typeof data === 'object' && typeof data.arrayBuffer === 'function') data = data.arrayBuffer(); return file.call(this, name, data, o); };
  P.generateAsync = function (o, cb) { if (o && o.type === 'blob') return gen.call(this, { ...o, type: 'arraybuffer' }, cb).then(b => new Blob([b], { type: o.mimeType || 'application/zip' })); return gen.call(this, o, cb); };
}
patchZip();

(async () => {
  /* ===== 1. 엔진: 획 데이터 ===== */
  const text = 'ndxs 0.1\ncanvas 800 1000\n# 주석\ns gpen #1a1a1a : 120.53,88,0.123 121.8,90.2,0.31@16\ns pencil 0.8 *1.5 : 1,2,0.4,10,-5@0 3,4,0.5\n미래의 줄 future 1 2\n';
  const d = NDX.parseNdxs(text);
  ok(d.w === 800 && d.h === 1000 && d.strokes.length === 2, '획 데이터 읽기: 캔버스, 획 2개');
  ok(d.strokes[0].color === '#1a1a1a' && d.strokes[0].pts[1].t === 16 && d.strokes[1].opacity === 0.8 && d.strokes[1].size === 1.5 && d.strokes[1].pts[0].tx === 10, '획 정보: 색, 시간, 투명도, 크기 배율, 기울기');
  const out = NDX.serializeNdxs(d);
  ok(out.includes('s gpen #1a1a1a : 120.5,88,0.12 121.8,90.2,0.31@16') && out.includes('s pencil 0.8 *1.5 : 1,2,0.4,10,-5@0 3,4,0.5'), '쓰기: 좌표 소수 한 자리, 필압 두 자리 (토큰 최소)');
  ok(out.includes('미래의 줄 future 1 2'), '모르는 줄은 지우지 않고 남김 (규격 원칙 5)');
  ok(NDX.serializeNdxs(NDX.parseNdxs(out)) === out, '읽고 다시 쓰면 글자 하나까지 같음');

  /* ===== 2. 엔진: 붓 ===== */
  const br = NDX.parseBrushes(NDX.DEFAULT_BRUSHES_TXT);
  ok(['gpen', 'pencil', 'marker', 'eraser'].every(k => br[k]) && br.eraser.mode === 'erase' && br.gpen.taper[0] > 0, '기본 붓 4개 (G펜, 연필, 마커, 지우개)');
  ok(JSON.stringify(NDX.parseBrushes(NDX.serializeBrushes(br))) === JSON.stringify(br), '붓 정의 읽고 다시 쓰기');
  const line = { brush: 'gpen', pts: [{ x: 0, y: 0, p: 1 }, { x: 200, y: 0, p: 1 }] };
  const st = NDX.stamps(line, br.gpen), mid = st[Math.floor(st.length / 2)];
  ok(st.length > 20 && st[0].r < mid.r && st[st.length - 1].r < mid.r && Math.abs(mid.r - 3) < 0.01, 'G펜: 획 처음·끝이 가늘고 가운데는 붓 크기');
  const soft = NDX.stamps({ brush: 'gpen', pts: [{ x: 0, y: 0, p: 0.1 }, { x: 0, y: 100, p: 0.1 }] }, br.gpen);
  ok(soft[Math.floor(soft.length / 2)].r < mid.r / 2, '필압이 약하면 가늘게 (size-curve)');
  ok(NDX.hitStrokes([{ brush: 'marker', pts: [{ x: 0, y: 100, p: 1 }, { x: 800, y: 100, p: 1 }] }], br, 400, 105, 8).length === 1 && NDX.hitStrokes([line], br, 100, 50, 8).length === 0, '획 지우개: 점 사이 가운데를 지나도 닿음, 먼 곳은 안 닿음');

  // 다시 그리기: 가짜 캔버스로 그리기 명령을 센다
  const calls = [];
  const fakeCtx = () => ({ calls: [], save() { }, restore() { }, beginPath() { }, fill() { this.calls.push('fill'); }, arc() { }, drawImage() { this.calls.push('drawImage'); }, set globalCompositeOperation(v) { calls.push(v); }, globalAlpha: 1, fillStyle: '' });
  const c1 = fakeCtx(); NDX.renderStroke(c1, line, br);
  ok(c1.calls.filter(x => x === 'fill').length === st.length, '붓 엔진: 찍는 자리마다 둥근 붓');
  const c2 = fakeCtx(); NDX.renderStroke(c2, { ...line, brush: 'eraser' }, br);
  ok(calls.includes('destination-out'), '지우개 획은 지우기로 그림');
  const tmp = fakeCtx(), c3 = fakeCtx(); NDX.renderStroke(c3, { ...line, brush: 'marker' }, br, () => ({ getContext: () => tmp }));
  ok(c3.calls.join() === 'drawImage' && tmp.calls.length > 5, '반투명 붓은 따로 그린 뒤 한 번에 얹음 (겹침 얼룩 없음)');

  // 큰 캔버스용: 그리는 중 이어 찍기는 다 그린 뒤 찍기와 같은 자리 (가늘어짐 없는 붓), 획 네모는 모든 자국을 담음
  {
    const wav = []; for (let i = 0; i < 60; i++) wav.push({ x: 10 + i * 6.7, y: 300 + Math.sin(i / 3) * 50, p: 0.2 + 0.7 * Math.abs(Math.cos(i / 4)) });
    const same = ['pencil', 'marker', 'eraser'].every(k => {
      const full = NDX.stamps({ brush: k, pts: wav }, br[k]), add = NDX.stamper(br[k]), inc = [];
      for (const p of wav) inc.push(...add(p));
      return full.length === inc.length && full.every((s, i) => Math.abs(s.r - inc[i].r) < 1e-6 && (br[k].jitter || (Math.abs(s.x - inc[i].x) < 1e-6 && Math.abs(s.y - inc[i].y) < 1e-6)));
    });
    ok(same, '이어 찍기(그리는 중 새 점만) = 다 그린 뒤 찍기와 같은 자리·크기');
    const gst = { brush: 'gpen', size: 2, pts: wav }, bx = NDX.strokeBox(gst, br);
    ok(NDX.stamps(gst, { ...br.gpen, size: br.gpen.size * 2 }).every(s => s.x - s.r >= bx.x0 && s.x + s.r <= bx.x1 && s.y - s.r >= bx.y0 && s.y + s.r <= bx.y1) && NDX.strokeBox(gst, br) === bx, '획 네모: 모든 자국을 담고, 한 번 계산하면 기억');
    const far = { brush: 'gpen', pts: [{ x: 700, y: 3000, p: 1 }, { x: 750, y: 3100, p: 1 }] }, cc = fakeCtx();
    NDX.renderStrokes(cc, [line, far], br, null, { x0: 600, y0: 2900, x1: 800, y1: 3200 });
    ok(cc.calls.length === NDX.stamps(far, br.gpen).length, '네모를 주면 그 네모에 닿는 획만 다시 그림');
    // 채우기 영역: 800×3400에 네모 테두리(두께 2) → 안쪽만, 선 밑 2px까지
    const fw = 800, fh = 3400, px = new Uint8ClampedArray(fw * fh * 4);
    for (let y = 100; y <= 300; y++) for (let x = 100; x <= 300; x++) if (x < 102 || x > 298 || y < 102 || y > 298) px[(y * fw + x) * 4 + 3] = 255;
    const t0 = Date.now(), inside = NDX.floodMask(px, fw, fh, 200, 200), outside = NDX.floodMask(px, fw, fh, 10, 3000), ms = Date.now() - t0;
    ok(inside.count === 201 * 201 && inside.box.x0 === 100 && inside.box.x1 === 300 && inside.mask[150 * fw + 50] === 0, '채우기 영역: 둘러싼 안쪽만, 선 밑 2px까지 넓힘');
    ok(outside.count > fw * fh - 210 * 210 && outside.mask[200 * fw + 200] === 0 && NDX.floodMask(px, fw, fh, 100, 150) === null, '바깥은 바깥만, 선 위를 누르면 칠하지 않음');
    ok(ms < 1500, `800×3400 채우기 영역 찾기가 빠름 (${ms}ms)`);
    // 틈 막기: 오른쪽 선에 5px 틈 (y 200~204)
    const gp = new Uint8ClampedArray(px);
    for (let y = 200; y <= 204; y++) for (let x = 299; x <= 300; x++) gp[(y * fw + x) * 4 + 3] = 0;
    const leak = NDX.floodMask(gp, fw, fh, 200, 200, 128, 2, 0);
    const t1 = Date.now(), shut = NDX.floodMask(gp, fw, fh, 200, 200, 128, 2, 3), ms2 = Date.now() - t1;
    ok(leak.mask[150 * fw + 50] === 1, '틈 막기 0: 끊긴 선 밖으로 샘');
    ok(shut.mask[150 * fw + 50] === 0 && shut.mask[150 * fw + 400] === 0 && shut.box.x1 <= 310, '틈 막기 3: 5px 틈으로 새지 않음');
    ok(shut.mask[103 * fw + 103] === 1 && shut.mask[200 * fw + 296] === 1 && shut.mask[200 * fw + 100] === 1, '틈 막기: 구석과 선 가장자리까지 메움 (선 밑 2px 포함)');
    const near = NDX.floodMask(gp, fw, fh, 103, 200, 128, 2, 3);
    ok(near && near.mask[150 * fw + 50] === 0 && near.mask[200 * fw + 200] === 1, '틈 막기: 선 바로 옆을 눌러도 안쪽을 칠함');
    ok(ms2 < 2500, `800×3400 틈 막기 채우기가 빠름 (${ms2}ms)`);
  }
  {
    // 선택·변형 계산
    const tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    ok(NDX.inPoly(tri, 2, 2) && !NDX.inPoly(tri, 8, 8), '다각형 안·밖 가리기');
    const s1 = { pts: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 50, y: 50 }] }, s2 = { pts: [{ x: 1, y: 1 }, { x: 50, y: 50 }, { x: 60, y: 60 }] };
    ok(JSON.stringify(NDX.strokesIn([s1, s2], tri)) === '[0]', '점의 절반 이상이 안에 든 획만 고름');
    const M = NDX.transformMatrix({ x0: 0, y0: 0, x1: 100, y1: 100 }, { tx: 10, ty: 0, sx: 2, sy: 2, rot: Math.PI / 2 }), q = NDX.applyM(M, 100, 50);
    ok(Math.abs(q.x - 60) < 1e-9 && Math.abs(q.y - 150) < 1e-9, '변형 행렬: 가운데 기준 크기 2배 → 90도 돌리기 → 옮기기');
    const st0 = { brush: 'gpen', size: 1, pts: [{ x: 100, y: 50, p: 0.5, t: 0 }] }, ts = NDX.transformStroke(st0, M);
    ok(ts.size === 2 && ts.pts[0].x === 60 && ts.pts[0].y === 150 && ts.pts[0].p === 0.5 && st0.pts[0].x === 100, '획 변형: 좌표·굵기 바꾼 새 획 (필압 그대로, 원래 획은 그대로)');
    const fl = NDX.transformStroke(st0, NDX.transformMatrix({ x0: 0, y0: 0, x1: 100, y1: 100 }, { sx: -1, sy: 1 }));
    ok(fl.pts[0].x === 0 && fl.size === 1, '좌우 뒤집기는 굵기 그대로');
    // 스크린톤 망점: 덮는 넓이 = 진하기
    const cover = (k, st, d) => { let s = 0; for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) s += NDX.toneAlpha(k, st, d, x, y); return s / 160 / 160; };
    ok([[0.1, 6], [0.3, 8], [0.5, 10], [0.7, 8]].every(([d, st]) => Math.abs(cover('dot', st, d) - d) < 0.03 && Math.abs(cover('line', st, d) - d) < 0.03), '스크린톤: 점·줄 모두 덮는 넓이가 진하기와 같음');
    ok(NDX.toneAlpha('dot', 8, 0, 3, 3) === 0 && NDX.toneAlpha('dot', 8, 1, 3, 3) === 1, '진하기 0%는 빈칸, 100%는 꽉 참');
    // 집중선·속도선 자
    const fp = NDX.rulerProject({ kind: 'focus', c: { x: 0, y: 0 } }, { x: 10, y: 10 }, { x: 30, y: 10, p: 0.4, t: 5 });
    ok(fp.x === 20 && fp.y === 20 && fp.p === 0.4 && fp.t === 5, '집중선 자: 첫 점과 가운데를 잇는 선 위로 (필압·시간 그대로)');
    const sp = NDX.rulerProject({ kind: 'speed', a: { x: 0, y: 0 }, b: { x: 10, y: 0 } }, { x: 5, y: 50 }, { x: 40, y: 57 });
    ok(sp.x === 40 && sp.y === 50, '속도선 자: 첫 점을 지나 정한 방향과 나란한 선 위로');
    ok(NDX.rulerProject({ kind: 'focus', c: { x: 3, y: 3 } }, { x: 3, y: 3 }, { x: 9, y: 9 }).x === 9, '가운데를 바로 누른 획은 그대로');
  }

  /* ===== 3. 엔진: .ndx 파일 ===== */
  const layers = [
    { name: '선화', kind: 'strokes', png: new Uint8Array([1, 2]), strokes: d.strokes, extra: d.extra },
    { name: '밑그림', kind: 'raster', png: new Uint8Array([3]), opacity: 0.6, visible: false },
  ];
  const zipData = await NDX.buildNdx(JSZip, { w: 800, h: 1000, brushes: br, layers, merged: new Uint8Array([9]), thumb: new Uint8Array([8]), extraFiles: { 'future/x.txt': 'keep' } }, 'uint8array');
  const z = await JSZip.loadAsync(zipData);
  const names = Object.keys(z.files).filter(n => !z.files[n].dir);
  ok(names[0] === 'mimetype' && await z.file('mimetype').async('string') === 'image/openraster', 'OpenRaster: 맨 처음 mimetype = image/openraster');
  ok(z.files.mimetype._data.compression.magic === '\x00\x00', 'mimetype은 압축하지 않음 (OpenRaster 규칙)');
  ok(['stack.xml', 'mergedimage.png', 'Thumbnails/thumbnail.png', 'brushes/brushes.txt', 'data/1_선화.png', 'data/1_선화.ndxs', 'data/2_밑그림.png'].every(n => names.includes(n)), '파일 구성: stack.xml, 미리보기, 썸네일, 붓, 레이어 그림, 획 데이터');
  const xml = await z.file('stack.xml').async('string');
  ok(/<layer name="선화" src="data\/1_선화.png" nado:strokes="data\/1_선화.ndxs"/.test(xml) && /name="밑그림"[^>]*opacity="0.6" visibility="hidden"/.test(xml) && xml.indexOf('선화') < xml.indexOf('밑그림'), 'stack.xml: 위에서 아래 순서, 획 레이어는 nado:strokes, 투명도·숨김');
  const r = await NDX.readNdx(JSZip, zipData, 'uint8array');
  ok(r.w === 800 && r.layers[0].kind === 'strokes' && r.layers[0].strokes.length === 2 && r.layers[1].kind === 'raster' && r.layers[1].visible === false && r.layers[1].opacity === 0.6, '다시 읽으면 레이어·획 그대로');
  ok(r.extraFiles['future/x.txt'] && Buffer.from(r.extraFiles['future/x.txt']).toString() === 'keep' && r.layers[0].extra.includes('미래의 줄 future 1 2'), '모르는 파일·줄도 그대로 남김');
  ok((await NDX.ndxPreview(JSZip, zipData, 'uint8array'))[0] === 9, '미리보기(mergedimage.png)만 꺼내기');
  const ora = NDX.parseStackXml('<image w="10" h="20"><stack><layer name="a" src="data/a.png"/></stack></image>');
  ok(ora.w === 10 && ora.layers[0].kind === 'raster', '다른 프로그램의 OpenRaster도 픽셀 레이어로 읽음');
  // 혼합 모드·클리핑
  ok(ora.layers[0].blend === 'src-over' && ora.layers[0].clip === false && /composite-op="svg:src-over"/.test(xml) && !/nado:clip/.test(xml), '혼합 모드 없으면 보통, 클리핑 없음 (적지 않음)');
  const bz = await NDX.buildNdx(JSZip, { w: 10, h: 10, layers: [{ name: '그림자', kind: 'raster', png: new Uint8Array([1]), blend: 'multiply', clip: true }, { name: '빛', kind: 'raster', png: new Uint8Array([1]), blend: 'krita-weird' }, { name: '밑색', kind: 'raster', png: new Uint8Array([2]) }], merged: new Uint8Array([9]) }, 'uint8array');
  const bxml = await (await JSZip.loadAsync(bz)).file('stack.xml').async('string'), br2 = await NDX.readNdx(JSZip, bz, 'uint8array');
  ok(/name="그림자"[^>]*composite-op="svg:multiply" nado:clip="1"/.test(bxml) && br2.layers[0].blend === 'multiply' && br2.layers[0].clip === true && br2.layers[2].clip === false, '곱하기·클리핑을 저장하고 다시 읽음 (composite-op, nado:clip)');
  ok(br2.layers[1].blend === 'krita-weird' && NDX.blendOp('krita-weird') === 'source-over' && NDX.blendOp('plus') === 'lighter' && NDX.blendOp('multiply') === 'multiply', '모르는 혼합 모드는 보통으로 그리되 값은 그대로 남김');
  // 레이어 폴더: 안쪽 <stack>으로 저장, 읽으면 같은 폴더 객체를 함께 씀
  { const F = { name: '인물', visible: false, opacity: 0.5, collapsed: true };
    const fz = await NDX.buildNdx(JSZip, { w: 10, h: 10, layers: [{ name: '선화', kind: 'strokes', png: new Uint8Array([1]), strokes: [], folder: F }, { name: '밑색', kind: 'raster', png: new Uint8Array([1]), folder: F }, { name: '배경', kind: 'raster', png: new Uint8Array([2]) }], merged: new Uint8Array([9]) }, 'uint8array');
    const fxml = await (await JSZip.loadAsync(fz)).file('stack.xml').async('string'), fr = await NDX.readNdx(JSZip, fz, 'uint8array');
    ok(/<stack name="인물"[^>]*opacity="0.5" visibility="hidden" nado:collapsed="1">\s*<layer name="선화"[^>]*\/>\s*<layer name="밑색"[^>]*\/>\s*<\/stack>\s*<layer name="배경"/.test(fxml) && fr.layers[0].folder && fr.layers[0].folder === fr.layers[1].folder && fr.layers[0].folder.name === '인물' && fr.layers[0].folder.visible === false && fr.layers[0].folder.opacity === 0.5 && fr.layers[0].folder.collapsed === true && !fr.layers[2].folder, '레이어 폴더: 안쪽 stack으로 저장하고 다시 읽음 (이름·숨김·투명도·접힘)');
    const deep = NDX.parseStackXml('<image w="1" h="1"><stack><stack name="A"><layer name="a" src="a.png"/><stack name="B"><layer name="b" src="b.png"/></stack><layer name="c" src="c.png"/></stack><layer name="d" src="d.png"/></stack></image>');
    ok(deep.layers.map(l => l.folder ? l.folder.name : '-').join() === 'A,A,A,-', '더 깊은 폴더는 바깥 폴더에 함께 넣어 읽음'); }
  // 다른 프로그램(MyPaint 등)이 잘라 저장한 레이어: x·y 자리를 읽음 (그림판은 늘리지 않고 그 자리에 놓음)
  { const xy = NDX.parseStackXml('<image w="400" h="300"><stack><layer name="a" src="a.png" x="200" y="100"/><layer name="b" src="b.png"/></stack></image>');
    ok(xy.layers[0].x === 200 && xy.layers[0].y === 100 && xy.layers[1].x === 0 && xy.layers[1].y === 0, '레이어 자리 x·y를 읽음 (없으면 0)'); }
  // 레이어 마스크: data/…mask.png + stack.xml의 nado:mask (모르는 파일로 따로 남지 않음)
  { const mz = await NDX.buildNdx(JSZip, { w: 10, h: 10, layers: [{ name: '선화', kind: 'strokes', png: new Uint8Array([1]), strokes: [], maskPng: new Uint8Array([7, 7]) }, { name: '배경', kind: 'raster', png: new Uint8Array([2]) }], merged: new Uint8Array([9]) }, 'uint8array');
    const mzip = await JSZip.loadAsync(mz), mxml = await mzip.file('stack.xml').async('string'), mr = await NDX.readNdx(JSZip, mz, 'uint8array');
    ok(/name="선화"[^>]*nado:mask="data\/1_[^"]*\.mask\.png"/.test(mxml) && !/name="배경"[^>]*nado:mask/.test(mxml) && mr.layers[0].maskPng && mr.layers[0].maskPng.length === 2 && !mr.layers[1].maskPng && !Object.keys(mr.extraFiles).length, '레이어 마스크를 저장하고 다시 읽음 (nado:mask, 없으면 적지 않음)'); }
  // 그라데이션 위치: 직선은 시작→끝 방향으로, 원형은 시작에서의 거리로 0~1
  { const a = { x: 0, y: 0 }, b = { x: 100, y: 0 };
    ok(NDX.gradT('linear', a, b, 50, 70) === 0.5 && NDX.gradT('linear', a, b, -20, 0) === 0 && NDX.gradT('linear', a, b, 300, 5) === 1 && NDX.gradT('radial', a, b, 0, 50) === 0.5 && NDX.gradT('radial', a, b, 0, 0) === 0 && NDX.gradT('radial', a, b, 0, -200) === 1, '그라데이션 위치 (직선·원형, 0~1로 자름)'); }
  // 레이어 잠금·투명 잠금: stack.xml의 nado:lock·nado:alpha-lock, 획의 atop
  const lz = await NDX.buildNdx(JSZip, { w: 10, h: 10, layers: [{ name: '선화', kind: 'strokes', png: new Uint8Array([1]), strokes: [{ brush: 'gpen', color: '#ff0000', size: 1, opacity: 1, atop: true, pts: [{ x: 1, y: 1, p: 1 }, { x: 2, y: 2, p: 1 }] }], lock: true, alphaLock: true }, { name: '밑색', kind: 'raster', png: new Uint8Array([2]) }], merged: new Uint8Array([9]) }, 'uint8array');
  const lzip = await JSZip.loadAsync(lz), lxml = await lzip.file('stack.xml').async('string'), lr = await NDX.readNdx(JSZip, lz, 'uint8array'), lnd = await lzip.file(lr.layers[0].strokesPath || 'data/1_선화.ndxs').async('string');
  ok(/name="선화"[^>]*nado:lock="1" nado:alpha-lock="1"/.test(lxml) && lr.layers[0].lock === true && lr.layers[0].alphaLock === true && lr.layers[1].lock === false && !/name="밑색"[^>]*nado:lock/.test(lxml), '잠금·투명 잠금을 저장하고 다시 읽음 (없으면 적지 않음)');
  ok(/s gpen #ff0000 atop : /.test(lnd) && lr.layers[0].strokes[0].atop === true && NDX.parseNdxs('ndxs 0.1\ns gpen : 1,1,1').strokes[0].atop === undefined, '투명 잠금 획: atop 표시를 저장하고 다시 읽음');

  /* ===== 4. 벡터 펜 화면 (pen.html) ===== */
  const penHtml = fs.readFileSync(path.join(ROOT, 'pen.html'), 'utf8');
  const errors = [], posted = [];
  const pdom = new JSDOM(penHtml, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/pen.html',
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { }), set: (t, k, v) => { t[k] = v; return true; } });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new Blob(['png'], { type: 'image/png' })); };
      w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 500 });
      w.HTMLCanvasElement.prototype.setPointerCapture = () => { };
      w.NDX = NDX; w.JSZip = zipShim(); w.Blob = globalThis.Blob;
      w.addEventListener('message', e => posted.push(e.data));
    },
  });
  const pw = pdom.window, pe = s => pw.eval(s), $p = s => pw.document.querySelector(s);
  pw.addEventListener('error', e => errors.push(e.message));
  await wait(100);
  ok(errors.length === 0, '펜 화면: 스크립트 오류 없음 ' + errors.join('|'));
  ok([...pw.document.querySelectorAll('button')].every(b => b.dataset.tip) && $p('[data-tool="gpen"]').textContent === 'G펜' && $p('[data-k="color"]').dataset.tip, '펜 화면: 모든 버튼·조절기 말풍선, 한국어');
  const ptr = (type, x, y, o = {}) => {
    const e = new pw.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 });
    Object.defineProperties(e, { pointerId: { value: o.id ?? 1 }, pointerType: { value: o.type ?? 'pen' }, pressure: { value: o.p ?? 0.7 } });
    $p('#view').dispatchEvent(e);
  };
  const draw = (x0, y0, x1, y1, o) => { ptr('pointerdown', x0, y0, o); ptr('pointermove', (x0 + x1) / 2, (y0 + y1) / 2, o); ptr('pointermove', x1, y1, o); ptr('pointerup', x1, y1, o); };
  draw(10, 10, 200, 200);
  ok(pe('active.strokes.length') === 1 && pe('active.strokes[0].pts.length') === 3 && pe('active.strokes[0].pts[0].p') === 0.7 && pe('active.strokes[0].pts[2].x') === 400, '펜으로 그리면 획 하나 (필압, 화면 → 캔버스 좌표)');
  ok(pe('active.strokes[0].brush') === 'gpen' && pe('active.strokes[0].color') === '#1a1a1a', '처음 붓은 G펜');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '3' }));
  draw(10, 300, 390, 300);
  ok(pe('active.strokes[1].brush') === 'marker' && $p('[data-tool="marker"]').classList.contains('on'), '숫자 3 = 마커');
  draw(150, 290, 150, 310, { type: 'touch', id: 5 });
  ok(pe('active.strokes.length') === 2, '펜을 쓰는 중에는 손바닥(터치)으로 그려지지 않음');
  $p('[data-tool="strokeEraser"]').click();
  ptr('pointerdown', 200, 300); ptr('pointerup', 200, 300);
  ok(pe('active.strokes.length') === 1 && pe('active.strokes[0].brush') === 'gpen', '획 지우개: 닿은 마커 획만 통째로 지움');
  $p('#undo').click();
  ok(pe('active.strokes.length') === 2, '되돌리기');
  $p('#redo').click();
  ok(pe('active.strokes.length') === 1, '다시 하기');
  // 두 손가락 톡 = 되돌리기
  ptr('pointerdown', 50, 50, { type: 'touch', id: 7 }); ptr('pointerdown', 80, 50, { type: 'touch', id: 8 });
  ptr('pointerup', 50, 50, { type: 'touch', id: 7 }); ptr('pointerup', 80, 50, { type: 'touch', id: 8 });
  ok(pe('active.strokes.length') === 2, '두 손가락 톡 = 되돌리기');
  $p('#done').click(); await wait(300);
  const doneMsg = posted.find(m => m && m.type === 'nado-draw-done');
  ok(doneMsg && doneMsg.png && doneMsg.ndx, '[완료]: 나도그림 파일과 미리보기를 보냄');
  const back = await NDX.readNdx(JSZip, await doneMsg.ndx.arrayBuffer(), 'uint8array');
  ok(back.layers.map(l => `${l.name}:${l.kind}`).join(',') === '선화:strokes,배경:raster' && back.layers[0].strokes.length === 2 && back.layers[0].strokes[0].pts[0].t === 0, '완료한 파일: 선화(획 2개, 시간 포함) + 배경');

  // 이모지 아이콘 금지: 단색 선 그림(SVG)
  ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(penHtml) && $p('#ldel svg') && $p('#llist .eye svg') && $p('#llist .raster .lname svg'), '펜 화면: 이모지 없이 선 아이콘 (눈·그림 레이어·지우기)');
  // 스포이트: 6 또는 Alt 누른 채 누르기 → 색을 집고, 쓰던 펜으로 돌아감
  pe("vctx.getImageData = () => ({ data: [200, 16, 32, 255] })");
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '6' }));
  ok(pe('tool') === 'picker' && $p('[data-tool="picker"]').dataset.tip.startsWith('스포이트'), '숫자 6 = 스포이트 (말풍선)');
  const nStrokes = pe('active.strokes.length');
  ptr('pointerdown', 100, 100); ptr('pointerup', 100, 100);
  ok(pe('color.value') === '#c81020' && pe('tool') === 'gpen' && pe('active.strokes.length') === nStrokes, '스포이트로 색을 집고 G펜으로 돌아감 (획은 안 생김)');
  pe("vctx.getImageData = () => ({ data: [0, 0, 255, 255] })");
  { const e = new pw.MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true, button: 0, altKey: true }); Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'pen' }, pressure: { value: 0.7 } }); $p('#view').dispatchEvent(e); ptr('pointerup', 50, 50); }
  ok(pe('color.value') === '#0000ff' && pe('active.strokes.length') === nStrokes, 'Alt 누른 채 누르기 = 스포이트');
  pe("vctx.getImageData = () => ({ data: [0, 0, 0, 0] })"); pe("setTool('picker')"); ptr('pointerdown', 100, 100); ptr('pointerup', 100, 100);
  ok(pe('color.value') === '#ffffff' && pe('tool') === 'gpen', '스포이트: 빈 곳은 종이 흰색을 집음');
  pe("vctx.getImageData = () => ({ data: [255, 0, 0, 128] })"); pe("setTool('picker')"); ptr('pointerdown', 100, 100); ptr('pointerup', 100, 100);
  ok(pe('color.value') === '#ff7f7f', '스포이트: 반투명은 화면에 보이는 색 (흰 종이 위)');
  // 목록 상자(톤 종류)에 쓴 글자는 단축키가 아님, 스페이스를 누른 채 창을 떠나면 손 도구 풀림
  $p('#toneKind').dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'g', bubbles: true }));
  ok(pe('tool') === 'gpen', '목록 상자에서 누른 글자는 도구를 바꾸지 않음');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: ' ' })); pw.dispatchEvent(new pw.Event('blur'));
  ok(!pe('spaceDown') && !$p('#stage').classList.contains('pan'), '스페이스를 누른 채 다른 창으로 가도 손 도구가 풀림');
  pe("color.value = '#1a1a1a'");
  // [ ] = 굵기
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: ']' }));
  ok(+pe('size.value') === 1.3 && $p('#msg').textContent === '굵기 1.3배', '] = 굵게 (알림)');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '[' })); pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '[' }));
  ok(+pe('size.value') === 0.8, '[ = 가늘게');
  pe("size.value = '1'");
  // 채우기 (7): 선으로 둘러싼 곳을 밑색 레이어에 칠함 — 가짜 캔버스 픽셀: 가로 120~180에 세로 선 두 줄
  pe(`window.__px = (x, y, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = x + i; if (X === 120 || X === 121 || X === 180 || X === 181) d[(j * w + i) * 4 + 3] = 255; } return { data: d, width: w, height: h }; };
    vctx.getImageData = window.__px; vctx.putImageData = (id, x, y) => { window.__put = { id, x, y }; };`);
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '7' }));
  ok(pe('tool') === 'fill' && $p('[data-tool="fill"]').dataset.tip.startsWith('채우기 (7)'), '숫자 7 = 채우기 (말풍선)');
  const nl = pe('layers.length'), act = pe('active.name');
  pe("color.value = '#336699'");
  ptr('pointerdown', 75, 100); ptr('pointerup', 75, 100); // 캔버스 x 150 = 두 선 사이
  ok(pe('layers.length') === nl + 1 && pe('layers[layers.indexOf(active) + 1].name') === '밑색' && pe('layers[layers.indexOf(active) + 1].kind') === 'raster' && pe('active.name') === act, '획 레이어를 고른 채 채우면 바로 아래에 밑색 레이어 (선화는 계속 고른 채)');
  const put = pe('window.__put');
  ok(put && put.x === 120 && put.id.width === 62 && put.id.data[(0 * 62 + 30) * 4] === 0x33 && put.id.data[(0 * 62 + 30) * 4 + 2] === 0x99 && put.id.data[(0 * 62 + 30) * 4 + 3] === 255 && put.id.data[3] === 255 && put.id.data[(0 * 62 + 61) * 4 + 3] === 255, '두 선 사이를 지금 색으로 칠하고, 선 밑까지 2px 넓혀 흰 틈이 없음');
  ok(pe('penPrefs.recent[0]') === '#336699' && $p('#swatches button').dataset.tip.startsWith('최근 색 #336699'), '칠한 색이 최근 색 팔레트에 (말풍선)');
  ptr('pointerdown', 75, 150); ptr('pointerup', 75, 150);
  ok(pe('layers.length') === nl + 1, '한 번 더 칠하면 같은 밑색 레이어에');
  const flatsImg = pe('layers[layers.indexOf(active) + 1].img');
  $p('#undo').click();
  ok(pe('layers.length') === nl + 1 && pe('layers[layers.indexOf(active) + 1].img') !== flatsImg, '되돌리기: 칠하기 전 그림으로');
  $p('#undo').click();
  ok(pe('layers.length') === nl, '되돌리기: 밑색 레이어도 사라짐');
  ptr('pointerdown', 60, 100); ptr('pointerup', 60, 100); // 캔버스 x 120 = 선 위
  ok(!$p('#alert').hidden && $p('#alert-h').textContent === '선 위를 눌렀어요' && pe('layers.length') === nl, '선 위를 누르면 가운데 창으로 안내, 칠하지 않음');
  $p('#alert-ok').click();
  // 스크린톤 (T): 같은 곳을 망점으로, 그림 레이어 「톤」에 (선화 바로 아래, 밑색보다 위)
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 't' }));
  ok(pe('tool') === 'tone' && $p('[data-tool="tone"]').dataset.tip.startsWith('스크린톤 (T)') && !$p('#opt-toneKind').hidden && !$p('#opt-gap').hidden && $p('#toneKind').options[0].textContent === '점', 'T = 스크린톤 (말풍선, 위 막대에 무늬·간격·진하기·틈 막기)');
  ptr('pointerdown', 75, 100); ptr('pointerup', 75, 100); // 밑색 먼저
  pe('setTool("fill")'); ptr('pointerdown', 75, 100); ptr('pointerup', 75, 100); pe('setTool("tone")');
  ptr('pointerdown', 75, 100); ptr('pointerup', 75, 100);
  const tput = pe('window.__put'), ta = []; for (let i = 0; i < 62; i++) ta.push(tput.id.data[(5 * 62 + i) * 4 + 3]);
  ok(pe('layers[layers.indexOf(active) + 1].name') === '톤' && pe('layers[layers.indexOf(active) + 2].name') === '밑색' && ta.some(a => a === 0) && ta.some(a => a === 255), '톤은 선화 바로 아래 「톤」 레이어에 점 무늬로 (밑색보다 위)');
  $p('#toneDen').value = '50'; $p('#toneDen').dispatchEvent(new pw.Event('input'));
  $p('#toneKind').value = 'line'; $p('#toneKind').dispatchEvent(new pw.Event('change'));
  ok($p('#toneDenv').textContent === '50%' && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).toneKind === 'line' && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).toneDen === 50, '톤 무늬·진하기는 기억');
  $p('#toneDen').value = '30'; $p('#toneDen').dispatchEvent(new pw.Event('input'));
  $p('#toneKind').value = 'dot'; $p('#toneKind').dispatchEvent(new pw.Event('change'));
  for (let k = 0; k < 3; k++) $p('#undo').click();
  ok(pe('layers.length') === nl, '되돌리면 톤·밑색 레이어가 사라짐');
  // 참고 그림 (R): 떠 있는 작은 창. 나도그림 파일에는 안 들어감
  ok($p('#ref').hidden && $p('#rref').dataset.tip.startsWith('참고 그림 (R)') && $p('#rref svg') && $p('#rbody').dataset.tip && $p('#rsize').dataset.tip && $p('#rflip svg'), '참고 그림 버튼(말풍선·선 아이콘), 창은 처음엔 닫힘');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'r' }));
  ok(!$p('#ref').hidden && $p('#rref').classList.contains('on') && !$p('#rempty').hidden && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).ref.on === true, 'R = 참고 그림 창 열기 (빈 창 안내, 기억)');
  pw.createImageBitmap = async () => ({ width: 300, height: 600 });
  pe('setRef(new Blob(["x"], { type: "image/png" }))'); await wait(20);
  ok(pe('refHas') && $p('#rempty').hidden && !$p('#rimg').hidden && $p('#rimg').width === 300 && /scale/.test($p('#rimg').style.transform), '그림을 열면 창에 맞춰 보임');
  pe('setRef(new Blob(["x"], { type: "text/plain" }))'); await wait(20);
  ok(!$p('#alert').hidden && $p('#alert-h').textContent === '참고 그림을 열지 못했어요' && pe('refHas'), '그림이 아닌 파일은 가운데 창으로 안내 (전 그림은 그대로)');
  $p('#alert-ok').click();
  $p('#rflip').click();
  ok($p('#rflip').classList.contains('on') && /scaleX\(-1\)/.test($p('#rimg').style.transform), '좌우 뒤집어 보기');
  pe('refC.getContext = () => ({ getImageData: () => ({ data: [10, 200, 30, 255] }), drawImage() { } })');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '6' }));
  { const e = new pw.MouseEvent('pointerdown', { clientX: 130, clientY: 100, bubbles: true, button: 0 }); Object.defineProperties(e, { pointerId: { value: 3 }, pointerType: { value: 'mouse' } }); $p('#rbody').dispatchEvent(e); }
  ok(pe('color.value') === '#0ac81e' && pe('tool') === 'tone' && $p('#swatches button').dataset.tip.startsWith('최근 색 #0ac81e'), '스포이트로 참고 그림의 색을 집고 쓰던 도구로 돌아감 (최근 색에도)');
  pe('penPrefs.recent.shift(); renderSwatches()');
  pe("color.value = '#1a1a1a'");
  $p('#rclose').click();
  ok($p('#ref').hidden && !$p('#rref').classList.contains('on') && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).ref.on === false && pe('layers.length') === nl, '닫기 (그림 레이어는 그대로, 기억)');
  // 혼합 모드·클리핑: 레이어 창 아래
  ok($p('#lblend').options.length === 8 && $p('#lblend').options[1].textContent === '곱하기' && $p('[data-k="lblend"]').dataset.tip.startsWith('혼합 모드') && $p('#lclip').dataset.tip.startsWith('클리핑') && $p('#lblend').value === 'src-over', '혼합 모드 8가지(한국어)·클리핑 버튼 (말풍선)');
  const lname0 = pe('active.name');
  $p('#ladd').click();
  $p('#lclip').click();
  $p('#lblend').value = 'multiply'; $p('#lblend').dispatchEvent(new pw.Event('change'));
  ok(pe('active.clip') === true && pe('active.blend') === 'multiply' && $p('.lrow.on').classList.contains('clip') && $p('.lrow.on svg.cl') && $p('.lrow.on .bm').textContent === '곱하기' && $p('#lclip').classList.contains('on'), '새 레이어에 클리핑·곱하기 (레이어 줄에 표시)');
  ok(pe('scratchC.length') === 2 && pe('scratchC[0].width') === pe('W'), '클리핑 묶음은 임시 캔버스에 합쳐 그림');
  $p('#done').disabled = false; posted.length = 0; $p('#done').click(); await wait(300);
  { const m = posted.find(x => x && x.type === 'nado-draw-done'), d = m && await NDX.readNdx(JSZip, await m.ndx.arrayBuffer(), 'uint8array');
    ok(d && d.layers[0].clip === true && d.layers[0].blend === 'multiply' && d.layers.slice(1).every(l => !l.clip && l.blend === 'src-over'), '[완료]한 파일에 클리핑·혼합 모드가 남음'); }
  $p('#undo').click();
  ok(pe('active.clip') === true && !pe('active.blend'), '되돌리기: 혼합 모드');
  $p('#undo').click();
  ok(!pe('active.clip'), '되돌리기: 클리핑');
  $p('#undo').click();
  ok(pe('layers.length') === nl && pe('active.name') === lname0, '되돌리기: 새 레이어도 사라짐');
  $p('#done').disabled = false;
  // 필압 곡선: 펜 필압만 바꿔 저장, 마우스는 그대로
  ok(NDX.pressCurve(0.7, 0) === 0.7 && NDX.pressCurve(0.5, 5) > 0.75 && NDX.pressCurve(0.5, -5) < 0.15 && NDX.pressCurve(1, 5) === 1 && NDX.pressCurve(0, -5) === 0 && NDX.pressCurve(2, 3) === 1, '필압 곡선: 0은 그대로, +는 살짝 눌러도 세게, −는 세게 눌러야, 끝(0·1)은 그대로');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '1' }));
  ok(!$p('#opt-press').hidden && $p('[data-k="press"]').dataset.tip.startsWith('필압 곡선') && $p('#presst').textContent === '보통' && /^M3\.0,21\.0L/.test($p('#pressv .pc').getAttribute('d')), '펜 도구엔 위 막대에 필압 (말풍선, 0은 보통, 곡선 그림)');
  $p('#press').value = '5'; $p('#press').dispatchEvent(new pw.Event('input'));
  const nP = pe('active.strokes.length'), rec0 = pe('JSON.stringify(penPrefs.recent)');
  draw(10, 400, 100, 400);
  ok(Math.abs(pe(`active.strokes[${nP}].pts[0].p`) - NDX.pressCurve(0.7, 5)) < 0.01 && $p('#presst').textContent === '+5' && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).press === 5, '필압 +5: 저장되는 필압이 곡선을 거침 (기억)');
  draw(10, 420, 100, 420, { type: 'mouse' });
  ok(pe(`active.strokes[${nP + 1}].pts[0].p`) === 0.6, '마우스는 필압 곡선과 상관없음');
  $p('#undo').click(); $p('#undo').click();
  $p('#press').value = '0'; $p('#press').dispatchEvent(new pw.Event('input')); pe('penPrefs.recent = ' + rec0 + '; renderSwatches()');
  pe('setTool("fill")');
  ok($p('#opt-press').hidden, '채우기엔 필압 조절이 안 보임');
  // 원근 자: 소실점 1·2개, 긋기 시작한 방향에 가장 가까운 선
  { const one = { kind: 'persp', vps: [{ x: 400, y: 300 }] }, a = { x: 100, y: 500 };
    const f = NDX.perspPick(one, a, { x: 130, y: 480 }), v = NDX.perspPick(one, a, { x: 101, y: 600 }), h = NDX.perspPick(one, a, { x: 200, y: 503 });
    ok(f.kind === 'focus' && f.c.x === 400 && v.kind === 'speed' && Math.abs(v.b.x) < 1e-9 && v.b.y === 1 && h.kind === 'speed' && h.b.x === 1 && h.b.y === 0 && f.ux === undefined, '원근 자 1점: 소실점 쪽·세로·가로 중 가까운 선');
    const two = { kind: 'persp', vps: [{ x: -200, y: 300 }, { x: 1000, y: 300 }] }, b = { x: 400, y: 500 };
    const r = NDX.perspPick(two, b, { x: 500, y: 490 }), l = NDX.perspPick(two, b, { x: 300, y: 490 }), up = NDX.perspPick(two, b, { x: 403, y: 380 }), hz = NDX.perspPick(two, b, { x: 500, y: 500 });
    ok(r.c.x === 1000 && l.c.x === -200 && up.kind === 'speed' && hz.kind === 'focus' && NDX.perspPick(one, { x: 400, y: 300 }, { x: 500, y: 300 }).kind === 'speed', '원근 자 2점: 두 소실점·세로선 (가로선 없음), 소실점 위에서 시작하면 그 소실점은 빼고'); }
  const recP = pe('JSON.stringify(penPrefs.recent)'), nS = pe('active.strokes.length');
  $p('#rpersp').click();
  ok(pe('rulerSet') === 'persp' && $p('#rpersp').dataset.tip.startsWith('원근 자') && $p('#rpersp svg') && $p('#msg').textContent.startsWith('첫 번째 소실점'), '원근 자 버튼: 소실점 놓기 (말풍선·선 아이콘·안내)');
  ptr('pointerdown', 200, 150); ptr('pointerup', 200, 150);
  ok(pe('perspPts.length') === 1 && $p('#msg').textContent.startsWith('두 번째 소실점') && $p('#selui .hz'), '소실점 하나: 지평선 보이고 두 번째를 기다림');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'Enter' }));
  ok(pe('ruler.kind') === 'persp' && pe('ruler.vps.length') === 1 && !pe('rulerSet') && $p('#rpersp').classList.contains('on'), 'Enter = 1점 투시로 켬');
  draw(50, 250, 150, 200);
  { const s = pe(`JSON.stringify(active.strokes[${nS}].pts)`), P = JSON.parse(s), e = P[P.length - 1];
    ok(Math.abs((e.x - 400) * (500 - 300) - (e.y - 300) * (100 - 400)) < 300 && P[0].x === 100 && P[0].y === 500, '원근 자: 획이 소실점을 향하는 곧은 선'); }
  draw(50, 250, 53, 350);
  ok(pe(`active.strokes[${nS + 1}].pts.every(p => p.x === 100)`), '원근 자: 아래로 그으면 세로선');
  $p('#rpersp').click();
  ok(!pe('ruler') && !$p('#rpersp').classList.contains('on'), '다시 누르면 끔');
  $p('#rpersp').click(); ptr('pointerdown', 0, 150); ptr('pointerup', 0, 150); ptr('pointerdown', 2, 150); ptr('pointerup', 2, 150); ptr('pointerdown', 400, 140); ptr('pointerup', 400, 140);
  ok(pe('ruler.kind') === 'persp' && pe('ruler.vps.length') === 2 && pe('ruler.vps[1].x') === 800, '두 번째 소실점을 누르면 2점 투시 (첫 점에 너무 가까운 누름은 무시)');
  $p('#rpersp').click();
  $p('#undo').click(); $p('#undo').click(); pe('penPrefs.recent = ' + recP + '; renderSwatches()');
  ok(pe('active.strokes.length') === nS, '원근 자 시험 획 되돌림');
  // 좌우 대칭 자: 축을 놓고, 한 번 그으면 건너편 획도 함께 (되돌리기 한 번에 둘 다)
  $p('#rsym').click();
  ok(pe('rulerSet') === 'sym' && $p('#rsym').dataset.tip.startsWith('좌우 대칭 자') && $p('#rsym svg') && $p('#msg').textContent.startsWith('대칭 축이') && $p('#rsym').classList.contains('on'), '좌우 대칭 자 버튼: 축 놓기 (말풍선·아이콘·안내)');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'Enter' }));
  ok(pe('symX') === 400 && !pe('rulerSet') && $p('#selui .sym') && $p('#rsym').classList.contains('on'), 'Enter = 그림 한가운데가 축, 축 선 표시');
  draw(50, 250, 150, 200);
  { const A = JSON.parse(pe(`JSON.stringify(active.strokes[${nS}].pts)`)), B = JSON.parse(pe(`JSON.stringify(active.strokes[${nS + 1}].pts)`));
    ok(pe('active.strokes.length') === nS + 2 && A.length === B.length && A.every((p, i) => Math.abs(B[i].x - (800 - p.x)) < 0.11 && B[i].y === p.y && B[i].p === p.p), '대칭: 축 건너편에 거울 획 (같은 높이·필압)'); }
  $p('#undo').click();
  ok(pe('active.strokes.length') === nS, '대칭 획 둘을 되돌리기 한 번에');
  $p('#rpersp').click(); pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'Escape' }));
  ok(pe('symX') === 400 && !pe('ruler'), '다른 자를 놓다 그만둬도 대칭은 그대로');
  $p('#rsym').click();
  ok(pe('symX') === null && !$p('#selui .sym') && !$p('#rsym').classList.contains('on'), '대칭: 다시 누르면 끔');
  $p('#rsym').click(); ptr('pointerdown', 100, 150); ptr('pointerup', 100, 150);
  ok(pe('symX') === 200 && pe('active.strokes.length') === nS, '대칭: 누른 곳이 축 (그 누름은 획이 아님)');
  $p('#rsym').click(); pe('penPrefs.recent = ' + recP + '; renderSwatches()');
  // 레이어 잠금: 잠긴 레이어엔 그리지 못하고 가운데 창으로 알림, 투명 잠금은 새 획에 atop
  ok($p('#llock').dataset.tip.startsWith('레이어 잠금') && $p('#lalock').dataset.tip.startsWith('투명 부분 잠금') && $p('#llock').textContent === '잠금', '잠금·투명 잠금 버튼 (말풍선)');
  $p('#llock').click();
  ok(pe('active.lock') === true && $p('#llock').classList.contains('on') && $p('.lrow.on svg.lk') && $p('#msg').textContent === '레이어를 잠갔어요', '잠금: 레이어 줄에 자물쇠');
  draw(50, 250, 150, 200);
  ok(!$p('#alert').hidden && $p('#alert-h').textContent === '잠긴 레이어예요' && $p('#alert-p').textContent.includes(pe('active.name')) && pe('active.strokes.length') === nS, '잠긴 레이어에 그리면 가운데 창으로 알리고 그리지 않음');
  $p('#alert-ok').click();
  pe("setTool('select')"); ptr('pointerdown', 20, 20); ptr('pointerup', 20, 20);
  ok(!$p('#alert').hidden && !pe('sel') && !pe('selDrag'), '잠긴 레이어는 고르기도 막음'); $p('#alert-ok').click(); pe("setTool('gpen')");
  $p('#llock').click();
  ok(!pe('active.lock') && !$p('.lrow.on svg.lk') && !$p('#llock').classList.contains('on'), '다시 누르면 잠금 풂');
  $p('#lalock').click(); draw(50, 250, 150, 200);
  ok(pe('active.alphaLock') === true && pe(`active.strokes[${nS}].atop`) === true && $p('.lrow.on svg.lk') && $p('#lalock').classList.contains('on'), '투명 잠금: 새 획에 atop (점선 자물쇠)');
  $p('#undo').click(); $p('#lalock').click(); pe('penPrefs.recent = ' + recP + '; renderSwatches()');
  ok(!pe('active.alphaLock') && pe('active.strokes.length') === nS && !$p('.lrow.on svg.lk'), '투명 잠금 끔·시험 획 되돌림');
  // 그라데이션: 끌어서 방향을 정하고 손을 떼면 밑색 레이어에 칠함 (짧으면 안내만)
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'g' }));
  ok(pe('tool') === 'grad' && $p('[data-tool="grad"]').dataset.tip.startsWith('그라데이션 (G)') && !$p('#opt-gkind').hidden && !$p('#opt-gend').hidden && !$p('#opt-gfade').hidden && !$p('#opt-gap').hidden && !$p('#opt-color').hidden && $p('#gkind').options[1].textContent === '원형' && $p('[data-k="gfade"]').dataset.tip.startsWith('끝은 투명'), '그라데이션 도구 (G): 모양·끝 색·끝은 투명·틈 막기 (말풍선)');
  { const nl = pe('layers.length'), u = pe('undoStack.length');
    ptr('pointerdown', 100, 100); ptr('pointermove', 101, 100);
    ok(pe('gradDrag') && $p('#selui .rulec'), '끄는 동안 방향 선 표시');
    ptr('pointerup', 101, 100);
    ok(!pe('gradDrag') && pe('layers.length') === nl && pe('undoStack.length') === u && $p('#msg').textContent.startsWith('조금 더 길게'), '너무 짧게 끌면 칠하지 않고 안내');
    $p('#gfade').click();
    ok($p('#gend').disabled && pe('penPrefs.gfade') === true, '끝은 투명: 끝 색 칸이 꺼지고 설정에 기억');
    $p('#gfade').click();
    ptr('pointerdown', 20, 20); ptr('pointermove', 200, 20); ptr('pointerup', 200, 20);
    ok(pe('undoStack.length') === u + 1 && pe('layers.some(l => l.kind === "raster" && l.name === "밑색" && l.img)'), '끌고 떼면 밑색 레이어에 그라데이션');
    $p('#undo').click();
    ok(pe('layers.length') === nl && pe('undoStack.length') === u, '그라데이션도 되돌리기 한 번에'); }
  pe("setTool('gpen')"); pe('penPrefs.recent = ' + recP + '; renderSwatches()');
  // 레이어 마스크: 펜 = 가리기, 지우개 = 다시 보이기, 획은 남지 않고 마스크만 바뀜, 되돌리기
  { const u = pe('undoStack.length');
    ok($p('#lmask').dataset.tip.startsWith('레이어 마스크') && $p('#lmaskdel').dataset.tip.startsWith('마스크 빼기') && $p('#lmaskdel').disabled && !pe('active.mask'), '마스크 버튼 (말풍선), 처음엔 마스크 없음');
    $p('#lmask').click();
    ok(pe('!!active.mask') && pe('maskOn()') && $p('#lmask').classList.contains('on') && $p('.lrow.on svg.mk.on') && !$p('#lmaskdel').disabled && $p('#msg').textContent.startsWith('마스크를 고치는 중') && pe('undoStack.length') === u + 1, '마스크를 붙이고 고치기 켬 (레이어 줄에 표시)');
    pe('window.__m0 = active.mask');
    draw(50, 250, 150, 200);
    ok(pe('active.strokes.length') === nS && pe('active.mask !== window.__m0') && pe('undoStack.length') === u + 2 && !pe('live.mask'), '마스크에 칠하면 획은 남지 않고 마스크만 바뀜');
    pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '4' })); draw(50, 250, 150, 200);
    ok(pe('active.strokes.length') === nS && pe('undoStack.length') === u + 3, '지우개로 마스크를 지우면 다시 보이기 (획 안 남음)');
    pe("setTool('select')"); ptr('pointerdown', 20, 20); ptr('pointerup', 20, 20);
    ok(!$p('#alert').hidden && $p('#alert-h').textContent === '마스크에는 쓸 수 없는 도구예요' && !pe('sel'), '마스크를 고치는 동안 고르기는 가운데 창으로 안내');
    $p('#alert-ok').click(); pe("setTool('gpen')");
    $p('#undo').click(); $p('#undo').click();
    ok(pe('active.mask === window.__m0'), '마스크 칠하기도 되돌리기');
    $p('#lmask').click();
    ok(!pe('maskOn()') && pe('!!active.mask') && !$p('.lrow.on svg.mk.on') && $p('.lrow.on svg.mk') && $p('#msg').textContent.startsWith('레이어 그림을'), '다시 누르면 레이어 그림 고치기로 (마스크는 그대로)');
    draw(50, 250, 150, 200);
    ok(pe('active.strokes.length') === nS + 1, '레이어 그림 고치기: 보통 획'); $p('#undo').click();
    $p('#lmaskdel').click();
    ok(!pe('active.mask') && $p('#lmaskdel').disabled && !$p('.lrow.on svg.mk'), '마스크 빼기');
    $p('#undo').click();
    ok(pe('active.mask === window.__m0'), '마스크 빼기도 되돌리기');
    $p('#undo').click();
    ok(!pe('active.mask') && pe('undoStack.length') === u, '마스크 붙이기까지 되돌림');
    const bg = pe('layers.findIndex(l => l.kind === "raster")'), keep = pe('layers.indexOf(active)');
    pe(`active = layers[${bg}]; renderLayers()`); $p('#lmask').click(); draw(50, 250, 150, 200);
    ok($p('#alert').hidden && pe('!!active.mask && active.mask !== window.__m0') && pe('undoStack.length') === u + 2, '그림 레이어(배경)에도 마스크로 가릴 수 있음');
    $p('#undo').click(); $p('#undo').click(); pe(`maskEdit = false; active = layers[${keep}]; renderLayers()`);
    ok(pe('undoStack.length') === u && !pe('layers.some(l => l.mask)'), '마스크 시험 되돌림'); }
  // 복제·아래와 합치기·폴더
  { const u = pe('undoStack.length'), nl = pe('layers.length'), nm0 = pe('active.name');
    ok(['ldup', 'lmerge', 'lfold', 'lunfold'].every(id => $p('#' + id).dataset.tip) && $p('#lmerge').dataset.tip.startsWith('아래 레이어와 합치기') && $p('#lfold').dataset.tip.startsWith('폴더로 묶기'), '복제·합치기·폴더 버튼 (말풍선)');
    $p('#ldup').click();
    ok(pe('layers.length') === nl + 1 && pe('active.name') === nm0 + ' 복사' && pe('active.strokes === layers[layers.indexOf(active) + 1].strokes'), '복제: 바로 위에 같은 레이어');
    $p('#undo').click();
    ok(pe('layers.length') === nl && pe('active.name') === nm0, '복제 되돌림');
    $p('#ladd').click(); draw(50, 250, 150, 200);
    ok(pe('layers.length') === nl + 1 && pe('active.strokes.length') === 1, '합치기 시험: 새 레이어에 한 획');
    $p('#lmerge').click();
    ok(pe('layers.length') === nl && pe('active.kind') === 'strokes' && pe('active.name') === nm0 && pe('active.strokes.length') === nS + 1 && $p('#alert').hidden, '획 레이어끼리: 획 그대로 합침 (계속 펜으로)');
    $p('#undo').click();
    ok(pe('layers.length') === nl + 1 && pe('active.strokes.length') === 1, '합치기 되돌림');
    pe('active.opacity = 0.5'); $p('#lmerge').click();
    ok(!$p('#alert').hidden && pe('active.kind') === 'raster', '위 레이어 투명도가 있으면 획으로 나누지 않고 그림 레이어로 합침 (겹친 곳이 진해지지 않게)');
    $p('#alert-ok').click(); $p('#undo').click(); pe('active.opacity = 1');
    ok(pe('layers.length') === nl + 1 && pe('active.strokes.length') === 1, '투명도 합치기 되돌림');
    pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '4' })); draw(50, 250, 150, 200); pe("setTool('gpen')");
    $p('#lmerge').click();
    ok(!$p('#alert').hidden && $p('#alert-h').textContent === '그림 레이어로 합쳤어요' && pe('active.kind') === 'raster' && pe('layers.length') === nl, '지우개 획이 있으면 그림 레이어로 합치고 가운데 창으로 알림');
    $p('#alert-ok').click(); $p('#undo').click(); $p('#undo').click(); $p('#undo').click(); $p('#undo').click();
    ok(pe('layers.length') === nl && pe('active.name') === nm0 && pe('undoStack.length') === u, '합치기 시험 되돌림');
    $p('#lfold').click();
    ok(pe('!!active.folder') && pe('active.folder.name') === '폴더 1' && $p('.lrow.fold') && $p('.lrow.on').classList.contains('infold') && $p('#lfold').disabled && !$p('#lunfold').disabled && $p('.lrow.fold .fb').dataset.tip.startsWith('폴더 접기'), '폴더로 묶기: 폴더 줄과 들여 쓴 레이어 줄');
    const rows = $p('#llist').children.length;
    $p('.lrow.fold .fb').click();
    ok($p('#llist').children.length === rows - 1 && pe('active.folder.collapsed') === true, '폴더 접기: 안의 레이어 줄을 숨김');
    $p('.lrow.fold .fb').click();
    $p('.lrow.fold .eye').click();
    ok(pe('hiddenL(active)') && pe('active.visible') !== false, '폴더 숨기기: 안의 레이어도 숨은 것으로');
    draw(50, 250, 150, 200);
    ok(!$p('#alert').hidden && $p('#alert-h').textContent === '숨긴 레이어에는 그릴 수 없어요' && pe('active.strokes.length') === nS, '숨긴 폴더 안에는 그리지 않음 (가운데 창)');
    $p('#alert-ok').click(); $p('#undo').click();
    ok(!pe('hiddenL(active)'), '폴더 숨기기도 되돌리기');
    ok(pe("(() => { const i = layers.indexOf(active), x = { name: '시험칸', kind: 'raster', folder: { name: 'h', visible: false } }; layers.splice(i + 1, 0, x); const r = rasterFind('시험칸'); layers.splice(i + 1, 1); return r === null; })()"), '숨긴 폴더 안의 그림 레이어에는 채우기를 하지 않음');
    ok(pe("(() => { const l = rasterBelow('시험칸2'), r = l.folder === layers[layers.indexOf(l) - 1].folder; layers.splice(layers.indexOf(l), 1); return r; })()"), '채우기로 새로 만든 그림 레이어는 바로 위와 같은 폴더에 (폴더가 갈라지지 않음)');
    $p('#ladd').click();
    ok(pe('active.folder === layers[layers.indexOf(active) + 1].folder'), '폴더 안에서 새 레이어는 같은 폴더에');
    const f0 = pe('layers.indexOf(active)'); pe('window.__f = active.folder');
    $p('#lup').click();
    ok(!pe('active.folder') && pe('layers.indexOf(active)') === f0, '폴더 끝에서 [위로] = 폴더 밖으로 (자리는 그대로)');
    $p('#ldown').click();
    ok(pe('active.folder === window.__f'), '폴더 옆에서 [아래로] = 다시 폴더 안으로');
    $p('.lrow.fold .fb').click();
    ok($p('.lrow.fold').classList.contains('on') && !$p('.lrow.on:not(.fold)'), '접힌 폴더 안의 레이어를 고르고 있으면 폴더 줄을 강조');
    $p('#lup').click(); ok(!pe('active.folder') && $p('.lrow.on:not(.fold)'), '접힌 폴더에서 나오면 그 레이어 줄이 보임');
    $p('#ldown').click();
    ok(pe('active.folder === window.__f') && !pe('window.__f.collapsed') && $p('.lrow.on:not(.fold)'), '접힌 폴더로 옮기면 폴더를 펼쳐 고른 레이어가 보임');
    $p('.lrow.fold .fb').click(); $p('#ladd').click();
    ok(!pe('window.__f.collapsed') && $p('.lrow.on:not(.fold)'), '접힌 폴더 안에 새 레이어를 만들면 펼쳐서 보임'); $p('#undo').click();
    $p('#lunfold').click();
    ok(!pe('layers.some(l => l.folder)') && !$p('.lrow.fold'), '폴더 풀기');
    while (pe('undoStack.length') > u) $p('#undo').click();
    ok(!pe('layers.some(l => l.folder)') && pe('layers.length') === nl, '폴더 시험 되돌림'); }
  // 두 손가락이 닿으면 끌던 것(그라데이션·자·고른 것 옮기기)을 처음대로
  ok(pe("(() => { gradDrag = { id: 1, a: { x: 0, y: 0 }, b: { x: 9, y: 9 } }; rulerDrag = { id: 1, a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }; dropDrags(); return !gradDrag && !rulerDrag; })()"), '두 손가락: 그라데이션·자 놓기 취소');
  ok(pe("(() => { const t = { tx: 30, ty: 40, sx: 1, sy: 1, rot: 0 }, keep = sel; sel = { t, box: { x0: 0, y0: 0, x1: 10, y1: 10 }, float: makeCanvas(10, 10), kind: 'raster' }; selDrag = { id: 1, mode: 'move', p0: { x: 0, y: 0 }, t0: { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 } }; dropDrags(); const r = !selDrag && sel.t.tx === 0 && sel.t.ty === 0; sel = keep; drawSelUI(); return r; })()"), '두 손가락: 고른 것을 옮기던 중이면 옮기기 전 자리로');
  // 폴더 맨 아래 레이어의 클리핑은 바탕이 없어 그림에 효과가 없음: 레이어 창·버튼·합치기도 같은 규칙
  { const u = pe('undoStack.length');
    $p('#ladd').click(); $p('#lclip').click();
    ok(pe('clipOn(active)') && $p('.lrow.on.clip'), '클리핑 켬: 아래에 바탕이 있으면 클리핑 표시');
    $p('#lfold').click();
    ok(!pe('clipOn(active)') && !$p('.lrow.on.clip') && $p('#lclip').classList.contains('on') && !$p('#lclip').disabled, '폴더 맨 아래가 되면 클리핑 표시 없음 (켜진 것은 끌 수 있음)');
    $p('#lclip').click();
    ok(!pe('active.clip') && $p('#lclip').disabled, '폴더 맨 아래에서는 클리핑을 켤 수 없음');
    while (pe('undoStack.length') > u) $p('#undo').click(); }
  { const u = pe('undoStack.length'); $p('#ladd').click(); $p('#lmask').click(); $p('#ldel').click();
    ok(!pe('maskEdit'), '마스크를 고치다 레이어를 지우면 마스크 고치기를 끔');
    $p('#undo').click(); pe('maskEdit = true'); $p('#undo').click();
    ok(!pe('maskEdit') || pe('!!active.mask'), '되돌리기로 다른 레이어가 골라지면 마스크 고치기를 끔');
    while (pe('undoStack.length') > u) $p('#undo').click(); pe('maskEdit = false; renderLayers()'); }
  pe('penPrefs.recent = ' + recP + '; renderSwatches()');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '7' }));
  // 팔레트: 누르면 그 색으로, 지우개 중이면 G펜으로
  pe("color.value = '#000000'"); pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '4' }));
  $p('#swatches button').click();
  ok(pe('color.value') === '#336699' && pe('tool') === 'gpen' && $p('#swatches button').classList.contains('on'), '최근 색을 누르면 그 색으로 (지우개였으면 G펜으로)');
  draw(10, 470, 60, 470);
  ok(pe('penPrefs.recent[0]') === '#336699' && pe('penPrefs.recent.filter(c => c === "#336699").length') === 1, '그린 색도 팔레트에, 같은 색은 한 번만');
  $p('#undo').click();
  pe("color.value = '#1a1a1a'; vctx.getImageData = () => ({ data: [200, 16, 32, 255] }); delete vctx.putImageData");
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '1' }));
  // 손떨림 보정 (0~10): 떨리는 선을 매끈하게, 끝은 펜을 뗀 자리까지, 단계는 기억
  const stabEl = $p('#stab');
  ok($p('[data-k="stab"]').dataset.tip.startsWith('손떨림 보정 (0~10)') && $p('[data-k="stab"] span').textContent === '손떨림 보정' && stabEl.value === '0', '손떨림 보정 조절기 (말풍선, 처음엔 0)');
  const zig = (o) => { ptr('pointerdown', 20, 200, o); for (let k = 1; k <= 40; k++) ptr('pointermove', 20 + k * 8, 200 + (k % 2 ? 6 : -6), o); ptr('pointerup', 340, 200, o); };
  const wob = st => { const ys = st.pts.slice(5, 35).map(p => p.y); return Math.max(...ys) - Math.min(...ys); };
  zig();
  const raw0 = pe('active.strokes[active.strokes.length - 1]');
  ok(raw0.pts.length === 41 && wob(raw0) === 24, '보정 0: 펜 끝 그대로 (떨림 폭 24px)');
  stabEl.value = '8'; stabEl.dispatchEvent(new pw.Event('input'));
  ok($p('#stabv').textContent === '8' && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).stab === 8, '단계를 바꾸면 숫자가 보이고 기억됨');
  zig();
  const sm8 = pe('active.strokes[active.strokes.length - 1]'), lastPt = sm8.pts[sm8.pts.length - 1];
  ok(wob(sm8) < 24 / 3, `보정 8: 떨림이 크게 줄어듦 (${wob(sm8).toFixed(1)}px)`);
  ok(Math.abs(lastPt.x - 680) < 0.6 && Math.abs(lastPt.y - 388) < 0.6 && sm8.pts[0].x === 40, '보정해도 선은 펜을 댄 자리에서 시작해 뗀 자리까지 이어짐');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '4' })); zig();
  ok(pe('active.strokes[active.strokes.length - 1].pts.length') === 41, '지우개는 보정 없이 바로');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '1' }));
  for (let k = 0; k < 3; k++) $p('#undo').click();
  stabEl.value = '0'; stabEl.dispatchEvent(new pw.Event('input'));
  // 틈 막기 조절기 (말풍선, 처음엔 2, 기억)
  const gapEl = $p('#gap');
  ok($p('[data-k="gap"]').dataset.tip.startsWith('틈 막기 (0~10)') && $p('[data-k="gap"] span').textContent === '틈 막기' && gapEl.value === '2', '틈 막기 조절기 (말풍선, 처음엔 2)');
  gapEl.value = '4'; gapEl.dispatchEvent(new pw.Event('input'));
  ok($p('#gapv').textContent === '4' && JSON.parse(pw.localStorage.getItem('nado-pen-prefs')).gap === 4, '틈 막기 단계를 바꾸면 숫자가 보이고 기억됨');
  gapEl.value = '2'; gapEl.dispatchEvent(new pw.Event('input'));

  // 도구 배치: 왼쪽 세로 막대(선 아이콘 + 이름), 위 막대에는 고른 도구의 설정만
  ok($p('#tools').querySelectorAll('[data-tool]').length === 11 && $p('#tools #rfocus') && !$p('#bar [data-tool]') && [...$p('#tools').querySelectorAll('button')].every(b => b.querySelector('svg.ic') && b.querySelector('span').textContent), '도구는 왼쪽 세로 막대에 (선 아이콘 + 이름)');
  const keyP = k => pw.dispatchEvent(new pw.KeyboardEvent("keydown", { key: k }));
  const shown = () => ['color', 'size', 'stab', 'gap'].filter(k => !$p('#opt-' + k).hidden).join();
  keyP('1'); const o1 = shown(); keyP('4'); const o4 = shown(); keyP('7'); const o7 = shown(); keyP('8'); const o8 = shown(); keyP('1');
  ok(o1 === 'color,size,stab' && o4 === 'size' && o7 === 'color,gap' && o8 === '' && $p('#swatches').hidden === false, `위 막대는 고른 도구의 설정만 (펜 ${o1} / 지우개 ${o4} / 채우기 ${o7} / 선택 없음)`);

  // 선택·변형 (8 사각 선택, 9 올가미) — 화면 1px = 그림 2px
  const dragP = list => { ptr('pointerdown', ...list[0]); for (const p of list.slice(1)) ptr('pointermove', ...p); ptr('pointerup', ...list[list.length - 1]); };
  const pickRect = () => dragP([[40, 40], [60, 55], [90, 70]]);
  pe(`active.strokes = [{ brush: 'gpen', color: '#111111', opacity: 1, size: 1, pts: [{ x: 100, y: 100, p: 0.5, t: 0 }, { x: 140, y: 100, p: 0.5, t: 10 }] }, { brush: 'gpen', color: '#111111', opacity: 1, size: 1, pts: [{ x: 600, y: 800, p: 0.5, t: 0 }, { x: 640, y: 800, p: 0.5, t: 10 }] }]; renderLayer(active)`);
  const u0 = pe('undoStack.length');
  keyP('8');
  ok(pe('tool') === 'select' && $p('[data-tool="select"]').dataset.tip.startsWith('사각 선택 (8)') && $p('[data-tool="lasso"]').dataset.tip.startsWith('올가미 (9)'), '숫자 8 = 사각 선택, 9 = 올가미 (말풍선)');
  ok($p('#selbar').hidden && ['#sflipH', '#sflipV', '#sdel', '#scancel', '#sok'].every(s => $p(s).dataset.tip), '고른 것 버튼은 고르기 전엔 숨김, 모두 말풍선');
  pickRect();
  ok(pe('JSON.stringify(sel && sel.idx)') === '[0]' && !$p('#selbar').hidden && $p('#selui').innerHTML.includes('circle'), '네모로 둘러싼 획만 고름, 고른 것 버튼·손잡이가 보임');
  dragP([[60, 50], [85, 50], [110, 50]]);
  ok(pe('sel.t.tx') === 100 && pe('active.strokes[0].pts[0].x') === 100, '틀 안을 끌면 옮김 (확정 전에는 획 그대로)');
  keyP('Enter');
  ok(!pe('sel') && pe('active.strokes[0].pts[0].x') === 200 && pe('active.strokes[0].pts[1].x') === 240 && pe('active.strokes[1].pts[0].x') === 600 && pe('undoStack.length') === u0 + 1 && $p('#selbar').hidden, 'Enter = 확정: 고른 획만 옮겨지고 되돌리기 한 번');
  $p('#undo').click();
  ok(pe('active.strokes[0].pts[0].x') === 100 && pe('undoStack.length') === u0, '되돌리면 처음 자리');
  pickRect(); dragP([[60, 50], [110, 50]]); keyP('Escape');
  ok(!pe('sel') && pe('active.strokes[0].pts[0].x') === 100 && pe('undoStack.length') === u0, 'Esc = 취소: 옮긴 것을 처음대로, 기록 없음');
  pickRect(); $p('#sflipH').click(); $p('#sok').click();
  const fx = pe('active.strokes[0].pts.map(p => p.x)');
  ok(fx[0] > fx[1] && Math.abs(fx[0] + fx[1] - 240) < 3, `좌우 뒤집기: 가운데를 기준으로 거울처럼 (${fx})`);
  $p('#undo').click();
  pickRect(); keyP('Delete');
  ok(pe('active.strokes.length') === 1 && pe('active.strokes[0].pts[0].x') === 600, 'Delete = 고른 획 지우기');
  $p('#undo').click();
  ok(pe('active.strokes.length') === 2, '되돌리면 지운 획이 돌아옴');
  pickRect(); dragP([[60, 50], [70, 60]]); keyP('1');
  ok(!pe('sel') && pe('tool') === 'gpen' && pe('active.strokes[0].pts[0].x') === 120, '다른 도구를 고르면 확정');
  $p('#undo').click();
  keyP('9');
  dragP([[280, 390], [330, 390], [330, 410], [280, 410], [280, 392]]);
  ok(pe('tool') === 'lasso' && pe('JSON.stringify(sel && sel.idx)') === '[1]', '올가미: 손으로 그린 둘레 안의 획을 고름');
  keyP('Escape');
  dragP([[150, 150], [170, 170], [190, 190]]);
  ok(!$p('#alert').hidden && $p('#alert-h').textContent === '고른 것이 없어요' && !pe('sel'), '빈 곳을 두르면 가운데 창으로 알림');
  $p('#alert-ok').click();
  // 고른 획 색·굵기 바꾸기
  const setIn = (id, v, ev = 'input') => { $p(id).value = v; $p(id).dispatchEvent(new pw.Event(ev)); };
  keyP('8'); pickRect();
  ok(!$p('#opt-scolor').hidden && !$p('#opt-swidth').hidden && $p('#scolor').value === '#111111' && $p('#swidth').value === '1' && $p('[data-k="selColor"]').dataset.tip.startsWith('고른 획 색') && $p('[data-k="selWidth"]').dataset.tip.startsWith('고른 획 굵기'), '획을 고르면 위 막대에 색·굵기 (지금 색, ×1, 말풍선)');
  setIn('#scolor', '#cc3300'); setIn('#scolor', '#cc3300', 'change'); setIn('#swidth', '2'); setIn('#swidth', '2', 'change');
  ok(pe('sel') && pe('active.strokes[0].color') === '#cc3300' && pe('active.strokes[0].size') === 2 && pe('active.strokes[1].color') === '#111111' && pe('active.strokes[1].size') === 1 && $p('#swidthv').textContent === '×2' && pe('undoStack.length') === u0 + 2, '고른 획만 색·굵기가 바뀜 (고른 채로, 바꿀 때마다 기록)');
  keyP('Escape');
  ok(!pe('sel') && pe('active.strokes[0].color') === '#111111' && pe('active.strokes[0].size') === 1 && pe('undoStack.length') === u0, 'Esc = 취소: 색·굵기도 처음대로, 기록 없음');
  pickRect(); setIn('#scolor', '#2255aa'); setIn('#scolor', '#2255aa', 'change'); dragP([[60, 50], [85, 50], [110, 50]]); keyP('Enter');
  ok(pe('active.strokes[0].color') === '#2255aa' && pe('active.strokes[0].pts[0].x') === 200 && pe('undoStack.length') === u0 + 2, '색 바꾸고 옮긴 뒤 확정: 둘 다 남음');
  $p('#undo').click();
  ok(pe('active.strokes[0].color') === '#2255aa' && pe('active.strokes[0].pts[0].x') === 100, '되돌리기 한 번: 옮기기만 취소');
  $p('#undo').click();
  ok(pe('active.strokes[0].color') === '#111111' && pe('undoStack.length') === u0, '되돌리기 두 번: 색도 처음대로');
  pickRect(); setIn('#swidth', '1.5'); setIn('#swidth', '1.5', 'change'); keyP('Enter');
  ok(!pe('sel') && pe('active.strokes[0].size') === 1.5 && pe('undoStack.length') === u0 + 1, '굵기만 바꾸고 확정 (옮기지 않아도 그대로 남음)');
  $p('#undo').click();
  ok(pe('active.strokes[0].size') === 1 && pe('undoStack.length') === u0, '되돌리면 처음 굵기');
  // 그림 레이어: 둘러싼 픽셀을 옮기면 새 그림, 되돌리면 옛 그림
  pe('window.__ra = layers.find(l => l.kind === "raster"); window.__img0 = __ra.img; active = __ra; renderLayers()');
  keyP('8'); pickRect();
  ok(pe('sel && sel.kind') === 'raster' && pe('__ra.img !== __img0') && $p('#opt-scolor').hidden && $p('#opt-swidth').hidden, '그림 레이어도 고름 (구멍 낸 바탕을 잠시 끼움, 색·굵기는 안 보임)');
  dragP([[60, 50], [80, 60]]); keyP('Enter');
  ok(pe('__ra.img !== __img0 && __ra.png === null') && pe('undoStack.length') === u0 + 1, '그림 레이어 확정: 새 그림, 되돌리기 한 번');
  $p('#undo').click();
  ok(pe('__ra.img === __img0'), '되돌리면 옛 그림');
  pickRect(); keyP('Escape');
  ok(pe('__ra.img === __img0') && pe('undoStack.length') === u0, '그림 레이어 취소: 옛 그림 그대로');
  pe('active = layers.find(l => l.kind === "strokes"); renderLayers()');
  keyP('1');

  // 집중선·속도선 자 — 켜 두면 펜 획이 곧은 선, 지우개는 그대로
  ok($p('#rfocus').dataset.tip.startsWith('집중선 자') && $p('#rspeed').dataset.tip.startsWith('속도선 자') && $p('#rfocus').textContent === '집중선 자', '자 버튼 (말풍선, 한국어)');
  const lastSt = () => pe('active.strokes[active.strokes.length - 1]');
  const nU = pe('undoStack.length');
  $p('#rfocus').click();
  ok($p('#rfocus').classList.contains('on') && pe('rulerSet') === 'focus', '집중선 자: 누르면 가운데를 놓을 차례');
  ptr('pointerdown', 200, 250); ptr('pointerup', 200, 250);
  ok(pe('ruler.kind') === 'focus' && pe('ruler.c.x') === 400 && pe('ruler.c.y') === 500 && pe('undoStack.length') === nU && $p('#selui').innerHTML.includes('rulec'), '그림을 누르면 그 자리가 가운데 (그림은 그대로, 안내선 보임)');
  draw(100, 100, 150, 130);
  const f1 = lastSt(), ok1 = f1.pts.every(p => Math.abs((p.x - 400) * (200 - 500) - (p.y - 500) * (200 - 400)) < 300);
  ok(ok1 && f1.pts[0].x === 200 && f1.pts[0].y === 200 && f1.pts.length >= 2, '집중선 자를 켜면 획이 가운데를 향하는 곧은 선');
  keyP('4'); draw(100, 100, 150, 130);
  ok(lastSt().pts.some(p => p.x === 300 && p.y === 260), '지우개는 자를 따르지 않음');
  keyP('1');
  $p('#rspeed').click();
  ok(pe('rulerSet') === 'speed' && !$p('#rfocus').classList.contains('on') && $p('#rspeed').classList.contains('on'), '속도선 자로 바꾸면 방향을 정할 차례');
  dragP([[100, 300], [150, 300], [200, 300]]);
  ok(pe('ruler.kind') === 'speed' && pe('ruler.b.x') === 400, '끌어서 속도선 방향을 정함');
  draw(50, 50, 150, 90);
  ok(lastSt().pts.every(p => p.y === 100) && lastSt().pts[lastSt().pts.length - 1].x === 300, '속도선 자를 켜면 획이 정한 방향과 나란한 곧은 선');
  $p('#rspeed').click();
  ok(!pe('ruler') && !$p('#rspeed').classList.contains('on'), '켜진 자를 다시 누르면 꺼짐');
  draw(50, 50, 150, 90);
  ok(lastSt().pts.some(p => p.y === 180), '자를 끄면 원래대로 그려짐');
  $p('#rfocus').click(); keyP('Escape');
  ok(!pe('rulerSet') && !pe('ruler'), '놓는 중에 Esc를 누르면 그만둠');
  for (let k = 0; k < 4; k++) $p('#undo').click();

  // 확대·이동
  ok(['#zout', '#zfit', '#zin', '#ltoggle', '#ladd', '#lup', '#ldown', '#ldel'].every(s => $p(s).dataset.tip) && $p('[data-k="lop"]').dataset.tip, '확대·레이어 버튼도 모두 말풍선');
  const z0 = pe('zoom');
  $p('#zin').click();
  ok(Math.abs(pe('zoom') - z0 * 1.25) < 1e-9 && /scale\(1\.25\)/.test($p('#view').style.transform) && $p('#zfit').textContent.endsWith('%'), '[+] 확대: 배율 표시도 바뀜');
  $p('#stage').dispatchEvent(Object.assign(new pw.WheelEvent('wheel', { deltaY: -200, clientX: 100, clientY: 100, bubbles: true, cancelable: true })));
  ok(pe('zoom') > 1.25, '마우스 휠로 확대');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '0' }));
  ok(pe('zoom') === 1, '0 = 화면 맞춤');
  // 두 손가락 벌리기 = 확대 (되돌리기는 아님)
  const before = pe('undoStack.length');
  ptr('pointerdown', 100, 100, { type: 'touch', id: 11 }); ptr('pointerdown', 140, 100, { type: 'touch', id: 12 });
  ptr('pointermove', 60, 100, { type: 'touch', id: 11 }); ptr('pointermove', 180, 100, { type: 'touch', id: 12 });
  ptr('pointerup', 60, 100, { type: 'touch', id: 11 }); ptr('pointerup', 180, 100, { type: 'touch', id: 12 });
  ok(Math.abs(pe('zoom') - 3) < 1e-9 && pe('undoStack.length') === before, '두 손가락 벌리기 = 확대 (거리 3배 → 3배), 되돌리기 안 함');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '0' }));
  // 펜을 쓰는 중이면 한 손가락 끌기 = 화면 이동
  const px = pe('panX');
  ptr('pointerdown', 100, 100, { type: 'touch', id: 13 }); ptr('pointermove', 150, 120, { type: 'touch', id: 13 }); ptr('pointerup', 150, 120, { type: 'touch', id: 13 });
  ok(pe('panX') === px + 50 && pe('active.strokes.length') === 2, '펜을 쓰는 중이면 한 손가락으로 화면 이동');

  // 레이어
  ok($p('#llist').children.length === 2 && $p('#llist .lrow.on .lname').textContent === '선화' && [...pw.document.querySelectorAll('#llist button')].every(b => b.dataset.tip), '레이어 창: 선화·배경, 고른 레이어 표시, 말풍선');
  $p('#ladd').click();
  ok(pe('layers.map(l => l.name).join()') === '레이어 2,선화,배경' && pe('active.name') === '레이어 2', '새 레이어는 고른 레이어 위에, 바로 고름');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '1' }));
  draw(20, 20, 100, 100);
  ok(pe('layers[0].strokes.length') === 1 && pe('layers[1].strokes.length') === 2, '새 레이어에 그려짐 (선화는 그대로)');
  $p('#llist .lrow:nth-child(1) .eye').click();
  ok(pe('layers[0].visible') === false, '눈 버튼으로 숨기기');
  draw(20, 20, 60, 60);
  ok(pe('layers[0].strokes.length') === 1 && !$p('#alert').hidden && $p('#alert-h').textContent === '숨긴 레이어에는 그릴 수 없어요' && $p('#alert-p').textContent.includes('눈 버튼'), '숨긴 레이어에는 안 그려지고 가운데 창으로 안내 (무엇·어떻게)');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '3' }));
  ok(pe('tool') === 'gpen', '안내 창이 떠 있는 동안에는 단축키가 먹지 않음');
  $p('#alert-ok').click();
  ok($p('#alert').hidden && $p('#alert-ok').dataset.tip, '[확인]으로 안내 창 닫기 (말풍선 있음)');
  $p('#undo').click();
  ok(pe('layers[0].visible') !== false, '숨기기도 되돌리기');
  $p('#llist .lrow:nth-child(3) .lname').click();
  draw(20, 20, 60, 60);
  ok(pe('active.kind') === 'raster' && !$p('#alert').hidden && $p('#alert-h').textContent.startsWith('그림 레이어에는'), '그림 레이어에는 안 그려지고 가운데 창으로 안내');
  $p('#alert').dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok($p('#alert').hidden, 'Esc로 안내 창 닫기');
  $p('#llist .lrow:nth-child(1) .lname').click();
  $p('#ldown').click();
  ok(pe('layers.map(l => l.name).join()') === '선화,레이어 2,배경', '아래로');
  const op = $p('#lop'); op.value = '40'; op.dispatchEvent(new pw.Event('input')); op.dispatchEvent(new pw.Event('change'));
  ok(pe('active.opacity') === 0.4, '레이어 투명도');
  $p('#llist .lrow.on .lname').dispatchEvent(new pw.MouseEvent('dblclick', { bubbles: true }));
  const inp = $p('#llist input'); inp.value = '색칠';
  inp.dispatchEvent(new pw.KeyboardEvent('keydown', { key: 'Enter' }));
  ok(pe('active.name') === '색칠' && inp.dataset.tip, '두 번 눌러 이름 바꾸기');
  $p('#ldel').click();
  ok(pe('layers.map(l => l.name).join()') === '선화,배경' && $p('#ldel').disabled, '레이어 지우기, 획 레이어가 하나뿐이면 못 지움');
  $p('#undo').click();
  ok(pe('layers.map(l => l.name).join()') === '선화,색칠,배경' && pe('layers[1].strokes.length') === 1, '지운 레이어도 되돌리기로 살아남');
  $p('#done').disabled = false; $p('#done').click(); await wait(300);
  const done2 = posted.filter(m => m && m.type === 'nado-draw-done').pop();
  const back2 = await NDX.readNdx(JSZip, await done2.ndx.arrayBuffer(), 'uint8array');
  ok(back2.layers.map(l => `${l.name}:${l.kind}`).join(',') === '선화:strokes,색칠:strokes,배경:raster' && back2.layers[1].opacity === 0.4 && back2.layers[1].strokes.length === 1, '저장: 획 레이어 여러 개, 이름·투명도 그대로');

  /* ===== 4-0. 가운데 [그림판] 약속 (nado-pc 998df6e와 같음): open에 board:true면 [완료] 숨김, nado-draw-submit = [완료]와 같은 저장 ===== */
  {
    const fromParent = data => pw.dispatchEvent(new pw.MessageEvent('message', { data, source: pw.parent }));
    fromParent({ type: 'nado-draw-open', ndx: null, image: null, width: 800, height: 1422, board: true }); await wait(50);
    ok($p('#done').hidden && pe('H') === 1422, 'board:true로 열면 펜의 [완료]를 숨김 (저장 버튼은 나도보드 쪽)');
    draw(20, 20, 120, 120);
    const n0 = posted.filter(m => m && m.type === 'nado-draw-done').length;
    fromParent({ type: 'nado-draw-submit' }); await wait(300);
    const sub = posted.filter(m => m && m.type === 'nado-draw-done');
    ok(sub.length === n0 + 1 && sub[sub.length - 1].ndx && sub[sub.length - 1].png, "'nado-draw-submit'을 받으면 [완료]처럼 저장해 'nado-draw-done' {ndx, png}");
    fromParent({ type: 'nado-draw-open', ndx: new pw.Blob(['x']), board: true }); await wait(300);
    ok(!$p('#alert').hidden && $p('#alert-h').textContent === '그림을 열지 못했어요', '가운데 그림판: 깨진 파일은 가운데 창으로 안내');
    $p('#alert-ok').click(); const n1 = posted.filter(m => m && m.type === 'nado-draw-done').length;
    fromParent({ type: 'nado-draw-submit' }); await wait(300);
    ok(!$p('#alert').hidden && posted.filter(m => m && m.type === 'nado-draw-done').length === n1, '열지 못한 그림에 저장을 눌러도 저장하지 않고 다시 안내 (원래 파일 그대로)');
    $p('#alert-ok').click();
    fromParent({ type: 'nado-draw-open', ndx: null, image: null, width: 800, height: 1000 }); await wait(50);
    ok(!$p('#done').hidden && !$p('#done').disabled && !pe('openErr'), 'board 없이 열면 [완료]가 다시 보이고 누를 수 있음');
  }

  /* ===== 4-1. 큰 캔버스 (800×3400, 휴대폰 2배): 메모리·속도 ===== */
  pe('open({ width: 800, height: 3400 })'); await wait(50);
  ok(pe('W') === 800 && pe('H') === 3400 && $p('#view').height === 3400 && pe('layers.length') === 2, '800×3400 빈 캔버스로 열림');
  // 캔버스를 얼마나 새로 만드는지 센다 (800×3400 한 장 = 약 11MB)
  let made = 0;
  const ce = pw.document.createElement.bind(pw.document);
  pw.document.createElement = (t, ...a) => { if (String(t).toLowerCase() === 'canvas') made++; return ce(t, ...a); };
  // 그리기 명령(둥근 붓 자국)을 센다: 시험의 가짜 캔버스는 모두 같은 그리기 도구를 쓴다
  pe('window.__arcs = 0; vctx.arc = () => { window.__arcs++; }');
  const arcs = () => pe('window.__arcs');
  // 세로로 30줄, 서로 떨어진 획 (화면 좌표 400×500 → 캔버스 800×3400)
  for (let i = 0; i < 30; i++) draw(20, 10 + i * 16, 380, 12 + i * 16);
  ok(pe('active.strokes.length') === 30 && made <= 1, `획 30개를 그어도 큰 캔버스를 새로 만들지 않음 (그리는 중 임시 캔버스 하나만: ${made}장)`);
  pe('window.__arcs = 0'); pe('renderLayer(active)');
  const fullArcs = arcs();
  pe('window.__arcs = 0'); $p('#undo').click();
  const undoArcs = arcs();
  ok(pe('active.strokes.length') === 29 && undoArcs * 10 < fullArcs, `되돌리기는 지운 획 자리만 다시 그림 (${undoArcs} / 통째로 ${fullArcs})`);
  pe('window.__arcs = 0'); $p('#redo').click();
  ok(pe('active.strokes.length') === 30 && arcs() * 10 < fullArcs, '다시 하기도 그 자리만');
  $p('[data-tool="strokeEraser"]').click();
  pe('window.__arcs = 0'); ptr('pointerdown', 200, 10 + 5 * 16); ptr('pointerup', 200, 10 + 5 * 16);
  ok(pe('active.strokes.length') === 29 && arcs() * 10 < fullArcs, '획 지우개도 지운 획 자리만 다시 그림');
  pw.dispatchEvent(new pw.KeyboardEvent('keydown', { key: '1' }));
  // 그리는 중에는 새 점만 찍음: 점을 하나씩 더해도 찍는 양이 늘지 않음 (예전: 매번 획 전체를 다시)
  const per = [];
  ptr('pointerdown', 20, 495);
  for (let k = 1; k <= 12; k++) { pe('window.__arcs = 0'); ptr('pointermove', 20 + k * 30, 495); pe('drawLive()'); per.push(arcs()); }
  ptr('pointerup', 380, 495);
  ok(Math.max(...per.slice(6)) <= Math.max(...per.slice(0, 6)) * 1.5 + 2, `그리는 중: 점마다 찍는 양이 일정 (${per.join(',')})`);
  ok(pe('active.strokes.length') === 30 && !pe('live.on'), '손을 떼면 획이 레이어에 들어가고 임시 캔버스는 꺼짐');
  // 되돌리기 기록은 획 배열을 복사하지 않음 (200번 × 획 수천 개도 가벼움)
  ok(pe('undoStack[undoStack.length - 1].list.find(e => e.l === active).strokes.length') === 29 && pe('Object.keys(undoStack[undoStack.length - 1].list[0]).join()') === 'l,strokes,name,visible,opacity,blend,clip,img,png,mask,folder','되돌리기 기록: 획 목록·이름·보이기·투명도와 그림 레이어 그림의 참조만 (복사 없음)');
  ok(pe('(() => { const s = state(); return s.list.find(e => e.l === active).strokes === active.strokes; })()'), '되돌리기 기록은 획 배열을 복사하지 않고 함께 씀');
  // 숨긴 레이어·지운 레이어는 그림을 놓아줌, 다시 보이면 그림
  $p('#ladd').click(); draw(30, 30, 90, 90);
  $p('#llist .lrow:nth-child(1) .eye').click();
  ok(pe('layers[0].visible') === false && pe('layers[0].canvas') === null, '숨긴 획 레이어는 그림(약 11MB)을 놓아줌');
  $p('#undo').click();
  ok(pe('layers[0].visible') !== false && !!pe('layers[0].canvas') && pe('layers[0].strokes.length') === 1, '다시 보이면 획에서 다시 그림');
  $p('#ldel').click();
  ok(pe('layers.length') === 2 && pe('undoStack[undoStack.length - 1].list[0].l.canvas') === null, '지운 레이어 그림도 놓아줌 (되돌리기 기록엔 획만)');
  $p('#undo').click();
  ok(pe('layers.length') === 3 && !!pe('layers[0].canvas'), '지운 레이어를 되돌리면 다시 그림');
  pw.document.createElement = ce;
  $p('#done').disabled = false; $p('#done').click(); await wait(300);
  const big = posted.filter(m => m && m.type === 'nado-draw-done').pop();
  const backBig = await NDX.readNdx(JSZip, await big.ndx.arrayBuffer(), 'uint8array');
  ok(backBig.w === 800 && backBig.h === 3400 && backBig.layers[1].strokes.length === 30 && backBig.layers[0].strokes.length === 1, '800×3400 저장: 크기·레이어·획 그대로');

  /* ===== 5. 편집기 연결 ===== */
  const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
    beforeParse(w) { w.JSZip = zipShim(); w.Blob = globalThis.Blob; w.File = globalThis.File; },
  });
  const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s);
  let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(300);
  run('shrink = async b => b');
  const penBtn = [...w.document.querySelectorAll('#rows .sketch button')].find(b => b.textContent === '펜');
  ok(!!penBtn && penBtn.dataset.tip.startsWith('펜 (벡터)\n'), '편집기: 컷마다 [✒ 펜] 버튼과 말풍선');
  penBtn.click();
  const frame = $('#draw-box iframe');
  ok(frame.getAttribute('src') === 'pen.html?lang=ko' && $('#draw-title').textContent === '#1-1 펜으로 그리기' && $('#draw-hint').textContent === '다 그렸으면 [완료]를 누르세요', '펜 화면을 틀로 열고 안내도 펜에 맞게');
  const sent = []; frame.contentWindow.postMessage = m => sent.push(m);
  const fromFrame = (f, data) => w.dispatchEvent(new w.MessageEvent('message', { data, source: f.contentWindow }));
  fromFrame(frame, { type: 'nado-draw-ready' }); await wait();
  ok(sent[0].ndx === null && sent[0].image === null, '빈 콘티면 빈 캔버스로 열기');
  fromFrame(frame, { type: 'nado-draw-done', ndx: doneMsg.ndx, png: new Blob(['pv'], { type: 'image/png' }) }); await wait(100);
  ok(run('doc.scenes[0].cuts[0].sketch.blob.type') === 'application/x-ndx' && run('doc.scenes[0].cuts[0].sketch.view.type') === 'image/png' && $('#toast').textContent === '펜 그림(나도그림)을 #1-1 콘티로 넣었어요', '완료하면 나도그림이 콘티로 (화면에는 미리보기)');
  ok(run('serialize()').includes('#### 콘티\n![](assets/1화_1-1_콘티.ndx)'), '.ndc에는 .ndx 경로만');
  run('sampleImgMax = 3');
  ok(run('cutImages(doc.scenes[0].cuts[0]).length') === 1 && run('cutImages(doc.scenes[0].cuts[0])[0].b.type') === 'image/png', 'Claude에게는 미리보기 그림만 (획 데이터는 안 보냄)');
  $('#rows .sketch .pen-x').click();
  const f2 = $('#draw-box iframe'), sent2 = []; f2.contentWindow.postMessage = m => sent2.push(m);
  fromFrame(f2, { type: 'nado-draw-ready' }); await wait();
  ok(sent2[0].ndx && sent2[0].ndx.type === 'application/x-ndx' && sent2[0].image === null, '펜으로 고쳐 그리기: 나도그림 파일째 다시 엶');
  run('closeDraw()');
  $('#rows .sketch .draw-x').click();
  const f3 = $('#draw-box iframe'), sent3 = []; f3.contentWindow.postMessage = m => sent3.push(m);
  fromFrame(f3, { type: 'nado-draw-ready' }); await wait();
  ok(sent3[0].image && sent3[0].image.type === 'image/png', '그림판(Klecks)으로 고쳐 그릴 때는 미리보기 그림을 보냄');
  run('closeDraw()');

  // zip으로 저장한 작품을 다시 열면 .ndx도 미리보기로 보임
  const ndcText = run('serialize()');
  const map = new w.Map([['나도_1화.ndc', new Blob([ndcText])], ['assets/1화_1-1_콘티.ndx', new Blob([await doneMsg.ndx.arrayBuffer()])]]);
  run('doc = newDoc(); render();');
  await run('openFiles')(map); await wait(200);
  ok(run('doc.scenes[0].cuts[0].sketch.path') === 'assets/1화_1-1_콘티.ndx' && run('doc.scenes[0].cuts[0].sketch.view && doc.scenes[0].cuts[0].sketch.view.type') === 'image/png' && run("!!doc.scenes[0].cuts[0].sketch.src"), '작품을 다시 열면 .ndx 콘티를 미리보기로 보여 줌');

  run(`prefs.lang = 'en'; addCut();`);
  ok([...w.document.querySelectorAll('#rows .sketch button')].some(b => b.textContent === 'Pen'), '영어판 펜 버튼');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const pko = Object.keys(pe('I18N.ko')), pen_ = Object.keys(pe('I18N.en'));
  ok(pko.length === pen_.length && pko.every(k => pen_.includes(k)), `펜 화면 번역 짝 (ko ${pko.length}, en ${pen_.length})`);
  ok(fs.existsSync(path.join(ROOT, 'vendor', 'jszip', 'jszip.min.js')) && /vendor\/jszip\/jszip\.min\.js/.test(penHtml) && /ndx-core\.js/.test(penHtml), '펜 화면은 인터넷 없이도 동작 (JSZip을 vendor에)');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
