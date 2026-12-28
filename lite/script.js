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
  // 12-27: 예전 bird(버즈아이)는 이제 [카메라 높이·시점] 무리 키라 비우지 않고 그 무리로 옮김(fixCam)
  const OLD = { shot: {}, move: { orbit: 'orbitL' } };
  /* 12-27 대표님 "라이트랑 메모도 샷크기 추가 된거 같이 올리고"(총괄26): 시작 구도를 무리별로 하나씩 따로 고름 — PC 나도보드 976c9e9a CAMP_GROUPS와 같은 무리·키·한국어 이름(i18n.js shot.*).
     [샷 크기] 무리는 지금처럼 c.shot, 나머지 다섯 무리는 c.cp = { frame, height, face, comp, purpose }. 안 고르면 지금과 같음.
     예전에 c.shot에 둔 투샷·오버 더 숄더(인물 구성)·설정 샷·인서트(연출 목적)·버즈아이(높이·시점)는 불러올 때 제 무리로 옮긴다 */
  const GROUPS = [['size', 'els ls fs mls cowboy ms mcu cu bcu ecu macro'], ['frame', 'single two three group crowd ots dirty'], ['height', 'eye shoulderLv hipLv kneeLv groundLv high xhigh low xlow bird worm dutch fpvView aerialView'],
    ['face', 'front q3L q3R profile back'], ['comp', 'center sym thirdL thirdR space mirror fif fgBlock silhouette split'], ['purpose', 'est master insert reaction cutaway reverse'],
    ['shoot', 'mirrorSelfie selfie']].map(([g, ks]) => ({ g, keys: ks.split(' ') }));
  const groupOf = k => (GROUPS.find(G => G.keys.includes(k)) || {}).g || '';
  const pickOf = (c, g) => (g === 'size' ? c && c.shot : c && c.cp && c.cp[g]) || '';
  const pickKeys = c => GROUPS.map(G => pickOf(c, G.g)).filter(k => k && groupOf(k)); // 무리 차례대로 고른 키
  function setPick(c, k) { const g = groupOf(k); if (!g) return; if (g === 'size') c.shot = k; else { c.cp = { ...(c.cp || {}), [g]: k }; if (c.shot && groupOf(c.shot) === g) delete c.shot; } } // AI가 돌려준 샷 키 → 제 무리로
  const pickObj = k => { const c = {}; setPick(c, k); return c; };
  // 서버 shot 칸은 예전 12 키(SHOTS)만 받음: [샷 크기]가 그 안이면 그것, 아니면 다른 무리에서 고른 예전 키 하나. 나머지는 영어 문장 줄(pickLine)로
  const srvShot = c => pickKeys(c).find(k => SHOTS.includes(k)) || '';
  // 고른 시작 구도 → 그림 프롬프트 영어 문장(PC camPickLine과 같은 문장, 긍정문). 서버 shot 칸으로 가는 키는 서버가 같은 문장을 넣으므로 뺌
  const PROMPT = {"els":"Extreme long shot. The landscape dominates with the subject small in the distance.","ls":"Long shot. Frame the entire subject with generous space around it.","fs":"Full shot from head to toe with narrow margins above and below.","mls":"Knee shot, framed from the top of the head to the knees.","ms":"Medium shot from the waist up, framing the face and gestures together.","mcu":"Medium close-up from the chest up, framing the face and shoulders.","cu":"Close-up. The face fills the frame, with clearly visible eyes and expression.","ecu":"Extreme close-up. Fill the frame with the selected detail.","two":"Two-shot. Frame both specified people together, showing their expressions and spacing.","ots":"Look past the foreground shoulder toward the other person's face in focus.","insert":"Insert shot of the selected object or hand gesture in detail.","est":"Establishing wide view that clearly shows the spatial layout of the location.",
    eye: 'Place the camera at eye level with a level horizon.', high: 'Look diagonally down from above eye level.', low: 'Aim upward from below eye level.', bird: 'Look vertically down from directly overhead.', worm: 'Aim steeply upward from ground level.', dutch: 'Use a fixed Dutch angle with the horizon tilted 25 degrees.',
    shoulderLv: 'Place the camera at shoulder height, looking straight across.', hipLv: 'Place the camera at hip height, looking straight across.', kneeLv: 'Place the camera at knee height, looking straight across.', groundLv: 'Set the camera at ground level close to the floor, looking across the surface.',
    xhigh: 'Extreme high angle. Look steeply down at the subject from far above.', xlow: 'Extreme low angle. Look steeply up at the subject from close to the ground.', fpvView: 'First-person view, seen through the designated viewer\'s own eyes.', aerialView: 'Aerial view from high in the sky, showing the location from above.',
    cowboy: 'Cowboy shot, framed from the top of the head to mid-thigh.', bcu: 'Big close-up. The face fills the frame from forehead to chin.', macro: 'Macro shot. A small detail fills the whole frame with its fine texture clearly visible.',
    single: 'Single shot. Frame one person alone as the subject.', three: 'Three-shot. Frame the three specified people together in one frame.', group: 'Group shot. Frame the specified group together, showing how they stand in relation to each other.', crowd: 'Crowd shot. A large crowd fills the space, with the subject placed within it.', dirty: 'Dirty single. A soft, out-of-focus shoulder or edge of the other person sits in the foreground while the subject stays sharp beyond it.',
    front: 'The subject\'s body faces the front of the frame.', q3L: 'The subject is turned three-quarters toward frame left.', q3R: 'The subject is turned three-quarters toward frame right.', profile: 'The subject is seen in side profile.', back: 'The subject is seen from behind, back toward the camera.',
    center: 'Center the subject in the frame.', sym: 'Symmetrical composition, with the scene balanced evenly on both sides.', thirdL: 'Place the subject on the left third of the frame.', thirdR: 'Place the subject on the right third of the frame.', space: 'Leave wide open space around the subject so the empty area dominates the frame.', mirror: 'Show the subject together with their reflection in a mirror or reflective surface.', fif: 'Frame the subject inside a frame formed by an element already present in the scene.', fgBlock: 'Place an existing foreground element partly across the frame, with the subject seen beyond it.', silhouette: 'Silhouette. The subject appears as a dark shape against a bright background.', split: 'Split-screen composition, with the frame divided into separate panels.',
    master: 'Master shot. A wide frame covering the whole scene with every character in it.', reaction: 'Reaction shot. Frame the listening character\'s face and response.', cutaway: 'Cutaway to a related detail or place apart from the main action.', reverse: 'Reverse shot from the opposite side, facing the person the previous cut looked at.' };
  // 연출 칸에 붙는 한 줄. 서버가 '카메라:' 줄은 걷어 내므로 다른 머리말로 둔다(서버 바꾸지 않음). AI 말로 고치기에서 돌아온 연출 글에서는 pickStrip으로 걷어 냄
  /* 12-27 대표님 "지피티가 자료넘겨주면 만들어"(총괄26·영상·새해 담당 1227, Codex 연출나눔-1227 셀카 자료): [촬영 방식] 무리 — 거울 셀카(mirrorSelfie)·셀카(selfie), c.cp.shoot.
     거울 셀카를 먼저 둠(이름 찾기도 긴 '거울 셀카' 먼저). 셀카는 렌즈 응시·폰은 화면 밖, 거울 셀카는 거울 속 모습과 손에 든 폰 한 대. 작가가 정한 시선이 이김(머리말). 긍정문만(철칙 9). 풀어도 샷 크기·무빙은 그대로(무리가 따로) */
  Object.assign(PROMPT, { selfie: "Selfie taken by the subject at arm's length with the phone's front camera; the subject looks straight into the lens, and the phone stays just outside the frame.", mirrorSelfie: "Mirror selfie: the subject's reflection in a mirror, holding one smartphone up toward the mirror; the same single phone stays visible in the reflection throughout." });
  const SHOOT_HEAD = '촬영 방식(작가가 고름, 이 영어 문장을 그림·영상 프롬프트에 한 번 그대로 넣음. 장면 글이나 연출 칸이 시선을 정하면 그 시선을 따름): ';
  const PICK_HEAD = '시작 구도(작가가 고름, 이 영어 문장을 그림 프롬프트에 한 번씩 그대로 넣음. 장면 글이 다른 구도·방향을 말하면 장면 글을 따름): ';
  /* 12-27 대표님 "등장인물의 숫자에 따른 변수도 고려해서 자동으로 … 사람들 이라고 적히면 다수"(총괄26, PC 6c8b7972 camAutoFrame과 같은 규칙):
     작가가 [인물 구성]을 안 골랐으면 장면 글·연출 칸(카메라 줄 빼고)으로 정한다 — 군중 낱말 = 군중샷, 무리 낱말 = 그룹샷, 그 밖에는 컷 인물 수 1 싱글·2 투·3 쓰리·4 이상 그룹.
     컷 인물(c.who)이 비었으면 작품 인물 이름이 글에 나온 수로 센다. 이름이 수량 낱말과 같은 인물(최하나의 '하나')은 온이름이나 부르는 꼴(하나가·하나야·하나에게…)일 때만 센다 */
  const CROWD_WORDS = /사람들|군중|행인|인파|관객|관중|구경꾼|엑스트라|\b(?:people|crowd|passers-by|onlookers)\b/i;
  const GROUP_WORDS = /일행|무리|모두|다들|여럿|여러\s*명|일동|전원|손님들|학생들|아이들|병사들|직원들|친구들|\b(?:everyone|group of|guests|students)\b/i;
  const COUNT_NAME = /^(?:하나|한|둘|셋|넷|다섯|일|이|삼|사|오)$/;
  function nameSaid(name, txt) {
    const nm = String(name || '').trim(); if (!nm) return false; if (txt.includes(nm)) return true;
    const given = /^[가-힣]{3}$/.test(nm) ? nm.slice(1) : ''; if (!given) return false;
    if (!COUNT_NAME.test(given)) return txt.includes(given);
    return new RegExp('(?<![가-힣])' + given + '(?:씨|님|야|아|에게|한테|가|는|와|랑|이랑|하고)(?![가-힣])').test(txt);
  }
  const noCam = d => String(d || '').split('\n').filter(x => !/^\s*(?:시작 구도|인물 구성)\s*[(（:]|^\s*(?:카메라|camera)\s*:/i.test(x)).join('\n');
  function autoFrame(c, people) { // → { k, w } (낱말) | { k, n } (인물 수) | null (작가 값이 있거나 사람이 없으면)
    if (!c || pickOf(c, 'frame')) return null;
    const txt = [c.text || '', noCam(c.dir)].join(' ');
    const cw = CROWD_WORDS.exec(txt); if (cw) return { k: 'crowd', w: cw[0] };
    const gw = GROUP_WORDS.exec(txt); if (gw) return { k: 'group', w: gw[0] };
    const who = (c.who || []).filter(Boolean), n = who.length ? new Set(who).size : new Set((people || []).map(p => p && p.name).filter(nm => nm && nameSaid(nm, txt))).size;
    return n ? { k: n === 1 ? 'single' : n === 2 ? 'two' : n === 3 ? 'three' : 'group', n } : null;
  }
  const pickLine = (c, people) => { const s = srvShot(c), ps = pickKeys(c).filter(k => k !== s && groupOf(k) !== 'shoot').map(k => PROMPT[k]).filter(Boolean), a = autoFrame(c, people), sh = pickOf(c, 'shoot');
    return [ps.length ? PICK_HEAD + ps.join(' ') : '', sh && PROMPT[sh] ? SHOOT_HEAD + PROMPT[sh] : '', a ? '인물 구성(대본 인물 수로 자동: ' + (a.w ? "대본에 '" + a.w + "'" : '대본 인물 ' + a.n + '명') + ', 이 영어 문장을 그림 프롬프트에 한 번 넣음. 장면 글이 다르면 장면 글을 따름): ' + PROMPT[a.k] : ''].filter(Boolean).join('\n'); };
  // 12-27 협업 시안 '샷과 초점'(대표님 "니가 라이트에 필요한 부분만 적용해서", 총괄26·영상·새해 담당 1227): 초점 대상(작가가 적음). 시작 대상은 그림·영상 모두, 끝 대상은 영상에만(다르면 초점이 옮겨 감)
  const focusLine = (c, video) => { const a = String(c && c.ff || '').trim().slice(0, 40), b = video ? String(c && c.ft || '').trim().slice(0, 40) : '';
    if (a && b && a !== b) return '초점 이동(작가가 고름, 영상에만. 이 영어 문장을 영상 프롬프트에 한 번 넣음): the shot opens in sharp focus on ' + a + ', then a slow rack focus shifts the focus to ' + b + '.';
    if (!a && b) return '초점 이동(작가가 고름, 영상에만. 이 영어 문장을 영상 프롬프트에 한 번 넣음): a slow rack focus ends in sharp focus on ' + b + '.';
    return a ? '시작 초점(작가가 고름, 이 영어 문장을 프롬프트에 한 번 넣음): sharp focus on ' + a + '.' : ''; };
  const pickStrip = d => String(d || '').split('\n').filter(x => !/^\s*(?:시작 구도|인물 구성|시작 초점|초점 이동|촬영 방식|메이크업)\s*[(（:]/.test(x)).join('\n').trim();
  function fixCam(w) { (w && w.scenes || []).forEach(sc => (sc.cuts || []).forEach(c => {
    if (c.shot in OLD.shot) c.shot = OLD.shot[c.shot]; if (c.move in OLD.move) c.move = OLD.move[c.move];
    if (c.shot && groupOf(c.shot) !== 'size') { const k = c.shot; delete c.shot; if (groupOf(k) && !pickOf(c, groupOf(k))) setPick(c, k); }
    if (c.cp) { for (const g of Object.keys(c.cp)) if (g === 'size' || groupOf(c.cp[g]) !== g) delete c.cp[g]; if (!Object.keys(c.cp).length) delete c.cp; }
    if (!c.shot) delete c.shot; })); return w; }
  // 샷·무빙 레퍼런스 그림·미리보기 자리 (Codex가 만드는 중). 나오면 'shot.ms': 'img/cam/shot-ms.webp'처럼 넣으면 고르기 칸 옆에 저절로 보인다. 비어 있으면 아무것도 안 보임
  const REFS = {};
  // 12-26 Codex 카메라 레퍼런스(camera-1226): 샷 12장 · 배경 초점 4장. 화면 견본으로만 쓰고 AI에는 보내지 않는다(전송가이드: 레퍼런스 카드는 전송하지 않음)
  // 12-27 시작 구도 53종 모두 견본 그림(Codex 연출나눔-1227 새 35장 + 기존 18장, 480×270 WebP). 카메라 높이·시점 무리는 angle-<키>, 나머지는 shot-<키>. 인물 방향 q3L·q3R은 화면 기준
  GROUPS.forEach(G => G.keys.forEach(k => { REFS['shot.' + k] = 'img/cam/' + (G.g === 'height' ? 'angle-' : 'shot-') + k + '.webp'; }));
  // 배경 초점 4단계 (첫 장면 그림·영상 모두). 저장·전송은 연출 칸 '카메라:' 줄의 표지 '배경 초점[키]'로 (새 서버 칸 없이)
  const FOCUS = ['deep', 'mild', 'soft', 'bokeh'];
  FOCUS.forEach(k => { REFS['focus.' + k] = 'img/cam/focus-' + k + '.webp'; });
  // 무빙 36개 견본 영상(나도리 실사, 12-26 확정). 화면엔 고른 무빙 하나만 그려서 그것만 받고 재생한다(휴대폰 받는 양)
  MOVES.forEach(k => { REFS['move.' + k] = 'img/cam/move-' + k + '.webm'; });
  // 무빙 썸네일(Codex 나도리 실사 무빙 thumb/{키}.webp 36장, 12-26 확정): 영상이 받아지기 전에 보이는 정지 그림(poster). 영상은 고른 하나만
  MOVES.forEach(k => { REFS['mthumb.' + k] = 'img/cam/thumb/' + k + '.webp'; });
  // 서버·.ndc로 가는 카메라 한 줄(화면 말과 상관없이 한국어 이름표, PC와 같은 꼴): '카메라: 미디엄샷, 배경 초점[soft] → 달리 인'
  function camLine(c, video, ko) {
    const sh = [...pickKeys(c).map(k => ko['shot.' + k] || ''), FOCUS.includes(c.focus) ? '배경 초점[' + c.focus + ']' : ''].filter(Boolean).join(', '); // 무리마다 고른 이름을 쉼표로(PC와 같은 꼴)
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

  root.LiteScript = { SHOTS, MOVES, FOCUS, OLD, GROUPS, groupOf, pickOf, pickKeys, setPick, pickObj, srvShot, autoFrame, pickLine, focusLine, pickStrip, fixCam, REFS, camLine, TOTAL, COUNT, CUT_SEC, secOf, sumOf, spans, spread, fill, keepLocked, xlsx, join };
})(window);
