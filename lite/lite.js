// 나도보드 라이트 화면 (시안팀 확정 시안 lite.js 12-24의 배치·동작을 실제 서버 연결로)
// 이 파일에는 프롬프트·스킬 규칙·첨부 순서가 없다. AI 일은 모두 서버 /v1/lite/* (나도 AI 관문)가 한다.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const A = window.LiteApi, N = window.LiteNdc, M = window.LiteMap, S = window.LiteScript; const MK = window.NadoMakeup; // 12-27 메이크업 모드(makeup.js)
  const PREF = 'nado-lite-prefs', WORK = 'nado-lite-work';
  // 12-30 대표님 "라이트를 나도보드 초보자 보기처럼 복잡한 버튼은 다 빼고 딱 보이는 화면의 구성만으로 흐름을 따라가게": 복잡한 칸·단추는 화면에서 감춘다(코드는 남김, false면 예전 화면)
  const SIMPLE = true;
  const prefs = (() => { try { return { lang: 'ko', tips: true, ...JSON.parse(localStorage.getItem(PREF)) }; } catch { return { lang: 'ko', tips: true }; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { } };
  const t = (k, v) => { let s = (window.I18N[prefs.lang] || {})[k] ?? window.I18N.ko[k] ?? k; if (v) for (const x in v) s = s.replaceAll('{' + x + '}', v[x]); return s; };

  // ---- 상태 ----
  const MAX = { novel: 10, image: 10, video: 1, credits: 400 };
  let status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; // 로그인 전에는 시안처럼 무료량 전체를 보인다
  // 라이트 AI 부르기: 아직 체험을 받지 않았으면 사람 확인 토큰을 함께 보낸다(서버가 필요할 때만 확인, 12-24 총괄23 ④)
  // 12-26 총괄 지시: 서버가 'wait'(429, 같은 요청이 아직 만들어지는 중)를 주면 창을 띄우지 않고 같은 요청 번호로 3초마다 다시 묻는다(최대 약 150초)
  const liteCall = async (path, b, who = me()) => { // who: 시작한 계정(보낼 것을 찾는 동안 바뀌었으면 보내지 않음)
    if (me() !== who) throw new A.ApiError('no_auth');
    const body = status.started ? b : { ...b, turnstile: await A.human() };
    for (let n = 0; ; n++) {
      if (me() !== who) throw new A.ApiError('no_auth'); // 기다리는 사이 계정이 바뀜: 바뀐 계정의 크레딧으로 다시 보내지 않음
      try { return await A.call('POST', path, body); }
      catch (e) { if (!(e && e.code === 'wait' && b.requestId && n < 50)) throw e; await new Promise(r => setTimeout(r, 3000)); }
    }
  };
  let arFrom = 0, arScroll = 0; // 12-25 아카이브(page 4)를 열기 전 탭·스크롤 (돌아가면 그대로)
  let page = -1, mode = 0, syn = '', ep = 0, level = 2, selected = '', busy = '', work = null, saved = true, allProg = null; // allProg: [AI 모든 그림 그리기] 진행 { n, total }
  // makingKey: 지금 크레딧이 드는 만들기(단추 이름과 같은 글자, 없으면 ''). busy는 저장·받기·클라우드·올리기가 켜고 끄므로 따로 둔다(만드는 중에 저장하면 busy가 꺼져 같은 일이 두 번 나가던 것)
  // makingW: 그 만들기를 시작한 작품. 도는 표시와 진행 줄은 그 작품에서만 보인다
  // makingCl: 클라우드 창의 [AI 변신]을 만드는 중인 클라우드 작품 번호(그때 makingW는 없음)
  let makingKey = '', makingW = null, makingCl = '';
  const doing = k => makingKey === k && makingW === work;
  // 나눔 단위 = 씬 (12-25 대표님 "화 말고 씬으로 구분하게"): 작품 = scenes[{ title, summary, heading(장소·때), novel, cuts }]. ep는 지금 보는 씬 번호
  // 예전에 만든 작품(episodes[화].scenes[씬].cuts)은 열 때 화 하나를 씬 하나로 읽는다: 그 화의 컷을 모두 그 씬의 컷으로, 영상 자리도 같은 컷으로
  function upgrade(w) {
    if (!w || typeof w !== 'object') return null;
    if (Array.isArray(w.scenes)) return w;
    if (!Array.isArray(w.episodes)) return null;
    let film = null;
    const scenes = w.episodes.map((e, i) => {
      const subs = Array.isArray(e.scenes) ? e.scenes : [], cuts = [];
      subs.forEach((s, si) => (s.cuts || []).forEach((c, ci) => { if (w.film && w.film.ep === i && w.film.scene === si && w.film.cut === ci) film = { assetId: w.film.assetId, type: w.film.type, scene: i, cut: cuts.length }; cuts.push(c); }));
      return { title: e.title || '', summary: e.summary || '', heading: subs.length ? subs[0].heading || '' : '', novel: e.novel || '', cuts };
    });
    const { episodes, ...rest } = w;
    return { ...rest, multi: false, scenes, film };
  }
  // 12-26 교차 검수 11(대표님 "씬마다 다 남겨"): 영상은 작품 하나의 자리(work.film)가 아니라 만든 컷마다(c.film) 남긴다. 예전 자리는 그 컷으로 옮김
  function filmsToCuts(w) {
    if (!w) return w;
    const f = w.film, c = f && w.scenes && w.scenes[f.scene] && w.scenes[f.scene].cuts[f.cut];
    if (c && !c.film) { const { scene, cut, ...rest } = f; c.film = { at: 0, ...rest }; }
    if (w.film !== undefined) w.film = null;
    return w;
  }
  // 12-26 검수 13: 작성 중 작품은 계정마다 따로(공용 기기에서 섞이지 않게). 로그인 전은 예전 이름 그대로
  //   재검수 13: 로그인이 풀린 동안(토큰 만료)에도 지금 작품은 처음 연 계정 키에만 저장한다(workOwner). 다른 계정으로 들어오면 그 계정 작품으로 바꾼다
  const me = () => A.signed() ? String(A.acct.email || '').toLowerCase() : '';
  const keyOf = owner => owner ? WORK + ':' + owner : WORK; // 예전 판: 계정마다 작품 한 개(옮기기 전 자리)
  // 12-30 총괄29(대표님 "최근 작품 고를 수 있게"): 계정마다 작품 여러 개. 목록(id·이름·형식·고친 때·클라우드 id) + 작품마다 따로 저장.
  //   이름이 같아도 계정·작품 id(lid)로 가른다. 그림·영상은 서버 자산 번호만 적어 작품 하나가 글뿐이라 localStorage 그대로 둔다
  const LIST = 'nado-lite-works', WKEY = 'nado-lite-w';
  const listKey = owner => owner ? LIST + ':' + owner : LIST;
  const wKey = (owner, id) => WKEY + ':' + (owner || '') + ':' + id;
  const newId = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fixWork = w => { try { return w ? S.fixCam(filmsToCuts(upgrade(w))) : null; } catch { return null; } };
  const entry = w => ({ id: w.lid, title: String(w.title || ''), mode: w.mode | 0, at: w.at || 0, cloud: (w.cloud && w.cloud.id) || '', rev: (w.cloud && w.cloud.rev) || 0, dirty: !!w.dirty || !!(w.cloud && w.cloud.pend && Object.keys(w.cloud.pend).length) });
  // 01-01 이음 검수: 공간이 모자라 새 자리로 못 옮긴 예전 작품(계정 → { id, raw 옛 자리 글, txt 옮길 글 }). 옛 자리에서 읽어 그대로 열고, 새 자리에 다 적은 뒤에만 옛 자리를 비운다
  const stuck = new Map(), textAt = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const oldOf = owner => { const s = stuck.get(owner); return s && textAt(keyOf(owner)) === s.raw ? s : null; };
  // 01-01 총괄32: 로그인했는데 공간이 모자라 계정 자리로 못 넘긴 손님 작품. 이어받을 계정만 적어 두고(작품 id → 계정) 그 계정에서만 손님 자리의 글을 읽어 연다. 다른 계정에는 보이지 않는다
  const HEIR = 'nado-lite-to:', heirs = new Map(), heirOf = id => textAt(HEIR + id) || heirs.get(id) || '', handed = new Map(), setHeir = (id, owner) => { heirs.set(id, owner); handed.set(id, owner); try { localStorage.setItem(HEIR + id, owner); } catch { } };
  const heirIds = owner => { const ids = new Set(heirs.keys()); try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(HEIR)) ids.add(k.slice(HEIR.length)); } } catch { } return owner ? [...ids].filter(id => heirOf(id) === owner) : []; };
  // 지금 이 기기에 적힌 그 작품의 글: 제자리 → 못 옮긴 옛 자리 → 이어받기로 한 손님 자리
  const rawOf = (owner, id) => { const b = textAt(wKey(owner, id)); if (b != null) return b; const s = oldOf(owner); return s && s.id === id ? s.txt : owner && heirOf(id) === owner ? rawOf('', id) : null; };
  const dropOld = (owner, id, raw, txt) => { if (textAt(wKey(owner, id)) === txt && listHas(owner, id) && textAt(keyOf(owner)) === raw) try { localStorage.removeItem(keyOf(owner)); } catch { } }; // 12-30 재대조 ③: 같은 키에 다른 글이 있거나 목록 쓰기가 실패했으면 옛 키를 남김
  const loadWork = (owner, id) => { let w = null; try { w = fixWork(JSON.parse(rawOf(owner, id))); } catch { } if (w) w.lid = id; return w; };
  // 12-30 이음 대조 ③④: 그 계정의 작품 본문 키 모두(목록과 어긋났을 때 되살리기용)
  const bodyIds = owner => { const pre = wKey(owner, ''), out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre) && k.length > pre.length) out.push(k.slice(pre.length)); } } catch { } return out; };
  // 목록 읽기. 깨진 목록은 빈 목록으로 보고 덮어쓰지 않는다: 원문을 옆 키에 남긴 뒤 본문들에서 다시 세움.
  //   본문은 있는데 목록에 없으면 정상으로 읽히는 것만(그 계정 키 안의 것) 목록에 되살림. 목록에만 있으면 그대로 두고 열 때 '열지 못했어요'
  function readList(owner) {
    let raw = null; try { raw = localStorage.getItem(listKey(owner)); } catch { return []; }
    let l = null; if (raw != null) { try { l = JSON.parse(raw); } catch { l = null; } if (!Array.isArray(l)) { try { localStorage.setItem(listKey(owner) + ':broken:' + Date.now(), raw); localStorage.removeItem(listKey(owner)); } catch { return []; } l = null; } }
    const list = (l || []).filter(x => x && x.id), have = new Set(list.map(x => x.id)); let add = 0;
    for (const id of bodyIds(owner)) { if (have.has(id)) continue; const w = loadWork(owner, id); if (w && !w.example) { list.push(entry(w)); add++; } }
    if (add || l === null && list.length) try { writeList(owner, list); } catch { }
    const s = oldOf(owner); for (const id of [...(s ? [s.id] : []), ...heirIds(owner)]) { const o = list.some(x => x.id === id) ? null : loadWork(owner, id); if (o) list.push(entry(o)); } // 못 옮긴 예전 작품과 못 넘긴 손님 작품도 목록에 보임
    return list;
  }
  const writeList = (owner, l) => localStorage.setItem(listKey(owner), JSON.stringify(l));
  const worksOf = owner => readList(owner).sort((x, y) => (y.at || 0) - (x.at || 0)); // 가장 최근에 고친 것부터
  const loadFrom = owner => { for (const e of worksOf(owner)) { const w = liveOf(owner, e.id) || loadWork(owner, e.id); if (w) return w; } return null; };
  // 예전 한 작품 키 → 목록의 작품. id는 옛 글에서 정해지는 값(같은 옛 키를 두 탭이 옮기거나 목록 쓰기만 실패해 다시 옮겨도 같은 id 하나)
  const oldId = raw => { let h = 5381; for (let i = 0; i < raw.length; i++) h = (h * 33 + raw.charCodeAt(i)) >>> 0; return 'wo' + h.toString(36) + raw.length.toString(36); };
  function migrate(owner) {
    stuck.delete(owner); let raw = null; try { raw = localStorage.getItem(keyOf(owner)); } catch { return; }
    if (raw == null) return;
    let w = null; try { w = JSON.parse(raw); } catch { return; }
    if (!w || typeof w !== 'object' || w.example) return;
    const id = w.lid || oldId(raw); w.lid = id; const txt = JSON.stringify(w);
    try { if (localStorage.getItem(wKey(owner, id)) == null) localStorage.setItem(wKey(owner, id), txt); const l = readList(owner); if (!l.some(x => x.id === id)) writeList(owner, [entry(w), ...l]); } catch { if (textAt(wKey(owner, id)) == null) stuck.set(owner, { id, raw, txt }); return; }
    dropOld(owner, id, raw, txt);
  }
  const listHas = (owner, id) => { try { const l = JSON.parse(localStorage.getItem(listKey(owner))); return Array.isArray(l) && l.some(x => x && x.id === id); } catch { return false; } }; // 실제로 적힌 목록(임시로 되살린 readList 결과가 아님)
  // 작품 하나를 다른 계정 목록으로 옮김(손님 → 로그인 계정). 새 자리 본문·목록이 맞고, 그 사이 원본이 바뀌지 않았을 때만 옛 자리에서 뺀다
  //   12-30 재대조 ②: 이 탭 메모리의 (옛) 값이 아니라 지금 적힌 본문(다른 탭이 고친 최신)을 글자 그대로 옮김
  function moveWork(from, to, lid) {
    const src = rawOf(from, lid);
    if (src == null) return false;
    let w = null; try { w = fixWork(JSON.parse(src)); } catch { return false; } if (!w) return false; w.lid = lid;
    try { localStorage.setItem(wKey(to, lid), src); writeList(to, [entry(w), ...readList(to).filter(x => x.id !== lid)]); } catch { return false; }
    if (localStorage.getItem(wKey(to, lid)) !== src || !listHas(to, lid)) return false;
    if (!from) handed.set(lid, to); leave(from, lid, src); return true; // handed: 이 탭에서 손님 작품을 실제로 넘겨받은 계정
  }
  // 새 자리에 다 적힌 뒤 앞 자리에서 뺌. 원본이 그 사이 바뀌었으면(다른 탭) 지우지 않고 둘 다 남김
  function leave(from, lid, src) {
    if (rawOf(from, lid) !== src) return; const o = oldOf(from);
    try { localStorage.removeItem(wKey(from, lid)); if (o && o.id === lid && o.txt === src) localStorage.removeItem(keyOf(from)); if (!from) { heirs.delete(lid); localStorage.removeItem(HEIR + lid); } writeList(from, readList(from).filter(x => x.id !== lid)); } catch { }
  }
  // 이어받기로 한 손님 작품: 공간이 생겼으면 계정 자리로 넘김. 계정 자리에 이미 고쳐 적은 글이 있으면 덮지 않음
  const takeGuest = owner => { for (const id of heirIds(owner)) { const g = rawOf('', id), b = textAt(wKey(owner, id)); if (g == null) continue; if (b == null) moveWork('', owner, id); else if (b === g && listHas(owner, id)) leave('', id, g); } };
  migrate(''); let workOwner = me(); if (workOwner) { migrate(workOwner); takeGuest(workOwner); }
  const loadSaved = () => loadFrom(workOwner);
  // 12-30 이음 대조 ①②: 작품마다 적어 둠(notes). sig = 마지막으로 읽거나 적은 모습, raw = 그때 이 기기에 적혀 있던 글, owner = 적을 계정 자리.
  //   다른 작품으로 넘어갈 때는 실제로 고친 것이 있을 때만 적는다(고치지 않은 옛 탭이 다른 탭의 저장을 덮지 않게)
  // 01-01 만드는 중에 다른 작품을 열어도: live = 아직 올 답이 있는 작품(작품 → 기다리는 수). 돌아오면 새로 읽지 않고 쓰던 것을 그대로 열어, 늦게 온 답이 사본으로 갈라지지 않게
  const notes = new WeakMap(), live = new Map();
  const liveOf = (owner, id) => { for (const w of live.keys()) if (w.lid === id && (notes.get(w) || {}).owner === owner) return w; return null; };
  let turns = 0; // 작품을 바꿔 연 횟수
  const mark = () => {
    turns++; if (!work || work.example) return;
    if (live.has(work)) { if (!live.get(work)) live.delete(work); return; } // 쓰던 것을 다시 엶: 적어 둔 것 그대로(다른 탭이 그사이 고쳤으면 적을 때 keep이 알아봄)
    const raw = work.lid ? rawOf(workOwner, work.lid) : null;
    notes.set(work, { owner: workOwner, lid: work.lid || '', sig: JSON.stringify(work), raw });
  };
  { const w = loadSaved(); if (w) { work = w; mode = w.mode; syn = w.synopsis; saved = !w.dirty; } mark(); }
  let storeWarned = false;
  // at: 홈 '이어서 작업하기'·최근 작품의 고친 때. dirty: 클라우드에 올리지 않은 고침(작품마다). 적었으면 true
  const keep = () => keepOf(work);
  // w: 적을 작품. 지금 연 작품이 아니면(만드는 사이 다른 작품을 엶) 시작할 때의 계정 자리에 적는다
  const keepOf = w => {
    if (!w || w.example) return true;
    const n = notes.get(w), here = w === work, owner = here || !n ? workOwner : n.owner;
    w.at = Date.now(); if (here) w.dirty = !saved; if (!w.lid) w.lid = newId();
    // 12-30 재대조 ①: 마지막으로 읽거나 적은 뒤 다른 탭이 이 작품을 고치거나 옮겼으면(지금 적힌 글이 다름·없음) 덮지 않고 이 탭 판을 사본(새 작품)으로
    if (n && w.lid === n.lid && n.raw != null) { const now = rawOf(owner, w.lid);
      if (!here && now == null) { n.gone = true; return true; } // 그사이 지운 작품은 되살리지 않음
      if (now !== n.raw) { w.lid = newId(); delete w.cloud; w.title = t('store.copyOf', { title: w.title || '' }); if (owner === workOwner) { storeCopied = true; setTimeout(copiedNote, 0); } } } // 클라우드 묶음은 원본 쪽에만
    const o = oldOf(owner), g = owner && w.lid && heirOf(w.lid) === owner && (textAt(wKey(owner, w.lid)) == null || n && n.half !== undefined) ? rawOf('', w.lid) : null; // g: 손님 자리에서 읽어 연 작품
    // 01-02 본문은 적혔는데 목록만 못 적으면(공간 모자람) 적힌 본문을 기억해 둔다: 다음 저장이 제 글을 다른 탭의 글로 잘못 보고 사본으로 갈라지지 않게. half = 처음 읽었던 글(옛 자리를 비울 때 견줌)
    const first = n && (n.half !== undefined ? n.half : n.raw); let txt = '', put = false;
    try { txt = JSON.stringify(w); localStorage.setItem(wKey(owner, w.lid), txt); put = true; writeList(owner, [entry(w), ...readList(owner).filter(x => x.id !== w.lid)]); if (o && o.id === w.lid && n && first === o.txt) dropOld(owner, o.id, o.raw, txt); if (g != null && n && first === g && textAt(wKey(owner, w.lid)) === txt && listHas(owner, w.lid)) leave('', w.lid, g); notes.set(w, { owner, lid: w.lid, sig: txt, raw: txt }); storeWarned = false; return true; }
    catch { if (put) notes.set(w, { ...(n || { sig: null }), owner, lid: w.lid, raw: txt, half: first }); if (!storeWarned) { storeWarned = true; setTimeout(() => modal(t('store.fullT'), '<p>' + esc(t('store.full')) + '</p>' + btn('close', t('close'), 'primary', t('tip.close')), 'err'), 0); } return false; } // 한도: 전에 저장된 것은 그대로, 가운데 창으로 한 번
  };
  // 다른 작품으로 넘어가기 전: 고친 것이 없으면 적지 않음. 고친 것이 있는데 그 사이 다른 탭이 이 작품을 적었으면 덮지 않고 이 탭 판을 사본(새 작품)으로 남김.
  //   적지 못하면 false → 부른 쪽은 넘어가지 않음(고친 것은 화면에 그대로)
  const stow = () => !work || work.example || JSON.stringify(work) === (notes.get(work) || {}).sig || keep(); // 다른 탭과 어긋남은 keep 안에서(사본)
  function flush() {
    if (stow()) return true;
    modal(t('store.holdT'), '<p>' + esc(t('store.hold')) + '</p>' + btn('close', t('close'), 'primary', t('tip.close')), 'err'); return false;
  }
  let storeCopied = false;
  const copiedNote = () => { if (!storeCopied) return; storeCopied = false; setTimeout(() => modal(t('store.copiedT'), '<p>' + esc(t('store.copied')) + '</p>' + btn('close', t('close'), 'primary', t('tip.close'))), 0); };
  // ---- 01-01 만들기와 작품: 시작한 작품을 붙잡아 두고, 답은 그 작품에만 적는다 ----
  const holdWork = w => { if (!w) return; if (!notes.has(w)) notes.set(w, { owner: workOwner, lid: '', sig: null, raw: null }); live.set(w, (live.get(w) || 0) + 1); };
  const letGo = w => { // 적지 못한 답이 남은 작품은 붙잡아 둠(다시 열면 그대로 있음)
    if (!w) return; const k = live.get(w) - 1, n = notes.get(w); if (k > 0) { live.set(w, k); return; }
    if (w !== work && !n.gone && JSON.stringify(w) !== n.sig) live.set(w, 0); else live.delete(w);
  };
  const makeOn = key => { makingKey = key; makingW = work; holdWork(work); return { w: work, who: me() }; };
  const makeOff = () => { const w = makingW; makingKey = ''; makingW = null; letGo(w); };
  // 지금 도는 만들기가 다른 작품의 것인지. cl: 클라우드 창에서 누른 때의 그 클라우드 작품 번호
  const otherMaking = (cl = '') => !!makingKey && (cl ? cl !== (makingW ? makingW.cloud && makingW.cloud.id : makingCl) : makingW ? makingW !== work : !(work && work.cloud && work.cloud.id === makingCl));
  // 만들기를 시작해도 되는지 보는 한 곳. 다른 작품에서 만드는 중이면 누른 자리에 한 줄로 알린다(같은 작품이면 지금처럼 진행 표시만)
  const blocked = cl => { if (otherMaking(cl)) waitShow(cl); return !!(busy || makingKey); };
  // 시작한 작품을 그대로 보고 있는지. 계정이 바뀌어도 아니다(로그인이 풀리기만 한 것은 지금까지처럼 로그인 안내로)
  const still = s => work === s.w && (!me() || me() === s.who);
  const wrote = w => { if (!w) return; if (w === work) saved = false; else w.dirty = true; keepOf(w); };
  const gotLite = (s, r) => { if (r && r.lite && (!me() || me() === s.who)) status = { ...status, ...r.lite }; };
  // 실패 알림: 다른 작품을 보는 중이면 까닭만 알리고(열어 둔 창은 덮지 않음), 계정이 바뀌었으면 알리지 않음
  const failFrom = (s, e) => still(s) ? fail(e) : me() === s.who && !$('dlg').open ? fail(e, true) : undefined;
  // 01-02 작품을 열거나 로그인한 뒤: 그 작품에서 만들던 영상을 이어받고(같은 작업 번호로 묻고 받기만, 새로 만들지 않음), 다른 작품을 보는 사이 끝난 이어 붙이기 창을 보인다
  const workBack = () => setTimeout(() => { resumeFilms(); joinHeld(); }, 0);
  // 이 기기의 다른 작품 열기(홈 최근 작품). 지금 작품에 고친 것이 있으면 먼저 적고, 못 적으면 넘어가지 않음
  function openLocal(id) {
    if (work && !work.example && work.lid === id) { revisedBack(); workBack(); return true; }
    const w = liveOf(workOwner, id) || loadWork(workOwner, id);
    if (!w) { modal(t('store.openFailT'), '<p>' + esc(t('store.openFail')) + '</p>' + btn('close', t('close'), 'primary', t('tip.close')), 'err'); return false; }
    if (!flush()) return false; copiedNote();
    work = w; mark(); mode = w.mode; syn = w.synopsis; saved = !w.dirty; ep = 0; ci = 0; pi = 0; revisedBack(); workBack(); return true;
  }
  // 12-26 검수 13: 작성 중 작품은 계정마다 따로(공용 기기에서 섞이지 않게)
  //   재검수 13: 로그인이 풀린 동안(토큰 만료)에도 지금 작품은 처음 연 계정에만 저장한다(workOwner). 다른 계정으로 들어오면 그 계정 작품으로 바꾼다
  // 계정이 바뀌면(로그인·로그아웃) 그 계정의 가장 최근 작품으로 바꿔 연다. 로그인 전(손님) 쓰던 작품은 그 계정에 작품이 없을 때만 넘긴다
  // 01-01 총괄32: 못 적은 고침이 있는 채 다른 계정으로 들어오면 앞 계정의 작품을 화면에서 내리고, 이 창이 켜진 동안만 들고 있다가(계정 → 작품) 그 계정으로 돌아오면 다시 연다. 새 계정에는 보이지도 적히지도 않는다
  const aside = new Map();
  function setAside() {
    storeWarned = true; const ok = stow(); storeWarned = false; if (ok) return; // 적지 못했다는 안내를 새 계정에 띄우지 않음. 새 계정의 안내는 따로 셈
    if (!notes.has(work)) notes.set(work, { owner: workOwner, lid: '', sig: null, raw: null });
    live.set(work, live.get(work) || 0); aside.set(workOwner, work); // 늦게 온 답도 앞 계정 자리에만 적힘(notes의 owner)
  }
  function switchWork() {
    const next = me(); if (next === workOwner) return;
    const guest = workOwner === '' && work && !work.example ? work : null;
    const heir = workOwner || (work && !work.example && heirOf(work.lid)) || ''; // 지금 작품의 계정(손님이 쓰던 것이면 '')
    if (next && heir && heir !== next) setAside();
    else if (!flush()) return; // 적지 못한 고침이 있으면 지금 작품·자리를 그대로(다음 계정 바뀜 때 다시)
    copiedNote();
    if (next) { migrate(next); takeGuest(next); }
    const back = aside.get(next); aside.delete(next); pubPend = null; pubDraft = null; // 나도컷에 올리려던 앞 계정의 글도 내려놓음
    workOwner = next; work = back || loadSaved(); mark(); homeCl = null; // 홈 최근 작품도 그 계정 것으로
    // 재확인(Codex 12-26): 클라우드에 묶인 손님 작품(cloud.id)은 여기서 넘기지 않는다 → 바로 뒤 adoptLegacy가 이 계정 클라우드 목록에서 같은 id를 확인한 뒤에만 넘김, 확인 안 되면 손님 자리 그대로
    const gw = guest && guest.lid ? loadWork('', guest.lid) : null; // 이 탭 메모리 값이 아니라 지금 적힌 손님 본문(다른 탭이 고쳤을 수 있음)
    if (!work && gw && next && !(gw.cloud && gw.cloud.id) && !heirOf(gw.lid)) { if (!moveWork('', next, gw.lid)) setHeir(gw.lid, next); work = loadSaved(); mark(); } // 공간이 모자라 못 넘기면 손님 자리에 둔 채 이 계정에서 엶
    if (work) { mode = work.mode; syn = work.synopsis; ep = 0; ci = 0; page = Math.max(page, 0); } else { page = -1; syn = ''; }
    saved = work ? !work.dirty : true; if (back) keep(); revisedBack(); // 돌아왔을 때 공간이 생겼으면 바로 적음
  }
  // 재검수 13: 예전 판은 계정 구분 없는 자리(손님 자리)에 작품을 두었다. 로그인한 채로 열었는데 이 계정 작품이 없으면,
  //   클라우드에 묶인 손님 작품은 이 계정의 클라우드 작품 목록에 있을 때만 넘겨받는다(남의 작품을 가져오지 않게). 클라우드에 안 올린 작품은 손님 작품으로 둔다
  //   12-30 이음 대조 ⑤: 요청 때 계정·로그인(토큰)을 잡아 두고, 응답 때와 옮기기 직전마다 다시 확인
  async function adoptLegacy() {
    if (!workOwner || work) return;
    const who = workOwner, tok = A.acct.token, same = () => !work && workOwner === who && me() === who && A.acct.token === tok;
    const olds = readList('').filter(x => x.cloud); if (!olds.length) return;
    // 12-27 고침(총괄25): 목록은 GET /v1/cloud(works·trash). 19 등급 작품은 넘기지 않음(그대로)
    let r;
    try { r = await A.call('GET', '/v1/cloud'); }
    catch (e) { if (e && e.code === 'no_auth') return; if (!same()) return; const o = loadWork('', olds[0].id); return modal(t('adopt.failT'), '<p>' + esc(t('adopt.fail', { title: (o && o.title) || olds[0].title || '' })) + '</p><div class="row">' + btn('adoptRetry', t('adopt.retry'), 'primary', t('tip.adoptRetry')) + btn('close', t('close'), '', t('tip.close')) + '</div>', 'err'); }
    if (!same()) return;
    for (const e of olds) {
      const mine = (r.works || []).find(w => w.id === e.cloud); if (!mine || String(mine.rating) === '19') continue;
      const old = loadWork('', e.id); if (!old || old.example || !(old.cloud && old.cloud.id === e.cloud)) continue;
      if (!same()) return; const h = heirOf(old.lid); if (h && h !== who) continue;
      if (!moveWork('', who, old.lid)) setHeir(old.lid, who);
    }
    if (!same()) return;
    const w = loadSaved(); if (!w) return;
    work = w; mark(); mode = w.mode; syn = w.synopsis; saved = !w.dirty; render();
  }

  // ---- 예시 작품 '일곱 갈래의 밤' (크레딧 없이 둘러보기, 시안 그림) ----
  function example() {
    const k = prefs.lang === 'en' ? 'en' : 'ko', X = window.LITE_EXAMPLE[k];
    const pic = (n, i) => ({ local: 'img/' + n + i + '.webp' });
    const cutPics = [[pic('art', 0), pic('art', 1), pic('art', 3)], [pic('past', 0), pic('past', 1), pic('past', 2)], [pic('angle', 0), pic('angle', 2), pic('angle', 3)]];
    return {
      example: true, mode: 0, title: X.title, synopsis: X.synopsis,
      people: X.people.map(([name, bio, look], i) => ({ name, bio, look, sheet: i === 0 ? { local: 'img/art1.webp' } : null })),
      scenes: X.episodes.map(([title, summary], e) => ({ title, summary, heading: X.scenes[e], novel: '', cuts: X.cuts[e].map(([text, who], i) => ({ text, who, img: e === 0 && i === 1 ? cutPics[e][i] : null })) })),
      film: null
    };
  }
  const filmLive = new Set(); // 지금 기다리는 영상 작업 번호 (같은 작업을 두 번 묻지 않게)

  // ---- 그림 ----
  const imgEl = (ref, cls = '', alt = '') => ref && ref.local ? '<span role="img" aria-label="' + esc(alt) + '" class="art ' + cls + '" style="background-image:url(' + ref.local + ')"></span>'
    : ref && ref.assetId ? '<span role="img" aria-label="' + esc(alt) + '" class="art ' + cls + '" data-asset="' + esc(ref.assetId) + '"></span>'
    : ref && ref.ch && ref.cw && /^image\//.test(ref.type || '') ? '<img class="art ' + cls + ' clpic" alt="' + esc(alt) + '" data-clw="' + esc(ref.cw) + '" data-cl="' + esc(ref.ch) + '">' : ''; // 12-30 클라우드에서 받아 이어 쓰는 작품의 그림
  /* 12-27 대표님 "라이트에서는 작품마다 캐릭터 시트 넣지 말고 클라우드에서 골라서 정보만 기록하게 하자. 다 받으면 핸드폰 용량 터진다"(총괄26):
     인물 p.cloud = { work, path, h, name, look } — 클라우드 시트의 자리·이름·외모 글만 작품에 적고 그림은 기기에 저장하지 않음(볼 때만 받아 화면에 띄움).
     만들 때는 sheets에 { name, cloud: { work, path, hash } }로 보냄 — 서버가 클라우드 id로 시트를 붙이는 길이 생기기 전에는 서버가 '시트 없음'(크레딧 안 빠짐)으로 돌려줌(철칙 10-1 그대로).
     예전에 작품에 든 시트 그림(p.sheet)은 지우지 않음 */
  const hasSheet = p => !!p && !!(p.cloud && p.cloud.work || p.sheet && (p.sheet.assetId || p.sheet.local));
  const sheetPic = (p, cls) => p.cloud && p.cloud.work ? '<img class="art ' + cls + ' clpic" alt="' + esc(p.name || '') + '" data-clw="' + esc(p.cloud.work) + '" data-cl="' + esc(p.cloud.h) + '">' : imgEl(p.sheet, cls, p.name);
  // 12-31 시트 목록 카드(clthumb)는 화면에 보일 때만, 서버의 줄인 그림으로(없으면 원본). 작품에 넣기·AI에는 원본 지문 그대로
  const clSeen = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { clSeen.unobserve(e.target); e.target.dataset.seen = '1'; clThumb(e.target); } }, { rootMargin: '200px' }) : null;
  const lost = new WeakMap(); // 01-02 못 받은 클라우드 그림: 안내 칸 → 원래 그림 칸. 글을 칠 때 전처럼 다시 받아 봄(relook). 화면에서 사라진 칸은 저절로 잊힘
  const relook = () => document.querySelectorAll('#mid .blank, main > aside .blank').forEach(b => { const el = lost.get(b); if (el) { delete el.dataset.on; b.replaceWith(el); } });
  function clThumb(el) { const w = el.dataset.clw, h = el.dataset.cl, small = el.classList.contains('clthumb'), size = el.dataset.cls || '256', key = (small ? 's' + size + ':' : '') + w + ':' + h; if (!w || !h || el.dataset.on) return;
    if (small && clSeen && !el.dataset.seen) return clSeen.observe(el);
    el.dataset.on = '1';
    if (!clUrls.has(key)) clUrls.set(key, (small ? clSmall(w, h, size) : clFile(w, h)).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(e => { clUrls.delete(key); throw e; }));
    clUrls.get(key).then(u => { el.src = u; }, () => { const b = Object.assign(document.createElement('span'), { className: 'blank', textContent: t('img.gone') }); el.replaceWith(b); lost.set(b, el); }); }
  const filled = new WeakMap(); // 그림을 이미 넣은 칸
  function fillAssets() {
    document.querySelectorAll('img[data-clw]').forEach(clThumb); // 12-27 클라우드 시트(기기에 저장하지 않고 볼 때만 받음)
    document.querySelectorAll('[data-asset]').forEach(el => filled.get(el) === el.dataset.asset || A.assetUrl(el.dataset.asset).then(u => { el.style.backgroundImage = 'url(' + u + ')'; filled.set(el, el.dataset.asset); if (el.classList.contains('placeholder')) { el.classList.remove('placeholder'); el.textContent = ''; } }, () => { el.classList.add('placeholder'); el.textContent = t('img.gone'); }));
  }

  // ---- 아이콘 (12-26 라이트 시안: 17px 선 그림, 이모지 X) ----
  const PATHS = { upload: 'M12 16V3M6 9l6-6 6 6M4 15v5h16v-5', gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6 M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1', plus: 'M12 4v16M4 12h16', minus: 'M4 12h16', save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8', pc: 'M2 4h20v13H2z M8 21h8 M12 17v4', more: 'M5 12h.1m6.9 0h.1m6.9 0h.1', close: 'M5 5l14 14M5 19L19 5', doc: 'M5 2h10l4 4v16H5z M9 11h6m-6 4h6', cast: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9 M4 21a8 7 0 0 1 16 0', list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11', table: 'M3 4h18v16H3z M3 9h18M3 14h18M9 9v11', map: 'M3 9h6v6H3z M15 3h6v6h-6z M15 15h6v6h-6z M9 12h3V6h3m-3 6v6h3', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5', film: 'M3 6h12v12H3z M15 10l6-4v12l-6-4', img: 'M3 4h18v16H3z M3 16l5-5 4 4 4-5 5 6 M14 8h.1', folder: 'M2 5h8l2 2h10v13H2z', up: 'M5 15l7-7 7 7', play: 'M7 4l12 8-12 8z', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4', split: 'M4 6h16M4 12h16M4 18h16M9 3v6M15 9v6M11 15v6' };
  const icon = k => k ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PATHS[k] + '"/></svg>' : '';

  // ---- 버튼·말풍선 (철칙 1: 모든 버튼에 이름+사용법, 브라우저 title 대신 data-tip) ----
  // ico: 앞에 붙는 선 아이콘. cls에 icon이 있으면 글자 없이 아이콘만 보이고 이름은 aria-label·말풍선으로
  const btn = (a, label, cls = '', tip = '', est = 0, ico = '') => {
    const run = !!a && (busy === a || doing(a)), only = /(^| )icon( |$)/.test(cls);
    return '<button data-action="' + a + '" class="' + cls + '" data-tip="' + esc(tip || label) + '"' + (only ? ' aria-label="' + esc(String(label).replace(/<[^>]*>/g, '')) + '"' : '') + (run ? ' disabled' : '') + '>' + (run ? '<i class="busy"></i> ' : icon(ico)) + (only ? '' : label) + (est ? ' <span class="est">· ' + esc(t('est', { n: est })) + '</span>' : '') + '</button>';
  };
  const est = k => status.prices && status.prices[k] ? status.prices[k] : 0;
  // 12-26 엔진 고르기 (대표님 "라이트도 유저가 고른 엔진에 따라 생산 한도 최대치로"·"무료는 10초 그대로"): 목록은 서버 /v1/me의 imageEngineCatalog(cut·sheet)·videoEngineCatalog를 그대로 읽는다.
  //   라이트는 일반만(19 묶음 adult-·Spicy, 나도메모 전용 memo-는 뺌, 서버도 받지 않음). 고르지 않으면 서버 기본 엔진·영상 10초
  let cat = { cut: [], sheet: [], video: [] }, rawCat = { cut: [], sheet: [], video: [] };
  const liteEng = r => r && typeof r.k === 'string' && !/^(?:adult-|memo-)|spicy/i.test(r.k) && !r.paused;
  /* 12-27 대표님 "유저는 호스팅 회사를 못고르고 엔진만 고를 수 있게 하자"(총괄26, 요금제 약속 작품 수와 엔진 값 시비 막기, PC 1c3300d4와 같은 규칙):
     같은 모델이 호스팅마다 따로 오던 줄을 모델 한 줄로 합치고, 이름에 호스팅 회사 이름을 쓰지 않는다.
     모델 묶음 = 서버 줄의 model 값(서버가 보내면) → 서버 model-hosts 표와 같은 아래 표 → 호스팅·방식 말을 뺀 이름.
     합친 줄의 k는 서버 차례의 첫 호스팅 id(서버가 같은 모델의 다른 호스팅으로 넘김), 값(perSec·credits)은 비싼 쪽, 길이·여러 컷은 넓은 쪽.
     예전에 호스팅이 붙은 id를 고른 설정은 그 모델 줄로 읽고, 목록이 오면 그 값으로 바꿔 저장.
     12-27 서버 84b096d5부터(PC dbb32d66과 같은 규칙): 서버가 모델 이름 k(wan-3.0·happywan·wan-2.7)나 줄의 model 값을 주면 그 이름으로 보내고,
     /v1/pricing에 videoModels(모델 하나에 값 하나 = 서버가 세는 가장 싼 값)가 오면 그 값을 그대로 보여 줌. 없을 때만 위처럼 비싼 쪽 값과 첫 호스팅 id */
  const ENG_HOSTS = 'fal|deepinfra|siray|brioi|wan ?api|wavespeed', ENG_WAY = /\s*(?:I2V|R2V|T2V|그림→영상|참고 그림→영상|글→영상)(?=\s*(?:·|$))/i;
  const ENG_MODEL = { 'brioi-wan3': 'wan-3.0', 'wanapi-wan3': 'wan-3.0', 'wan-3.0': 'wan-3.0', 'wan-3.0-fal': 'wan-3.0', happywan: 'happywan', 'happywan-fal-r2v': 'happywan', 'happywan-fal-i2v': 'happywan',
    'wan-2.7': 'wan-2.7', 'wan-2.7-r2v': 'wan-2.7', 'wan-2.7-i2v-di': 'wan-2.7', 'siray-wan-2.7': 'wan-2.7', 'siray-wan-2.7-r2v': 'wan-2.7', 'siray-wan-2.7-i2v': 'wan-2.7', 'siray-wan-2.7-t2v': 'wan-2.7',
    'qwen-image-3-pro': 'qwen-image-3-pro', 'siray-qwen-image-3-pro': 'qwen-image-3-pro', 'seedream-5.0-pro-di': 'seedream-5.0-pro', 'siray-seedream-5-pro': 'seedream-5.0-pro', 'seedream-5-flash': 'seedream-5.0-flash', 'siray-seedream-5-flash': 'seedream-5.0-flash' };
  const engNoHost = x => {
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, engNoHost(v)]));
    if (typeof x !== 'string') return x;
    return x.replace(new RegExp('\\s*[(（]\\s*(?:' + ENG_HOSTS + ')\\s*[)）]', 'gi'), '').replace(new RegExp('\\s*[·/,-]\\s*(?:' + ENG_HOSTS + ')\\b(?!\\s*\\w)', 'gi'), '').replace(new RegExp('\\b(?:' + ENG_HOSTS + ')\\s+(?=\\S)', 'gi'), '').replace(/\s{2,}/g, ' ').trim();
  };
  const engModelKey = r => {
    if (!r) return ''; if (typeof r.model === 'string' && r.model) return r.model;
    const id = String(r.k || '').replace(/^catalog-/, ''); if (ENG_MODEL[id]) return ENG_MODEL[id];
    const lb = engNoHost(r.label), nm = String((lb && typeof lb === 'object' ? lb.en || lb.ko : lb) || id).split(' · ')[0].replace(/\s*(?:I2V|R2V|T2V|그림→영상|참고 그림→영상|글→영상)\s*$/i, '');
    return nm.toLowerCase().replace(/[\s_-]+/g, '') || id;
  };
  function engMerge(rows) {
    const out = [], by = new Map();
    for (const r of rows) {
      const m = engModelKey(r), o = by.get(m);
      if (!o) { const n = { ...r, label: engNoHost(r.label), model: m, hostKeys: [r.k] }; by.set(m, n); out.push(n); continue; }
      o.hostKeys.push(r.k); if (o.hostKeys.length === 2 && o.label && typeof o.label === 'object') o.label = Object.fromEntries(Object.entries(o.label).map(([k, v]) => [k, String(v).replace(ENG_WAY, '')])); // 방식만 다른 호스팅 줄이면 방식 말도 뺌
      for (const f of ['perSec', 'credits', 'maxSec']) if (typeof r[f] === 'number' && !(o[f] >= r[f])) o[f] = r[f];
      if (r.multiShot === true) o.multiShot = true;
    }
    for (const o of out) { const own = o.hostKeys.find(k => k === o.model); if (own) o.k = own; else if (typeof o.model === 'string' && rows.some(r => r.model === o.model)) o.k = o.model; } // 서버가 준 모델 이름으로 보냄
    return out;
  }
  const engCanon = (kind, v) => {
    const rows = cat[kind]; if (!v || !rows.length || rows.some(r => r.k === v)) return v;
    const hit = rows.find(r => (r.hostKeys || []).includes(v)); if (hit) return hit.k;
    const raw = rawCat[kind].find(r => r.k === v), m = raw ? engModelKey(raw) : ENG_MODEL[String(v).replace(/^catalog-/, '')], h2 = m && rows.find(r => r.model === m);
    return h2 ? h2.k : v;
  };
  async function loadCat() {
    try {
      const me = await A.call('GET', '/v1/me'), ic = me.imageEngineCatalog || {};
      rawCat = { cut: (ic.cut || []).filter(liteEng), sheet: (ic.sheet || []).filter(liteEng), video: (me.videoEngineCatalog || []).filter(liteEng) };
      cat = { cut: engMerge(rawCat.cut), sheet: engMerge(rawCat.sheet), video: engMerge(rawCat.video) };
      try { const vm = (await A.call('GET', '/v1/pricing')).videoModels || {}; for (const r of cat.video) { const p = vm[r.model] || vm[r.k]; if (p && typeof p.perSec === 'number') r.perSec = p.perSec; } } catch { } // 서버가 세는 모델 값 그대로
      const en = { ...(prefs.eng || {}) }; let ch = false; for (const k of ['cut', 'sheet', 'video']) { const c = engCanon(k, en[k]); if (c && c !== en[k]) { en[k] = c; ch = true; } }
      if (ch) { prefs.eng = en; savePrefs(); }
    } catch { }
  }
  const engOf = kind => { const k = engCanon(kind, (prefs.eng || {})[kind] || ''); return cat[kind].some(r => r.k === k) ? k : ''; };
  const vRow = () => cat.video.find(r => r.k === engOf('video')) || null;
  const secMax = () => { const r = vRow(); return r ? Math.max(2, r.maxSec || 10) : 10; };
  const secNow = () => vRow() ? Math.max(2, Math.min(secMax(), Math.round(+(prefs.eng || {}).sec || 10))) : 10;
  // 12-26 L2: 영상 엔진이 만드는 길이(vsec)는 컷마다. 정하지 않으면 영상 작품은 대본 시간, 그 밖은 [엔진 고르기]의 길이. 엔진 한도 안(고르지 않으면 10초)
  const secCap = () => vRow() ? secMax() : 10;
  const vsecOf = c => { const want = c && +c.vsec > 0 ? +c.vsec : c && work && work.mode === 2 ? Math.round(S.secOf(c)) : secNow(); return Math.max(2, Math.min(secCap(), Math.round(want))); };
  const multiSec = cuts => Math.max(2, Math.min(secCap(), Math.round(S.sumOf(cuts))));
  const filmCost = (c, sec) => { const r = vRow(), n = sec || (c ? vsecOf(c) : secNow()); return r && r.perSec ? Math.round(r.perSec * n) : est('video'); };
  const engBody = kind => engOf(kind) ? { engine: engOf(kind) } : {};
  const vidBody = sec => ({ ...(engOf('video') ? { videoEngine: engOf('video') } : {}), seconds: sec || secNow() });
  const engName = r => { const lb = engNoHost(r.label); return String((lb && typeof lb === 'object' ? lb[prefs.lang] || lb.ko : lb) || engNoHost(r.k)); }; // 12-27 호스팅 회사 이름 없이
  const pcLink = () => '<a class="btn" href="../download.html" data-tip="' + esc(t('tip.getPc')) + '">' + t('getPc') + '</a>';

  // 01-01 지금 열린 [영상 보기]: { f(영상), c(컷), scene, label, blob, cap(자막 꾸미기 화면) }. 창이 다른 것으로 바뀌거나 닫히면 재생을 멈춘다
  let seen = null;
  const seenEnd = () => { const x = seen; seen = null; if (x && x.cap) x.cap.stop(); };
  $('dlg').addEventListener('close', () => { if (!$('dlg').open) seenEnd(); });

  // ---- 가운데 창 (오류도 여기, 작은 글씨로 띄우지 않음) ----
  // once: 안내 창 이름. 주면 [다시 보지 않기]가 붙고, 끈 안내는 띄우지 않는다 (오류·확인·동의·결제 창에는 주지 않는다)
  const noteHidden = k => !!(prefs.hideNotes && prefs.hideNotes[k]);
  const noteSet = (k, on) => { const h = { ...(prefs.hideNotes || {}) }; if (on) h[k] = 1; else delete h[k]; prefs.hideNotes = h; savePrefs(); };
  const noteBox = k => '<label class="once" data-tip="' + esc(t('tip.noteOff')) + '" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" data-once="' + esc(k) + '"> ' + esc(t('note.off')) + '</label>';
  function modal(name, html, cls = '', once = '') {
    if (once && noteHidden(once)) return;
    seenEnd();
    const d = $('dlg'); d.className = cls;
    d.innerHTML = '<div class="gridbar"><h2>' + name + '</h2>' + btn('close', t('close'), '', t('tip.close')) + '</div>' + html + (once ? noteBox(once) : '');
    if (!d.open) d.showModal();
  }
  function dry(kind) {
    modal(t('dry.title'), '<p>' + (kind ? t('dry.kind', { what: t('kind.' + kind) }) + ' ' : '') + t('dry.body') + '</p><div class="row">' + btn('plans', t('plans'), 'primary', t('tip.plans')) + pcLink() + '</div>');
  }
  const clSheetErr = e => !!(e && e.code === 'bad_request' && e.why && /^lite_cloud_sheet_(missing|changed)$/.test(e.why.reason)); // 12-27 서버 96af286c: 클라우드 시트를 못 찾음·바뀜(크레딧 안 빠짐)
  function fail(e, away) { // away: 만드는 사이 다른 작품을 엶 → 까닭만(앞 작품의 일을 이 작품에 대고 하는 단추는 없음)
    if (away && (clSheetErr(e) || e && e.code === 'lite_sheet_missing')) { const w = e.why || {}, who = (w.names || []).join(', '); return modal(t('err.title'), '<p>' + esc(clSheetErr(e) ? w.msg || t(w.reason === 'lite_cloud_sheet_changed' ? 'cl.errChanged' : 'cl.errMissing', { who }) : t('err.lite_sheet_missing').replace('{who}', who)) + '</p>', 'err'); }
    if (clSheetErr(e)) { render(); const w = e.why, who = (w.names || []).join(', '), changed = w.reason === 'lite_cloud_sheet_changed';
      return modal(t('err.title'), '<p>' + esc(w.msg || t(changed ? 'cl.errChanged' : 'cl.errMissing', { who })) + '</p><div class="row wrap">' + (A.signed() ? btn('clSheets', t('cl.pickAgain'), 'primary', t('tip.clPickAgain'), 0, 'folder') : '') + btn('go:1', t('toCast'), changed ? 'solid' : 'primary', t('tip.toCast')) + '</div>', 'err'); }
    if (e && e.code === 'lite_limit' && e.why && (e.why.reason === 'lite_video' || e.why.reason === 'lite_video_long' || e.why.reason === 'lite_video_credits') && filmKey && !away) {
      if (e.lite) status = { ...status, ...e.lite }; shell();
      const w = e.why, have = w.credits ?? status.credits ?? 0, price = w.price || est('video');
      const long = w.reason === 'lite_video_long' || (w.seconds || 0) > (w.freeMax || 10), v = { have, price, s: w.seconds || secNow(), free: w.freeMax || 10 }; // 12-26 10초보다 긴 영상은 크레딧으로만
      if (w.reason === 'lite_video_credits' || have < price) return modal(t('filmPayT'), '<p>' + esc(t(long ? 'filmLongShort' : 'filmShort', { ...v, short: w.short || Math.max(0, price - have) })) + '</p>', 'err');
      return modal(t('filmPayT'), '<p>' + esc(t(long ? 'filmLongAsk' : 'filmAsk', v)) + '</p><div class="row">' + btn('filmPay:' + filmKey, t('filmPayGo'), 'primary', t('tip.filmPayGo'), price) + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>');
    }
    if (e && (e.code === 'lite_limit' || e.code === 'no_credits' || e.code === 'trial_full' || e.code === 'lite_full')) { if (e.lite) status = { ...status, ...e.lite }; shell(); return e.code === 'trial_full' || e.code === 'lite_full' ? modal(t('err.title'), '<p>' + esc(t('err.' + e.code)) + '</p>', 'err') : dry(e.why && e.why.kind); }
    if (e && e.code === 'no_auth') { clReset(); render(); return modal(t('err.title'), '<p>' + esc(t('err.no_auth')) + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err'); }
    if (e && e.code === 'lite_denied' && e.why && e.why.reason === 'trial_human') e.code = 'lite_human'; // 사람 확인만 못 한 경우는 다시 하면 된다
    if (e && e.code === 'lite_sheet_missing' && !clSheetErr(e) && work && (e.why && e.why.names || []).some(n => { const p = work.people.find(x => x.name === n); return p && p.cloud && p.cloud.work; })) { render(); return modal(t('err.title'), '<p>' + esc(t('cl.srvWait', { who: (e.why.names || []).join(', ') })) + '</p>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')), 'err'); } // 12-27 클라우드 시트를 서버가 아직 못 붙임
    if (e && e.code === 'lite_sheet_missing') { render(); const who = (e.why && e.why.names || []).join(', '); return modal(t('err.title'), '<p>' + esc(t('err.lite_sheet_missing').replace('{who}', who)) + '</p>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')), 'err'); }
    const msg = t('err.' + (e && e.code)) !== 'err.' + (e && e.code) ? t('err.' + e.code) : (e && e.message && e.message !== e.code ? e.message : t('err.general'));
    const refund = e && e.why && e.why.refund === 'refunded' ? '<p>' + esc(t('err.refunded')) + '</p>' : '';
    modal(t('err.title'), '<p>' + esc(msg) + '</p>' + refund + (e && e.code ? '<p class="detail">' + esc(e.code + (e.why && e.why.reason ? ' · ' + e.why.reason : '')) + '</p>' : '') + (retry && retry.w === work ? '<div class="row">' + btn('retryLast', t('retry.go'), 'primary', t('tip.retry')) + '</div>' : ''), 'err');
  }


  // ---- 앱 설치 (12-24 대표님 "설치하기 버튼 한 번 누르면 아무 브라우저라도 설치되게") ----
  // 크롬·엣지·삼성 인터넷은 beforeinstallprompt로 단추 한 번에 설치 창, 그 이벤트가 없는 브라우저(아이폰 사파리·파이어폭스 등)는 그 브라우저의 방법을 글로 안내.
  // 설치된 앱 안(standalone)에서는 단추를 숨긴다. 홈페이지 [앱 설치]는 /lite/?install=1로 와서 여기서 창을 연다(설치 범위가 /lite/라서)
  let installEvt = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function guideKey() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'install.iosOther' : 'install.ios';
    if (/SamsungBrowser/.test(ua)) return 'install.samsung';
    if (/Firefox/.test(ua)) return /Android/.test(ua) ? 'install.firefoxAndroid' : 'install.firefoxPc';
    if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return 'install.safariMac';
    return /Android/.test(ua) ? 'install.chromeAndroid' : 'install.chromePc';
  }
  function installAsk() {
    if (standalone()) return modal(t('install.title'), '<p>' + esc(t('install.already')) + '</p>', 'install', 'installAlready');
    if (installEvt) return modal(t('install.title'), '<p>' + esc(t('install.ready')) + '</p><div class="row">' + btn('installGo', t('install.go'), 'primary', t('tip.install.go')) + '</div>', 'install');
    modal(t('install.title'), '<p>' + esc(t('install.howto')) + '</p><ol class="steps">' + t(guideKey()).split('\n').map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>', 'install');
  }
  // 설치가 끝나면 어떻게 여는지 가운데 창으로 (12-24 대표님 "안내 넣고"): 안드로이드는 [열기]·홈 화면 아이콘, PC는 브라우저가 앱 창을 저절로 연다. 두 신호(선택 결과·appinstalled)가 와도 한 번만
  let installedShown = false;
  function installedNote() { if (installedShown) return; installedShown = true; installEvt = null; shell(); modal(t('install.title'), '<p>' + esc(t(/Android|iPhone|iPad|iPod/.test(navigator.userAgent) ? 'install.doneMobile' : 'install.donePc')) + '</p>', 'install', 'installDone'); }
  function installGo() { const e = installEvt; if (!e) return installAsk(); installEvt = null; e.prompt(); e.userChoice.then(c => { if (c && c.outcome === 'accepted') installedNote(); else shell(); }, () => shell()); }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; shell(); if ($('dlg').open && $('dlg').className === 'install') installAsk(); });
  addEventListener('appinstalled', installedNote);

  // ==== 12-26 라이트 시안 짜임: 위쪽 줄 · 단계 탭(시놉시스 → 캐릭터 시트 → 목차 → 콘티 표, 노드 지도) · 왼쪽 작품 구성 · 가운데 목록 · 오른쪽 미리보기 겸 편집창 ====
  // 휴대폰(800px 이하)은 줄을 누르면 아래 창(78%)으로 편집창이 열린다. opened = 아래 창이 열려 있는지
  const fmt = i => String(i + 1).padStart(2, '0');
  const mediaNames = () => [t('m.webtoon'), t('m.novel'), t('m.video')];
  const bar = (title, tools = '') => '<div class="bar"><span class="clip">' + title + '</span><div class="tools">' + tools + '</div></div>';
  const form = html => '<div class="pad form">' + html + '</div>';
  const field = (key, label, v, rows = 0, tip = '') => '<div><label for="f-' + key + '">' + esc(label) + '</label>' + (rows
    ? '<textarea id="f-' + key + '" rows="' + rows + '" data-bind="' + key + '" data-tip="' + esc(tip || t('tip.editText')) + '">' + esc(v) + '</textarea>'
    : '<input id="f-' + key + '" data-bind="' + key + '" value="' + esc(v) + '" data-tip="' + esc(tip || t('tip.editTitle')) + '">') + '</div>';
  const note = (txt, tip) => '<p class="sub" tabindex="0" data-tip="' + esc(tip) + '">' + esc(txt) + '</p>';
  const arNote = h => window.LiteArchive ? window.LiteArchive.note(h) : '';
  let pi = 0, ci = 0, opened = false; // pi: 고른 인물, ci: 고른 컷 (ep: 고른 씬)

  // ---- 위쪽 줄·남은 무료량 ----
  let topDrawn = '';
  function shell() {
    // 12-26 검수 6: 잔액·횟수는 서버 지금 이용 상태 그대로(counted: 무료 개수를 세는지, creditsMax: 분모, 유료는 없음, max: 무료 한도)
    const MX = { ...MAX, ...(status.max || {}) }, L = status.left || MX, cr = status.credits ?? MX.credits, inWork = work && page >= 0, counted = status.counted ?? !status.paid, crMax = status.creditsMax === undefined ? (status.paid ? null : MX.credits) : status.creditsMax;
    // 12-30 총괄29 F: 메뉴 줄 오른쪽 크레딧 자리에는 '크레딧 n/400' 하나만. 소설·그림·영상 남은 무료 개수는 이 자리 말풍선과 눌렀을 때 뜨는 작은 창(quotaShow)에
    const qList = counted ? [['novel', L.novel, MX.novel], ['image', L.image, MX.image], ['video', L.video, MX.video]].map(([k, v, m]) => t('kind.' + k) + ' ' + v + '/' + m).join(' · ') : '';
    if (SIMPLE) quotaNow = { counted, L, MX, cr, crMax };
    const quota = SIMPLE ? btn('quota', cr + (crMax ? '/' + crMax : '') + ' ' + t('kind.credits'), 'quota1', t('tip.quota', { list: qList || t('quota.paid') })) : '<div class="row quota"><span>' + t('left') + '</span>' + (counted ? [['novel', L.novel, MX.novel], ['image', L.image, MX.image], ['video', L.video, MX.video]] : []).map(([k, v, m]) =>
      '<span tabindex="0" data-tip="' + esc(t('tip.left.' + k)) + '">' + t('kind.' + k) + ' <b>' + v + '/' + m + '</b></span>').join('') +
      '<em tabindex="0" data-tip="' + esc(t('tip.left.credits')) + '">' + cr + (crMax ? '/' + crMax : '') + ' ' + t('kind.credits') + '</em></div>'; // 12-26 유료 계정은 잔액만(무료 체험만 '/400')
    // 12-30 대표님 "라이트를 나도보드 초보자 보기처럼": 나도보드 메뉴 줄과 같은 자리·꼴 — 로고 · 파일 · 편집 · 보기 · (가운데) 작품 이름 · (오른쪽) 남은 무료량 · 저장/로그인.
    //   위 줄의 [PC로]·[올리기]·[…메뉴]는 파일·보기 메뉴로 옮김(화면에 있는 기능 = 메뉴에 있는 기능)
    const top = '<a class="brand" href="../index.html" data-tip="' + esc(t('tip.home')) + '"><i class="logo"></i>' + t('brand') + ' <em>' + t('lite') + '</em></a>' +
      '<div class="mbar" role="menubar" aria-label="menu">' + ['file', 'edit', 'view'].map(m => '<span class="mwrap"><button data-action="mb:' + m + '" class="mb' + (mbOpen === m ? ' on' : '') + '" role="menuitem" aria-haspopup="true" aria-expanded="' + (mbOpen === m) + '" data-tip="' + esc(t('tip.mb.' + m)) + '">' + esc(t('mb.' + m)) + '</button>' + (mbOpen === m ? mbPop(m) : '') + '</span>').join('') + '</div>' +
      (inWork ? '<b class="clip grow wtitle" id="wtitle">' + esc(work.title) + (work.example ? ' <em>' + t('exampleTag') + '</em>' : '') + '</b>' : '<span class="grow"></span>') + quota + '<i class="divider desk"></i>' + btn('cloud', t('cl.open'), 'solid icomob', t('tip.cloud'), 0, 'folder') + (SIMPLE ? btn('prefs', t('prefs'), 'solid icomob', t('tip.prefs'), 0, 'gear') : '') + // 12-30 I: 엔진 고르기는 설정 안에만 // 12-30 대표님 "라이트에서 클라우드와 아카이브는 열려야 한다": 나도보드 메뉴 줄의 클라우드 자리
      (A.signed() ? (inWork ? btn('save', saved ? t('saved') : t('save'), 'solid', t('tip.save'), 0, 'save') : '') : btn('login', t('googleLogin'), 'solid', t('tip.login')));
    if (top !== topDrawn) { topDrawn = top; $('top').innerHTML = top; } // 01-02 글자마다 같은 줄을 새로 그리지 않음
    const sv = $('savedNote'), sn = inWork && !work.example ? (saved ? t('savedState') : t('unsaved')) : ''; if (sv && sv.textContent !== sn) sv.textContent = sn;
    waitPaint();
  }
  async function refresh() {
    if (!A.signed()) return;
    try { const s = await A.call('GET', '/v1/lite/status'); status = s; shell(); } catch (e) { if (e.code === 'no_auth') render(); }
    await loadCat(); if (page === 3) render();
  }
  // 새 판 알림 (12-26 총괄25 앱↔서버 맞춤): 서버 GET /v1/app/latest?app=lite의 code가 이 판보다 크면 가운데 창으로 알림.
  // 관리자가 app:latest:lite에 이 수보다 큰 code를 넣을 때만 뜬다. 화면 파일을 새로 올리면 LITE_CODE도 올린다
  const LITE_CODE = 2027010203;
  async function newVer() {
    let r; try { r = await A.call('GET', '/v1/app/latest?app=lite'); } catch { return; }
    if (!r || !(r.code > LITE_CODE) || (!r.force && prefs.seenVer === r.code) || $('dlg').open) return;
    const notes = (prefs.lang === 'en' ? r.notesEn || r.notes : r.notes) || '';
    modal(t('upd.title'), '<p>' + esc(t('upd.body', { v: r.version || String(r.code) })) + '</p>' + (notes ? '<p class="detail" style="white-space:pre-wrap">' + esc(notes) + '</p>' : '') +
      '<div class="row">' + btn('reload:' + r.code, t('upd.go'), 'primary', t('tip.updGo')) + (r.force ? '' : btn('updLater:' + r.code, t('upd.later'), '', t('tip.updLater'))) + '</div>');
  }
  function engines() {
    const sel = (kind, label, tip) => '<div><label for="eng-' + kind + '">' + esc(label) + '</label><select id="eng-' + kind + '" data-eng="' + kind + '" data-tip="' + esc(tip) + '"><option value="">' + esc(t('eng.auto')) + '</option>' +
      cat[kind].map(r => '<option value="' + esc(r.k) + '"' + (engOf(kind) === r.k ? ' selected' : '') + '>' + esc(engName(r)) + (kind === 'video' && r.maxSec ? ' · ' + esc(t('eng.upTo', { s: r.maxSec })) : '') + (kind === 'video' && r.multiShot ? ' · ' + esc(t('eng.multi')) : '') + '</option>').join('') + '</select></div>';
    const vr = vRow(), secs = []; for (let x = 2; x <= secMax(); x++) secs.push(x);
    modal(t('eng.title'), '<div class="form">' + sel('cut', t('eng.cut'), t('tip.engCut')) + sel('sheet', t('eng.sheet'), t('tip.engSheet')) + sel('video', t('eng.video'), t('tip.engVideo')) +
      '<div><label for="eng-sec">' + esc(t('eng.sec')) + '</label><select id="eng-sec" data-eng="sec" data-tip="' + esc(t('tip.engSec')) + '"' + (vr ? '' : ' disabled') + '>' + (vr ? secs : [10]).map(x => '<option value="' + x + '"' + (x === secNow() ? ' selected' : '') + '>' + esc(t('eng.secN', { s: x })) + '</option>').join('') + '</select></div>' +
      '<p class="detail">' + esc(vr ? (status.paid ? t('eng.paidNote', { s: secMax() }) : t('eng.freeNote')) : t('eng.noVideo')) + (work && work.multi && vr && !vr.multiShot ? ' ' + esc(t('eng.noMulti')) : '') + '</p></div>' +
      '<div class="row">' + btn('close', t('eng.done'), 'primary', t('tip.engDone')) + '</div>');
  }
  function menu() {
    const n = Object.keys(prefs.hideNotes || {}).length, inWork = work && page >= 0;
    modal(t('menuT'), '<div class="menu">' + (inWork ? btn('pc', t('toPc'), 'phone solid', t('tip.toPc'), 0, 'pc') + btn('pub', t('pub'), 'phone solid', t('tip.pub'), 0, 'upload') + (page === 5 ? '' : btn('archive', t('ar.open'), 'phone solid', t('tip.arOpen'), 0, 'folder')) : '') +
      (A.signed() ? btn('engines', t('eng.open'), 'solid', t('tip.engOpen'), 0, 'gear') : '') + (standalone() ? '' : btn('install', t('install'), 'solid', t('tip.install'))) + btn('lang', prefs.lang === 'ko' ? 'English' : '한국어', 'solid', t('tip.lang')) + btn('tips', prefs.tips ? t('tipsOff') : t('tipsOn'), 'solid', t('tip.tips')) +
      (n ? btn('notesBack', t('notesBack', { n }), 'solid', t('tip.notesBack')) : '') + (A.signed() ? btn('logout', t('logout'), 'solid', t('tip.logout')) : btn('login', t('googleLogin'), 'solid', t('tip.login'))) + '</div><p class="detail">' + esc(t('pcOnly')) + '</p>');
  }
  // 12-30 맨 위 글자 메뉴(파일·편집·보기): 초보자 화면에 있는 기능만. 화면에 없는 기능은 메뉴에도 없다(대표님 "복잡한 기능은 빼버리고").
  //   항목은 모두 이미 있는 동작을 부른다(새 기능 X). 그때 쓸 수 없는 항목은 감춘다
  let mbOpen = '';
  function mbPop(m) {
    const inWork = !!(work && page >= 0), s = inWork && work.scenes[ep], cutOk = inWork && page === 3 && work.mode !== 1 && s && s.cuts[ci], hr = '<hr>';
    const it = (a, label, tip, ico = '', cls = '') => btn(a, label, 'mi' + (cls ? ' ' + cls : ''), tip, 0, ico);
    let h = '';
    if (m === 'file') h = it('back', t('newWork'), t('tip.newWork'), 'plus') + it('example', t('exampleOpen'), t('tip.example')) + it('cloud', t('cl.open'), t('tip.cloud'), 'folder') + (inWork && page !== 5 ? it('archive', t('ar.open'), t('tip.arOpen'), 'folder') : '') + it('clSyn', t('cl.synImp'), t('tip.clSynImp'), 'doc') +
      (inWork ? hr + (A.signed() && !work.example ? it('save', t('save'), t('tip.save'), 'save') : '') + it('pc', t('toPc'), t('tip.toPc'), 'pc') + it('pub', t('pub'), t('tip.pub'), 'upload') : '') + hr +
      it('prefs', t('prefs'), t('tip.prefs'), 'gear') + (standalone() ? '' : it('install', t('install'), t('tip.install'))) + (A.signed() ? it('logout', t('logout'), t('tip.logout')) : it('login', t('googleLogin'), t('tip.login')));
    else if (m === 'edit') h = inWork ? it('addChar', t('charAdd'), t('tip.charAdd'), 'plus') + it('addScene', t('sceneAdd'), t('tip.sceneAdd'), 'plus') + (page === 3 && work.mode !== 1 && s ? it('addCut', t('cutAdd'), t('tip.cutAdd'), 'plus') : '') +
      (cutOk ? hr + it('up', t('cutUp'), t('tip.cutUp'), 'up') + it('down', t('cutDown'), t('tip.cutDown'), 'down') + it('remove', t('cutRemove'), t('tip.cutRemove')) : '') +
      (filmItems().length ? hr + it('filmCap', t('cap.menu'), t('tip.capMenu'), 'film') + it('filmJoin', t('join.add'), t('tip.filmJoin'), 'film') + (joined && sameWork(joined.work) ? it('joinShow', t('join.open'), t('tip.joinOpen'), 'play') : '') : '') : '<p class="mnone">' + esc(t('mb.none')) + '</p>';
    else { const n = Object.keys(prefs.hideNotes || {}).length;
      h = (inWork ? [t('tab.syn'), t('tab.cast'), t('tab.outline'), work.mode === 1 ? t('tab.novel') : t('tab.board')].map((x, i) => it('go:' + i, x, t('tip.tab' + i + (i === 3 && work.mode === 1 ? 'n' : '')), '', page === i ? 'on' : '')).join('') + hr : '') +
        it('lang', prefs.lang === 'ko' ? 'English' : '한국어', t('tip.lang')) + it('tips', prefs.tips ? t('tipsOff') : t('tipsOn'), t('tip.tips')) + (n ? it('notesBack', t('notesBack', { n }), t('tip.notesBack')) : ''); }
    return '<div class="mpop" role="menu">' + h + '</div>';
  }
  const mbClose = () => { if (!mbOpen) return; mbOpen = ''; shell(); };
  // 12-30 F: 크레딧 자리를 누르면 남은 무료량 작은 창
  let quotaNow = null;
  function quotaShow() {
    const q = quotaNow; if (!q) return;
    modal(t('left'), (q.counted ? '<ul class="qlist">' + [['novel', q.L.novel, q.MX.novel], ['image', q.L.image, q.MX.image], ['video', q.L.video, q.MX.video]].map(([k, v, m]) => '<li tabindex="0" data-tip="' + esc(t('tip.left.' + k)) + '">' + esc(t('kind.' + k)) + ' <b>' + v + '/' + m + '</b></li>').join('') + '</ul>' : '') +
      '<p tabindex="0" data-tip="' + esc(t('tip.left.credits')) + '">' + esc(t('kind.credits')) + ' <b>' + q.cr + (q.crMax ? '/' + q.crMax : '') + '</b></p>');
  }
  // 12-30 I: 메뉴 줄 [설정] = 엔진 고르기(로그인해야 엔진 목록이 옴)
  const prefsShow = () => A.signed() ? engines() : modal(t('prefs'), '<p>' + esc(t('prefs.login')) + '</p>' + btn('login', t('googleLogin'), 'primary', t('tip.login')));

  // ---- 홈 (12-30 대표님 "홈화면을 지금의 나도보드와 비슷하게 최근작품이나 소설, 웹툰, 영상 고를 수 있게" · "핸드폰에서 열리는걸 감안 해서") ----
  // 나도보드 홈(#home)의 세 칸만: ① 이어서 작업하기 ② 새 작품 시작(웹툰·소설·영상 카드) ③ 최근 작품(이 브라우저 작품 + 로그인하면 클라우드 작품 목록, 읽기만)
  //   왼쪽 줄(그림판·영상 편집기·배우기·소식)은 가져오지 않음(초보자 꼴). 휴대폰 폭이 먼저: 한 줄 세로 흐름, 넓으면 카드 셋 가로 + 최근 작품 격자(CSS만으로)
  //   카드를 누르면 그 형식으로 지금의 '한 줄 시놉시스 → [캐릭터 시트로]' (AI·크레딧 없음). 클라우드 목록 읽기는 동기화가 아님(자동 동기화 없음)
  let homeNew = false, homeCl = null, homeClBusy = false; // homeNew: 카드를 눌러 시놉시스 칸을 연 상태, homeCl: 홈 최근 작품용 클라우드 목록 { works, used, quota }
  const whenOf = v => { const n = typeof v === 'number' ? v : Date.parse(v || '') || 0; return n ? new Date(n).toLocaleString(prefs.lang === 'en' ? 'en' : 'ko', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  const atOf = v => typeof v === 'number' ? v : Date.parse(v || '') || 0;
  const HOME_KINDS = [['webtoon', 'img'], ['novel', 'doc'], ['video', 'film']]; // mode 0·1·2 차례
  // ---- 12-30 총괄29 [2] 클라우드 작품 받아 이어 하기: 라이트가 전부 담을 수 있는 작품만(애매하면 열지 않음) ----
  //   받기는 작가가 눌렀을 때만(자동 동기화 아님). 올리기는 지금처럼 [저장]만. 19 작품은 열지 않음
  const LITE_FILE = p => p === '작품설정.md' || p === '_마스터.ndc' || /^[^/]+_1화\.ndc$/.test(p) || /^\.nado-process\/[^/]+_1화\.md$/.test(p) || /^assets\/(캐릭터_[^/]+|1화_\d+-\d+_결과)\.(png|jpg|webp|mp4|webm)$/.test(p) || /^assets\/(1화_\d+-\d+_소품\d*(_\d+)?|공간_[^/]+)\.(png|jpg|webp)$/.test(p); // 12-30 (다) 놓은 클라우드 그림
  // → { ok:true, work, rev, hashes } | { ok:false, changed? }. 이 기기의 작품은 건드리지 않는다(읽기만)
  async function clRead(id) {
    const r = await A.call('GET', '/v1/cloud/works/' + id);
    if (String(r.rating) === '19') return { ok: false };
    const live = Object.entries(r.files || {}).filter(([, f]) => f && f.h && !(f.trash || f.deleted));
    if (!live.length || live.some(([p, f]) => !LITE_FILE(p) || (f.a && f.a !== 'lite'))) return { ok: false }; // 라이트가 쓰지 않는 파일이 하나라도 있으면(PC 여러 화 작품 등) 열지 않음. 출처 칸(a)이 오면 lite만
    const tx = {}, assets = {}, dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }); // BOM도 글자로 남겨 다시 쓴 것과 달라지면 열지 않음
    for (const [p, f] of live) {
      if (p.startsWith('assets/')) { assets[p] = f.h; continue; } // 그림은 받지 않음(볼 때만), 지문만
      const buf = await (await clFile(id, f.h)).arrayBuffer(); // 받기 실패 → 던짐 → 아무것도 바꾸지 않음
      if (await sha(buf) !== f.h) return { ok: false, changed: true };
      try { tx[p] = dec.decode(buf); } catch { return { ok: false }; }
    }
    const w = N.parse(tx, assets, id, (window.I18N && window.I18N.ko) || {}), fixed = w && fixWork(w); if (!fixed) return { ok: false };
    // 다시 써 보기: 모든 글 파일이 글자 하나까지 같고, 그림 경로·지문이 모두 맞아야 함(아무것도 안 고치고 [저장]하면 바뀜 0건)
    const back = N.textFiles(fixed), out = new TextDecoder();
    if (back.length !== Object.keys(tx).length || back.some(f => tx[f.path] !== out.decode(f.bytes))) return { ok: false };
    const ap = N.assetNames(fixed).map(a => [N.pathOf(a), a.ref.ch]).concat(N.placed(fixed).list.map(x => [x.path, x.h])); // 놓은 그림도 경로·지문까지(같은 경로가 둘이면 같은 지문)
    const am = new Map(); for (const [p, h] of ap) { if (am.has(p) && am.get(p) !== h) return { ok: false }; am.set(p, h); } // 씬 배경 한 줄은 여러 씬이 같은 경로
    if (am.size !== Object.keys(assets).length || [...am].some(([p, h]) => assets[p] !== h)) return { ok: false };
    const again = await A.call('GET', '/v1/cloud/works/' + id); if (again.rev !== r.rev) return { ok: false, changed: true }; // 받는 동안 판이 바뀜
    return { ok: true, work: fixed, rev: r.rev, hashes: Object.fromEntries(live.map(([p, f]) => [p, f.h])) };
  }
  const pendOf = w => !!(w && w.cloud && w.cloud.pend && Object.keys(w.cloud.pend).length);
  // id: 클라우드 작품, lid: 이 기기의 같은 작품(고침이 없을 때만 그 자리에 받음). fresh: [클라우드 판 받기] — 이 기기 것은 그대로 두고 새 작품으로
  const filmWaits = w => w.scenes.some(s => [...s.cuts, ...(s.hist || []).flatMap(h => h.cuts)].some(c => c.filmJob && c.filmJob.owner === me())); // 만들던 영상이 있는 작품은 클라우드 판으로 바꿔 열지 않음(작업 번호는 이 기기에만 있음)
  async function clTake(id, lid, fresh) {
    const g = clGen; busy = 'cloud'; shell();
    let res; try { res = await clRead(id); } catch (e) { if (g !== clGen) return; busy = ''; shell(); return fail(e); }
    if (g !== clGen) return; // 받는 사이 계정이 바뀜: 앞 계정 작품을 열지 않음
    busy = '';
    if (!res.ok && res.changed) return modal(t('imp.changedT'), '<p>' + esc(t('imp.changed')) + '</p>' + btn('close', t('close'), 'primary', t('tip.close')), 'err');
    if (!res.ok) { // 라이트가 다 담지 못하는 작품: 이어 쓰기로 열지 않고 지금 클라우드 창(시트 가져오기) + 한 줄 안내
      if (lid && openLocal(lid)) return action('resume');
      if (!cloud && homeCl) cloud = { works: homeCl.works, all: homeCl.all, used: homeCl.used, quota: homeCl.quota, open: null };
      await clOpen(id); if (cloud && cloud.open && cloud.open.id === id) { cloud.open.note = t('imp.pcOnly'); clPaint(); } return;
    }
    if (lid && !fresh) { const cur = loadWork(workOwner, lid); if (cur && (cur.dirty || pendOf(cur) || liveOf(workOwner, lid) || filmWaits(cur))) { openLocal(lid); return action('resume'); } } // 올리지 않은 고침·충돌: 이 기기 편집본 그대로
    if (!flush()) return; copiedNote();
    const w = res.work; w.lid = lid && !fresh ? lid : newId(); w.cloud = { id, rev: res.rev, hashes: res.hashes, pend: {} };
    if (work && work.lid === w.lid && notes.has(work)) notes.set(w, notes.get(work));
    work = w; mode = w.mode; syn = w.synopsis; saved = true; ep = 0; ci = 0; pi = 0; keep(); workBack();
    page = w.scenes.length ? (w.mode === 1 ? 2 : 3) : 1; render(false); scrollTo(0, 0);
  }
  // 홈 최근 작품(이 기기) 열기: 클라우드에 더 새 판이 있고 이 기기 것에 고침이 없으면 받아서 엶
  function homeOpen(id) {
    const e = readList(workOwner).find(x => x.id === id); if (!e) return;
    const hw = e.cloud && homeCl && homeCl.works.find(x => x.id === e.cloud);
    if (hw && +hw.rev > +(e.rev || 0) && !e.dirty && A.signed() && !liveOf(workOwner, id)) return clTake(e.cloud, id);
    if (openLocal(id)) action('resume');
  }
  async function homeLoad() {
    if (homeCl || homeClBusy || !A.signed()) return; homeClBusy = true; const g = clGen;
    try { const r = await clWorks(); if (g !== clGen) return; homeCl = { works: r.works, all: r.all, used: r.used, quota: r.quota }; } // 19는 지금 라이트 범위 그대로(클라우드 창과 같게 뺌)
    catch (e) { if (g !== clGen) return; homeCl = { works: [], used: 0, quota: 0, err: !(e && e.code === 'no_auth') }; }
    homeClBusy = false; if (page < 0 && !homeNew) render(false);
  }
  function start() {
    if (homeNew) return startNew();
    const locals = worksOf(workOwner), cur = work && !work.example ? work.lid : '';
    const top = locals[0], mine = top ? { title: top.title, mode: top.mode, at: top.at, a: 'wopen:' + top.id } : null;
    const cont = mine ? '<div class="hm-cont"><div><small>' + esc(t('home.cont')) + '</small><b>' + esc(mine.title || '—') + '</b><span>' + esc([mediaNames()[mine.mode], whenOf(mine.at)].filter(Boolean).join(' · ')) + '</span></div>' +
      btn(mine.a, t('home.cont.open'), 'primary', t('tip.home.cont.open'), 0, 'right') + '</div>' : '';
    const presets = '<div class="hm-presets">' + HOME_KINDS.map(([k, ic], i) => btn('newKind:' + i, '<b>' + esc(mediaNames()[i]) + '</b><small>' + esc(t('home.p.' + k + '.d')) + '</small>', 'solid hm-preset', t('tip.home.preset.' + k), 0, ic)).join('') + '</div>';
    const rows = [];
    for (const e of locals) { const hw = e.cloud && homeCl && homeCl.works.find(x => x.id === e.cloud), newer = !!hw && +hw.rev > +(e.rev || 0);
      rows.push({ a: 'wopen:' + e.id, here: 1, pull: newer && e.dirty ? e.cloud : '', newer, name: e.title || '—', kind: mediaNames()[e.mode], at: e.at || 0, where: newer ? t('home.here') + ' · ' + t('imp.newer') : t('home.here'), tip: t('tip.home.recentHere') }); }
    const mineCl = new Set(locals.map(e => e.cloud).filter(Boolean)); // 이 기기에도 있는 클라우드 작품은 이 기기 줄 하나로
    if (A.signed() && homeCl) for (const w of homeCl.works) { if ([CL_VAULT, CL_MEMO, CL_SYN].includes(w.name) || mineCl.has(w.id)) continue; const mi = ['webtoon', 'novel', 'video'].indexOf(w.medium);
      rows.push({ a: 'homeCl:' + w.id, name: w.name || '—', kind: mi >= 0 ? mediaNames()[mi] : '', at: atOf(w.updatedAt), where: t('cl.open'), tip: t('tip.home.recentCl') }); }
    rows.sort((x, y) => (y.here || 0) - (x.here || 0) || y.at - x.at);
    const list = rows.map(r => '<div class="hm-item" data-name="' + esc(String(r.name).toLowerCase()) + '">' + btn(r.a, '<b>' + esc(r.name) + '</b><small>' + esc([r.kind, r.where, whenOf(r.at)].filter(Boolean).join(' · ')) + '</small>', 'solid hm-row', r.tip) + (r.pull ? btn('homePull:' + r.pull, t('imp.pull'), 'solid hm-pull', t('tip.imp.pull')) : '') + '</div>').join('');
    const state = !A.signed() ? '<p class="hm-none">' + esc(t('home.loginRecent')) + '</p>' + btn('login', t('googleStart'), 'primary', t('tip.login')) + '<div id="gsi" hidden></div>'
      : !homeCl ? '<p class="hm-none">' + esc(t('home.loading')) + '</p>' : homeCl.err ? '<p class="hm-none">' + esc(t('home.clFail')) + '</p>' : '';
    if (A.signed() && !homeCl) setTimeout(homeLoad, 0);
    return '<section class="home"><div class="hm">' + cont +
      '<div class="hm-top"><h2>' + esc(t('home.h')) + '</h2><p class="sub">' + esc(t('home.sub')) + '</p></div>' +
      '<div class="hm-sec"><h3>' + esc(t('home.start')) + '</h3></div>' + presets +
      '<div class="hm-sec"><h3>' + esc(t('home.recent')) + '</h3>' + (list ? '<label class="hm-q"><input id="home-q" type="search" autocomplete="off" placeholder="' + esc(t('home.q.ph')) + '" aria-label="' + esc(t('home.q.ph')) + '" data-tip="' + esc(t('tip.home.q')) + '"></label>' : '') + '</div>' + // 12-30 이음 대조: 최근 작품이 없으면 찾기 칸을 그리지 않음(처음 쓰는 사람은 위 카드 셋이 먼저). 찾기는 아래 목록만 거르고 '이어서 작업하기' 칸은 그대로
      '<div class="hm-acts">' + btn('cloud', t('cl.open'), 'solid', t('tip.cloud'), 0, 'folder') + btn('example', t('exampleOpen'), 'solid', t('tip.example')) + '</div>' +
      state + (list ? '<div class="hm-list">' + list + '</div>' : A.signed() && homeCl && !homeCl.err ? '<p class="hm-none">' + esc(t('home.noRecent')) + '</p>' : '') + '</div></section>';
  }
  // 카드를 누른 뒤: 그 형식으로 한 줄 시놉시스 → [캐릭터 시트로] (지금 흐름 그대로, AI·크레딧 없음)
  function startNew() {
    return '<section class="home"><div class="hm"><div class="script form hm-form">' + '<div class="row">' + btn('homeBack', t('home.back'), 'solid', t('tip.home.back'), 0, 'left') + '</div>' +
      '<h1>' + t('newWork') + '</h1><p class="sub">' + t('heroSub') + '</p><fieldset><legend>' + t('mediaLabel') + '</legend><div class="row wrap">' +
      mediaNames().map((m, i) => btn('mode:' + i, m, mode === i ? 'on' : 'solid', t('tip.mode' + i))).join('') + '</div></fieldset>' +
      '<div><label for="syn">' + t('synLabel') + '</label><textarea id="syn" rows="4" placeholder="' + esc(t('synPh')) + '" data-tip="' + esc(t('tip.syn')) + '">' + esc(syn) + '</textarea></div>' +
      btn('begin', t('toCast'), 'primary big', t('tip.begin'), 0, 'right') + btn('clSyn', t('cl.synImp'), 'solid', t('tip.clSynImp'), 0, 'doc') + (A.signed() ? '' : '<div id="gsi" hidden></div>') + '</div></div></section>';
  }

  // ---- 단계 탭 ----
  function nav() {
    const names = [t('tab.syn'), t('tab.cast'), t('tab.outline'), work.mode === 1 ? t('tab.novel') : t('tab.board'), t('tab.map')], ic = ['doc', 'cast', 'list', 'table', 'map'];
    // 12-30 나도보드 탭 줄과 같은 차례: 판(지금 형식) · 홈 · 단계 탭. 판은 보기만(바꾸기는 시놉시스 창 편집창)
    return '<span class="medtag" tabindex="0" data-tip="' + esc(t('tip.medTag')) + '">' + esc(mediaNames()[work.mode] || '') + '</span>' + btn('back', t('tab.home'), '', t('tip.tabHome')) + names.slice(0, 4).map((x, i) => btn('go:' + i, x, page === i ? 'current' : '', t('tip.tab' + i + (i === 3 && work.mode === 1 ? 'n' : '')), 0, ic[i])).join('') + '<span class="grow"></span>' + btn('go:4', names[4], page === 4 ? 'current' : '', t('tip.tab4'), 0, ic[4]) + // 12-30 H: 노드 지도·결과물은 오른쪽 아카이브 옆
      (work.mode !== 1 ? btn('results', t('res.go'), '', t('tip.res'), 0, 'img') : '') +
      (page === 5 ? btn('arBack', t('ar.backWork'), '', t('tip.arBack'), 0, 'left') : btn('archive', t('ar.open'), '', t('tip.arOpen'), 0, 'folder')); // 12-30 아카이브는 휴대폰에서도 탭 줄에 보이게(반드시 열림)
  }

  // ---- 왼쪽: 작품 구성 (목차 · 씬 · 지금 씬의 컷 · 등장인물) ----
  function tree() {
    let h = bar(t('tree.work'), btn('addScene', t('sceneAdd'), 'icon', t('tip.sceneAdd'), 0, 'plus')) + '<div class="tree">' + btn('go:2', '<b>' + esc(t('tab.outline')) + '</b>', page === 2 ? 'on' : '', t('tip.tab2'), 0, 'down');
    work.scenes.forEach((s, i) => {
      const cur = i === ep;
      h += btn('scene:' + i, '<span>' + fmt(i) + '　' + esc(s.title || t('sceneNew')) + '</span>', 'child' + (cur && (page === 2 || page === 3) ? ' on' : ''), t('tip.treeScene'), 0, cur ? 'down' : 'right');
      if (cur && work.mode !== 1) s.cuts.forEach((c, j) => { h += btn('cut:' + j, (c.img ? imgEl(c.img, 'thumb') : icon('img')) + '<span>' + esc(t('cutN', { n: j + 1 })) + '</span>', 'leaf' + (page === 3 && j === ci ? ' on' : ''), t('tip.treeCut')); });
    });
    h += '</div>' + bar(t('tree.cast'), btn('addChar', t('charAdd'), 'icon', t('tip.charAdd'), 0, 'plus')) + '<div class="tree">' +
      work.people.map((p, i) => btn('person:' + i, (hasSheet(p) ? sheetPic(p, 'face') : icon('cast')) + '<span>' + esc(p.name || t('charUnnamed')) + '</span>', page === 1 && pi === i ? 'on' : '', t('tip.treePerson'))).join('') + '</div>';
    return h;
  }

  // ---- 가운데: 지금 탭의 목록 ----
  const chooseEp = () => '<select id="choose" aria-label="' + esc(t('a.ep')) + '" data-tip="' + esc(t('tip.chooseEp')) + '">' + work.scenes.map((e, i) => '<option value="' + i + '" ' + (ep === i ? 'selected' : '') + '>' + esc(t('epN', { n: i + 1 })) + ' ' + esc(e.title) + '</option>').join('') + '</select>';
  const multiOf = (w = work) => !!(w && w.multi && w.mode === 2 && (!vRow() || vRow().multiShot)); // 12-26 여러 컷 영상은 멀티샷을 받는 영상 엔진에서만(고르지 않으면 서버 기본 멀티샷 엔진), 아니면 한 컷 영상 // 여러 컷 영상 작품: 첫 컷만 그림, 그 그림으로 씬의 모든 컷을 영상 하나에
  const whoLine = c => (c.who || []).map(n => { const p = work.people.find(x => x.name === n), mk = p ? mkAt(p, c) : ''; return esc(n) + ' ' + (hasSheet(p) ? t('sheetAuto') : t('sheetNone')) + (mk ? ' · ' + esc(t('mk.cut', { w: MK.name(MK.BY[mk], prefs.lang) })) : ''); }).join(' · ');
  const mkAt = (p, c) => { const si = work.scenes.findIndex(x => x.cuts.includes(c)); return si < 0 ? '' : MK.keyAt(work.scenes, p, si, work.scenes[si].cuts.indexOf(c)); }; // 12-27 이 컷에 걸린 메이크업 키
  const nextBtn = i => i === 1 ? btn('go:2', t('toOutline'), 'solid', t('tip.toOutline'), 0, 'right') : i === 2 ? btn('go:3', work.mode === 1 ? t('toNovel') : t('toBoard'), 'solid', work.mode === 1 ? t('tip.toNovel') : t('tip.toBoard'), 0, 'right') : btn('go:1', t('toCast'), 'solid', t('tip.toCast'), 0, 'right');
  // 12-30 초보자 보기의 '가운데 창 머리': AI 따라 만들기 1~4 단계와 상태(끝남·지금·대기). 누르면 그 탭(이미 있는 go 동작)
  //   상태 판정: 시놉시스 글 있음 / 모든 인물 시트 있음 / 씬 있음 / 모든 씬의 컷 그림(소설은 본문) 있음 — 나도보드 easyState와 같은 기준
  function stepDone() {
    const imgsOk = s => s.cuts.length && (multiOf() && s.cuts.length >= 2 ? !!s.cuts[0].img : s.cuts.every(c => c.img));
    return [!!String(work.synopsis || '').trim(), work.people.length > 0 && work.people.every(hasSheet), work.scenes.length > 0,
      work.scenes.length > 0 && work.scenes.every(s => work.mode === 1 ? !!String(s.novel || '').trim() : imgsOk(s))];
  }
  function stepsBar() {
    const done = stepDone(), names = [t('tab.syn'), t('tab.cast'), t('tab.outline'), work.mode === 1 ? t('tab.novel') : t('tab.board')];
    return '<div class="steps"><b tabindex="0" data-tip="' + esc(t('tip.steps')) + '">' + esc(t('steps.title')) + '</b>' + names.map((x, i) => {
      const st = page === i ? 'now' : done[i] ? 'done' : 'wait';
      return btn('go:' + i, '<i>' + (i + 1) + '</i><span>' + esc(x) + '</span><small>' + esc(t('st.' + st)) + '</small>', 'step ' + st, t('tip.step', { n: i + 1, name: x, state: t('st.' + st) }));
    }).join('') + '</div>';
  }
  // 창마다 '이 창에서 할 일' 카드 하나(글만, 단추는 창 안의 큰 단추 그대로 — 겹치는 단추를 만들지 않음, 철칙 6)
  const todoCard = (n, key, cost) => '<div class="todo" tabindex="0" data-tip="' + esc(t('tip.todo')) + '"><i>' + n + '</i><div><b>' + esc(t('todo.' + key + '.t')) + '</b><small>' + esc(t('todo.' + key + '.d')) + '</small></div><span>' + esc(cost === 'free' ? t('todo.free') : cost ? t('est', { n: cost }) : '') + '</span></div>';
  function midSyn() {
    return bar(esc(t('tab.syn')), btn('open', t('edit'), 'phone solid', t('tip.openEdit'))) + '<div class="script form">' + todoCard(1, 'syn', 'free') + '<h1>' + esc(work.title) + '</h1><small>' + mediaNames()[work.mode] + (work.style ? '　/　' + esc(work.style) : '') + '</small><p>' + esc(work.synopsis || t('synEmpty')) + '</p>' + nextBtn(0) + '</div>';
  }
  function midCast() {
    const list = work.people.map((p, i) => btn('person:' + i, (hasSheet(p) ? sheetPic(p, 'pic') : '') + '<span><b>' + fmt(i) + '　' + esc(p.name || t('charUnnamed')) + '</b><small>' + esc(p.bio || p.look || '') + '</small></span>', 'entry' + (pi === i ? ' on' : ''), t('tip.entryPerson'))).join('');
    const nx = work.people.findIndex(p => !hasSheet(p)), nxName = nx >= 0 ? work.people[nx].name || t('charUnnamed') : ''; // 12-30 초보자 보기 [AI 다음 인물 시트 만들기]: 시트 없는 다음 인물에 이미 있는 시트 만들기를 부름
    return bar(esc(t('tab.cast')), btn('addChar', t('charAdd'), 'solid', t('tip.charAdd'), 0, 'plus')) + '<div class="script form">' + todoCard(2, 'cast', work.people.length ? est('sheet') : est('outline')) + (work.people.length ? '<p class="sub">' + t('castHint') + '</p>' + (XPON() ? window.LiteXP.slot('people', work) : '') + list : '<p class="empty">' + t('noPeople') + '</p>') +
      (nx >= 0 && work.people.length ? btn('sheet:' + nx, esc(t('nextSheet', { name: nxName })), 'primary big', t('tip.nextSheet', { name: nxName }), est('sheet'), 'img') : '') +
      '<div class="row wrap">' + (work.people.length ? btn('refind', t('peopleRefind'), 'solid', t('tip.peopleRefind'), est('outline')) : btn('chars', t('aiChars'), 'primary', t('tip.aiChars'), est('outline'))) + (work.people.some(p => p.sheet) ? redoBtn('cast') : '') + '</div>' + nextBtn(1) + '</div>';
  }
  function midOutline() {
    const list = work.scenes.map((s, i) => btn('sceneOpen:' + i, '<span><b>' + fmt(i) + '　' + esc(s.title || t('untitled')) + '</b><small>' + esc(s.summary) + '</small></span>', 'entry' + (ep === i ? ' on' : ''), t('tip.entryScene'))).join('');
    return bar(esc(t('tab.outline')), btn('addScene', t('sceneAdd'), 'solid', t('tip.sceneAdd'), 0, 'plus')) + '<div class="script form">' + todoCard(3, 'outline', est('outline')) + (status.paid ? '' : note(t('free2ep'), t('tip.free2ep'))) + (multiOf() ? note(t('multiOn'), t('tip.multiOn')) : '') +
      (list || '<p class="empty">' + t('outlineEmpty') + '</p>') + '<div class="row wrap">' + (work.scenes.length ? redoBtn('outline') : btn('make', t('makeOutline'), 'primary', t('tip.make'), est('outline'))) + '</div>' + (work.scenes.length ? nextBtn(2) : '') + '</div>';
  }
  // [AI 끝까지 만들기] 줄: 도는 중이면 진행·[멈추기], 멈춘 작품은 [AI 이어서 만들기]
  function autoBar() {
    if (doing('auto') && autoRun) return '<div class="pad row wrap autobar"><i class="busy"></i><span class="grow">' + esc(t('auto.run', { n: autoRun.n, total: Math.max(autoRun.total, autoRun.n) })) + '</span>' + btn('autoStop', autoRun.stop ? t('auto.stopping') : t('auto.stop'), 'solid', t('tip.autoStop')) + '</div>';
    const left = autoPlan().length;
    return left ? '<div class="pad row wrap autobar"><span class="grow sub">' + esc(work.auto && work.auto.paused ? t('auto.paused', { n: left }) : t('auto.hint', { n: left })) + '</span>' + btn('auto', work.auto && work.auto.paused ? t('auto.resume') : t('auto.go'), 'primary', t('tip.auto'), autoPlan().reduce((a, x) => a + (x.cost || 0), 0)) + '</div>' : '';
  }
  // 씬 시간 줄: 총 시간(영상)·컷 수 자동/지정 + [시간 다시 나누기] + 지금 합계
  function timeBar(s) {
    const vid = work.mode === 2, sum = S.sumOf(s.cuts), locked = s.cuts.filter(c => c.lock).length, tot = [];
    for (let x = 5; x <= S.TOTAL.max; x += 5) tot.push(x);
    if (s.total > 0 && !tot.includes(s.total)) tot.push(s.total);
    const cnt = []; for (let x = S.COUNT.min; x <= S.COUNT.max; x++) cnt.push(x);
    return '<div class="pad row wrap timebar">' + (vid ? '<label class="inl">' + esc(t('totalL')) + '<select data-scene="total" data-tip="' + esc(t('tip.sceneTotal')) + '"><option value="0">' + esc(t('autoNow', { s: sum })) + '</option>' + tot.sort((a, b) => a - b).map(x => '<option value="' + x + '"' + (s.total === x ? ' selected' : '') + '>' + esc(t('eng.secN', { s: x })) + '</option>').join('') + '</select></label>' : '') +
      '<label class="inl">' + esc(t('countL')) + '<select data-scene="count" data-tip="' + esc(t('tip.sceneCount')) + '"><option value="0">' + esc(t('countAuto')) + '</option>' + cnt.map(x => '<option value="' + x + '"' + (s.count === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label>' +
      (vid ? btn('spread', t('spread'), 'solid', t('tip.spread'), 0, 'split') : '') + '<small class="grow">' + esc((vid ? t('sumLine', { s: sum, n: s.cuts.length }) : t('cutsN', { n: s.cuts.length }))) + (vid && s.cuts.length && engSum(s) !== Math.round(sum) ? esc(t('engSumLine', { s: engSum(s) })) : '') + (locked ? esc(t('lockedN', { n: locked })) : '') + '</small></div>';
  }
  // 영상 엔진이 실제로 만들 길이 합(컷마다 엔진 한도 2초~ 안으로 맞춘 값) — 대본 길이와 다르면 함께 보임
  const engSum = sc => sc.cuts.reduce((a, c) => a + vsecOf(c), 0);
  function midBoard() {
    const s = work.scenes[ep];
    if (!s) return bar(esc(work.mode === 1 ? t('tab.novel') : t('tab.board'))) + form('<p>' + t('needScene') + '</p>' + btn('go:2', t('toOutline'), 'solid', t('tip.toOutline'), 0, 'right'));
    const head = esc(t('sceneN', { n: ep + 1 })) + (s.heading ? ' · ' + esc(s.heading) : '') + '　' + esc(s.title), pick = work.scenes.length > 1 ? chooseEp() : '';
    if (work.mode === 1) return bar(head, pick + btn('open', t('novelEdit'), 'phone solid', t('tip.openEdit'))) + '<div class="pad">' + todoCard(4, 'novel', est('novel')) + '</div>' + autoBar() + '<div class="script"><p>' + esc(s.novel || t('novelEmpty')) + '</p></div>';
    const multi = multiOf() && s.cuts.length >= 2, todo = emptyCuts().length;
    let h = bar(head, pick + btn('addCut', t('cutAdd'), 'solid', t('tip.cutAdd'), 0, 'plus')) + (multi ? '<div class="pad">' + note(t('multiCuts', { n: s.cuts.length }), t('tip.multiOn')) + '</div>' : '') + '<div class="pad">' + todoCard(4, 'board', s.cuts.length ? est('image') : est('conti')) + '</div>';
    // 12-26 L1 대본 표: 시간 구간(영상)·샷 크기·카메라 무빙(영상) 열. 넓은 화면은 표 안에서 바로 고르고, 휴대폰은 장면 글 아래 짧은 줄로 보이고 아래 창에서 고친다
    const vid = work.mode === 2 && !SIMPLE, sp = S.spans(s.cuts), sel = (f, i, keys, cur, kind, tip) => '<select class="cellsel" data-cutf="' + f + ':' + i + '" aria-label="' + esc(t(kind === 'shot' ? 'f.shot' : kind === 'move' ? 'f.move' : kind === 'focus' ? 'f.focus' : 'f.sec')) + '" data-tip="' + esc(t(tip)) + '"><option value="">' + esc(t('notSet')) + '</option>' + keys.map(k => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + esc(t(kind + '.' + k)) + '</option>').join('') + '</select>';
    const secSel = (i, c) => { const v = S.secOf(c), opts = []; for (let x = 1; x <= 30; x++) opts.push(x); if (!opts.includes(v)) opts.push(v); return '<select class="cellsel" data-cutf="sec:' + i + '" aria-label="' + esc(t('f.sec')) + '" data-tip="' + esc(t('tip.cutSec')) + '">' + opts.sort((x, y) => x - y).map(x => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + esc(t('eng.secN', { s: x })) + '</option>').join('') + '</select>'; };
    const camLine = c => [...S.pickKeys(c).map(k => t('shot.' + k)), S.FOCUS.includes(c.focus) ? t('focus.' + c.focus) : '', vid && c.move ? (c.move === 'custom' ? c.moveText || t('move.custom') : t('move.' + c.move)) : ''].filter(Boolean).join(' · ');
    if (s.cuts.length) h += autoBar() + (SIMPLE ? '' : timeBar(s)) + '<table class="script2' + (vid ? ' vid' : '') + '"><thead><tr>' + [['cutCol', 'tip.col.cut', ''], ...(vid ? [['timeCol', 'tip.col.time', 'tc']] : []), ['imgCol', 'tip.col.img', ''], ['bodyCol', 'tip.col.body', ''], ...(SIMPLE ? [] : [['shotCol', 'tip.col.shot', 'xc']]), ...(vid ? [['moveCol', 'tip.col.move', 'xc']] : [])].map(([k, tk, cl]) => '<th class="' + cl + '" tabindex="0" data-tip="' + esc(t(tk)) + '">' + esc(t(k)) + '</th>').join('') + '</tr></thead><tbody>' +
      s.cuts.map((c, i) => '<tr data-row="' + i + '" class="' + (ci === i ? 'chosen' : '') + (c.lock ? ' locked' : '') + '"><td>' + (SIMPLE ? (ci === i ? '<em>' + fmt(i) + '</em>' : fmt(i)) + '</td>' : '') + (SIMPLE ? '' : '<input type="checkbox" class="pick" data-pick="' + i + '"' + (picked.has(i) ? ' checked' : '') + (c.lock ? ' disabled' : '') + ' aria-label="' + esc(t('pick', { n: i + 1 })) + '" data-tip="' + esc(c.lock ? t('tip.pickLocked') : t('tip.pick')) + '">' + (ci === i ? '<em>' + fmt(i) + '</em>' : fmt(i)) + btn('lock:' + i, c.lock ? t('unlock') : t('lock'), 'icon lockb' + (c.lock ? ' on' : ''), c.lock ? t('tip.unlock') : t('tip.lock'), 0, 'lock') + '</td>') +
        (vid ? '<td class="tc"><small>' + esc(t('span', { a: sp[i][0], b: sp[i][1] })) + '</small>' + secSel(i, c) + '</td>' : '') +
        '<td>' + btn('cut:' + i, c.img ? imgEl(c.img, '', t('cutN', { n: i + 1 })) : '<span class="blank">' + esc(multi && i > 0 ? t('shotShort') : t('noImg')) + '</span>', 'cell', t('tip.rowCut')) + '</td><td>' + esc(c.text || t('cutEmpty')) +
        (c.dir ? '<small>' + t('f.dir') + '　' + esc(c.dir) + '</small>' : '') + (c.line ? '<small>' + t('f.line') + '　“' + esc(c.line) + '”</small>' : '') + (c.who && c.who.length ? '<small>' + whoLine(c) + '</small>' : '') +
        (!SIMPLE && (camLine(c) || vid) ? '<small class="pc-hide">' + (vid ? esc(t('span', { a: sp[i][0], b: sp[i][1] })) + (camLine(c) ? ' · ' : '') : '') + esc(camLine(c)) + '</small>' : '') + '</td>' +
        (SIMPLE ? '' : '<td class="xc">' + sel('shot', i, S.GROUPS[0].keys, c.shot || '', 'shot', 'tip.cutShot') + sel('focus', i, S.FOCUS, c.focus || '', 'focus', 'tip.cutFocus') + '</td>') + (vid ? '<td class="xc">' + sel('move', i, [...S.MOVES, 'custom'], c.move || '', 'move', 'tip.cutMove') + '</td>' : '') + '</tr>').join('') + '</tbody></table>';
    else h += '<div class="pad"><p class="sub">' + t('contiNeed') + '</p></div>';
    // [AI 콘티 짜기]·[AI 모든 그림 그리기]·단계 [AI 다시 만들기]는 이 씬 전체에 작용한다. 한 컷 그림·영상은 오른쪽 편집창에만 있다
    h += '<div class="pad row wrap">' + (s.cuts.length ? redoBtn('conti') : btn('conti', t('contiMake'), 'primary', t('tip.conti'), est('conti'))) +
      (todo || doing('drawAll') ? btn('drawAll', doing('drawAll') && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('drawAll', { n: todo }), 'solid', t('tip.drawAll'), allProg ? 0 : est('image') * todo) : '') +
      (s.cuts.some(c => c.img) ? redoBtn('draw') : '') + (filmCi(s) >= 0 ? redoBtn('film') + btn('play:' + filmCi(s), t('filmPlay'), 'solid', t('tip.play'), 0, 'play') : '') + (A.signed() && !SIMPLE ? btn('engines', t('eng.open'), 'solid', t('tip.engOpen'), 0, 'gear') : '') +
      (!SIMPLE && work.mode !== 1 && sceneFilms(s).length >= 2 ? btn('join', t('join.go'), 'solid', t('tip.join'), 0, 'film') : '') + (!SIMPLE && joined && sameWork(joined.work) && joined.scene === ep ? btn('joinShow', t('join.open'), 'solid', t('tip.joinOpen'), 0, 'play') : '') +
      (!SIMPLE && s.cuts.length ? btn('revise', picked.size ? t('revise.goN', { n: picked.size }) : t('revise.go'), picked.size ? 'primary' : 'solid', t('tip.revise')) : '') + (!SIMPLE && (s.hist || []).length ? btn('hist', t('hist.go'), 'solid', t('tip.hist'), 0, 'left') : '') +
      (!SIMPLE && s.cuts.length ? btn('xlsx', t('xlsx.go'), 'solid', t('tip.xlsx'), 0, 'table') : '') + '</div>' + (work.mode === 0 && s.cuts.some(c => c.img) ? pcOnly('pc.viewer') : '') + (s.cuts.length ? '' : autoBar());
    return h;
  }
  function midMap() {
    const r = M.render(work, { level, ep, selected }, t, esc);
    if (!r.keys.includes(selected)) selected = r.first || '';
    const r2 = M.render(work, { level, ep, selected }, t, esc);
    const key = level + ':' + ep + ':' + (innerWidth < 760); if (mvKey !== key) { mvKey = key; mv = null; } // 높이·씬·폭이 바뀌면 다시 화면에 맞춤
    if (!mv) requestAnimationFrame(() => mapFit());
    const tf = mv ? 'transform:translate(' + mv.x + 'px,' + mv.y + 'px) scale(' + mv.z + ')' : 'visibility:hidden';
    return bar(esc(t('tab.map')), [t('lv.work'), t('lv.ep'), t('lv.scene')].map((n, i) => btn('level:' + i, n, level === i ? 'on' : '', t('tip.level' + i))).join('') + (level && work.scenes.length ? chooseEp() : '')) +
      '<div class="pad"><p class="sub">' + t('mapHint') + '</p><div class="mapvp" id="mapvp" data-tip="' + esc(t('tip.mapvp')) + '"><div class="mapin" id="mapin" style="' + tf + '">' + r2.html + '</div>' +
      '<div class="mapzoom">' + btn('mapZoom:1', t('map.zoomIn'), 'icon', t('tip.mapZoomIn'), 0, 'plus') + btn('mapZoom:-1', t('map.zoomOut'), 'icon', t('tip.mapZoomOut'), 0, 'minus') + btn('mapFit', t('map.fit'), 'icon', t('tip.mapFit'), 0, 'expand') + '</div></div></div>';
  }
  // 12-26 휴대폰 캔버스(대표님 "휴대폰에서 쓰는 캔버스"): 한 손가락 끌기 = 옮기기, 두 손가락 = 확대·축소, 살짝 누르기 = 노드 고르기(편집창), 마우스 휠 = 확대
  let mvKey = '', mv = null; // { x, y, z } 지도 보기 자리, null이면 다음 그리기에서 화면에 맞춤
  const Z = [0.35, 2.5], clampZ = z => Math.max(Z[0], Math.min(Z[1], z));
  function mapApply() { const el = $('mapin'); if (el && mv) { el.style.visibility = ''; el.style.transform = 'translate(' + mv.x + 'px,' + mv.y + 'px) scale(' + mv.z + ')'; } }
  function mapFit() {
    const vp = $('mapvp'), m = vp && vp.querySelector('.map'); if (!vp || !m) return;
    const w = m.offsetWidth, h = m.offsetHeight, z = clampZ(Math.min(1, (vp.clientWidth - 16) / w, (vp.clientHeight - 16) / h));
    mv = { z, x: (vp.clientWidth - w * z) / 2, y: Math.max(8, (vp.clientHeight - h * z) / 2) }; mapApply();
  }
  function mapZoomAt(f, cx, cy) { if (!mv) return; const z = clampZ(mv.z * f), k = z / mv.z; mv = { z, x: cx - (cx - mv.x) * k, y: cy - (cy - mv.y) * k }; mapApply(); }
  (() => {
    const pts = new Map(); let start = null, moved = false, eat = false;
    const local = (vp, e) => { const r = vp.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const snap = vp => { const ps = [...pts.values()]; start = { mv: { ...mv }, ps: ps.map(p => local(vp, p)) }; };
    document.addEventListener('pointerdown', e => {
      const vp = e.target.closest && e.target.closest('#mapvp'); if (!vp || !mv || e.target.closest('.mapzoom') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      pts.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY }); if (pts.size === 1) moved = false; snap(vp);
    });
    document.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !start) return; const vp = $('mapvp'); if (!vp) { pts.clear(); return; }
      pts.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      const now = [...pts.values()].map(p => local(vp, p)), a0 = start.ps[0], a1 = now[0];
      if (now.length >= 2 && start.ps.length >= 2) {
        const d0 = Math.hypot(start.ps[1][0] - a0[0], start.ps[1][1] - a0[1]) || 1, d1 = Math.hypot(now[1][0] - a1[0], now[1][1] - a1[1]), z = clampZ(start.mv.z * d1 / d0), k = z / start.mv.z;
        const c0 = [(a0[0] + start.ps[1][0]) / 2, (a0[1] + start.ps[1][1]) / 2], c1 = [(a1[0] + now[1][0]) / 2, (a1[1] + now[1][1]) / 2];
        mv = { z, x: c1[0] - (c0[0] - start.mv.x) * k, y: c1[1] - (c0[1] - start.mv.y) * k }; moved = true;
      } else {
        const dx = a1[0] - a0[0], dy = a1[1] - a0[1];
        if (!moved && Math.hypot(dx, dy) < 8) return;
        moved = true; mv = { ...start.mv, x: start.mv.x + dx, y: start.mv.y + dy };
      }
      mapApply();
    });
    const up = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); const vp = $('mapvp'); if (pts.size && vp) snap(vp); else { start = null; if (moved) eat = true; } };
    document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    document.addEventListener('click', e => { if (eat && e.target.closest && e.target.closest('#mapvp')) { eat = false; e.stopPropagation(); e.preventDefault(); } else eat = false; }, true); // 끌고 나서 손을 뗀 것은 노드 누르기로 치지 않는다
    document.addEventListener('wheel', e => { const vp = e.target.closest && e.target.closest('#mapvp'); if (!vp || !mv) return; e.preventDefault(); const [x, y] = local(vp, e); mapZoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, x, y); }, { passive: false });
  })();
  const middle = () => (page >= 0 && page <= 3 ? stepsBar() : '') + [midSyn, midCast, midOutline, midBoard, midMap][page]();

  // ---- 오른쪽: 고른 것의 미리보기 겸 편집창 (휴대폰은 아래 창) ----
  const pvBar = name => bar(esc(t('pv')) + '　/　' + name, btn('sheetClose', t('close'), 'icon phone', t('tip.sheetClose'), 0, 'close'));
  function pvWork() {
    return pvBar(esc(t('pv.work'))) + form(field('book', t('f.title'), work.title, 0, t('tip.editTitle')) + '<fieldset><legend>' + t('mediaLabel') + '</legend><div class="row wrap">' + mediaNames().map((m, i) => btn('wmode:' + i, m, work.mode === i ? 'on' : 'solid', t('tip.mode' + i))).join('') + '</div></fieldset>' +
      field('syn', t('tab.syn'), work.synopsis, 7, t('tip.syn')) + field('style', t('f.style'), work.style || '', 0, t('tip.style')) + arNote(work));
  }
  function pvPerson() {
    const p = work.people[pi];
    if (!p) return pvBar(esc(t('tab.cast'))) + form('<p>' + t('needPerson') + '</p>' + btn('addChar', t('charAdd'), 'solid', t('tip.charAdd'), 0, 'plus'));
    return pvBar(esc(p.name || t('charUnnamed'))) + form((p.cloud && p.cloud.work ? sheetPic(p, 'sheet') + '<p class="okline">' + esc(t('cl.usedSheet', { name: p.cloud.name || p.name })) + '</p><div class="row wrap">' + btn('clDrop:' + pi, t('cl.drop'), 'solid', t('tip.clDrop')) + '</div>' : p.sheet ? btn('zoomSheet', imgEl(p.sheet, 'sheet', p.name), 'viewer', t('tip.zoomSheet')) : '<span class="blank">' + t('noSheetYet') + '</span>') +
      field('cast' + pi, t('f.name'), p.name, 0, t('tip.castName')) + field('bio' + pi, t('f.bio'), p.bio, 2, t('tip.castBio')) + field('look' + pi, t('f.look'), p.look || '', 3, t('tip.castLook')) + (XPON() ? window.LiteXP.slot('person', p) : '') + arNote(p) + (SIMPLE ? '' : mkPicker(p)) +
      '<div class="row wrap generate">' + btn('sheet:' + pi, p.sheet ? t('sheetAgain') : t('sheetMake'), p.cloud ? 'solid' : 'primary', t('tip.sheet'), est('sheet'), 'img') + (A.signed() ? btn('clSheets', t('cl.pickSheet'), 'solid', t('tip.clPickSheet'), 0, 'folder') : '') + '</div>');
  }
  /* 12-27 메이크업 모드(대표님 "연출에서 메이크업 고르기 넣어서 프롬프트가 알아서 넣을 수 있게… 씬 중간에 기본으로 나오다가 메이크업으로도"): 라이트는 콘티 창이 없어 인물 화면에서 고름.
     기본(메이크업 없음) + 68종(나라별 접기, 한국 세분화는 기준 화장 밑에 접기). 어느 씬부터 / 대본에 화장·메이크업 낱말이 나온 컷부터. 크레딧 없음(AI 붙이지 않음) */
  function mkPicker(p) {
    const mk = p.mk && MK.BY[p.mk.k] ? p.mk : null, L = prefs.lang;
    const card = x => { const on = mk && mk.k === x.k, w = MK.name(x, L);
      return '<button data-action="mkPick:' + x.k + '" class="camcard mkcard' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" data-tip="' + esc(t('tip.mk.card', { w, l: x.loc, d: MK.desc(x, L) })) + '"><img src="img/makeup/makeup-' + esc(x.k) + '.webp" alt="" loading="lazy"><span>' + esc(w) + '</span></button>'; };
    const base = '<div class="camgrid"><button data-action="mkPick:-" class="camcard mkcard' + (mk ? '' : ' on') + '" aria-pressed="' + !mk + '" data-tip="' + esc(t('tip.mk.base')) + '"><i class="camnone"></i><span>' + esc(t('mk.base')) + '</span></button></div>';
    const groups = MK.GROUPS.map(g => { const all = MK.LIST.filter(x => x.g === g), top = all.filter(x => !x.p), subs = top.filter(x => all.some(y => y.p === x.k)), has = xs => !!mk && xs.some(x => x.k === mk.k);
      return '<details class="camgroup"' + (has(all) ? ' open' : '') + '><summary data-tip="' + esc(t('tip.mk.g.' + g, { n: all.length })) + '">' + esc(t('mk.g.' + g)) + ' ' + all.length + '</summary><div class="camgrid">' + top.map(card).join('') + '</div>' +
        subs.map(x => { const kids = all.filter(y => y.p === x.k); return '<details class="camgroup mksub"' + (has(kids) ? ' open' : '') + '><summary data-tip="' + esc(t('tip.mk.sub', { w: MK.name(x, L), n: kids.length })) + '">' + esc(t('mk.sub', { w: MK.name(x, L), n: kids.length })) + '</summary><div class="camgrid">' + kids.map(card).join('') + '</div></details>'; }).join('') + '</details>'; }).join('');
    const from = mk ? mk.from : 0, at = mk ? MK.startOf(work.scenes, p) : null;
    const sel = '<div><label for="mk-from">' + esc(t('mk.from')) + '</label><select id="mk-from" data-mk="from" data-tip="' + esc(t('tip.mk.from')) + '"' + (mk ? '' : ' disabled') + '><option value="word"' + (from === 'word' ? ' selected' : '') + '>' + esc(t('mk.fromWord')) + '</option>' +
      work.scenes.map((s, i) => '<option value="' + i + '"' + (from !== 'word' && +from === i ? ' selected' : '') + '>' + esc(t('mk.fromScene', { n: i + 1 })) + '</option>').join('') + '</select></div>';
    const now = mk ? (at ? t('mk.at', { s: at.si + 1, c: at.ci + 1 }) : t(from === 'word' ? 'mk.atNone' : 'mk.atNoScene')) : t('mk.atBase');
    return '<div class="campick mkpick"><div class="camhead"><b tabindex="0" data-tip="' + esc(t('tip.mk.title')) + '">' + esc(t('mk.title')) + (mk ? ' · <em>' + esc(MK.name(MK.BY[mk.k], L)) + '</em>' : '') + '</b><small>' + esc(t('mk.again')) + '</small></div>' +
      sel + '<p class="' + (mk && !at ? 'warnline' : 'okline') + '">' + esc(now) + '</p>' + base + groups + '</div>';
  }
  function pvScene() {
    const s = work.scenes[ep];
    if (!s) return pvBar(esc(t('pv.scene'))) + form('<p>' + t('outlineEmpty') + '</p>');
    return pvBar(esc(t('sceneN', { n: ep + 1 }))) + form(field('ep' + ep, t('f.sceneTitle'), s.title, 0, t('tip.epTitle')) + field('sum' + ep, t('f.summary'), s.summary, 5, t('tip.epSum')) +
      (work.mode === 1 ? '' : field('scene' + ep, t('f.heading'), s.heading || '', 0, t('tip.sceneHead'))) + (XPON() ? window.LiteXP.slot('scene', s) : '') + arNote(s) + nextBtn(2));
  }
  function pvNovel() {
    const s = work.scenes[ep];
    if (!s) return pvBar(esc(t('tab.novel'))) + form('<p>' + t('needScene') + '</p>');
    return pvBar(esc(t('tab.novel'))) + form(field('novel' + ep, t('f.novel'), s.novel || '', 14, t('tip.novelText')) + '<div class="row wrap generate">' + btn('novel', s.novel ? t('novelAgain') : t('novelMake'), 'primary', t('tip.novel'), est('novel')) + '</div>');
  }
  function pvCut() {
    const s = work.scenes[ep];
    if (!s) return pvBar(esc(t('contiWord'))) + form('<p>' + t('needScene') + '</p>');
    const c = s.cuts[ci];
    if (!c) return pvBar(esc(t('contiWord'))) + form('<p>' + t('needCut') + '</p>');
    const k = String(ci), multi = multiOf() && s.cuts.length >= 2, shot = multi && ci > 0, film = !!c.film, making = !!(c.filmJob && c.filmJob.owner === me()); // 여러 컷 영상의 둘째 컷부터는 영상 속 장면(그림 없음)
    return pvBar(esc(t('cutN', { n: ci + 1 }))) + '<div class="stage">' + (c.img ? btn('zoom', imgEl(c.img, 'hero', t('cutN', { n: ci + 1 })), 'viewer', t('tip.zoom')) : '<span class="blank hero">' + esc(shot ? t('shotN', { n: ci + 1 }) : t('noImg')) + '</span>') +
      '<div class="row">' + btn('prev', t('cutPrev'), 'icon', t('tip.cutPrev'), 0, 'left') + '<small>' + fmt(ci) + ' / ' + String(s.cuts.length).padStart(2, '0') + '</small>' + btn('next', t('cutNext'), 'icon', t('tip.cutNext'), 0, 'right') + '<span class="grow"></span>' +
      (film ? btn('play:' + k, t('filmPlay'), '', t('tip.play'), 0, 'play') : '') + (c.img ? btn('zoom', t('zoom'), 'icon', t('tip.zoom'), 0, 'expand') : '') + '</div></div>' +
      form((XPON() ? window.LiteXP.slot('cut', c) : '') + dropLines(c) + field('cut' + k, t('f.text'), c.text, 3, t('tip.cutText')) + field('dir' + k, t('f.dir'), c.dir || '', 0, t('tip.cutDir')) + field('line' + k, t('f.line'), c.line || '', 0, t('tip.cutLine')) + (SIMPLE ? '' : camFields(c, k)) +
        '<fieldset><legend>' + t('f.who') + '</legend><div class="row wrap">' + work.people.map((p, i) => btn('who:' + i, esc(p.name || t('charUnnamed')), (c.who || []).includes(p.name) ? 'on' : 'solid', t('tip.who'), 0, 'cast')).join('') + btn('archive', t('ar.open'), '', t('tip.arOpen'), 0, 'folder') + '</div>' + arNote(c) + '</fieldset>' + sheetLinks(c, work.mode === 2, shot) +
        '<div class="row wrap generate">' + (shot ? '' : btn('draw:' + k, c.img ? t('drawAgain') : t('drawMake'), c.img ? 'solid' : 'primary', t('tip.draw'), est('image'), 'img')) +
        '</div>' + (c.img && !shot ? pcOnly('pc.paint') : '') + (c.img && work.mode !== 1 && !shot ? videoBox(s, c, k, multi, making) : '') +
        (SIMPLE ? '' : '<details><summary tabindex="0" data-tip="' + esc(t('tip.cutSettings')) + '">' + t('cutSettings') + '</summary><div class="row wrap">' + btn('up', t('cutUp'), 'solid', t('tip.cutUp'), 0, 'up') + btn('down', t('cutDown'), 'solid', t('tip.cutDown'), 0, 'down') + btn('remove', t('cutRemove'), 'solid', t('tip.cutRemove')) + '</div></details>'));
  }
  // 12-26 L5 PC 나도보드에만 있는 기능 자리: 한 줄 안내만(버튼·빈 기능 없음)
  const pcOnly = k => '<p class="pconly" tabindex="0" data-tip="' + esc(t('tip.pcOnly')) + '">' + esc(t(k)) + ' · ' + esc(t('pc.only')) + '</p>';
  // 12-26 L2 영상 칸: 엔진·길이·화질·비율·소리·비용 한 줄, 방식, 보낼 순서, 지난 영상과 달라진 것, [AI 영상 만들기]
  const srcOf = (c, sec) => ({ text: c.text || '', dir: c.dir || '', line: c.line || '', who: (c.who || []).join(','), shot: S.pickKeys(c).join(','), focus: (c.focus || '') + (c.ff || c.ft ? ' ' + (c.ff || '') + '>' + (c.ft || '') : ''), move: c.move === 'custom' ? 'custom:' + (c.moveText || '') : c.move || '', img: c.img && c.img.assetId || '', eng: engOf('video'), sec, sheets: sheetsFor().map(x => x.name + '=' + x.assetId).join(',') });
  const SRC_KEYS = [['text', 'f.text'], ['dir', 'f.dir'], ['line', 'f.line'], ['who', 'f.who'], ['shot', 'f.shot'], ['focus', 'f.focus'], ['move', 'f.move'], ['img', 'v.firstImg'], ['eng', 'eng.video'], ['sec', 'v.len'], ['sheets', 'v.sheets']];
  function videoBox(s, c, k, multi, making) {
    const r = vRow(), valid = multi ? s.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()) : null, sec = multi ? multiSec(valid) : vsecOf(c), cost = filmCost(c, sec);
    const secs = []; for (let x = 2; x <= secCap(); x++) secs.push(x);
    const line = [r ? engName(r) : t('eng.auto'), t('eng.secN', { s: sec }), t('v.res'), work.mode === 2 ? '16:9' : '9:16', t('v.sound'), cost ? t('est', { n: cost }) : ''].filter(Boolean).join(' · ');
    const was = c.film && c.film.src, now = srcOf(c, sec), diff = was ? SRC_KEYS.filter(([x]) => (x === 'eng' ? engCanon('video', was[x] || '') : was[x] ?? '') !== (now[x] ?? '')).map(([, l]) => t(l)) : [];
    return '<fieldset class="vbox"><legend>' + esc(t('v.title')) + '</legend><p class="vline" tabindex="0" data-tip="' + esc(t('tip.vline')) + '">' + esc(line) + '</p>' +
      '<div class="row wrap camrow">' + (multi ? '<p class="sub grow">' + esc(t('v.multiLen', { s: sec, n: valid.length })) + '</p>' : '<div class="grow"><label for="f-vsec' + k + '">' + esc(t('v.len')) + '</label><select id="f-vsec' + k + '" data-cutf="vsec:' + k + '" data-tip="' + esc(t('tip.vsec', { s: S.secOf(c) })) + '">' + secs.map(x => '<option value="' + x + '"' + (x === sec ? ' selected' : '') + '>' + esc(t('eng.secN', { s: x })) + (work.mode === 2 && x === Math.round(S.secOf(c)) ? ' · ' + esc(t('v.scriptSec')) : '') + '</option>').join('') + '</select></div>') +
      (SIMPLE ? '' : '<div class="grow"><label for="f-vmode' + k + '">' + esc(t('v.mode')) + '</label><select id="f-vmode' + k + '" data-tip="' + esc(t('tip.vmode')) + '"><option>' + esc(t('v.mode.auto')) + '</option>' + ['first', 'sheet', 'text'].map(x => '<option disabled>' + esc(t('v.mode.' + x)) + ' · ' + esc(t('v.soon')) + '</option>').join('') + '</select></div>') +
      (A.signed() && !SIMPLE ? btn('engines', t('eng.open'), 'solid', t('tip.engOpen'), 0, 'gear') : '') + '</div>' +
      (was && !SIMPLE ? '<div class="vsub"><small tabindex="0" data-tip="' + esc(t('tip.vdiff')) + '">' + esc(t('v.diff')) + '</small><p class="sub">' + esc(diff.length ? diff.join(' · ') : t('v.same')) + '</p></div>' : '') +
      '<p class="detail">' + esc(t('v.split')) + '</p>' + (SIMPLE ? '' : pcOnly('pc.voice')) +
      '<div class="row wrap generate">' + (making ? btn('filmWait:' + k, t('filmMaking'), 'solid', t('tip.filmMaking'), 0, 'film') : btn('film:' + k, (multi ? t('filmMulti') : t('filmMake')) + ' · ' + t('eng.secN', { s: sec }), 'primary', multi ? t('tip.filmMulti') : t('tip.film'), cost, 'film')) + '</div></fieldset>';
  }
  // 12-26 L1 컷 편집창의 대본 표 칸: 대본 시간·잠그기(영상), 샷 크기, 카메라 무빙(영상, 직접 쓰기)
  function camFields(c, k) {
    const vid = work.mode === 2, opt = (kind, keys, cur) => '<option value="">' + esc(t('notSet')) + '</option>' + keys.map(x => '<option value="' + x + '"' + (cur === x ? ' selected' : '') + '>' + esc(t(kind + '.' + x)) + '</option>').join('');
    return '<div class="row wrap camrow">' + (vid ? '<div class="grow"><label for="f-sec' + k + '">' + esc(t('f.sec')) + '</label><input id="f-sec' + k + '" type="number" min="1" max="60" step="1" inputmode="numeric" data-bind="sec' + k + '" value="' + esc(S.secOf(c)) + '" data-tip="' + esc(t('tip.cutSec')) + '"></div>' : '') +
      (vid ? '<div class="grow"><label for="f-move' + k + '">' + esc(t('f.move')) + '</label><select id="f-move' + k + '" data-cutf="move:' + k + '" data-tip="' + esc(t('tip.cutMove')) + '">' + opt('move', [...S.MOVES, 'custom'], c.move || '') + '</select></div>' : '') +
      lockBtn(c, k) + '</div>' +
      (vid && c.move === 'custom' ? field('mtx' + k, t('f.moveText'), c.moveText || '', 0, t('tip.moveText')) : '') + camRefs(c, vid) + camPickers(c, k, vid);
  }
  const lockBtn = (c, k) => btn('lock:' + k, c.lock ? t('unlock') : t('lock'), 'solid' + (c.lock ? ' on' : ''), c.lock ? t('tip.unlock') : t('tip.lock'), 0, 'lock');
  // 12-27 협업 시안 '샷과 초점'(Codex 나도보드-협업시안-1227, 대표님 "니가 라이트에 필요한 부분만 적용해서"): 샷 크기·배경 초점을 예시 그림으로 고름(다시 누르면 풂), 초점 대상(시작은 그림·영상, 끝은 영상만)
  function camPickers(c, k, vid) {
    const card = (g, key) => { const kind = g === 'focus' ? 'focus' : 'shot', name = t(kind + '.' + key), d = t('camd.' + kind + '.' + key), src = S.REFS[kind + '.' + key], on = (g === 'focus' ? c.focus : S.pickOf(c, g)) === key;
      return '<button data-action="camPick:' + g + ':' + key + '" class="camcard' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-tip="' + esc(t('tip.camPick', { name, desc: d === 'camd.' + kind + '.' + key ? '' : d })) + '">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<i class="camnone"></i>') + '<span>' + esc(name) + '</span></button>'; };
    const head = (lab, tip) => '<div class="camhead"><b tabindex="0" data-tip="' + esc(t(tip)) + '">' + esc(t(lab)) + '</b><small>' + esc(t('cam.again')) + '</small></div>';
    const names = [...new Set([...(c.who || []), ...work.people.map(p => p.name)].filter(Boolean))], a = String(c.ff || '').trim(), b = vid ? String(c.ft || '').trim() : '';
    const inp = (f, lab, tip) => '<div class="grow"><label for="f-' + f + k + '">' + esc(t(lab)) + '</label><input id="f-' + f + k + '" list="ffl' + k + '" maxlength="40" data-bind="' + f + k + '" value="' + esc(c[f] || '') + '" placeholder="' + esc(t('ff.ph')) + '" data-tip="' + esc(t(tip)) + '"></div>';
    const grid = (g, keys) => '<div class="camgrid">' + keys.map(x => card(g, x)).join('') + '</div>';
    // 12-27 새 견본 35장(Codex 연출나눔-1227): 나머지 다섯 무리도 예시 그림 판으로(고른 무리만 펼쳐 둠). 인물 구성은 자동 표시를 판 위에
    const more = S.GROUPS.slice(1).map(G => { const on = S.pickOf(c, G.g); return '<details class="camgroup"' + (on ? ' open' : '') + '><summary data-tip="' + esc(t('tip.camp.g.' + G.g)) + '">' + esc(t('camp.g.' + G.g)) + (on ? ' · <em>' + esc(t('shot.' + on)) + '</em>' : '') + '</summary>' + (G.g === 'frame' ? autoNote(c) : '') + grid(G.g, G.keys) + '</details>'; }).join('');
    return '<div class="campick">' + head('f.shot', 'tip.cutShot') + grid('size', S.GROUPS[0].keys) + more +
      head('f.focus', 'tip.cutFocus') + grid('focus', S.FOCUS) +
      '<div class="row wrap camrow">' + inp('ff', 'f.ff', 'tip.ff') + (vid ? inp('ft', 'f.ft', 'tip.ft') : '') + '</div><datalist id="ffl' + k + '">' + names.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      (a || b ? '<p class="okline">' + esc(a && b && a !== b ? t('ff.chain', { a, b }) : !a ? t('ff.chain', { a: t('ff.start'), b }) : t('ff.hold', { a })) + '</p>' : '') + '</div>';
  }
  // 12-27 협업 시안 '시트 연결': 이 컷을 만들 때 실제로 함께 가는 자료 순서와 빠진 인물 시트. 인물 칸 인물의 시트는 늘 붙고 끌 수 없음(철칙 10-1). 라이트에는 옷·장소 시트가 없어 인물만
  function sheetLinks(c, vid, noImg) {
    const items = [], miss = [], who = c.who || [];
    if (SIMPLE) { who.forEach(n => { if (!hasSheet(work.people.find(x => x.name === n))) miss.push(n); }); return miss.length ? '<p class="warnline" role="status">' + esc(t('sl.miss', { w: miss.join(', ') })) + '</p>' + btn('go:1', t('sl.go'), 'solid', t('tip.slGo'), 0, 'cast') : ''; } // 12-30 초보자 꼴: 빠진 시트 경고만(자료 순서 목록은 감춤)
    if (vid && c.img && !noImg) items.push(t('v.ordFirst', { n: ci + 1 }));
    who.forEach(n => { const p = work.people.find(x => x.name === n); if (hasSheet(p)) items.push(t('v.ordSheet', { name: n })); else miss.push(n); });
    if (!who.length && sheetsFor().length) items.push(t('v.ordNear'));
    return '<fieldset class="sheetlinks"><legend tabindex="0" data-tip="' + esc(t('tip.sheetLinks')) + '">' + esc(t('sl.title')) + '</legend>' + (items.length ? '<ol>' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '<p class="sub">' + esc(t('sl.none')) + '</p>') +
      (miss.length ? '<p class="warnline" role="status">' + esc(t('sl.miss', { w: miss.join(', ') })) + '</p>' + btn('go:1', t('sl.go'), 'solid', t('tip.slGo'), 0, 'cast') : who.length ? '<p class="okline">' + esc(t('sl.ok', { n: who.length })) + '</p>' : '') + '</fieldset>';
  }
  // 샷·무빙 레퍼런스 그림·미리보기 자리(S.REFS가 비면 아무것도 안 그림). 그림이면 img, 영상(.mp4·.webm)이면 소리 없이 되풀이
  function camRefs(c, vid) {
    const one = (kind, key) => { const u = key && S.REFS[kind + '.' + key]; if (!u) return ''; const tip = esc(t('tip.camRef', { name: t(kind + '.' + key), desc: kind === 'move' ? t('camd.move') : t('camd.' + kind + '.' + key) })); return '<figure class="camref" tabindex="0" data-tip="' + tip + '">' + (/\.(mp4|webm)$/i.test(u) ? '<video src="' + esc(u) + '"' + (S.REFS['mthumb.' + key] ? ' poster="' + esc(S.REFS['mthumb.' + key]) + '"' : '') + ' muted loop playsinline preload="metadata"' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? ' controls' : ' autoplay') + '></video>' : '<img src="' + esc(u) + '" alt="" loading="lazy">') + '<figcaption>' + esc(t(kind + '.' + key)) + '</figcaption></figure>'; };
    const h = vid && c.move !== 'custom' ? one('move', c.move) : ''; // 12-27 시작 구도·배경 초점 견본은 고르기 판(camPickers)에
    return h ? '<div class="row wrap camrefs">' + h + '</div>' : '';
  }
  // 노드 지도에서 고른 노드 (보기와 고르기만, 7-0-3)
  function nodePreview() {
    const k = selected, e = work.scenes[ep] || { cuts: [] };
    let tag = '', body = '';
    if (k === 'work') { tag = t('map.work'); body = field('book', t('f.title'), work.title, 0, t('tip.editTitle')) + field('syn', t('tab.syn'), work.synopsis, 5, t('tip.syn')); }
    else if (/^sc\d+$/.test(k)) { const i = +k.slice(2), x = work.scenes[i]; tag = t('map.ep', { n: i + 1 }); body = field('ep' + i, t('f.sceneTitle'), x.title, 0, t('tip.epTitle')) + field('sum' + i, t('f.summary'), x.summary, 4, t('tip.epSum')) + (work.mode === 1 ? '' : field('scene' + i, t('f.heading'), x.heading || '', 0, t('tip.sceneHead')) + (!x.cuts.length ? btn('conti:' + i, t('contiMake'), 'primary', t('tip.conti'), est('conti')) : '')); }
    else if (/^novel\d+$/.test(k)) { tag = t('map.novel'); body = e.novel ? field('novel' + ep, t('map.novelText'), e.novel, 10, t('tip.novelText')) : '<p>' + esc(e.summary) + '</p>'; body += btn('novel', e.novel ? t('novelAgain') : t('novelMake'), 'primary', t('tip.novel'), est('novel')); }
    else if (/^place/.test(k)) { tag = t('map.place'); body = '<h3>' + esc(k.slice(5)) + '</h3><p>' + t('placeHint') + '</p>'; }
    else if (/^char\d+$/.test(k)) { const i = +k.slice(4), p = work.people[i]; tag = t('map.sheet'); body = (hasSheet(p) ? sheetPic(p, 'sheet') : '') + field('cast' + i, t('f.name'), p.name, 0, t('tip.castName')) + field('bio' + i, t('f.bio'), p.bio, 2, t('tip.castBio')) + arNote(p) + btn('sheet:' + i, p.sheet ? t('sheetAgain') : t('sheetMake'), 'primary', t('tip.sheet'), est('sheet'), 'img'); }
    else if (/^cut\d+$/.test(k)) { const i = +k.slice(3), c = e.cuts[i]; tag = t('cutN', { n: i + 1 }); body = (c.img ? imgEl(c.img, 'hero') : '') + field('cut' + i, t('f.text'), c.text, 3, t('tip.cutText')) + arNote(c) + (multiOf() && i > 0 ? '' : btn('draw:' + i, c.img ? t('drawAgain') : t('drawMake'), 'primary', t('tip.draw'), est('image'), 'img')); }
    else return pvBar(esc(t('tab.map'))) + form('<p>' + t('map.pick') + '</p>');
    return pvBar(esc(tag)) + form(body);
  }
  const preview = () => page === 0 ? pvWork() : page === 1 ? pvPerson() : page === 2 ? pvScene() : page === 3 ? (work.mode === 1 ? pvNovel() : pvCut()) : nodePreview();

  // ---- 그리기 ----
  function render(open = opened) {
    hideTip();
    if (page >= 0 && !work) page = -1;
    opened = page >= 0 && page !== 5 && open;
    shell();
    if (page >= 0) homeNew = false;
    document.body.classList.toggle('home', page < 0);
    $('tabs').innerHTML = page < 0 ? '' : nav();
    const side = page >= 0 && page !== 5 ? tree() : '', mid = side && middle();
    $('work').innerHTML = page < 0 ? start() : page === 5 ? '<section class="full"><div class="pad"><div id="archive"></div></div></section>'
      : '<aside>' + side + '</aside><section id="mid">' + mid + '</section><article id="pv" class="' + (opened ? 'open' : '') + '">' + preview() + '</article>';
    if (side) { drawn.set(document.querySelector('main > aside'), { html: side }); drawn.set($('mid'), { html: mid }); }
    $('foot').innerHTML = '<span id="savedNote"></span><span class="grow"></span><span class="desk">' + t('footNote') + '</span>' + (page < 0 || SIMPLE ? '' : btn('back', t('newWork'), 'foot', t('tip.newWork'), 0, 'plus') + btn('example', t('exampleOpen'), 'foot', t('tip.example'))); // 12-30 새 작품·예시 작품은 파일 메뉴로 // 시작 화면에는 같은 단추가 있어 아래 줄에서 뺀다
    shell();
    document.documentElement.lang = prefs.lang;
    document.title = t('docTitle');
    if (page === 5 && window.LiteArchive) window.LiteArchive.mount($('archive'), archCtx);
    if (XPON()) window.LiteXP.sync(xpCtx); // 12-30 자료 탐색기 아래 단추(지금 고른 컷·씬·인물)를 새로
    fillAssets();
    if (page >= 0 && joinLate.length) setTimeout(joinHeld, 0); // 홈에서 돌아왔을 때도
    const cur = document.querySelector('tr.chosen'); if (cur && !opened) cur.scrollIntoView({ block: 'nearest' });
    if (work && !work.example && page >= 0) { prefs.at = { lid: work.lid, page: page === 5 ? arFrom : page, ep, ci, pi }; savePrefs(); } // 다시 열면 마지막 자리로
  }
  // 손으로 고칠 때: 편집창(글을 쓰는 곳)은 그대로 두고 가운데 목록과 왼쪽 구성만 새로 그린다
  // 01-02 글을 칠 때마다 가운데 표 전체를 새로 그려 휴대폰에서 글자가 늦게 나왔다 → 치는 동안(typing)에는 앞에 그린 것과 견주어 달라진 칸만 바꿈.
  //   drawn: 칸 → 마지막으로 그린 글(html)과 그것을 읽은 모습(now, 글을 칠 때만 만듦)
  const drawn = new WeakMap(), parse = html => { const box = document.createElement('template'); box.innerHTML = html; return box.content; };
  function patch(live, was, now) { // live: 화면, was: 그때 그린 모습, now: 지금 그릴 모습
    const l = [...live.childNodes], w = [...was.childNodes], n = [...now.childNodes];
    if (l.length !== n.length || w.length !== n.length) return live.replaceChildren(...n.map(x => x.cloneNode(true)));
    n.forEach((x, i) => {
      if (w[i].isEqualNode(x)) return;
      if (x.nodeType === 1 && l[i].nodeName === x.nodeName && w[i].cloneNode(false).isEqualNode(x.cloneNode(false))) patch(l[i], w[i], x); else l[i].replaceWith(x.cloneNode(true));
    });
  }
  function draw(el, html, typing) {
    const was = drawn.get(el);
    if (!typing || !was) { el.innerHTML = html; drawn.set(el, { html }); return; }
    if (was.html === html) return;
    const now = parse(html); patch(el, was.now || parse(was.html), now); drawn.set(el, { html, now });
  }
  function soft(typing = false) {
    if (page < 0 || page > 3) return;
    const mid = $('mid'), side = document.querySelector('main > aside'), line = $('waitline');
    if (line) line.remove(); // 아래 waitPaint가 다시 붙임
    relook();
    if (mid) draw(mid, middle(), typing);
    if (side) draw(side, tree(), typing);
    fillAssets(); waitPaint();
  }
  // 아카이브 화면에 넘기는 것 (archive.js). 작품 글은 바꾸지 않고 연결(arch)만 더한다
  const archCtx = {
    t, esc, lang: () => prefs.lang, work: () => work, noteHidden, noteSet, signed: () => A.signed(), fail: e => fail(e), rerender: () => render(),
    keep: () => { saved = false; keep(); shell(); },
    login: () => A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { clReset(true); switchWork(); render(); refresh(); adoptLegacy(); workBack(); }, e => fail(e)),
    startFrom: text => { syn = String(text).slice(0, 4000); page = -1; homeNew = true; if (work && work.example) { work = loadSaved(); mark(); } render(); scrollTo(0, 0); } // 공식 대본 → 예시로 새 이야기 시작(지금 작품은 그대로)
  };

  // 12-30 라이트 자료 탐색기(explorer.js, LiteXP.ON이 켜질 때만 보임): 지금 고른 컷·씬·인물과 클라우드·아카이브 읽기를 넘긴다
  const XPON = () => !!(window.LiteXP && window.LiteXP.ON);
  const xpCtx = {
    t, esc, work: () => work, signed: () => A.signed(), account: () => A.acct.email || '', turn: () => A.signed() ? clGen + ':' + (A.acct.email || '') : '', tier: () => status.paid ? 'paid' : 'free', call: (m, p, b, o) => A.call(m, p, b, o), clFile: (w, h) => clFile(w, h), clSmall: (w, h) => clSmall(w, h), sheetsOf: (w, files) => clSheetsOf(w, files), sheetsAll: (ws, onPart, old) => clSheetsAll(ws, onPart, old), wearTo: (p, ref, look) => clWearTo(p, ref, look), leave: p => keepCloud(p), arc: archCtx,
    cur: () => { const s = work && (page === 2 || page === 3) ? work.scenes[ep] || null : null; return { s, c: s && page === 3 && work.mode !== 1 ? s.cuts[ci] || null : null, p: work && page === 1 ? work.people[pi] || null : null, ep, ci, pi }; },
    keep: () => { saved = false; keep(); }, rerender: () => render(), err: (h, m) => modal(h, '<p>' + esc(m) + '</p>', 'err'),
    arcPage: () => { arFrom = page; arScroll = scrollY; page = 5; render(false); }, cloudPage: () => cloudAction('cloud', '')
  };

  // ---- 서버 AI 부르기 (모두 /v1/lite/*: 크레딧·개수는 서버가 세고 막는다) ----
  /* 12-31 이음·총괄31 "새 옷 시트와 예전 옷 글이 함께 나감": 저장된 외모 글은 그대로 두고, 요청을 짤 때만 클라우드에서 고른 시트를 그 인물 옷의 기준으로 씀.
     누가 썼는지 모르는(고르기 전부터 있던) 글에서 옷만 말하는 구절을 빼고 보냄. 얼굴·머리·나이·체형이 섞여 깨끗이 나눌 수 없는 구절은 그대로 보냄. 이번 컷 글에 그 사람의 옷이 적혀 있으면 컷이 먼저라 그 사람 글의 옷 구절은 모두 뺌(wearSaid).
     고른 뒤 작가가 새로 쓴 옷 구절은 그대로 보냄. clNote(시트에서 채운 글·고를 때 있던 글)는 켜 둔 동안만, 작품·파일에는 안 적음 */
  const clNote = new WeakMap(), clAuto = p => { const n = clNote.get(p); return !!n && !!n.fill && n.fill === p.look; };
  const WEAR = /옷(?!장|걸이|가게|감)|외투|원피스|드레스|치마|스커트|바지|셔츠|블라우스|재킷|자켓|(?<!(?:테니스|농구|배구)\s?)코트|트렌치|패딩|파카|점퍼|잠바|블레이저|후드|니트|스웨터|터틀넥|가디건|카디건|조끼|베스트(?!셀러|프렌드)|교복|정장|양복|턱시도|수트|슈트|제복|군복|갑옷|속옷|브래지어|팬티|란제리|파자마|트레이닝복?|츄리닝|추리닝|유니폼|한복|기모노|앞치마|신발|구두|운동화|스니커즈|단화|로퍼|부츠|샌들|하이힐|슬리퍼|양말|스타킹|레깅스|망토|(?<!글)로브|가운(?!데)|비키니|수영복|래시가드|(?<![가-힣])나시|민소매|반팔|긴팔|탱크톱|크롭탑|맨투맨|과잠|(?<![가-힣])야상|슬랙스|오버올|멜빵|(?<![가-힣])상의(?!하|했|해)|(?<![가-힣])하의|세일러복?|의상|복장|차림|\b(?:dress|skirt|shirt|t-shirt|blouse|jacket|coat|trench|hoodie|sweater|turtleneck|cardigan|vest|blazer|uniform|suit|tuxedo|pants|trousers|jeans|shorts|armou?r|lingerie|underwear|bra|panties|pajama|robe|gown|outfit|clothes|clothing|shoe|loafer|boot|sneaker|heel|sandal|sock|stocking|tracksuit|legging|slack|hanbok|kimono|swimsuit|bikini)s?\b/gi;
  const LOOK_BODY = /\d+\s*(?:살|세|대)|남성|여성|남자|여자|남학생|여학생|소녀|소년|청년|중년|노인|아이(?!보리)|성인|(?<![가-힣])키(?=[가는이와도]?(?:\s|\d|$))|체형|체격|몸매|몸집|마른|날씬|통통|근육|덩치|등신|피부|얼굴|이목구비|눈|(?<![가-힣])코(?=[가는와도]?(?:\s|$))|입술|입매|(?<![가-힣])턱|광대|주근깨|흉터|보조개|화장|인상|미인|미남|머리|단발|장발|숏컷|앞머리|가르마|포니테일|양갈래|땋|웨이브|곱슬|수염|문신|\b(?:man|woman|girl|boy|male|female|tall|short|slim|skinny|chubby|muscular|build|skin|face|eyes?|hair|bob|bangs|ponytail|braids?|beard|freckles?|scar|lips|makeup|years? old|in (?:his|her|their) \d+s)\b/i;
  const hasWear = s => String(s).replace(WEAR, '') !== String(s), wearOnly = s => hasWear(s) && !LOOK_BODY.test(s.replace(WEAR, ' '));
  const lookParts = s => String(s || '').split(/\n+|\s*[,，、;]\s*|(?<=[.。!?])\s+/).map(x => x.trim()).filter(Boolean);
  function wearCut(x) { // 구절 하나에서 옷만 떼어 냄. 못 나누면 그대로
    if (!hasWear(x)) return x; if (wearOnly(x)) return '';
    const on = /^(.+?[을를]\s*(?:입은|신은|걸친))\s+(.+)$/.exec(x); if (on && wearOnly(on[1])) return wearCut(on[2]); // '흰 셔츠를 입은 30대 남자'
    const ps = x.split(/(?<=[가-힣])(?:에|와|과|하고|이며|이고|에다)\s+/), out = ps.map(q => ps.length > 1 ? wearCut(q) : q); // '갈색 단발에 흰 상의'
    return ps.length > 1 && !out.some(hasWear) ? out.filter(Boolean).join(', ') : x;
  }
  function reqLook(p, said) {
    const look = p.look || '', c = p.cloud; if (!look || !c || !c.work || p.sheet && p.sheet.ch === c.h) return look; // 이 작품에서 만든 시트는 그 글로 만든 것이라 그대로
    const n = clNote.get(p), own = !!n && n.h === c.h, old = new Set(own ? lookParts(n.was) : []), xs = lookParts(look), out = xs.map(x => !own || said || old.has(x) ? wearCut(x) : x);
    return out.every((x, i) => x === xs[i]) ? look : out.map(x => x.replace(/[.。]+$/, '')).filter(Boolean).join(', ');
  }
  /* 이번 컷 글이 누구의 옷을 말하는지 (12-31 이음 검수 "민서가 흰 셔츠를 입고 수연은 웃는다에서 수연의 옷 글까지 빠짐"): 이름과 옷이 같은 구절에 있는 사람만. 한 구절에 여럿이면 '수연의 원피스'·'셔츠를 입은 민서'처럼 분명한 사람만,
     '민서와 수연이 교복을'은 둘 다. 누구 것인지 모르면 넣지 않음(외모 글 그대로). \u0001번호\u0002 = 사람, \u0003 = 옷 */
  function wearSaid(cuts) {
    const own = new Set(), at = new Map(), dup = new Set(), put = (s, p) => { if (at.has(s) && at.get(s) !== p) dup.add(s); else at.set(s, p); };
    for (const p of work.people) { const n = String(p.name || '').trim(); if (!n) continue; put(n, p); if (/^[가-힣]{3}$/.test(n) && !/하나$|다섯$/.test(n)) put(n.slice(1), p); }
    const names = [...at.keys()].filter(s => !dup.has(s)).sort((a, b) => b.length - a.length); if (!names.length) return own;
    const re = new RegExp('(?<![가-힣\\w])(' + names.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?=이?(?:씨|님)?(?:가|은|는|의|을|를|와|과|도|만|랑|하고|에게|한테|께서?|야|아|처럼|보다)?(?![가-힣\\w]))', 'g');
    // 등장인물이 한 사람뿐인 컷(인물 칸, 비었으면 글에 나온 이름)은 이름이 없어도 옷을 입는 말이 있으면 그 사람 옷. 같은 문장에 이름 없는 딴 사람이 있으면 빼지 않음 (12-31 총괄31)
    const ON = /\u0003[^\u0001\u0003]{0,10}(?:입(?:고|은|었|는|어|으|던|습)|(?<!(?<!어깨|몸)에\s?)걸[치친쳤쳐]|차림|신(?:고|은|었|는|어|던)|착용|두르|두른|둘렀|둘러)/, OTHER = /남자|여자|남성|여성|사람|소녀|소년|아이(?!보리)|친구|손님|직원|학생|노인|할머니|할아버지|마네킹|인형|누군가|행인|아저씨|아줌마|아주머니|청년|아기|점원|종업원|모델|군중|관객|엄마|아빠|어머니|아버지|상대/;
    for (const c of cuts) {
    const tx = [c.text, c.dir].filter(Boolean).join('\n').replace(re, (m, s) => '\u0001' + work.people.indexOf(at.get(s)) + '\u0002').replace(WEAR, m => '\u0003' + (m.includes('차림') ? '차림' : '')).replace(/\u0002이?(?:하고|랑|와|과)\s+(?=\u0001)/g, '\u0002&');
    const said = new Set([...tx.matchAll(/\u0001(\d+)\u0002/g)].map(m => work.people[+m[1]])), who = [...new Set((c.who || []).filter(Boolean))], same = who.length === 1 ? work.people.filter(p => p.name === who[0]) : who.length ? [] : [...said], solo = same.length === 1 && [...said].every(p => p === same[0]) ? same[0] : null;
    for (const line of tx.split(/[\n.。!?…]+/)) for (const s0 of line.split(/[;,，、]+|(?<=고|며|지만|는데|은데|면서|다가)\s+|\s(?:and|while|but|as)\s/)) {
      const s = s0.replace(/\u0003[^\u0001\u0003]{0,8}(?:입은|신은|걸친|의)\s+(?:[가-힣]+\s+)?(?:남자|여자|남성|여성|사람|소녀|소년|아이|친구|손님|직원|학생|노인|할머니|할아버지|마네킹|인형)/g, ''); if (!s.includes('\u0003')) continue; // 이름 없는 딴 사람의 옷
      const gs = s.match(/\u0001\d+\u0002(?:&\u0001\d+\u0002)*/g) || [], ids = g => g.match(/\d+/g), add = i => own.add(work.people[+i]);
      if (gs.length === 1) { const xs = ids(gs[0]); (s.lastIndexOf('\u0003') > s.indexOf(gs[0]) ? xs : xs.slice(0, 1)).forEach(add); }
      else if (!gs.length) { if (solo && ON.test(s) && !OTHER.test(line)) own.add(solo); }
      else { for (const m of s.matchAll(/\u0001(\d+)\u0002이?의\s*[^\u0001\u0003]{0,12}\u0003/g)) add(m[1]); for (const m of s.matchAll(/\u0003[^\u0001\u0003]{0,8}(?:입은|신은|걸친|입고 있는|의)\s+[^\u0001\u0003]{0,6}\u0001(\d+)\u0002/g)) add(m[1]); }
    }
    }
    return own;
  }
  function ctxWork(cuts = []) { /* label(부르는 말)은 그 시트 그림에서 뽑은 옷·머리 글: 클라우드 시트를 쓰는 동안 예전 시트 것을 보내지 않음 (12-31 이음 검수) */ const said = wearSaid(cuts); return { title: work.title, style: work.style || '', synopsis: work.synopsis, mode: work.mode, multi: multiOf(), people: work.people.map(p => ({ name: p.name, bio: p.bio, look: reqLook(p, said.has(p)), label: !(p.cloud && p.cloud.work) && p.sheet && p.sheet.label || '' })), lang: prefs.lang }; }
  // 시트는 있는 것을 다 보내고, 이 컷에 나오는 인물은 서버가 고른다(인물 칸이 비면 앞뒤 5컷). 시트가 모자라면 서버가 그리지 않고 알려 준다
  const sheetsFor = () => work.people.filter(p => p.cloud && p.cloud.work || p.sheet && p.sheet.assetId).map(p => p.cloud && p.cloud.work ? { name: p.name, cloud: { work: p.cloud.work, path: p.cloud.path, hash: p.cloud.h } } : { name: p.name, assetId: p.sheet.assetId }); // 12-27 클라우드 시트는 자리만
  const nearFor = (ci, s = work.scenes[ep]) => s.cuts.map((c, i) => ({ d: i - ci, who: c.who || [] })).filter(x => x.d && Math.abs(x.d) <= 5);
  // 12-26 L1: 샷 크기는 첫 장면 그림의 시작 구도(그림·영상), 카메라 무빙은 영상에만. 지금 서버는 shot·move 칸을 아직 읽지 않아 연출 칸(dir) 끝에 한 줄로도 함께 보낸다(서버가 칸을 읽게 되면 이 줄은 뺌)
  // 12-26 PC와 같은 꼴: '카메라: 미디엄샷, 배경 초점[soft] → 달리 인' 한 줄(그림에는 무빙 없이). 이름은 한국어 이름표 고정(서버가 표지를 읽음)
  // 12-27 인물 구성 자동 표시: '자동: 투샷(대본 인물 2명)'(작가가 고르면 안 보임)
  const autoNote = c => { const a = S.autoFrame(c, work && work.people); return a ? '<small class="sub" tabindex="0" data-tip="' + esc(t('tip.camp.auto')) + '">' + esc(t('camp.auto', { w: t('shot.' + a.k), why: a.w ? t('camp.autoWord', { w: a.w }) : t('camp.autoN', { n: a.n }) })) + '</small>' : ''; };
  // 시작 구도·인물 구성 문장은 연출 글 맨 앞에(서버가 연출 칸을 600자에서 자르므로 잘리지 않게, 12-27 영상·새해 담당 1227)
  const camText = (c, video) => S.camLine(c, video, window.I18N.ko || {});
  // 12-27 메이크업 모드: 이 컷에 걸린 인물 화장 줄(인물 칸에 있는 사람만, 고른 씬·낱말 컷부터). 시작 구도 줄 뒤, 작가 연출 글 앞
  const mkLine = c => { const si = work.scenes.findIndex(x => x.cuts.includes(c)); return si < 0 ? '' : MK.line(work.scenes, work.people, si, work.scenes[si].cuts.indexOf(c)); };
  const cutBody = (c, video) => { const cam = camText(c, video); const shot = S.srvShot(c); return { text: c.text, dir: [S.pickLine(c, work && work.people), S.focusLine(c, video), mkLine(c), c.dir || '', cam].filter(Boolean).join('\n'), line: c.line || '', who: c.who || [], ...(shot ? { shot } : {}), ...(S.FOCUS.includes(c.focus) ? { focus: c.focus } : {}), ...(video && c.move ? { move: c.move, ...(c.move === 'custom' ? { moveText: String(c.moveText || '').slice(0, 200) } : {}) } : {}), ...(video ? { sec: S.secOf(c) } : {}) }; };
  async function run(key, fn) {
    if (work && work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (blocked()) return;
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    const s = makeOn(key); render();
    try { const r = await fn(); gotLite(s, r); wrote(s.w); retry = null; }
    catch (e) { makeOff(); render(); retry = still(s) && e && !STOP_CODES.includes(e.code) && !clSheetErr(e) && e.code !== 'lite_too_many_shots' ? { key, fn, w: s.w } : null; failFrom(s, e); return; }
    makeOff(); render(); refresh();
  }
  const reqId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  const doSheet = i => { const p = work.people[i]; if (!p.name.trim() || !(p.bio || '').trim() && !(p.look || '').trim()) return modal(t('charNeedT'), '<p>' + esc(t('charNeed')) + '</p>'); return run('sheet:' + i, () => sheetOne(i)); };
  // 캐릭터 만들기: 빈 인물 칸을 더한다(AI·크레딧 없음). 이름·소개나 외모를 적고 시트를 만든다
  function addChar() { work.people.push({ name: t('charNew', { n: work.people.length + 1 }), bio: '', look: '', sheet: null }); saved = false; keep(); render(); }
  // 인물 다시 찾기: 고친 목차(씬 제목·요약)와 아이디어에서 인물을 다시 찾아, 없던 인물만 더하고 빈 소개·외모만 채운다. 있던 인물·시트는 지우지 않는다
  const takePeople = (list, w) => {
    let added = 0;
    for (const p of list || []) {
      if (!p || !p.name) continue;
      const o = w.people.find(x => x.name === p.name);
      if (o) { if (!o.bio) o.bio = p.bio || ''; if (!o.look) o.look = p.look || ''; }
      else if (w.people.length < 12) { w.people.push({ name: p.name, bio: p.bio || '', look: p.look || '', sheet: null }); added++; }
    }
    return added;
  };
  const refind = () => run('refind', async () => {
    const w = work, r = await liteCall('/v1/lite/people', { work: ctxWork(), scenes: work.scenes.map(e => ({ title: e.title, summary: e.summary })), requestId: reqId() });
    const added = takePeople(r.people, w);
    if (w === work) setTimeout(() => modal(t('peopleRefind'), '<p>' + esc(added ? t('refindAdded', { n: added }) : t('refindNone')) + '</p>', '', 'refindResult'), 0);
    return r;
  });
  /* 12-29 대표님 "나도보드 워크플로우를 그대로 따라가게 해줘"(총괄28): PC [AI 캐릭터](buildCharsPrompt)와 같은 차례 — 시놉시스 → AI 캐릭터 → 캐릭터 시트 → 목차.
     PC 기본 인원(주연 2·조연 3·단역 2)을 보내고, 시놉시스에 이름이 없으면 서버가 지어 붙인다(make: true). 인물 찾기(지어내지 않음)와 같은 길 /v1/lite/people에 칸만 더함 */
  const CAST = { main: 2, sub: 3, extra: 2 };
  async function charsOne() {
    const w = work, r = await liteCall('/v1/lite/people', { work: ctxWork(), scenes: work.scenes.map(e => ({ title: e.title, summary: e.summary })), make: true, cast: CAST, requestId: reqId() });
    r.added = takePeople(r.people, w); return r;
  }
  const makeChars = () => run('chars', async () => {
    const w = work, r = await charsOne();
    if (w === work) setTimeout(() => modal(t('aiChars'), '<p>' + esc(r.added ? t('charsMade', { n: r.added }) : t('refindNone')) + '</p>', '', 'refindResult'), 0);
    return r;
  });
  async function sheetOne(i) {
    const w = work, p = w.people[i], r = await liteCall('/v1/lite/sheet', { work: ctxWork(), person: { name: p.name, bio: p.bio, look: p.look || '' }, ...engBody('sheet'), requestId: reqId() });
    keepCloud(p, w); keepSheet(p, p.sheet && p.sheet.sh ? { ch: p.sheet.sh, cw: w.cloud && w.cloud.id, type: p.sheet.type } : p.sheet); p.sheet = { assetId: r.assetId, type: r.type || 'image/webp', label: r.label || '' }; delete p.cloud; /* 12-31 새로 만든 시트를 씀(전에는 고른 클라우드 시트가 계속 먼저 쓰여 새 시트가 안 보였음) */ return r; // label: 컷 그림에서 이름 대신 부를 말(나이·성별·머리·옷)
  }
  const doConti = i => { const at = i === undefined ? ep : i; return run(i === undefined ? 'conti' : 'conti:' + i, () => contiOne(at)); };
  async function contiOne(at) {
    const w = work, e = w.scenes[at];
    // 무료 체험 중에는 컷 수를 남은 그림 수 안으로(12-24 대표님 "남은 그림 한도내에서 콘티 짜게"): 아직 시트가 없는 인물 몫을 빼고 보낸다. 서버가 자기가 아는 남은 수와 견줘 작은 값으로 맞춘다
    const free = !status.paid, maxCuts = free ? Math.max(0, ((status.left || MAX).image || 0) - work.people.filter(p => !hasSheet(p)).length) : undefined;
    // 12-26 L1: 작가가 정한 컷 수(cutCount)·총 시간(totalSec)·잠근 컷(keep)도 함께 (서버가 아직 읽지 않으면 그대로 무시, 잠근 컷은 앱이 원래 자리에 다시 끼움)
    const keepCuts = e.cuts.filter(c => c.lock), want = e.count > 0 ? Math.max(1, e.count - keepCuts.length) : 0;
    const r = await liteCall('/v1/lite/conti', { work: ctxWork(), scene: { n: at + 1, title: e.title, summary: e.summary, prev: at ? work.scenes[at - 1].summary : '' }, ...(free ? { maxCuts: want ? Math.min(maxCuts, want) : maxCuts } : {}), ...(want ? { cutCount: want } : {}), ...(work.mode === 2 && e.total > 0 ? { totalSec: e.total } : {}), ...(keepCuts.length ? { keep: keepCuts.map(c => cutBody(c, work.mode === 2)) } : {}), ...(multiOf() ? vidBody() : {}), requestId: reqId() });
    const list = r.cuts || (r.scenes || []).flatMap(s => s.cuts); // 서버가 씬 하나의 컷 목록을 준다(예전 서버는 scenes)
    e.heading = r.heading ?? ((r.scenes || [])[0] || {}).heading ?? e.heading ?? '';
    snap(e, 'conti');
    e.cuts = S.keepLocked(e.cuts, list.map(c => ({ text: c.text || '', dir: c.dir || '', line: c.line || '', who: c.who || [], img: null, ...(S.SHOTS.includes(c.shot) ? S.pickObj(c.shot) : {}), ...(S.MOVES.includes(c.move) ? { move: c.move } : {}), ...(+c.sec > 0 ? { sec: +c.sec } : {}) })));
    S.fill(e);
    if (free && maxCuts === 0 && !autoRun && w === work) setTimeout(() => modal(t('drawAllT'), '<p>' + esc(t('contiNoImage')) + '</p>'), 0); // 그림 몫이 없으면 컷 수는 그대로 짜고 알린다
    return r;
  }
  const doNovel = () => { const at = ep; return run('novel', () => novelOne(at)); };
  async function novelOne(at) {
    const e = work.scenes[at], r = await liteCall('/v1/lite/novel', { work: ctxWork(), scene: { n: at + 1, title: e.title, summary: e.summary, prev: at ? work.scenes[at - 1].summary : '' }, requestId: reqId() });
    e.novel = r.text; return r;
  }
  // 01-01 만들기는 시작할 때의 씬(s)과 컷을 기억한다: 도는 사이나 [다시 시도] 전에 씬을 바꾸거나 컷을 옮겨도 그 컷에. k: 컷 번호 또는 컷
  const cutAt = (k, s = work.scenes[ep]) => { const list = s ? s.cuts : [], ci = k && typeof k === 'object' ? list.indexOf(k) : +k; return { s, c: list[ci], ci }; };
  const doDraw = k => { const { s, c } = cutAt(k); return run('draw:' + k, () => drawOne(c, s)); };
  async function drawOne(k, scene) {
    const { s, c, ci } = cutAt(k, scene); if (!c) return null; // 그사이 뺀 컷
    const prev = s.cuts[ci - 1];
    const r = await liteCall('/v1/lite/image', { work: ctxWork([c]), scene: s.heading || s.title, cut: cutBody(c, false), prev: prev ? { text: prev.text, who: prev.who || [], assetId: prev.img && prev.img.assetId || '' } : null, sheets: sheetsFor(), near: nearFor(ci, s), ...(archFor(s, c).length ? { archive: archFor(s, c) } : {}), ...xpRefs(s, c), ...engBody('cut'), requestId: reqId() });
    // 12-25 총괄24(PC 70fe06a6과 같은 고침): 그림 AI에 실제로 보낸 글(첨부 안내·시트 번호 포함)을 컷에 남겨, 묶음 내려받기 때 제작 기록(.nado-process)에 적는다
    c.img = { assetId: r.assetId, type: r.type || 'image/webp', ...(r.sent ? { sent: String(r.sent), refs: r.refs || 0, at: Date.now() } : {}), ...(Array.isArray(r.archiveDropped) && r.archiveDropped.length ? { dropped: r.archiveDropped.filter(x => x && (x.title || x.assetId || x.path)).slice(0, 8).map(x => ({ title: String(x.title || x.path || x.assetId), ...(x.path ? { path: String(x.path) } : {}), reason: x.reason === 'person_in_ref' || x.reason === 'missing' ? x.reason : 'no_room' })) } : {}), ...(Array.isArray(r.refsChanged) && r.refsChanged.length ? { changed: r.refsChanged.filter(x => x && (x.title || x.path)).slice(0, 8).map(x => ({ title: String(x.title || x.path), path: String(x.path || ''), ...(x.hash ? { hash: String(x.hash) } : {}) })) } : {}) };
    for (const x of c.img.changed || []) for (const q of [...(c.cref || []), ...(s.cplace ? [s.cplace] : [])]) if (x.hash && (q.own || q).path === x.path) q.h = x.hash; // 서버가 실제로 쓴 판으로(다음 요청에서 다시 '바뀜'이 되지 않게)
    return r;
  }
  /* 12-25 총괄24 ①(서버 5c0dc84f): 이 컷·씬에 연결한 아카이브 공간·사물·탈것 그림을 그림 요청에 함께 (assetId·versionId·fileId, 6개까지, 컷 먼저).
     서버가 받은 계정의 일반 등급 그림인지 보고, 시트를 먼저 붙인 뒤 남은 칸에만 붙인다. 칸이 모자라 빠진 것은 결과 옆 작은 줄로 알림 */
  /* 12-25 서버 753296be: 빠진 까닭(reason)마다 한 줄 — person_in_ref = 시트 인물 컷이라 사람이 든 소재 그림 대신 글만 보냄, no_room = 칸이 모자람.
     줄마다 [다시 보지 않기](기억 arDropPerson·arDropRoom, 아래 줄 [끈 안내 모두 되살리기]에 잡힘). 예전 기록(제목만)은 no_room */
  function dropLines(c) {
    const ds = (c.img && c.img.dropped || []).map(x => typeof x === 'string' ? { title: x, reason: 'no_room' } : x), out = [];
    for (const [reason, key, txt, tip] of [['person_in_ref', 'arDropPerson', 'arDropPerson', 'tip.arDropPerson'], ['no_room', 'arDropRoom', 'arDropped', 'tip.arDropped'], ['missing', 'arDropMissing', 'arDropMissing', 'tip.arDropMissing'], ['changed', 'arChanged', 'arChanged', 'tip.arChanged']]) {
      const list = reason === 'changed' ? (c.img && c.img.changed || []).map(x => x.title) : ds.filter(x => x.reason === reason).map(x => x.title); if (!list.length || noteHidden(key)) continue;
      out.push('<p class="sub" data-tip="' + esc(t(tip)) + '">' + esc(t(txt, { list: list.join(', ') })) + ' <label data-tip="' + esc(t('tip.noteOff')) + '" style="white-space:nowrap"><input type="checkbox" data-once="' + key + '"> ' + esc(t('note.off')) + '</label></p>');
    }
    return out.join('');
  }
  // 12-30 자료 탐색기에서 놓은 클라우드 그림(서버 66b1b8ca 칸 refs·space). 스위치(LiteXP.ON)가 꺼져 있으면 싣지 않음
  const xpRefs = (s, c) => { if (!XPON()) return {}; const p = window.LiteXP.plan(s, c); return { ...(p.refs.length ? { refs: p.refs } : {}), ...(p.space ? { space: p.space } : {}) }; };
  function archFor(s, c) {
    const out = [], seen = new Set();
    for (const l of [...(c.arch || []), ...(s.arch || [])]) {
      if (!l || !['space', 'prop', 'vehicle'].includes(l.type)) continue;
      for (const f of l.files || []) { if (!/^image\//.test(f.type || '') && !/\.(png|jpe?g|webp)$/i.test(f.name || '')) continue; const k = l.assetId + ':' + f.fileId; if (seen.has(k) || out.length >= 6) continue; seen.add(k); out.push({ assetId: l.assetId, versionId: l.v, fileId: f.fileId }); }
    }
    return out;
  }
  const emptyCuts = () => { const e = work && work.scenes[ep], out = []; if (e) e.cuts.forEach((c, ci) => { if (!c.img && !(multiOf() && ci > 0)) out.push(String(ci)); }); return out; }; // 여러 컷 영상은 첫 컷만 그림
  // 누르기 전에 그릴 수 있는 장수를 본다: 남은 무료 그림 수와 크레딧(약 값) 중 작은 쪽. 모자라면 몇 장까지인지 가운데 창으로 알리고 그만큼만
  function drawAll() {
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (blocked()) return;
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    const total = emptyCuts().length, per = est('image'), free = status.paid ? total : (status.left || MAX).image || 0;
    const can = Math.min(total, free, per ? Math.floor((status.credits ?? 0) / per) : total);
    if (!total) return;
    if (can <= 0) return dry('image');
    if (can < total) return modal(t('drawAllT'), '<p>' + esc(t('drawAllLimit', { n: can, total })) + '</p><div class="row">' + btn('drawAllGo:' + can, t('drawAllGo', { n: can }), 'primary', t('tip.drawAllGo'), per * can) + '</div>');
    costAsk('drawAllGo:' + can, t('drawAllGo', { n: can }), per * can);
  }
  const cutName = k => t('cutN', { n: +k + 1 });
  // 지금 씬의 컷들을 차례로 그림. 도는 사이 씬을 바꿔도 시작한 씬만. empty: 그림이 없는 컷만(모든 그림 그리기)
  const drawList = (key, ks, empty) => { const s = work.scenes[ep]; return seqGo(key, ks.map(k => s.cuts[+k]), c => empty && c.img ? null : drawOne(c, s), c => cutName(s.cuts.indexOf(c))); };
  const drawAllGo = n => drawList('drawAll', emptyCuts().slice(0, n), true);
  // 여러 개를 차례로 만들기 (모든 그림 그리기·시트 전체·컷 그림 전체 다시): 진행은 단추 글자에 n/전체
  let lastSeq = null;
  async function seqGo(key, list, one, name) {
    if (blocked() || !list.length) return;
    const failed = [], s = makeOn(key), at = turns, here = () => still(s) && at === turns; // 다른 작품을 열었다가 돌아왔어도 남은 것은 이어 가지 않음
    allProg = { n: 0, total: list.length }; render();
    for (const k of list) {
      if (!here()) break; // 다른 작품을 엶: 이미 보낸 것까지만 만들고 멈춤
      allProg.n++; render();
      try { const r = await one(k); if (r) { gotLite(s, r); wrote(s.w); } }
      catch (e) {
        // 무료량·크레딧·로그인·시트 없음은 다음 컷도 같으니 멈추고 알린다. 그 밖의 실패는 건너뛰고 끝에 모아 알린다
        if (e && ['no_auth', 'lite_limit', 'no_credits', 'trial_full', 'lite_full', 'lite_sheet_missing', 'lite_denied', 'lite_human'].includes(e.code) || clSheetErr(e)) { makeOff(); allProg = null; render(); refresh(); return failFrom(s, e); }
        failed.push(k);
      }
    }
    makeOff(); allProg = null; render(); refresh();
    if (failed.length && here()) { lastSeq = { key, list: failed, one, name, w: s.w }; modal(t('drawAllT'), '<p>' + esc(t('drawAllFailed', { list: failed.map(name).join(', ') })) + '</p><div class="row">' + btn('retrySeq', t('retryFailed'), 'primary', t('tip.retryFailed')) + '</div>', 'err'); }
  }
  // ---- [AI 다시 만들기]: 단계 전체를 같은 입력(아이디어·앞 단계 결과)으로 새로. 누르기 전에 가운데 창으로 확인, 무료 한도·크레딧 규칙은 그대로 ----
  const redoCuts = () => work.scenes[ep].cuts.map((c, ci) => String(ci)).filter(k => !(multiOf() && +k > 0));
  const redoCost = k => k === 'outline' ? est('outline') : k === 'cast' ? est('sheet') * work.people.length : k === 'conti' ? est('conti') : k === 'novel' ? est('novel') : k === 'draw' ? est('image') * redoCuts().length : filmCost(work.scenes[ep] && work.scenes[ep].cuts[filmCi(work.scenes[ep])]);
  function redoAsk(k) {
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (blocked()) return;
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    const n = redoCost(k), back = k === 'outline' || k === 'cast' || k === 'conti' || k === 'novel';
    modal(t('redo.' + k), '<p>' + esc(t('redoAsk', { what: t('redoWhat.' + k) })) + (n ? ' ' + esc(t('est', { n })) : '') + '</p>' + (back ? '<p class="detail">' + esc(t('redoNote')) + '</p>' : '') +
      '<div class="row">' + btn('redoGo:' + k, t('redo.' + k), 'primary', t('tip.redo.' + k), n) + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>');
  }
  function redoGo(k) {
    if (k === 'outline') return run('redo:outline', redoOutline);
    if (k === 'cast') return seqGo('redo:cast', work.people.map((p, i) => i), sheetOne, i => work.people[i].name);
    if (k === 'conti') return doConti();
    if (k === 'novel') return doNovel();
    if (k === 'draw') return drawList('redo:draw', redoCuts());
    if (k === 'film' && filmCi(work.scenes[ep]) >= 0) return doFilm(String(filmCi(work.scenes[ep])));
  }
  // 목차 다시: 아이디어(시놉시스)·형식 그대로 다시 만든다. 뒤 단계(시트·콘티·그림)는 지우지 않고 같은 자리·같은 이름에 남긴다
  // keepText: 처음 [AI 목차 만들기](12-26 시안: 캐릭터 시트를 먼저 볼 수 있음) — 작가가 먼저 적거나 찾은 인물의 소개·외모와 시트 없는 인물도 그대로 둔다
  async function redoOutline(keepText) {
    const old = work; // 시작한 작품. 답이 오면 지금 연 작품이 아니라 이 작품을 고친다
    // 12-29 PC buildOutlinePrompt처럼 먼저 만든 인물 목록(charStory)으로 목차를 짠다: 인물을 함께 보낸다
    const cast = work.people.filter(p => p.name.trim()).map(p => ({ name: p.name, bio: p.bio || '', look: p.look || '' }));
    const r = await liteCall('/v1/lite/outline', { synopsis: work.synopsis, mode: work.mode, lang: prefs.lang, ...(cast.length ? { people: cast } : {}), requestId: reqId() });
    Object.assign(old, { title: r.title || old.title, style: r.style || old.style || '', multi: old.mode === 2 && !!r.multi,
      scenes: (r.scenes || r.episodes).map((e, i) => ({ heading: '', novel: '', cuts: [], ...(old.scenes[i] || {}), title: e.title, summary: e.summary })),
      people: [...(r.people || []).map(p => { const o = old.people.find(x => x.name === p.name); return { name: p.name, bio: (keepText && o && o.bio) || p.bio || '', look: (keepText && o && o.look) || p.look || '', sheet: o ? o.sheet : null, ...(o && o.mk ? { mk: o.mk } : {}), ...(o && o.cloud ? { cloud: o.cloud } : {}), ...(o && o.past ? { past: o.past } : {}) }; }), ...old.people.filter(o => (o.sheet || o.cloud || o.past || keepText && o.name.trim()) && !(r.people || []).some(p => p.name === o.name))] });
    if (old === work && ep >= old.scenes.length) ep = 0;
    return r;
  }
  // 무료 영상 1편을 다 쓴 뒤 (12-24 대표님 "남은 크레딧 써서 나머지 영상도 쓸건지 물어보고 쓰게해"): 서버가 lite_video로 알려 오면 남은 크레딧에서 쓸지 묻고, [만들기]면 useCredits로 다시 보낸다
  let filmKey = '', filmFrom = null; // filmFrom: 그 영상을 시작한 { w, s, c }. [크레딧으로 만들기]는 지금 보는 씬이 아니라 이 컷에
  const doFilm = (k, pay = false, from = cutAt(k)) => run('film:' + k, async () => {
    const { s, c } = from, ci = s ? s.cuts.indexOf(c) : -1, w = work, who = me(); if (ci < 0) return null; // 그사이 뺀 컷
    filmKey = k; filmFrom = { w, s, c };
    // 12-26 검수 4: 이 컷 영상이 이미 접수돼 만드는 중이면 새로 주문하지 않고 그 작업을 다시 기다린다
    if (c.filmJob && c.filmJob.owner === me()) return filmResume(c, ep, true);
    // 12-26 검수 3: 여러 컷 영상은 빈 컷을 먼저 거르고 고른 엔진 한도(컷 수 6~고른 초)와 견준다. 넘으면 보내기 전에 안내(서버도 자르지 않고 돌려줌)
    const valid = s.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()), multi = multiOf() && valid.length >= 2, sec = multi ? multiSec(valid) : vsecOf(c), shotMax = Math.max(6, sec);
    if (multi && valid.length > shotMax) { modal(t('multiMaxT'), '<p>' + esc(t('multiMax', { n: valid.length, max: shotMax })) + '</p><div class="row">' + btn('engines', t('eng.open'), 'primary', t('tip.engOpen'), 0, 'gear') + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>'); return null; }
    const src = srcOf(c, sec); // 보내는 것 그대로(답이 온 뒤에는 다른 작품을 보고 있을 수 있음)
    // 여러 컷 영상 (12-25 대표님 "여러 컷을 한 씬에 담아서"): 첫 컷 그림을 첫 장면으로, 이 씬의 컷들(shots)을 서버가 멀티샷 엔진으로 영상 하나에
    const send = { work: ctxWork(multi ? valid : [c]), scene: s.heading || s.title, cut: cutBody(c, true), ...(multi ? { shots: valid.map(x => cutBody(x, true)) } : {}), sheets: sheetsFor(), near: nearFor(ci, s), ...vidBody(sec), ...(pay ? { useCredits: true } : {}), requestId: reqId() };
    const r = await liteCall('/v1/lite/video', { ...send, assetId: c.img.assetId || await firstId(c.img) }, who);
    // 접수 즉시 작업 번호를 작품·컷·계정과 함께 저장(끊기거나 앱을 닫아도 다시 열면 이어받음). 응답의 multi·shots·seconds·engine을 그대로 남긴다
    c.filmJob = { jobId: r.jobId, owner: who, at: Date.now(), multi: !!r.multi, shots: r.shots || 1, src, ...(multi ? { lines: linesOf(valid) } : {}), ...(r.seconds ? { seconds: r.seconds } : {}), ...(r.engine ? { engine: r.engine } : {}) }; keepOf(w);
    return filmResume(c, ep, w === work, r.lite, w); // 다른 작품을 열었으면 기다리는 창 없이
  });
  // 영상 작업 기다리기: 인터넷이 잠깐 끊겨도 같은 작업 번호로 다시 묻는다. 실패로 끝나면 번호를 지우고(크레딧은 서버가 돌려줌) 다시 만들 수 있게
  // w: 이 컷의 작품. 기다리는 사이 다른 작품을 열어도 영상은 이 작품에 남는다
  // 01-01 같은 영상 작업을 기다리는 컷 모두: 지금 컷과 [되살리기] 기록 속 컷. 기다리는 사이 컷 묶음이 바뀌었어도 영상이 사라지지 않게
  const jobCuts = (w, id) => w.scenes.flatMap(s => [...s.cuts, ...(s.hist || []).flatMap(h => h.cuts)]).filter(x => x.filmJob && x.filmJob.jobId === id);
  async function filmResume(c, sceneAt, show, lite, w = work) {
    const job = c.filmJob; if (!job || filmLive.has(job.jobId)) { if (show) modal(t('filmWait'), '<p>' + t('filmWaitBody') + '</p><p><i class="busy"></i></p>'); return null; }
    filmLive.add(job.jobId); holdWork(w);
    if (show) modal(t('filmWait'), '<p>' + t('filmWaitBody') + '</p><p><i class="busy"></i></p>');
    try {
      let j;
      for (let miss = 0; ; miss++) {
        try { j = await A.waitJob(job.jobId); break; }
        catch (e) {
          if (me() !== job.owner) throw e; // 계정이 바뀌거나 로그인이 풀림: 번호를 남겨 그 계정으로 돌아오면 이어받음
          if (e && e.code === 'network' && miss < 60) { await new Promise(r => setTimeout(r, 5000)); continue; }
          if (e && (e.code === 'network' || e.code === 'timeout')) throw e; // 번호는 남김: 다시 열거나 [만드는 중]을 누르면 이어받음
          for (const x of new Set([c, ...jobCuts(w, job.jobId)])) if (x.filmJob && x.filmJob.jobId === job.jobId) delete x.filmJob;
          keepOf(w); throw e; // 실패·없는 작업
        }
      }
      const film = { assetId: j.assetId, type: 'video/mp4', multi: job.multi, shots: job.shots, at: Date.now(), subs: true, cap: MemoFx.fresh(), ...(job.src ? { src: job.src } : {}), ...(job.lines ? { lines: job.lines } : {}), ...(job.seconds ? { seconds: job.seconds } : {}), ...(job.engine ? { engine: job.engine } : {}) };
      for (const x of new Set([c, ...jobCuts(w, job.jobId)])) {
        if (refId(x.film)) x.filmHist = [x.film, ...(x.filmHist || [])].slice(0, 5); // 지난 영상도 지우지 않고 컷마다 5개까지(결과 모아 보기에서 다시 볼 수 있게)
        x.film = x === c ? film : clone(film); if (x.filmJob && x.filmJob.jobId === job.jobId) delete x.filmJob;
      }
      wrote(w);
      if (show) { if (w === work) setTimeout(() => play(c), 0); } else if (!$('dlg').open) render();
      return { lite: j.lite || lite };
    } finally { filmLive.delete(job.jobId); letGo(w); }
  }
  // 앱을 다시 열면 이 계정의 기다리던 영상 작업을 이어받는다. [되살리기] 기록 속 컷의 것도(같은 번호는 한 번만)
  function resumeFilms() {
    if (!work || work.example || !A.signed()) return;
    work.scenes.forEach((sc, si) => [...sc.cuts, ...(sc.hist || []).flatMap(h => h.cuts)].forEach(c => { if (c.filmJob && c.filmJob.owner === me() && !filmLive.has(c.filmJob.jobId)) filmResume(c, si, false).then(() => refresh(), () => { if (!$('dlg').open) render(); }); }));
  }
  // 씬에서 가장 나중에 만든 영상의 컷 번호 (없으면 -1)
  const filmCi = sc => { let k = -1; (sc ? sc.cuts : []).forEach((c, i) => { if (c.film && (k < 0 || (c.film.at || 0) >= (sc.cuts[k].film.at || 0))) k = i; }); return k; };
  async function play(c, f = c && c.film) { // f: 지난 영상을 볼 때(결과 모아 보기)
    if (!f) { const sc = work.scenes[ep], k = filmCi(sc); f = k >= 0 ? sc.cuts[k].film : null; }
    if (!f) return;
    modal(t('filmTitle'), '<div id="seeBox"><p><i class="busy"></i></p></div>', 'see');
    const box = $('seeBox'); let blob;
    try { blob = await filmBlob(f); } catch (e) { if (box.isConnected) fail(e); return; }
    if (box.isConnected && $('dlg').open) seeOpen(box, f, blob);
  }

  // ==== 01-01 대표님 "자막 효과·글꼴을 나도메모, 라이트, 나도보드 모두에": [영상 보기]에서 자막을 얹어 보고 꾸민다. 크레딧 없음(모두 이 기기 안에서) ====
  // 화면은 ../memo/caption-panel.js, 그리기는 memo-fx.js, 영상에 새기는 것은 join.js의 run이라 나도메모와 같은 그림이다
  // 영상마다 f.subs(자막 넣기)와 f.cap(모양). 새로 만든 영상은 켬, 값이 없는 예전 영상은 끔. 이 기기의 작품에만 적는다(클라우드 작품 파일에는 아직 담기지 않음)
  MemoFx.keepAt({ prefs, save: savePrefs });
  /* 01-02 클라우드에서 받은 작품의 그림·영상에는 서버 번호(assetId)가 없고 클라우드 자리(cw)와 지문(ch)만 있다. 번호만 보던 곳(영상 보기·이어 붙이기·결과 모아 보기·AI 영상·나도컷 올리기)이
     못 찾거나 빼고 지나가던 것을 고침: 가리키는 이름은 refId, 읽기는 refBlob·filmBlob 하나로 */
  const refId = r => r ? r.assetId || r.ch || '' : '';
  async function refBlob(r) {
    if (r.assetId) return A.assetBlob(r.assetId);
    let b; try { b = new Uint8Array(await (await clFile(r.cw, r.ch)).arrayBuffer()); } catch (e) { throw e && e.code === 'not_found' ? new A.ApiError('ref_gone') : e; }
    if (await sha(b) !== r.ch) throw new A.ApiError('ref_gone');
    return new Blob([b], { type: r.type || 'application/octet-stream' });
  }
  function clFilm(r) { const k = 'film:' + r.cw + ':' + r.ch; if (!clUrls.has(k)) clUrls.set(k, refBlob(r).then(b => URL.createObjectURL(b)).catch(e => { clUrls.delete(k); throw e; })); return clUrls.get(k); }
  const filmBlob = async f => (await fetch(await (f.assetId ? A.assetUrl(f.assetId) : clFilm(f)))).blob();
  // AI 영상의 첫 그림은 서버가 번호로만 받는다. 받은 작품의 그림은 내 결과물 목록에서 지문이 같은 원본의 번호를 찾는다(확인과 받기만, 크레딧 없음). 없으면 만들기 전에 알린다
  const srvIds = new Map(); // 계정 + 지문 → 서버 번호
  async function firstId(r) {
    if (r.assetId) return r.assetId;
    const who = me(), key = who + '|' + r.ch; if (srvIds.has(key)) return srvIds.get(key);
    const size = (await refBlob(r)).size, { items = [] } = await A.call('GET', '/v1/assets?limit=500');
    for (const a of items) {
      if (a.size !== size || !/^image\//.test(a.type || '')) continue;
      let b; try { b = await (await A.assetBlob(a.id)).arrayBuffer(); } catch (e) { if (e && e.code === 'not_found') continue; throw e; }
      if (me() !== who) throw new A.ApiError('no_auth'); // 찾는 사이 로그인이 바뀌면 보내지 않음
      if (await sha(b) === r.ch) { srvIds.set(key, a.id); return a.id; }
    }
    throw new A.ApiError('film_src');
  }
  const linesOf = cuts => cuts.map(c => [c.line || '', S.secOf(c)]); // 여러 컷 영상: 컷마다 대사와 길이
  const ownerOf = (f, w = work) => { for (const [si, sc] of (w ? w.scenes : []).entries()) for (const [k, c] of sc.cuts.entries()) if (c.film === f || (c.filmHist || []).includes(f)) return { si, k, c, sc }; return null; };
  // 이 영상의 자막 줄: 만들 때의 대사. 여러 컷 영상은 컷의 길이 안에서만 보이게 몫(span)을 함께
  function filmRows(f, w = work) {
    const o = ownerOf(f, w); if (!o) return [];
    const now = f.multi && !f.lines ? o.sc.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()) : null; // 대사를 적어 두지 않은 예전 여러 컷 영상: 컷 수가 그대로면 지금 대본
    const list = f.lines || (now && now.length === f.shots ? linesOf(now) : null);
    if (!list) return MemoFx.rows(f.src ? f.src.line : o.c.line);
    const sum = list.reduce((a, x) => a + x[1], 0); let at = 0;
    return list.flatMap(([line, sec]) => { const span = [at / sum, (at + sec) / sum]; at += sec; return MemoFx.rows(line).map(r => ({ ...r, span })); });
  }
  const filmSubs = (f, w = work) => f.subs ? filmRows(f, w) : []; // 영상에 새길 줄
  const filmItem = (f, o, blob, w = work) => ({ id: refId(f), scene: o ? o.si : ep, label: o ? t('sceneN', { n: o.si + 1 }) + ' · ' + t('cutN', { n: o.k + 1 }) : t('filmTitle'), blob, rows: filmSubs(f, w), ...(f.cap ? { style: MemoFx.styleOf(f.cap) } : {}) });
  const outName = x => N.safe((x.work || work).title) + '_' + t('sceneN', { n: x.scene + 1 }).replace(/\s+/g, '') + (x.cut === undefined ? '' : '_' + t('cutN', { n: x.cut + 1 }).replace(/\s+/g, '')) + '.' + x.ext;
  const outFile = x => new File([x.blob], outName(x), { type: x.blob.type });
  const canShare = x => !!(navigator.canShare && navigator.canShare({ files: [outFile(x)] }));
  function seeOpen(box, f, blob) {
    const o = ownerOf(f), rows = filmRows(f), out = { work, scene: o ? o.si : ep, ...(o ? { cut: o.k } : {}), blob, ext: /webm/.test(blob.type) ? 'webm' : 'mp4' };
    const on = () => !!f.subs && rows.length > 0;
    const cap = window.MemoCap.make({ ui: joinUi, clip: { blob }, rows, value: f.cap || MemoFx.fresh(), full: true, auto: true, fine: true, caps: on(), change: v => { f.cap = v; keep(); } });
    const side = cap.node.querySelector('.cap-side'); side.hidden = !on(); seen = { f, out, cap };
    const sw = rows.length ? elt('label', { class: 'pref', 'data-tip-key': 'tip.seeSubs' }, elt('input', { type: 'checkbox', on: { change: e => { f.subs = e.target.checked; if (f.subs && !f.cap) f.cap = cap.value(); keep(); cap.caps(on()); side.hidden = !on(); if (on()) cap.show(); } } }), elt('span', { text: t('dr.subs') })) : elt('p', { class: 'detail', text: t('cap.noLine') });
    if (rows.length) sw.firstChild.checked = on();
    const row = elt('div', { class: 'row' });
    row.innerHTML = btn('seeSave', t('join.save'), 'primary', t('tip.seeSave'), 0, 'save') + (canShare(out) ? btn('seeShare', t('join.share'), 'solid', t('tip.seeShare')) : '') + (refId(f) ? btn('filmJoin:' + refId(f), t('join.add'), 'solid', t('tip.filmJoin'), 0, 'plus') : '');
    box.replaceChildren(sw, cap.node, row); howPut(MemoFx.how(joinUi, 'cap'));
  }
  // [저장]·[공유]: 자막을 켠 영상은 새겨서 완성한 영상 창으로, 아니면 원본 그대로
  function seeOut(share) {
    if (!seen) return;
    const { f, out } = seen;
    if (filmSubs(f).length) { const job = { items: [filmItem(f, ownerOf(f), out.blob)], seams: [], edge: { in: 0, out: 0 }, subs: true, big: true, work, cap: f, cut: out.cut }; return joinBack(job) || joinRun(job); }
    return share ? shareOut(out) : saveOut(out);
  }
  // 나도컷에 올릴 영상: 자막을 켰으면 새긴 것. 못 새기면 말없이 원본을 올리지 않고 까닭을 알린다
  async function filmOut(f, w = work) {
    if (!filmSubs(f, w).length) return refBlob(f);
    try { const b = await window.MemoJoin.run({ items: [filmItem(f, ownerOf(f, w), await filmBlob(f), w)], seams: [], edge: { in: 0, out: 0 }, subs: true, big: true }, () => {}, {}); return new Blob([b], { type: b.type.split(';')[0] }); }
    catch (e) { if (e && e.code) throw e; throw Object.assign(new Error(t(e && e.message === 'hidden' ? 'join.left' : 'cap.pubFail')), { code: 'cap_failed' }); }
  }


  // ==== 12-26 L3 [AI 끝까지 만들기]: 빈 자리만 차례로 채운다(시트 → 목차 → 콘티 → 그림 → 영상, 소설은 본문). 무료량·크레딧이 모자라면 그 자리에서 멈추고 [AI 이어서 만들기]로 이어 간다 ====
  let autoRun = null; // { stop, n, total, failed }
  function autoPlan(w = work) {
    const out = [], vid = w.mode === 2, guess = sc => sc.count > 0 ? sc.count : 4;
    if (!w.people.length) out.push({ kind: 'chars', cost: est('outline') }); // 12-29 PC 차례: 인물 → 시트 → 목차
    w.people.forEach((p, i) => { if (!hasSheet(p) && p.name.trim() && ((p.bio || '').trim() || (p.look || '').trim())) out.push({ kind: 'sheet', i, cost: est('sheet') }); });
    if (!w.scenes.length) out.push({ kind: 'outline', cost: est('outline') });
    w.scenes.forEach((sc, si) => {
      if (w.mode === 1) { if (!(sc.novel || '').trim()) out.push({ kind: 'novel', si, cost: est('novel') }); return; }
      const multi = multiOf(w);
      if (!sc.cuts.length) { out.push({ kind: 'conti', si, cost: est('conti') }); const n = multi ? 1 : guess(sc); for (let x = 0; x < n; x++) out.push({ kind: 'draw', si, ci: -1, cost: est('image'), guess: true }); if (vid) for (let x = 0; x < (multi ? 1 : n); x++) out.push({ kind: 'film', si, ci: -1, cost: filmCost(null, multi ? 10 : S.CUT_SEC), guess: true }); return; }
      sc.cuts.forEach((c, ci) => { if (multi && ci > 0) return; if (!c.img) out.push({ kind: 'draw', si, ci, cost: est('image') }); if (vid && !c.film && !c.filmJob) out.push({ kind: 'film', si, ci, cost: filmCost(c, multi && sc.cuts.length >= 2 ? multiSec(sc.cuts) : vsecOf(c)) }); });
    });
    return out;
  }
  function autoAsk() {
    if (!gate()) return;
    const plan = autoPlan();
    if (!plan.length) return modal(t('auto.title'), '<p>' + esc(t('auto.nothing')) + '</p>');
    const cnt = k => plan.filter(x => x.kind === k).length, sum = plan.reduce((a, x) => a + (x.cost || 0), 0), have = status.credits ?? 0;
    const rows = ['chars', 'sheet', 'outline', 'conti', 'novel', 'draw', 'film'].filter(k => cnt(k)).map(k => '<li>' + esc(t('auto.k.' + k, { n: cnt(k) })) + '</li>').join('');
    modal(t('auto.title'), '<p>' + esc(t('auto.ask')) + '</p><ul class="steps">' + rows + '</ul><p>' + esc(t('est', { n: sum })) + (plan.some(x => x.guess) ? ' ' + esc(t('auto.guess')) : '') + '</p><p>' + esc(t('costAfter', { have, after: Math.max(0, have - sum) })) + '</p><p class="detail">' + esc(t('auto.note')) + '</p>' +
      '<div class="row">' + btn('autoGo', work.auto ? t('auto.resume') : t('auto.go'), 'primary', t('tip.autoGo'), sum) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
  }
  const STOP_CODES = ['no_auth', 'lite_limit', 'no_credits', 'trial_full', 'lite_full', 'lite_sheet_missing', 'lite_denied', 'lite_human'];
  async function autoGo() {
    if (!gate()) return;
    autoRun = { stop: false, n: 0, total: autoPlan().length, failed: [] }; // total은 어림(콘티 전 씬의 컷 수는 짐작)
    const s = makeOn('auto'), w = s.w; // 시작한 작품
    w.auto = { at: Date.now() }; render();
    let stopped = null;
    try {
      for (let guard = 0; guard < 400; guard++) {
        if (!still(s)) { stopped = 'away'; break; } // 다른 작품을 엶: 이미 보낸 한 단계까지만. 시작한 작품에 [AI 이어서 만들기]가 남음
        if (autoRun.stop) { stopped = 'user'; break; }
        const step = autoPlan().find(x => !x.guess && !autoRun.failed.some(f => f.kind === x.kind && f.si === x.si && f.ci === x.ci && f.i === x.i));
        if (!step) break;
        autoRun.n++; if (step.si !== undefined) ep = step.si; render();
        try {
          let r;
          if (step.kind === 'chars') { r = await charsOne(); if (!w.people.length) autoRun.failed.push({ kind: 'chars', code: 'empty' }); } // 아무도 못 만들면 되풀이하지 않고 다음 단계로
          else if (step.kind === 'sheet') r = await sheetOne(step.i);
          else if (step.kind === 'outline') r = await redoOutline(true);
          else if (step.kind === 'novel') r = await novelOne(step.si);
          else if (step.kind === 'conti') r = await contiOne(step.si);
          else if (step.kind === 'draw') { if (step.ci < 0) continue; ci = step.ci; r = await drawOne(String(step.ci)); }
          else if (step.kind === 'film') { if (step.ci < 0) continue; ci = step.ci; filmKey = String(step.ci); filmFrom = { w, ...cutAt(step.ci) }; r = await filmOne(step.si, step.ci); }
          gotLite(s, r); wrote(w);
        } catch (e) {
          if (e && (STOP_CODES.includes(e.code) || clSheetErr(e))) { stopped = e; break; }
          autoRun.failed.push({ kind: step.kind, si: step.si, ci: step.ci, i: step.i, code: e && e.code || '' });
        }
      }
    } finally {
      const failed = autoRun.failed, here = still(s); autoRun = null;
      if (stopped && stopped !== 'away' || failed.length || autoPlan(w).length) w.auto = { at: Date.now(), paused: true }; else delete w.auto;
      keepOf(w); makeOff(); render(); refresh();
      if (stopped && stopped !== 'user' && stopped !== 'away') failFrom(s, stopped);
      else if (!here) { /* 다른 작품을 보는 중에는 알림 창을 띄우지 않음 */ }
      else if (failed.length) modal(t('auto.title'), '<p>' + esc(t('auto.failed', { n: failed.length })) + '</p><ul class="steps">' + failed.slice(0, 8).map(f => '<li>' + esc(stepName(f)) + (f.code ? ' · ' + esc(f.code) : '') + '</li>').join('') + '</ul><div class="row">' + btn('autoGo', t('retryFailed'), 'primary', t('tip.retryFailed')) + btn('close', t('close'), '', t('tip.close')) + '</div>', 'err');
      else if (stopped === 'user') modal(t('auto.title'), '<p>' + esc(t('auto.stopped')) + '</p>');
      else if (!w.auto) modal(t('auto.title'), '<p>' + esc(t('auto.done')) + '</p>', '', 'autoDone');
    }
  }
  const stepName = f => f.kind === 'chars' ? t('aiChars') : f.kind === 'sheet' ? t('sheetMake') + ' · ' + (work.people[f.i] || {}).name : f.kind === 'outline' ? t('makeOutline') : t('sceneN', { n: f.si + 1 }) + ' · ' + (f.kind === 'conti' ? t('contiMake') : f.kind === 'novel' ? t('novelMake') : (f.kind === 'draw' ? t('drawMake') : t('filmMake')) + ' · ' + t('cutN', { n: f.ci + 1 }));
  // 끝까지 만들기의 영상 한 편: 창 없이 접수 → 작업 번호 저장 → 기다림 (doFilm과 같은 서버 길·같은 확인)
  async function filmOne(si, at) {
    const w = work, who = me(), s = w.scenes[si], c = s.cuts[at];
    if (c.filmJob && c.filmJob.owner === me()) return filmResume(c, si, false);
    const valid = s.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()), multi = multiOf() && valid.length >= 2, sec = multi ? multiSec(valid) : vsecOf(c);
    if (multi && valid.length > Math.max(6, sec)) throw Object.assign(new Error(t('multiMax', { n: valid.length, max: Math.max(6, sec) })), { code: 'lite_too_many_shots' });
    const src = srcOf(c, sec), send = { work: ctxWork(multi ? valid : [c]), scene: s.heading || s.title, cut: cutBody(c, true), ...(multi ? { shots: valid.map(x => cutBody(x, true)) } : {}), sheets: sheetsFor(), near: nearFor(at, s), ...vidBody(sec), requestId: reqId() };
    const r = await liteCall('/v1/lite/video', { ...send, assetId: c.img.assetId || await firstId(c.img) }, who);
    c.filmJob = { jobId: r.jobId, owner: who, at: Date.now(), multi: !!r.multi, shots: r.shots || 1, src, ...(multi ? { lines: linesOf(valid) } : {}), ...(r.seconds ? { seconds: r.seconds } : {}), ...(r.engine ? { engine: r.engine } : {}) }; keepOf(w);
    return filmResume(c, si, false, r.lite, w);
  }
  // ---- 영상 이어 붙이기와 장면 전환 (롱테이크): 브라우저 안에서만(서버·크레딧 없음), 저장·공유 ----
  // 01-01 "라이트 간편 전환": [영상 보기] 창의 [영상 더하기]. 영상 고르기·차례·전환·미리보기 창과 녹화는 나도메모와 같은 코드(../memo/join.js)를 쓰고, 다른 것(요소·문구·창·말풍선)만 여기서 넘긴다
  const elt = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'on') for (const [ev, f] of Object.entries(v)) n.addEventListener(ev, f);
      else if (k === 'text') n.textContent = v; else if (k === 'data-tip-key') n.dataset.tip = t(v); else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(x => x != null)); return n;
  };
  // 가운데 창에 내용과 단추를 넣고, 누른 단추의 값을 돌려준다. 창을 그냥 닫으면 null
  // guide: 접는 사용법(MemoFx.how). 단추는 제목 오른쪽, 글은 그 아래
  const howPut = g => { const bar = $('dlg').querySelector('.gridbar'); bar.querySelector('h2').after(g.btn); bar.after(g.box); };
  const ask = ({ title, extra, buttons, guide }) => new Promise(res => {
    modal(esc(title), ''); if (guide) howPut(guide);
    const d = $('dlg'), row = elt('div', { class: 'row btns' }, ...buttons.map((b, i) => elt('button', { type: 'button', class: i === buttons.length - 1 ? 'primary pri' : 'solid', text: t(b.key), 'data-tip-key': b.tip, on: { click: () => { res(b.value); d.close(); } } })));
    d.append(extra, row);
    d.addEventListener('close', function end() { if (d.open && row.isConnected) return; d.removeEventListener('close', end); res(null); }); // 앞 창이 닫힌 신호가 늦게 온 것이면 지나감
  });
  const joinUi = { el: elt, t, more: true, dialog: ask, tip: (n, k) => { n.dataset.tip = t(k); } };
  let joinCtl = null, joinJob = null, joined = null, shown = null; // joinCtl: 지금 잇는 중, joinJob: 마지막으로 이으려던 것(다시 하기·다시 고르기가 그대로 씀), joined: 이어 붙인 영상 { work, scene, url, blob, ext }, shown: 완성한 영상 창에 보이는 것(이어 붙인 것 또는 자막을 새긴 것)
  // 이 작품의 영상 모두(지난 영상 포함). get()을 부를 때 받는다
  function filmItems() {
    const seen = new Set(), out = [];
    (work ? work.scenes : []).forEach((sc, si) => sc.cuts.forEach((c, k) => [c.film, ...(c.filmHist || [])].forEach((f, h) => {
      const id = refId(f); if (!id || seen.has(id)) return; seen.add(id);
      const label = t('sceneN', { n: si + 1 }) + ' · ' + t('cutN', { n: k + 1 }) + (h ? ' · ' + t('res.old') : '');
      out.push({ id, scene: si, cut: c, film: f, label, get: async () => { const blob = await filmBlob(f); return { ...filmItem(f, { si, k }, blob), label, meta: await window.MemoJoin.meta(blob) }; } });
    })));
    return out;
  }
  // 처음부터 들어 있을 영상들을 받아 창을 연다. 하나면 그 영상은 뺄 수 없다
  async function joinOpen(first) {
    if (!first.length) return;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return fail({ code: 'join_unsupported' });
    modal(esc(t('tr.title')), '<p><i class="busy"></i> <span id="joinWait">' + esc(t('join.prep')) + '</span></p>');
    const wait = $('joinWait'), here = () => $('dlg').open && wait.isConnected;
    let items; try { items = await Promise.all(first.map(x => x.get())); } catch (e) { return here() && (e && e.code ? fail(e) : joinBad('join.openFail')); }
    if (here()) return joinPick({ items, base: first.length === 1 ? items[0].id : '' });
  }
  const joinBad = k => modal(esc(t('tr.title')), '<p>' + esc(t(k)) + '</p>', 'err');
  async function joinPick(o) {
    const w = work; let job; try { job = await window.MemoJoin.panel({ subs: true, ...o, big: true, pool: filmItems(), ui: joinUi }); } catch { return joinBad('join.openFail'); }
    if (job) return joinRun({ ...job, base: o.base || '', work: w });
  }
  /* 01-02 오래 걸린 일(이어 붙이기·나도컷 올리기)이 끝난 창은 그 작품의 화면 위에만 띄운다. 홈이나 다른 작품을 보는 중이거나, 제 창(own)이 아닌 다른 창이 열려 있으면(적던 글이 지워짐)
     들고 있다가 그 작품 화면으로 돌아오고 창이 닫힌 뒤 한 번 보인다 */
  // 작품 번호는 계정이 달라도 같을 수 있어(예전 작품을 옮겨 온 것) 그 작품의 계정도 견준다. 손님으로 시작한 것은 실제로 넘겨받은 계정에서만 같은 작품
  const ownerAt = w => (notes.get(w) || {}).owner || handed.get(w.lid) || '', sameWork = w => !!w && !!work && (w === work || w.lid === work.lid && ownerAt(w) === workOwner), onWork = w => sameWork(w) && page >= 0, joinLate = [], lateOk = x => onWork(x.w) && !(x.pub && busy);
  const ownOpen = own => !$('dlg').open || !!$('dlg').querySelector(own);
  let lateWait = false;
  function joinSay(w, open, own = '#joinProg', pub = false) { if (onWork(w) && ownOpen(own)) return open(); joinLate.push({ w, open, pub }); joinHeld(); }
  function joinHeld() {
    if (!$('dlg').open) { const i = joinLate.findIndex(lateOk); if (i >= 0) joinLate.splice(i, 1)[0].open(); }
    if (!lateWait && $('dlg').open && joinLate.some(lateOk)) { lateWait = true; $('dlg').addEventListener('close', () => setTimeout(() => { lateWait = false; joinHeld(); }, 0), { once: true }); }
  }
  // 잇기. 저장이 끝나기 전에 화면을 나가거나 멈추면 그때까지 만든 것은 버리고 알린다(준비 중이어도 같음). 고른 영상·차례·전환은 남아 [다시 이어 붙이기]로 이어 간다
  async function joinRun(job) {
    if (joinCtl) { joinCtl.halted = true; if (joinCtl.stop) joinCtl.stop(); }
    const ctl = joinCtl = { job }, n = job.items.length, one = n === 1, cap = job.cap, name = esc(t(cap ? 'cap.saveT' : 'tr.title')), words = !!job.subs && job.items.some(x => x.rows && x.rows.length); joinJob = job; // cap: 영상 하나에 자막만 새기는 일(그 영상)
    let now = t('join.ready'); // 지금 진행 글. 창을 닫았다 다시 열어도 이어서 보인다
    ctl.open = () => {
      modal(name, '<p>' + esc(t(cap ? 'cap.saveBody' : 'join.body', { n })) + '</p><p><i class="busy"></i> <span id="joinProg">' + esc(now) + '</span></p><p class="detail">' + esc(t('join.keep')) + '</p><div class="row">' + btn('joinStop', t('auto.stop'), 'solid', t(cap ? 'tip.capStop' : 'tip.joinStop')) + '</div>');
      const shut = $('dlg')?.querySelector('[data-action="close"]'); if (shut) shut.dataset.tip = t('tip.joinClose'); // [닫기]는 창만 닫는다. 만들기는 이어지고 끝나면 완성한 영상 창이 뜬다
    };
    ctl.open();
    const prog = i => { now = cap ? t('cap.saveProg') : t('join.prog', { i: i + 1, n }); const p = $('joinProg'); if (p && joinCtl === ctl) p.textContent = now; };
    try {
      const miss = words ? await window.MemoJoin.fonts(job.items, job) : []; // 받지 못한 글꼴(기본 글꼴로 새겨짐)
      const blob = one && !job.edge.in && !job.edge.out && !words ? job.items[0].blob : await window.MemoJoin.run(job, prog, ctl); // 한 편에 아무것도 안 넣었으면 원본 그대로
      if (joinCtl !== ctl) return;
      const x = { work: job.work, scene: job.items[0].scene, ...(cap ? { cap, cut: job.cut } : {}), miss: miss.length > 0, blob, ext: /webm/.test(blob.type) ? 'webm' : 'mp4', url: URL.createObjectURL(blob) };
      if (shown && shown.cap) (URL.revokeObjectURL(shown.url), shown.url = '');
      if (!cap) { if (joined) { URL.revokeObjectURL(joined.url); joined.url = ''; } joined = x; }
      joinJob = null; joinSay(job.work, () => joinShow(x));
    } catch (e) {
      if (joinCtl !== ctl) return;
      const why = ctl.halted ? 'stopped' : e && e.message, retry = btn('joinAgain', t('stop.rejoin'), 'primary', t(cap ? 'tip.capRetry' : 'tip.joinRetry')), edit = cap ? btn('joinEdit', t('cap.back'), 'solid', t('tip.capBack')) : btn('joinEdit', t('join.again'), 'solid', t('tip.joinAgain'));
      const k = why === 'stopped' ? (cap ? 'stop.capT' : 'stop.joinT') : why === 'hidden' ? 'join.left' : why === 'dual' ? 'join.dual' : why === 'unsupported' ? (cap ? 'cap.noRec' : 'err.join_unsupported') : cap ? 'cap.saveFail' : 'err.join_failed';
      joinSay(job.work, () => { joinJob = job; modal(name, '<p>' + esc(t(k)) + '</p>' + (why === 'unsupported' ? '' : '<p>' + esc(t(cap ? 'cap.kept' : 'join.kept')) + '</p><div class="row">' + (why === 'dual' ? edit : retry + edit) + '</div>'), why === 'stopped' ? '' : 'err'); });
    } finally { if (joinCtl === ctl) joinCtl = null; }
  }
  // 만드는 중에 같은 길로 다시 들어오면 새로 시작하지 않고 진행 창을 다시 연다([멈추기]를 다시 누를 수 있게). job이 없으면 이어 붙이기, 있으면 자막 새기기:
  // 같은 작품의 이어 붙이기이거나, 같은 영상에 같은 자막 모양일 때만. 모양을 바꾸고 다시 저장하면 지금까지처럼 새로 새긴다
  function joinBack(job) {
    const on = joinCtl && joinCtl.job; if (!on || !sameWork(on.work)) return false;
    const key = x => JSON.stringify([refId(x.cap), x.items[0].rows, x.items[0].style]);
    if (job ? !on.cap || key(on) !== key(job) : on.cap) return false;
    joinCtl.open(); return true;
  }
  const joinStop = () => { if (joinCtl) { joinCtl.halted = true; if (joinCtl.stop) joinCtl.stop(); } };
  const sceneFilms = sc => (sc ? sc.cuts : []).filter(c => refId(c.film));
  // 이 씬의 영상을 모두 담아 같은 창을 연다
  function joinScene() {
    if (joinBack()) return;
    const ids = sceneFilms(work.scenes[ep]).map(c => refId(c.film));
    if (ids.length < 2) return modal(t('join.title'), '<p>' + esc(t('join.need')) + '</p>');
    const all = filmItems(); return joinOpen(ids.map(id => all.find(x => x.id === id)).filter(Boolean));
  }
  // 영상 하나에서 시작. id가 없으면(맨 위 메뉴) 지금 컷 → 이 씬에서 가장 나중에 만든 것 → 이 작품의 첫 영상
  function filmPick(id) {
    const all = filmItems(), sc = work && work.scenes[ep], k = filmCi(sc), c = sc && sc.cuts[ci] && sc.cuts[ci].film ? sc.cuts[ci] : k >= 0 ? sc.cuts[k] : null;
    return all.find(y => y.id === (id || c && refId(c.film))) || all[0];
  }
  function filmJoin(id) { if (joinBack()) return; const x = filmPick(id); return x && joinOpen([x]); }
  function joinShow(x = joined) {
    if (!x) return;
    if (!x.url) x.url = URL.createObjectURL(x.blob); // 그사이 다른 작품의 것을 만들며 놓은 주소
    shown = x; const share = canShare(x);
    modal(t('join.madeT'), '<div class="movie"><video controls playsinline src="' + x.url + '" data-tip="' + esc(t('tip.video')) + '"></video></div>' + (x.miss ? '<p>' + esc(t('cap.fontUsed')) + '</p>' : '') + '<p class="detail">' + esc(t(x.cap ? 'cap.madeNote' : 'join.note')) + '</p><div class="row">' + btn('joinSave', t('join.save'), 'primary', t(x.cap ? 'tip.capDown' : 'tip.joinSave'), 0, 'save') + (share ? btn('joinShare', t('join.share'), 'solid', t('tip.joinShare')) : '') + '</div>', 'wide');
  }
  function joinSave() { if (shown) saveOut(shown); }
  async function joinShare() { if (shown) await shareOut(shown); }
  function saveOut(x) { const url = x.url || URL.createObjectURL(x.blob), a = document.createElement('a'); a.href = url; a.download = outName(x); document.body.append(a); a.click(); a.remove(); if (!x.url) setTimeout(() => URL.revokeObjectURL(url), 4000); }
  async function shareOut(x) { try { await navigator.share({ files: [outFile(x)], title: (x.work || work).title }); } catch (e) { if (e && e.name !== 'AbortError') fail(e); } }

  // ==== 12-26 L4 ====
  // 이전 콘티 되돌리기: AI 콘티 다시·말로 고치기·컷 빼기 전에 그 씬 컷 목록을 10개까지 남긴다(그림·영상 연결도 함께)
  const clone = x => JSON.parse(JSON.stringify(x));
  // 10개까지. 아직 올 결과가 있는 묶음(만드는 중에 되살리기로 밀려난 것, 영상을 기다리는 것)은 올 때까지 넘쳐도 남긴다
  const histReal = new WeakSet(); // 복사본이 아니라 쓰던 컷 묶음이 그대로 든 기록
  const histCut = l => l.filter((h, i) => i < 10 || makingKey && histReal.has(h) || h.cuts.some(c => c.filmJob && filmLive.has(c.filmJob.jobId)));
  function snap(sc, why) { if (!sc || !sc.cuts || !sc.cuts.length) return; sc.hist = histCut([{ at: Date.now(), why, cuts: clone(sc.cuts) }, ...(sc.hist || [])]); }
  const when = at => { const d = new Date(at), z = n => String(n).padStart(2, '0'); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
  function histShow() {
    const sc = work.scenes[ep], list = (sc && sc.hist) || [];
    if (!list.length) return modal(t('hist.title'), '<p>' + esc(t('hist.none')) + '</p>');
    modal(t('hist.title'), '<p class="sub">' + esc(t('hist.body')) + '</p><div class="menu">' + list.map((h, n) => btn('histBack:' + n, esc(when(h.at) + ' · ' + t('hist.why.' + h.why) + ' · ' + t('cutsN', { n: h.cuts.length })), 'solid', t('tip.histBack'), 0, 'left')).join('') + '</div>');
  }
  // 01-01 쓰던 컷 묶음은 복사하지 않고 그대로 기록에 넣는다: 만드는 사이 되살리면 늦게 온 그림·영상이 그 기록 속 컷에 적혀, 그 기록을 되살리면 보인다. 되살리는 기록에는 복사본을 남긴다
  function histBack(n) { const sc = work.scenes[ep], h = sc && sc.hist && sc.hist[n]; if (!h) return; const cuts = h.cuts; h.cuts = clone(cuts); histReal.delete(h);
    if (sc.cuts.length) { const now = { at: Date.now(), why: 'restore', cuts: sc.cuts }; histReal.add(now); sc.hist = histCut([now, ...sc.hist]); } sc.cuts = cuts; picked.clear(); ci = Math.min(ci, Math.max(0, cuts.length - 1)); saved = false; keep(); render(); modal(t('hist.title'), '<p>' + esc(t('hist.done')) + '</p>', '', 'histDone'); }
  // 고른 컷만 [AI 말로 고치기]: 장면·연출·대사·샷·무빙·시간만 고친다(인물 이름·시트·잠근 컷은 그대로). 앞뒤를 견주고 고른 뒤에만 바꾸며, 바꾼 뒤에도 되돌릴 수 있다
  const picked = new Set();
  let revised = null; // { w: 작품, scene, cuts: [{ i: 컷 번호, 새 컷 칸 }] }
  function reviseAsk() {
    if (!gate()) return;
    const sc = work.scenes[ep]; if (!sc) return;
    const list = [...picked].filter(i => sc.cuts[i] && !sc.cuts[i].lock).sort((a, b) => a - b);
    if (!list.length) return modal(t('revise.title'), '<p>' + esc(t('revise.pickFirst')) + '</p>');
    modal(t('revise.title'), '<p>' + esc(t('revise.body', { list: list.map(i => fmt(i)).join(', ') })) + '</p><div><label for="reviseAsk">' + esc(t('revise.ask')) + '</label><textarea id="reviseAsk" rows="4" maxlength="600" placeholder="' + esc(t('revise.ph')) + '" data-tip="' + esc(t('tip.reviseAsk')) + '"></textarea></div><p class="detail">' + esc(t('revise.note')) + '</p>' +
      '<div class="row">' + btn('reviseGo', t('revise.run'), 'primary', t('tip.reviseRun'), est('revise') || est('conti')) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
  }
  async function reviseGo() {
    const box = $('reviseAsk'), ask = box ? box.value.trim() : '', sc = work.scenes[ep];
    if (!ask) { if (box) box.focus(); return; }
    const list = [...picked].filter(i => sc.cuts[i] && !sc.cuts[i].lock).sort((a, b) => a - b), vid = work.mode === 2;
    if ($('dlg').open) $('dlg').close();
    if (!gate()) return;
    const s = makeOn('revise'), at = ep; render();
    try {
      const r = await liteCall('/v1/lite/revise', { work: ctxWork(), scene: { n: ep + 1, title: sc.title, summary: sc.summary, heading: sc.heading || '' }, cuts: list.map(i => ({ i, ...cutBody(sc.cuts[i], vid), dir: sc.cuts[i].dir || '' })), ask, requestId: reqId() });
      gotLite(s, r);
      const got = (r.cuts || []).filter(x => x && list.includes(x.i));
      const next = { scene: at, cuts: got.map(x => ({ i: x.i, text: String(x.text ?? sc.cuts[x.i].text ?? ''), dir: S.pickStrip(String(x.dir ?? sc.cuts[x.i].dir ?? '')), line: String(sc.cuts[x.i].line ?? ''), /* 스크립트 2.0: 대사 원문·화자는 그대로(돌아온 대사는 버림) */ ...(S.SHOTS.includes(x.shot) ? { shot: x.shot } : {}), ...(S.MOVES.includes(x.move) ? { move: x.move } : {}), ...(+x.sec > 0 ? { sec: Math.round(+x.sec) } : {}) })) };
      if (!still(s) && got.length) { s.w.revised = next; keepOf(s.w); } // 다른 작품을 엶: 고친 글을 시작한 작품에 남겨 두고, 그 작품을 다시 열면 견주는 창을 보임
      makeOff(); render(); refresh(); if (!still(s)) return;
      if (!got.length) return modal(t('revise.title'), '<p>' + esc(t('revise.empty')) + '</p>');
      revised = { ...next, w: s.w }; reviseCompare();
    } catch (e) {
      makeOff(); render();
      if (still(s) && e && (e.status === 404 || e.code === 'not_found' || e.code === 'http_404')) return modal(t('revise.title'), '<p>' + esc(t('revise.soon')) + '</p>' + pcLink());
      failFrom(s, e);
    }
  }
  // 다른 작품을 보는 사이에 온 고친 글: 그 작품을 다시 열었을 때 한 번 보인다
  function revisedBack() {
    const w = work; if (!w || w.example || !w.revised) return;
    setTimeout(() => { if (work !== w || !w.revised || $('dlg').open) return; revised = { ...w.revised, w }; delete w.revised; keep(); if (w.scenes[revised.scene]) reviseCompare(); }, 0);
  }
  function reviseCompare() {
    const sc = work.scenes[revised.scene], row = (k, a, b) => (a || '') === (b || '') ? '' : '<tr><th>' + esc(t(k)) + '</th><td>' + esc(a || '-') + '</td><td><em>' + esc(b || '-') + '</em></td></tr>';
    const body = revised.cuts.map(x => { const c = sc.cuts[x.i] || {}; return '<h3>' + esc(t('cutN', { n: x.i + 1 })) + '</h3><table class="cmp"><thead><tr><th></th><th>' + esc(t('revise.before')) + '</th><th>' + esc(t('revise.after')) + '</th></tr></thead><tbody>' +
      (row('f.text', c.text, x.text) + row('f.dir', c.dir, x.dir) + (x.shot ? row('f.shot', S.pickOf(c, S.groupOf(x.shot)) && t('shot.' + S.pickOf(c, S.groupOf(x.shot))), t('shot.' + x.shot)) : '') + (x.move ? row('f.move', c.move && t('move.' + c.move), t('move.' + x.move)) : '') + (x.sec ? row('f.sec', String(S.secOf(c)), String(x.sec)) : '') || '<tr><td colspan="3">' + esc(t('v.same')) + '</td></tr>') + '</tbody></table>'; }).join('');
    modal(t('revise.cmp'), body + '<p class="detail">' + esc(t('revise.keepNote')) + '</p><div class="row">' + btn('reviseApply', t('revise.apply'), 'primary', t('tip.reviseApply')) + btn('close', t('revise.drop'), '', t('tip.reviseDrop')) + '</div>', 'wide');
  }
  function reviseApply() {
    if (!revised || revised.w !== work) return; const sc = work.scenes[revised.scene]; if (!sc) return;
    snap(sc, 'revise');
    for (const x of revised.cuts) { const c = sc.cuts[x.i]; if (!c || c.lock) continue; c.text = x.text; c.dir = x.dir; if (x.shot) S.setPick(c, x.shot); if (x.move) c.move = x.move; if (x.sec) c.sec = x.sec; }
    revised = null; picked.clear(); saved = false; keep(); render();
    modal(t('revise.title'), '<p>' + esc(t('revise.applied')) + '</p>' + btn('hist', t('hist.go'), 'solid', t('tip.hist'), 0, 'left'));
  }
  // 결과 모아 보기: 모든 씬의 컷 그림·영상(지난 영상 포함)을 찾기·사람·종류·별점으로 거르고 목록/격자로, 누르면 그 컷으로. 별점(1~5)은 결과마다
  let rq = { q: '', who: '', kind: '', min: 0, grid: true };
  function resultItems() {
    const out = [];
    work.scenes.forEach((sc, si) => sc.cuts.forEach((c, ci) => {
      const base = { si, ci, c, text: [c.text, c.line, c.dir].filter(Boolean).join(' '), who: c.who || [] };
      if (c.img && (refId(c.img) || c.img.local)) out.push({ ...base, kind: 'image', ref: c.img });
      [c.film, ...(c.filmHist || [])].forEach((f, h) => { if (refId(f)) out.push({ ...base, kind: 'video', ref: f, old: h > 0 }); });
    }));
    return out.filter(x => (!rq.kind || x.kind === rq.kind) && (!rq.who || x.who.includes(rq.who)) && (!rq.min || (x.ref.rate || 0) >= rq.min) && (!rq.q || x.text.toLowerCase().includes(rq.q.toLowerCase())));
  }
  function resultsShow() {
    const items = resultItems(), stars = (x, n) => [1, 2, 3, 4, 5].map(v => btn('rate:' + n + ':' + v, t('rateN', { n: v }), 'icon star' + ((x.ref.rate || 0) >= v ? ' on' : ''), t('tip.rate', { n: v }), 0, 'star')).join('');
    const filt = '<div class="row wrap resf"><input id="rq" type="search" value="' + esc(rq.q) + '" placeholder="' + esc(t('res.q')) + '" data-tip="' + esc(t('tip.resQ')) + '">' +
      '<select data-rf="who" data-tip="' + esc(t('tip.resWho')) + '"><option value="">' + esc(t('res.allPeople')) + '</option>' + work.people.map(p => '<option' + (rq.who === p.name ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>' +
      '<select data-rf="kind" data-tip="' + esc(t('tip.resKind')) + '"><option value="">' + esc(t('res.allKinds')) + '</option><option value="image"' + (rq.kind === 'image' ? ' selected' : '') + '>' + esc(t('kind.image')) + '</option><option value="video"' + (rq.kind === 'video' ? ' selected' : '') + '>' + esc(t('kind.video')) + '</option></select>' +
      '<select data-rf="min" data-tip="' + esc(t('tip.resMin')) + '"><option value="0">' + esc(t('res.anyRate')) + '</option>' + [1, 2, 3, 4, 5].map(v => '<option value="' + v + '"' + (rq.min === v ? ' selected' : '') + '>' + esc(t('res.minRate', { n: v })) + '</option>').join('') + '</select>' +
      btn('resGrid', rq.grid ? t('res.list') : t('res.grid'), 'solid', rq.grid ? t('tip.resList') : t('tip.resGrid'), 0, rq.grid ? 'list' : 'table') + '<small class="grow">' + esc(t('res.count', { n: items.length })) + '</small></div>';
    const cards = items.map((x, n) => '<div class="rcard">' + btn('resGo:' + x.si + ':' + x.ci, (x.c.img ? imgEl(x.c.img, '', t('cutN', { n: x.ci + 1 })) : '<span class="blank">' + esc(t('noImg')) + '</span>') + '<span><b>' + esc(t('sceneN', { n: x.si + 1 }) + ' · ' + t('cutN', { n: x.ci + 1 })) + '</b> <em>' + esc(x.kind === 'video' ? t('kind.video') + (x.old ? ' · ' + t('res.old') : '') : t('kind.image')) + '</em><small>' + esc(x.text.slice(0, 80)) + '</small></span>', 'rgo', t('tip.resGo')) + '<div class="row stars">' + stars(x, n) + (x.kind === 'video' ? btn('resPlay:' + n, t('filmPlay'), 'icon', t('tip.play'), 0, 'play') : '') + '</div></div>').join('');
    modal(t('res.title'), filt + (items.length ? '<div class="rlist' + (rq.grid ? ' grid' : '') + '">' + cards + '</div>' : '<p class="empty">' + esc(t('res.none')) + '</p>'), 'wide');
    fillAssets();
    const q = $('rq'); if (q && rq.focus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); rq.focus = false; }
  }
  // 엑셀 내보내기: 장면·컷 ID·누적 시간·대사·인물·시트·샷 크기·카메라 무빙을 칸마다 따로 (.xlsx, 크레딧 없음)
  function exportXlsx() {
    const vid = work.mode === 2, head = [t('x.scene'), t('x.id'), ...(vid ? [t('x.start'), t('x.end'), t('x.len')] : []), t('f.text'), t('f.dir'), t('f.line'), t('f.who'), t('x.sheet'), t('f.shot'), t('f.focus'), ...(vid ? [t('f.move'), t('x.vlen')] : []), t('x.lock'), t('kind.image'), ...(work.mode !== 1 ? [t('kind.video')] : [])];
    const rows = [head];
    work.scenes.forEach((sc, si) => { const sp = S.spans(sc.cuts); sc.cuts.forEach((c, i) => rows.push([(si + 1) + ' · ' + (sc.heading || sc.title || ''), '#' + (si + 1) + '-' + (i + 1), ...(vid ? [sp[i][0], sp[i][1], S.secOf(c)] : []), c.text || '', c.dir || '', c.line || '', (c.who || []).join(', '),
      (c.who || []).map(n => { const p = work.people.find(x => x.name === n); return n + ': ' + (hasSheet(p) ? t('x.yes') : t('x.no')); }).join(', '), S.pickKeys(c).map(k => t('shot.' + k)).join(', '), S.FOCUS.includes(c.focus) ? t('focus.' + c.focus) : '', ...(vid ? [c.move ? (c.move === 'custom' ? c.moveText || '' : t('move.' + c.move)) : '', vsecOf(c)] : []), c.lock ? t('x.yes') : '', c.img ? t('x.yes') : '', ...(work.mode !== 1 ? [c.film ? t('x.yes') : ''] : [])])); });
    const blob = S.xlsx(t('x.sheetName'), rows, N.zip), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = N.safe(work.title) + '_' + t('x.file') + '.xlsx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  // 실패 다시 시도: 마지막으로 실패한 AI 일(한 번 더 같은 일)
  let retry = null; // { key, fn, w: 시작한 작품 }

  // 저장(클라우드)·PC로 이어 하기(.ndc 묶음)
  async function files() {
    const W = work; // 시작한 작품. 아래에서 여러 번 기다리는 사이 다른 작품을 열어도 섞이지 않게 끝까지 이 작품만 읽음
    // 12-30 (다): 놓은 클라우드 그림은 서버에 덩어리가 있는 것만 이 작품 경로로 싣고(바이트 없이 지문만), 없는 것은 글에도 적지 않음(이 기기 자리만 남음, 저장은 막지 않음)
    const want = [...new Set([...N.placed(W).list.map(x => x.h), ...W.people.flatMap(p => [p.cloud && p.cloud.h, ...(p.past || []).map(r => !r.assetId && r.ch)]).filter(h => /^[0-9a-f]{64}$/.test(h || ''))])]; // 12-31 고른 클라우드 시트·지난 시트도
    const skip = new Set(want.length ? ((await A.call('POST', '/v1/cloud/blobs/missing', { hashes: want })).missing || []) : []);
    /* 12-30 이음 (다) ①: 아직 이 작품에 저장되지 않은 다른 작품의 그림은 싣기 바로 전에 원래 작품의 지금 등급을 다시 봄. 19 작품의 것이면 그 줄만 뺌(이 기기에는 남음, 저장은 막지 않음).
       소유는 위 missing이 이 계정 것만 있다고 답해 확인됨. 원래 작품이 바뀌거나 지워졌어도 고른 지문의 그림만 싣고 다른 그림으로 바꾸지 않음 */
    const here = new Set(Object.values(W.cloud && W.cloud.hashes || {})), src = new Map();
    for (const r of N.placed(W, skip).list.map(x => x.r)) { /* 01-02 철칙 28: 고른 캐릭터 시트는 원래 작품의 등급과 상관없이 그대로 저장 */ const id = r && (r.own || r).work; if (!id || here.has(r.h) || skip.has(r.h) || W.cloud && W.cloud.id === id) continue; if (!src.has(id)) src.set(id, []); src.get(id).push(r); }
    for (const [id, rs] of src) { let w = null; try { w = await A.call('GET', '/v1/cloud/works/' + id); } catch (e) { if (!e || e.status !== 404) throw e; } if (w && String(w.rating) === '19') for (const r of rs) skip.add(r); }
    const kept = new Map(); for (const p of W.people) for (const r of p.past || []) if (r.assetId) try { const b = new Uint8Array(await (await A.assetBlob(r.assetId)).arrayBuffer()); r.ch = await sha(b); kept.set(r, b); } catch { const a = N.assetNames(W).find(x => x.ref === p.sheet), was = a && Object.entries(W.cloud && W.cloud.hashes || {}).find(([q]) => q.replace(/\.\w+$/, '') === 'assets/' + a.name); if (was && !W.people.some(q => (q.past || []).some(x => x.ch === was[1]))) { r.ch = was[1]; r.cw = W.cloud.id; delete r.assetId; } else skip.add(r); } // 지난 시트 그림을 못 받으면: 새 시트가 덮을 자리에 저장돼 있는 그 그림의 지문을 그대로 옮겨 적음. 저장된 적도 없으면 이번에는 그 줄만 뺌(이 기기에는 남음)
    const out = N.textFiles(W, skip), pl = N.placed(W, skip).list, seen = new Set(); out.kept = kept;
    for (const x of pl) if (!seen.has(x.path)) { seen.add(x.path); out.push({ path: x.path, h: x.h, w: (x.r.own || x.r).work }); }
    out.placed = pl;
    for (const a of N.assetNames(W, skip)) { if (kept.has(a.ref)) { out.push({ path: N.pathOf(a), bytes: kept.get(a.ref) }); continue; } if (!a.id) { if (a.ref && a.ref.ch) out.push({ path: N.pathOf(a), h: a.ref.ch, w: a.ref.cw }); continue; } /* 12-30 받은 그림: 바이트 없이 지문만(그대로 둠) */ const b = await A.assetBlob(a.id); out.push({ path: N.pathOf(a), bytes: new Uint8Array(await b.arrayBuffer()) }); }
    return out;
  }
  async function save() {
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>');
    const s0 = { w: work, who: me() }, W = s0.w; // 시작한 작품과 계정. 답은 이 작품에만 적는다
    // 저장을 시작한 때의 모습. 끝났을 때 달라졌으면(만들기 결과·작가가 고친 것) '저장 안 함'으로 남긴다. 저장이 스스로 적는 것(클라우드 연결, own, 시트 지문 sh, 지난 시트의 지문)과 이 기기 표시(lid·at·dirty)는 세지 않음
    const look = () => JSON.stringify(W, function (k, v) { return this === W && /^(cloud|lid|at|dirty)$/.test(k) || k === 'own' || k === 'sh' ? undefined : k === 'past' && Array.isArray(v) ? v.map(({ assetId, ch, cw, ...r }) => r) : v; }), was = look();
    busy = 'save'; shell(); holdWork(W);
    try {
      const fl = await files(); if (me() !== s0.who) throw new A.ApiError('no_auth'); // 모으는 사이 계정이 바뀜: 바뀐 계정의 클라우드에 올리지 않음
      const base = W.cloud, lid = W.lid, res = await A.cloudSave(base, W.title, fl, ['webtoon', 'novel', 'video'][W.mode]), cf = res.conflicts || []; delete res.conflicts;
      if (W.lid !== lid && base && base.id) { busy = ''; shell(); return; } // 저장하는 사이 사본이 됨(다른 탭이 고침): 클라우드 묶음은 원본 쪽에만
      W.cloud = res;
      for (const s of W.scenes) { if (s.cplace) delete s.cplace.own; for (const c of s.cuts) for (const r of c.cref || []) delete r.own; } // 12-30 (다): 그림 요청은 이번에 실은 이 작품 자리로(못 실은 것은 원래 자리)
      for (const p of W.people) if (p.sheet && p.sheet.assetId) { const a = N.assetNames(W).find(x => x.ref === p.sheet), at = a && N.pathOf(a); if (at && res.hashes[at] && !(res.pend || {})[at]) p.sheet.sh = res.hashes[at]; else delete p.sheet.sh; } // 만든 시트가 이 작품에 어떤 지문으로 저장됐는지: 새로 만들 때 다시 받지 않고 그대로 남김
      for (const r of (fl.kept || new Map()).keys()) { r.cw = res.id; delete r.assetId; } // 지난 시트는 올린 뒤부터 지문만
      for (const x of fl.placed || []) if ((x.r.work !== res.id || x.r.path !== x.path) && res.hashes[x.path] === x.h && !(res.pend || {})[x.path]) x.r.own = { work: res.id, path: x.path }; // 12-30 이음 (다) ②: 그 자리에 이 그림이 저장된 것이 확인될 때만(충돌로 다른 그림이 있으면 원래 자리 그대로)
      const more = look() !== was; if (W === work) saved = !more; else W.dirty = more; // more: 저장하는 사이 바뀜(저절로 다시 올리지 않음). 새로 연 작품의 '저장 안 함'은 그대로
      keepOf(W); busy = ''; shell(); if (!still(s0)) return; // 다른 작품을 보는 중에는 알림 창을 띄우지 않음(안 풀린 충돌은 다음 저장 때 알림)
      // 12-26 검수 2: 다른 기기에서 같은 파일을 고쳤으면 원본·사본 경로를 나눠 알린다(가운데 창)
      const left = Object.keys(res.pend || {}), late = more ? '<p>' + esc(t('savedLate')) + '</p>' : '', fix = left.length ? '<div class="row">' + btn('cloudResolve', t('conflictFix'), 'solid', t('tip.conflictFix')) + '</div>' : '';
      if (cf.length) return modal(t('conflictT'), '<p>' + esc(t('conflictBody')) + '</p><ul>' + cf.map(x => '<li>' + esc(x.kept === 'mine' ? t('conflictMine', { path: x.path, copy: x.savedAs || '' }) : x.kept === 'server' && !x.savedAs ? t('conflictServer', { path: x.path }) : t('conflictCopy', { path: x.path, copy: x.savedAs || '' })) + '</li>').join('') + '</ul><p class="detail">' + esc(t('conflictHold')) + '</p>' + fix, 'err');
      if (left.length) return modal(t('savedT'), '<p>' + t('savedBody') + '</p>' + late + '<p class="detail">' + esc(t('conflictLeft', { n: left.length })) + '</p>' + fix);
      modal(t('savedT'), '<p>' + t('savedBody') + '</p>' + late, '', 'saved');
    }
    catch (e) { busy = ''; shell(); failFrom(s0, e); }
    finally { letGo(W); }
  }
  async function download() {
    const W = work; busy = 'download';
    try {
      const fs = W.example ? N.textFiles(W) : await files(), root = N.safe(W.title) + '/';
      for (const f of fs) if (!f.bytes && f.h && f.w) { const b = new Uint8Array(await (await clFile(f.w, f.h)).arrayBuffer()); if (await sha(b) !== f.h) throw new A.ApiError('cloud_gone'); f.bytes = b; } // 12-30: 지문만 있는 그림(받은 작품·놓은 그림)도 묶음에는 실제 그림으로
      const blob = N.zip(fs.map(f => ({ path: root + f.path, bytes: f.bytes })));
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = N.safe(W.title) + '.zip'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      busy = ''; modal(t('dlDone'), '<p>' + esc(t('dlDoneBody', { file: N.safe(W.title) + '.zip', n: fs.length })) + '</p>' + pcLink(), '', 'dlDone');
    } catch (e) { busy = ''; fail(e); }
  }

  /* ---- 나도컷에 올리기 (12-27 대표님 "응, 만들어", 총괄26·영상·새해 담당 1227). AI·크레딧 없음, 서버에 이미 있는 /v1/pub/* 길만 씀(PC 나도보드 게시와 같은 길) ----
     웹툰: 컷 그림 → 폭 800px WebP 조각(컷 하나 = 조각 하나) + 대사는 말풍선 글자 층(layer, 나도컷이 글자로 그리고 영어 번역은 서버가 함)
     소설: 본문 ndc(medium novel) / 영상: 컷 영상 + 첫 그림 ndc(medium video). 작품은 처음 한 번 만들고(work.pub.id) 뒤로는 같은 작품에 화를 더함.
     등급은 일반(all)만(라이트는 19 작품을 다루지 않음), 유료 구간은 무료 그대로. 정책·그림 검사는 서버 자동 검사만(새로 막는 검사 없음), 답은 가운데 창 */
  const PUB_SITE = 'https://nadocut.com/webtoon/';
  let pubPend = null; // 검토 확인(needs_ack) 뒤 다시 보낼 것. who: 올리기를 시작한 계정
  const pubHex = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('');
  async function pubWebp(blob) { // 폭 800px WebP (나도컷 결정 2026-12-02). 줄이지 못하면 그대로
    try {
      const bm = await createImageBitmap(blob), h = Math.max(1, Math.round(bm.height * 800 / bm.width)), cv = document.createElement('canvas'); cv.width = 800; cv.height = h;
      cv.getContext('2d').drawImage(bm, 0, 0, 800, h); const out = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      return { blob: out && out.size ? out : blob, h };
    } catch { return { blob, h: 1200 }; }
  }
  async function pubPut(blobs, same = () => {}, x) { // 없는 것만 올림 → { 해시: 'assets/<해시>.<ext>' }
    const hs = await Promise.all(blobs.map(pubHex)), paths = {};
    same(); const { missing = [] } = await A.call('POST', '/v1/pub/blobs/missing', { hashes: [...new Set(hs)] });
    for (let i = 0; i < blobs.length; i++) {
      const h = hs[i]; if (paths[h]) continue;
      if (!missing.includes(h)) { paths[h] = 'assets/' + h + '.' + N.extOf(blobs[i].type || ''); continue; }
      pubStage('send', t('pub.step', { i: i + 1, n: blobs.length }), x); same();
      let r; try { r = await fetch(A.API + '/v1/pub/blobs/' + h, { method: 'PUT', headers: { 'content-type': blobs[i].type || 'application/octet-stream', authorization: 'Bearer ' + A.acct.token }, body: blobs[i] }); } catch { throw new A.ApiError('network'); }
      let j = {}; try { j = await r.json(); } catch { }
      if (!r.ok) throw new A.ApiError(j.error || 'http_' + r.status, j.message, { status: r.status });
      paths[h] = j.path || 'assets/' + h + '.' + N.extOf(blobs[i].type || '');
    }
    return hs.map(h => paths[h]);
  }
  const pubSay = l => { const m = /^\s*([^:：]{1,30}?)\s*(?:[(（][^)）]*[)）])?\s*[:：]\s*(.+)$/.exec(l); return m ? (/^(효과음|sfx|sound)$/i.test(m[1].trim()) ? '' : m[2].trim()) : l.trim(); };
  // 12-27 Codex 나도컷 올리기 시안(연출나눔-1227 publish.html·적용안.md)을 입힘: 첫 게시 창(작품 제목·회차 / 회차 제목·필명), 실제로 있는 자동 표지만, 전체 공개·전체 이용가·무료 안내,
  //   공개 권리 확인 없거나 칸이 비면 [무료로 공개하기]가 눌리지 않음. 다음 회차부터는 제목·필명을 다시 묻지 않음. 진행은 실제 비율을 몰라 단계만, 실패 창은 입력값 그대로 [내용 확인]·[다시 시도]
  let pubDraft = null; // 실패해도 입력값 그대로
  const pubMedium = (w = work) => w.mode === 1 ? 'novel' : w.mode === 2 ? 'video' : 'webtoon';
  const pubFirst = (w = work) => { for (const sc of w.scenes) for (const c of sc.cuts) if (c.img && (refId(c.img) || c.img.local)) return c.img; return null; };
  const pubCoverHtml = () => { const m = pubMedium(), f = m === 'novel' ? null : pubFirst(); return m === 'novel' ? '<p class="sub pubcover">' + esc(t('pub.noCover')) + '</p>' : f ? '<div class="pubcover">' + imgEl(f, 'pubart', t('pub.coverAlt')) + '<small>' + esc(t('pub.autoCover')) + '<br>' + esc(t('pub.coverFirst')) + '</small></div>' : ''; };
  const pubSum = x => '<div class="pubcover">' + (pubMedium(x.w) === 'novel' ? '' : (f => f ? imgEl(f, 'pubart', t('pub.coverAlt')) : '')(pubFirst(x.w))) + '<div><b>' + esc(x.wTitle) + '</b>' + esc(t('pub.sumLine', { pen: x.wPen, n: x.n, ep: x.epT })) + '<br><small>' + esc(t('pub.scope')) + '</small></div></div>';
  function pubAsk(again) {
    if (!work || !work.scenes.length) return modal(t('pubT'), '<p>' + esc(t('pub.empty')) + '</p>', 'err');
    if (!gate()) return;
    const p = work.pub || {}, sc = work.scenes[ep] || work.scenes[0], d = again && pubDraft && sameWork(pubDraft.w) && pubDraft || {}, m = pubMedium();
    const inp = (id, lab, val, tip, more = '') => '<label for="' + id + '">' + esc(t(lab)) + '<input id="' + id + '" value="' + esc(val) + '" data-tip="' + esc(t(tip)) + '"' + more + '></label>';
    const nIn = inp('pubN', 'pub.n', d.n || String(p.id ? (p.n || 0) + 1 : 1), 'tip.pubN', ' type="number" min="1" max="2000" inputmode="numeric" required');
    const epIn = inp('pubEpT', 'pub.epT', d.epT ?? (sc ? sc.title || work.title : work.title), 'tip.pubEpT', ' maxlength="60"');
    modal(t('pubT') + ' <small class="pubkind">' + esc(t('pub.kind.' + m)) + '</small>', '<div id="pubForm" class="pubform">' +
      (p.id ? '<p class="sub">' + esc(t('pub.again')) + '</p><div class="pubwho"><b>' + esc(p.title || work.title) + '</b><small>' + esc(t('pub.whoNote', { pen: p.pen || prefs.pubPen || '' })) + '</small></div><div class="pubrow">' + epIn + nIn + '</div>'
        : '<p class="sub">' + esc(t('pub.first')) + '</p><div class="pubrow">' + inp('pubTitle', 'pub.title', d.title ?? work.title, 'tip.pubTitle', ' maxlength="60" required') + nIn + '</div><div class="pubrow two">' + epIn + inp('pubPen', 'pub.pen', d.pen ?? (prefs.pubPen || ''), 'tip.pubPen', ' maxlength="20" required') + '</div>') +
      pubCoverHtml() + '<div class="pubnote"><span>' + esc(t('pub.scopeH')) + ' <em>' + esc(t('pub.scopeAll')) + '</em> · ' + esc(t('pub.rateAll')) + ' · ' + esc(t('pub.free')) + '</span><small>' + esc(t('pub.kindNote.' + m)) + '</small></div>' +
      '<label class="pubcheck" data-tip="' + esc(t('tip.pubRights')) + '"><input type="checkbox" id="pubRights"' + (d.rights ? ' checked' : '') + '> ' + esc(t('pub.rights')) + '</label>' +
      '<div class="row pubfoot">' + btn('close', t('cancel'), '', t('tip.cancel')) + btn('pubGo', t('pub.go'), 'primary', t('tip.pubGo'), 0, 'upload') + '</div></div>'); // 버튼이 폼 제출로 두 번 돌지 않게 form 대신 div
    fillAssets(); pubValid();
  }
  function pubValid() { // 제목·필명(첫 게시)·회차 1~2000·권리 확인이 다 되어야 [무료로 공개하기]
    const f = $('pubForm'); if (!f) return false; const v = id => { const x = $(id); return x ? x.value.trim() : null; }, n = Math.round(+v('pubN'));
    const ok = (v('pubTitle') === null || !!v('pubTitle')) && (v('pubPen') === null || !!v('pubPen')) && n >= 1 && n <= 2000 && String(n) === v('pubN') && !!($('pubRights') && $('pubRights').checked);
    const b = f.querySelector('[data-action="pubGo"]'); if (b) b.disabled = !ok; return ok;
  }
  // 진행: 실제 비율을 모르니 단계만(파일 준비 → 올리는 중 i/n → 게시 확인)
  // 01-02 올리는 일은 시작한 작품(x.w)에 묶는다: 읽거나 올리는 사이 다른 작품을 열어도 그 작품의 번호와 완료 기록을 쓰지 않고, 진행·결과 창도 그 작품 화면에서만
  const PUBWIN = '.pubsteps,.pubfoot', pubWork = x => sameWork(x.w) ? work : x.w;
  function pubStage(k, extra = '', x = pubPend || pubDraft) {
    if (!x || !onWork(x.w) || !ownOpen(PUBWIN)) return;
    const steps = ['prep', 'send', 'check'].map((s, i) => { const at = ['prep', 'send', 'check'].indexOf(k); return '<li class="' + (i < at ? 'done' : i === at ? 'now' : '') + '">' + esc(t('pub.st.' + s)) + (i === at && extra ? ' · ' + esc(extra) : '') + '</li>'; }).join('');
    modal(t('pub.going'), '<div role="status">' + pubSum(x) + '<ol class="pubsteps">' + steps + '</ol><p class="detail">' + esc(t('pub.stayNote')) + '</p></div>');
  }
  async function pubGo() {
    if (busy || makingKey || !work || !pubValid()) return;
    const v = id => { const x = $(id); return x ? x.value.trim() : ''; }, p = work.pub || {}, who = me();
    const W = work, same = () => { if (me() !== who) throw new A.ApiError('no_auth'); }; // 계정이 바뀌면 앞 계정의 글과 파일을 보내지 않음
    const title = p.id ? '' : v('pubTitle').slice(0, 60), pen = p.id ? '' : v('pubPen').slice(0, 20), n = Math.round(+v('pubN')), epT = v('pubEpT').slice(0, 60) || work.title;
    const draft = pubDraft = { w: W, who, title, pen, n: String(n), epT, rights: true, wTitle: p.id ? p.title || work.title : title, wPen: p.id ? p.pen || prefs.pubPen || '' : pen };
    if (!p.id) { prefs.pubPen = pen; savePrefs(); }
    busy = 'pub'; pubPend = null; pubStage('prep', '', draft); holdWork(W);
    try {
      const medium = pubMedium(W);
      let body, cover = '';
      if (medium === 'novel') {
        if (!W.scenes.some(e => (e.novel || '').trim())) throw { pubEmpty: true };
        body = { title: epT, ndc: N.episode(W).replace(/^episode: 1$/m, 'episode: ' + n) };
      } else if (medium === 'webtoon') {
        const cuts = W.scenes.flatMap(sc => sc.cuts).filter(c => refId(c.img)); if (!cuts.length) throw { pubEmpty: true };
        const pics = []; for (const c of cuts) pics.push(await pubWebp(await refBlob(c.img)));
        const paths = await pubPut(pics.map(x => x.blob), same, draft); cover = paths[0];
        const b = []; cuts.forEach((c, s) => String(c.line || '').split(/\n+/).map(pubSay).filter(Boolean).slice(0, 6).forEach((tx, k) => {
          const H = pics[s].h; b.push({ s, x: k % 2 ? 560 : 240, y: Math.min(H - 50, 70 + k * 110), bw: 440, bh: 90, t: tx.slice(0, 500) });
        }));
        body = { title: epT, images: paths, ...(b.length ? { layer: { v: 1, lang: 'ko', w: 800, b } } : {}), text: cuts.map(c => c.line || '').join('\n').slice(0, 100000) };
      } else {
        const list = []; W.scenes.forEach((sc, si) => sc.cuts.forEach((c, ci) => { if (refId(c.img) || refId(c.film)) list.push({ si, ci, c }); })); if (!list.length) throw { pubEmpty: true };
        let ndc = N.episode(W).replace(/^episode: 1$/m, 'episode: ' + n).replace(/^medium: short$/m, 'medium: video');
        for (const x of list) {
          const name = '1화_' + (x.si + 1) + '-' + (x.ci + 1) + '_결과', blobs = [];
          if (refId(x.c.img)) blobs.push((await pubWebp(await refBlob(x.c.img))).blob);
          if (refId(x.c.film)) { if (filmSubs(x.c.film, W).length) pubStage('prep', t('cap.pubStep', { i: x.si + 1, n: x.ci + 1 }), draft); blobs.push(await filmOut(x.c.film, W)); }
          const got = await pubPut(blobs, same, draft); let k = 0;
          if (refId(x.c.img)) { const at = got[k++]; if (!cover) cover = at; ndc = ndc.split('](' + N.pathOf({ name, ref: x.c.img }) + ')').join('](' + at + ')'); }
          if (refId(x.c.film)) ndc = ndc.split('](' + N.pathOf({ name, ref: { type: x.c.film.type || 'video/mp4' } }) + ')').join('](' + got[k] + ')');
        }
        body = { title: epT, ndc };
      }
      same(); pubPend = { ...draft, body, n, medium, title, pen, cover, who, at: Date.now() };
      await pubSend(false);
    } catch (e) { busy = ''; shell(); pubFail(e, draft); } finally { letGo(W); joinHeld(); }
  }
  // 접수가 애매할 때(연결 끊김): 내 나도컷 목록에서 이미 올라갔는지 먼저 보고, 같은 작품·회차를 겹쳐 만들지 않음
  async function pubCheck(x, W = pubWork(x)) {
    let mine; try { mine = await A.call('GET', '/v1/pub/mine'); } catch { return 'unknown'; }
    if (me() !== x.who) return 'unknown'; // 다른 계정의 목록과 견주지 않음
    const ws = (mine && mine.works) || [];
    if (!(W.pub && W.pub.id)) { const w = ws.find(w => w.title === x.title && w.pen === x.pen && w.medium === x.medium && !(w.episodes || []).length); if (w) { W.pub = { id: w.id, n: 0, title: x.title, pen: x.pen }; keepOf(W); } }
    const w = W.pub && W.pub.id && ws.find(w => w.id === W.pub.id), e = w && (w.episodes || []).find(e => +e.n === +x.n && (+e.updatedAt || 0) >= x.at - 120000);
    return e ? 'posted' : 'not';
  }
  function pubDone(x, W = pubWork(x)) {
    W.pub = { ...W.pub, n: Math.max(W.pub.n || 0, x.n) }; keepOf(W); pubPend = null; pubDraft = null; busy = ''; shell(); const id = W.pub.id;
    joinSay(W, () => {
      modal(t('pub.doneT'), '<div role="status">' + pubSum(x) + '<p>' + esc(t('pub.done', { title: x.wTitle, n: x.n })) + '</p></div><div class="row pubfoot">' + btn('close', t('pub.back'), '', t('tip.pubBack')) + '<a class="btn primary" href="' + esc(PUB_SITE + '#' + id + '--' + x.n) + '" target="_blank" rel="noopener" data-tip="' + esc(t('tip.pubOpen')) + '">' + esc(t('pub.open')) + '</a></div>');
      fillAssets();
    }, PUBWIN, true);
  }
  async function pubSend(ack) {
    const x = pubPend; if (!x) return; busy = 'pub'; const W = pubWork(x); holdWork(W);
    const same = () => { if (me() !== x.who) throw new A.ApiError('no_auth'); }; // 올리는 사이 계정이 바뀜: 앞 계정의 글을 새 계정으로 보내지 않음
    try {
      same();
      if (!W.pub || !W.pub.id) {
        pubStage('check', t('pub.makingWork'), x);
        const j = await A.call('POST', '/v1/pub/works', { rights: true, title: x.title, pen: x.pen, synopsis: (W.synopsis || '').slice(0, 500), rating: 'all', ai: true, lang: 'ko', medium: x.medium, ...(x.cover ? { cover: x.cover } : {}), ...(ack ? { ack: true } : {}) });
        same(); W.pub = { id: j.id, n: 0, title: x.title, pen: x.pen }; keepOf(W);
      }
      pubStage('check', t('pub.sending'), x);
      await A.call('PUT', '/v1/pub/works/' + W.pub.id + '/episodes/' + x.n, { ...x.body, ...(ack ? { ack: true } : {}) });
      pubDone(x, W);
    } catch (e) {
      if (e && e.code === 'network') { pubStage('check', t('pub.checking'), x); if (await pubCheck(x, W) === 'posted') return pubDone(x, W); }
      busy = ''; shell(); pubFail(e, x, W);
    } finally { letGo(W); joinHeld(); }
  }
  async function pubRetry() { // [다시 시도]: 올린 파일·작품은 그대로 두고 남은 것만
    const x = pubPend; if (!x) return pubAsk(true); if (busy || makingKey) return;
    busy = 'pub'; pubStage('check', t('pub.checking'), x); const W = pubWork(x); holdWork(W);
    try { const s = await pubCheck(x, W); busy = ''; return s === 'posted' ? pubDone(x, W) : await pubSend(false); } finally { letGo(W); joinHeld(); }
  }
  function pubFail(e, x = pubPend || pubDraft, W = x ? pubWork(x) : work) {
    const say = open => !x ? open() : joinSay(W, () => { pubPend = x.body ? x : null; pubDraft = x; open(); }, PUBWIN, true); // 늦게 보여도 [다시 시도]·[내용 확인]은 이 올리기의 것
    if (e && e.pubEmpty) return say(() => modal(t('pubT'), '<p>' + esc(t('pub.empty')) + '</p>', 'err'));
    if (e && e.code === 'needs_ack' && x && x.body) return say(() => modal(t('pub.ackT'), '<p>' + esc(e.message || t('pub.ackT')) + '</p><div class="row pubfoot">' + btn('close', t('cancel'), '', t('tip.cancel')) + btn('pubAck', t('pub.ackGo'), 'primary', t('tip.pubAck')) + '</div>', 'err'));
    if (e && (e.code === 'forbidden' && !(W.pub && W.pub.id) || e.code === 'no_auth' && !(x && me() && me() !== x.who))) return say(() => modal(t('pub.failT'), '<p>' + esc(t('pub.relogin')) + '</p>' + btn('pubRelogin', t('pub.reloginGo'), 'primary', t('tip.pubRelogin')), 'err')); // 다른 계정으로 바뀐 것이면 아래로: 새 계정에는 띄우지 않고, 올리던 계정의 그 작품으로 돌아오면 [다시 시도]와 함께 알림
    if (e && (e.code === 'not_found' || e.code === 'forbidden') && W.pub && W.pub.id) { W.pub = null; pubPend = null; keepOf(W); return joinSay(W, () => modal(t('pub.failT'), '<p>' + esc(t('pub.gone')) + '</p>', 'err'), PUBWIN, true); }
    const why = e && e.code === 'network' ? t('pub.netWhy') : e && e.message && e.message !== e.code ? e.message : t('pub.failWhy'); // 서버 답(정책·등급·하루 한도 등)은 서버 글 그대로
    return say(() => modal('<span class="puberr">' + esc(t('pub.failT')) + '</span>', (x && x.wTitle ? pubSum(x) : '') + '<p>' + esc(why) + '</p><p class="detail">' + esc(t('pub.keepNote')) + '</p><div class="row pubfoot">' + btn('pubEdit', t('pub.edit'), '', t('tip.pubEdit')) + (x && x.body ? btn('pubRetry', t('pub.retry'), 'primary', t('tip.pubRetry')) : '') + '</div>', 'err'));
  }

  // ---- 새 작품: 시놉시스·형식만으로 작업실을 연다 (AI·크레딧 없음, 12-26 시안 '캐릭터 시트로 이동은 무료') ----
  function begin(sure) {
    if (!syn.trim()) return modal(t('synNeedT'), '<p>' + t('synNeed') + '</p>' + btn('example', t('exampleOpen'), '', t('tip.example')));
    if (false && !sure) return modal(t('newWork'), '<p>' + esc(t('beginAsk', { title: work.title })) + '</p><div class="row">' + btn('begin!', t('beginGo'), 'primary', t('tip.beginGo')) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
    if (!flush()) return; copiedNote(); // 지금 작품은 목록에 그대로 남음(덮어쓰지 않음). 적지 못한 고침이 있으면 넘어가지 않음
    work = { lid: newId(), mode, title: t('newWork'), style: '', synopsis: syn.trim(), multi: false, scenes: [], people: [], film: null };
    ep = 0; pi = 0; ci = 0; selected = ''; page = 1; saved = false; keep(); render(false); scrollTo(0, 0);
  }
  // 01-01 앞 작품에서 만드는 동안 이 작품에서 만들기를 누르면 누른 단추 바로 아래에 한 줄. 누른 때에만 나오고, 앞 작품의 만들기가 끝나거나 다른 작품으로 가면 사라진다.
  //   화면을 다시 그려도(앞 작품의 진행) 같은 단추 아래에 남는다. 단추가 안 보이면(맨 위 메뉴에서 누름) 가운데 칸 맨 위에
  let pressed = null, waitAt = null; // pressed: 방금 누른 단추
  function waitShow(cl = '') { waitAt = { el: pressed, key: pressed ? pressed.dataset.action.replace(/!$/, '') : '', w: work, page, cl }; waitPaint(); const p = $('waitline'); if (p) p.scrollIntoView({ block: 'nearest' }); }
  function waitPaint() {
    const old = $('waitline'); if (old) old.remove();
    if (!waitAt) return;
    if (!otherMaking(waitAt.cl) || waitAt.w !== work) { waitAt = null; return; }
    const see = b => !!b && b.isConnected && b.getClientRects().length > 0 && !b.closest('header');
    const b = see(waitAt.el) ? waitAt.el : [...document.querySelectorAll('[data-action]')].find(x => x.dataset.action === waitAt.key && see(x));
    if (!b && (waitAt.cl || waitAt.page !== page)) return;
    const p = document.createElement('p'); p.id = 'waitline'; p.className = 'warnline'; p.setAttribute('role', 'status'); p.textContent = t('waitOther');
    if (b) (b.closest('.bar,.gridbar') || b.closest('.row') || b).after(p); else ($('mid') || $('work').querySelector('section') || $('work')).prepend(p);
  }
  // AI 일을 누르기 전 공통 확인: 진행 중이면 막고, 예시 작품·로그인 전이면 가운데 창
  function gate() {
    if (work && work.example) { modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back'))); return false; }
    if (blocked()) return false;
    if (!A.signed()) { modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err'); return false; }
    return true;
  }
  // 예상 비용 확인 (12-26 시안): 할 일 · 약 값(서버 status.prices) · 남은 크레딧이 얼마로 줄어드는지. 값을 모르면 묻지 않고 바로 (실제 값은 서버가 센다)
  function costAsk(a, what, n) {
    if (!gate()) return;
    if (!n) return action(a + '!');
    const have = status.credits ?? 0;
    modal(t('costT'), '<p>' + esc(what) + ' · ' + esc(t('est', { n })) + '</p><p>' + esc(t('costAfter', { have, after: Math.max(0, have - n) })) + '</p><p class="detail">' + esc(t('costNote')) + '</p><div class="row">' +
      btn(a + '!', t('costGo'), 'primary', t('tip.costGo'), n) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
  }
  const redoBtn = k => btn('redo:' + k, doing('redo:' + k) && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('redo.' + k), 'solid', t('tip.redo.' + k), redoCost(k));
  // 컷 옮기기·빼기: 영상(c.film)은 컷에 붙어 있어 함께 옮겨진다
  function moveCut(d) {
    const arr = work.scenes[ep].cuts, k = ci + d;
    if (!arr[k]) return modal(t('cutEdge'), '<p>' + esc(t('cutEdgeBody')) + '</p>');
    [arr[ci], arr[k]] = [arr[k], arr[ci]];
    ci = k; saved = false; keep();
  }
  function removeCut() {
    snap(work.scenes[ep], 'remove');
    const arr = work.scenes[ep].cuts; arr.splice(ci, 1); // 영상은 컷에 붙어 있어 함께 옮겨지고 빠진다
    ci = Math.max(0, Math.min(ci, arr.length - 1)); saved = false; keep();
  }
  const zoomOf = (title, ref) => { modal(title, '<div class="movie">' + imgEl(ref, 'big', title) + '</div>', 'wide'); fillAssets(); };

  // ==== 12-27 나도 클라우드 (대표님 "라이트에 왜 클라우드가 없지??? 첫화면에 클라우드 넣어줘", 총괄25) ====
  //  PC 나도보드와 같은 계정 클라우드(GET /v1/cloud, 기존 칸 그대로)에 올린 작품과 캐릭터 시트를 본다. 받기·올리기는 누를 때만(자동 동기화 금지 철칙)
  //  시트 읽기: 작품설정.md·setting.md·<폴더>/character.md 의 '## 캐릭터' → '### 이름' → '#### 변신: 모습' (NDC-SPEC 1절, PC parseCharacters와 같은 꼴)
  //  19 등급 작품은 목록에 넣지 않는다(라이트는 일반 작품만, 19는 나도보드19 그대로)
  let cloud = null; // { works, used, quota, open: { id, name, rev, files, mds: { 경로: 글 }, people } } — 로그아웃·세션 끝이면 지움
  const clUrls = new Map();
  /* 12-31 이음 검토: 로그아웃·계정이 바뀐 뒤에 늦게 온 답이 앞 계정의 클라우드 화면을 다시 만들지 않게, 바뀔 때마다 차례(clGen)를 올리고 받는 쪽은 요청 때 차례와 같을 때만 씀.
     all: 로그아웃·로그인 때는 받아 둔 그림·글도 비움(로그인이 풀리기만 했을 때는 지금 작품 그림이 사라지지 않게 둠) */
  let clGen = 0, clPick = null; // clPick: [이 작품에 쓰기]를 누른 시트 줄(작품·경로·지문)
  function clReset(all) {
    clGen++; clGo++; cloud = null; clPick = null; homeCl = null; homeClBusy = false; if (busy === 'cloud') busy = '';
    if (all) { CL_TX.clear(); for (const p of clUrls.values()) p.then(u => URL.revokeObjectURL(u), () => { }); clUrls.clear(); }
  }
  async function clWorks() { const r = await A.call('GET', '/v1/cloud'); const all = r.works || [], is19 = w => String(w.rating) === '19'; return { works: all.filter(w => !is19(w)), all: [...all.filter(w => !is19(w)), ...all.filter(is19)] /* 01-02 철칙 28: 캐릭터 시트 목록은 등급으로 나누지 않고 모든 작품·보관함에서 */, used: r.used || 0, quota: r.quota || 0, open: null }; }
  const CL_MD = p => /(^|\/)(작품설정|setting)\.md$/i.test(p) || /(^|\/)character\.md$/i.test(p);
  const clDir = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
  const clNorm = p => { const out = []; for (const s of String(p).split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); };
  const CL_FORM = /^####[ \t]+(?:(?:변신|모습|form|transformation)[ \t]*[:：][ \t]*)?(.*?)\s*$/i;
  // 12-31 이음 검수: 나도보드는 괄호·띄어쓰기가 든 그림 경로를 <…>로 싸고, 보관함 글에는 한글을 %EC…로 적음 → 읽을 때만 풀고, clKey가 실제 파일 이름을 찾음
  const clPicText = s => String(s || '').replace(/\]\(<([^<>\n]+)>\)/g, (m, p) => '](' + p.replace(/[()\s]/g, c => c === '(' ? '%28' : c === ')' ? '%29' : '%20') + ')');
  const clKey = (files, p) => { let d = p; try { d = decodeURI(p); } catch { } return [p, clNorm(p), d, clNorm(d)].find(k => files[k]) || ''; };
  const CL_NONE = /!\[[^\]]*nado-ref=none\s*\]\([^)\s]+\)/gi; // 나도보드의 '참고 안 함' 표시가 붙은 그림 (12-31 이음 검수: 빼고 저장한 '_지난N' 시트가 목록·자세히 보기·변신 바탕에 되살아남)
  function clParse(text, md) {
    const out = [], lines = clPicText(text).replace(/\r\n?/g, '\n').split('\n'), pics = s => [...String(s).matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map(x => x[1]);
    const use = s => pics(String(s).replace(CL_NONE, ''))[0] || ''; // 시트 줄이 없을 때 대신 쓸 그림: '참고 안 함'(작가가 뺀 것·지난 시트)은 대신 쓰지 않음
    let on = false, en = false, ch = null, cur = null;
    lines.forEach((line, n) => {
      let m;
      if ((m = /^##[ \t]+(.*?)\s*$/.exec(line))) { on = /^(캐릭터|등장인물|characters?)$/i.test(m[1].trim()); en = /^characters?$/i.test(m[1].trim()); ch = cur = null; return; }
      if (!on) return;
      if ((m = /^###[ \t]+(.*?)\s*$/.exec(line))) { ch = { name: m[1], look: '', bio: '', sheets: [], ai: '', md, en, at: n, forms: [] }; out.push(ch); cur = ch; return; }
      if (!ch) return;
      if ((m = CL_FORM.exec(line))) { cur = { name: m[1], look: '', sheets: [], ai: '' }; ch.forms.push(cur); return; }
      if ((m = /^\s*[-*]\s+([^:：]+?)\s*[:：]\s*(.*)$/.exec(line))) {
        const k = m[1].trim(), ps = pics(m[2]);
        if (ps.length) { if (/^(시트|sheet)$/i.test(k)) cur.sheets.push(...ps); else if (!cur.ai) cur.ai = use(m[2]); return; }
        if (/^(외모|look)$/i.test(k)) cur.look = m[2].trim();
        else if (cur === ch && m[2].trim() && /^(역할|나이|특징|성격|소개|role|age|traits?|personality|bio)$/i.test(k)) ch.bio += (ch.bio ? ' / ' : '') + k + ': ' + m[2].trim(); // 소개 칸(PC 역할·나이·특징·성격): 외모 줄이 없을 때 서버가 bio로 씀
        return;
      }
      if (cur === ch && line.trim() && !/^\s*([-*]\s|<!--|!\[|#)/.test(line)) ch.bio += (ch.bio ? ' / ' : '') + line.trim(); // 라이트가 쓰는 소개(목록 아닌 줄)
      if (/^\s*[-*]\s+!\[[^\]]*\]\(([^)]+)\)\s*$/.test(line) && !cur.ai) cur.ai = use(line);
    });
    for (const x of out.flatMap(c => [c, ...c.forms])) { if (!x.sheets.length && x.ai) x.sheets.push(x.ai); x.sheets = x.sheets.map(p => clNorm(clDir(md) + p)); }
    return out;
  }
  const clFile = (id, h) => A.call('GET', '/v1/cloud/works/' + id + '/files/' + h, undefined, { blob: true });
  const clSmall = (id, h, size = 256) => A.call('GET', '/v1/cloud/works/' + id + '/thumbs/' + h + '?s=' + size, undefined, { blob: true }).catch(() => clFile(id, h)); // 501 등 무엇이든 원본으로
  const CL_TX = new Map(); // 시트 글(지문 → 글): 앱을 켜 둔 동안만, 같은 글을 다시 받지 않음
  async function clText(id, h) { if (!CL_TX.has(h)) { const s = await (await clFile(id, h)).text(); CL_TX.set(h, s); while (CL_TX.size > 400) CL_TX.delete(CL_TX.keys().next().value); } return CL_TX.get(h); }
  async function clPool(xs, fn, n = 3) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) await fn(xs[i++]); })); }
  const clHash = (o, p) => { const f = o.files[clKey(o.files, p)]; return f && f.h; };
  async function clList() {
    if (!A.signed()) { clReset(); return clPaint(); }
    const g = clGen; busy = 'cloud'; clPaint();
    try { const r = await clWorks(); if (g !== clGen) return; cloud = r; }
    catch (e) { if (g !== clGen) return; busy = ''; if (e && e.code === 'no_auth') { clReset(); return clPaint(); } return fail(e); }
    busy = ''; clPaint();
  }
  /* 12-28 대표님 "나도메모에 저장된 시놉시스가 라이트에는 안뜨네??"(총괄26): 라이트에 나도메모 '시놉시스 보관함'(<번호>.md, 첫 줄 = 제목 — [새 메모]를 구름 버튼으로 올린 것)을 읽는 곳이 없었음.
     PC 나도보드 [클라우드 시놉시스 가져오기](synSplit·synVaultList)와 같게 읽어 고르면 첫 화면 시놉시스 칸에 채움. 보관함은 읽기만, 사진 줄은 뺌. 서버 고침 없음, AI 없음 */
  const CL_SYN = '시놉시스 보관함';
  function synSplit(tx) {
    const lines = String(tx).replace(/\r\n?/g, '\n').split('\n').filter(l => !/^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(l)), i = lines.findIndex(l => l.trim());
    if (i < 0) return { title: '', text: '' };
    const title = lines[i].replace(/^#+\s*/, '').trim().slice(0, 80), rest = lines.slice(i + 1).join('\n').trim();
    return { title, text: rest || title };
  }
  async function clSynList() {
    if (!A.signed()) { clReset(); return clPaint(); }
    const g = clGen; busy = 'cloud'; clPaint();
    try {
      if (!cloud) { const r = await clWorks(); if (g !== clGen) return; cloud = r; }
      const w = cloud.works.find(x => x.name === CL_SYN), out = [];
      if (w) { const files = (await A.call('GET', '/v1/cloud/works/' + w.id)).files || {};
        for (const p of Object.keys(files).filter(p => /^[^/]+\.md$/i.test(p))) { try { out.push({ ...synSplit(await (await clFile(w.id, files[p].h)).text()), at: files[p].t || 0 }); } catch { } } }
      if (g !== clGen) return;
      cloud.syns = out.filter(x => x.title).sort((a, b) => b.at - a.at);
    } catch (e) { if (g !== clGen) return; busy = ''; if (e && e.code === 'no_auth') { clReset(); return clPaint(); } return fail(e); }
    busy = '';
    const when = n => n ? new Date(n).toLocaleString(prefs.lang === 'en' ? 'en' : 'ko', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    modal(t('cl.synT'), '<p class="sub">' + esc(t('cl.synWhy')) + '</p>' + (cloud.syns.length ? '<div class="menu cllist">' + cloud.syns.map((x, i) => { const first = x.text === x.title ? '' : x.text.split('\n').find(l => l.trim()) || '';
      return btn('clSynUse:' + i, '<b>' + esc(x.title) + '</b><small>' + esc([when(x.at), first.slice(0, 80)].filter(Boolean).join(' · ')) + '</small>', 'solid', t('tip.clSynUse')); }).join('') + '</div>' : '<p>' + esc(t('cl.synNone')) + '</p>') +
      '<div class="row">' + btn('clWorks', t('cl.back'), 'solid', t('tip.clBack'), 0, 'left') + '</div>', 'wide cloud');
  }
  function clSynUse(i) {
    const x = cloud && cloud.syns && cloud.syns[i]; if (!x) return; homeNew = true; // 홈의 새 작품 시놉시스 칸으로
    syn = (x.text === x.title ? x.title : x.title + '\n' + x.text).slice(0, 4000); page = -1; if (work && work.example) { work = loadSaved(); mark(); } // 공식 대본 예시 시작(startFrom)과 같게: 지금 작품은 그대로
    if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0);
  }
  async function clOpen(id) {
    const w = cloud && cloud.works.find(x => x.id === id); if (!w) return;
    if (w.name === CL_SYN) return clSynList(); // 시놉시스 보관함은 메모 목록으로
    const g = clGen, c = cloud, live = () => g === clGen && cloud === c, seen = [...(c.sheets || []), ...(c.open && c.open.sheets || [])]; busy = 'cloud'; clPaint();
    try {
      const r = await A.call('GET', '/v1/cloud/works/' + id), files = r.files || {}, mds = {}, ps = Object.keys(files).filter(CL_MD).sort();
      for (const p of ps) mds[p] = ''; // 차례는 그대로, 글은 동시 3개로
      await clPool(ps, async p => { mds[p] = await clText(id, files[p].h); });
      if (!live()) return;
      cloud.open = { id, name: r.name || w.name, rev: r.rev, files, mds, people: Object.entries(mds).flatMap(([p, s]) => clParse(s, p)) };
      { const wear = clWearOf(files, Object.entries(mds)); for (const p of cloud.open.people) for (const x of [p, ...p.forms]) x.sheets = clShown(files, wear, x.sheets); } // 12-31 이음 검수: 옷 사진을 가리고 보여 주는 그 시트가 이 화면과 [변신 시트 만들기]의 바탕(맨 앞)이 되게. 보이는 그림이 없으면 시트 없는 인물과 같음. 클라우드 글은 그대로
      if (!cloud.open.people.length) { const xs = await clSheetsOf(w, files); if (!live()) return; cloud.open.sheets = clKeep(xs, seen); } // 12-27 '나도메모 공유받은 시트'·보관함처럼 '## 캐릭터' 칸이 없는 작품도 시트를 보여 줌
    } catch (e) { if (!live()) return; busy = ''; clPaint(); return fail(e); }
    busy = ''; clPaint();
  }
  // 12-27 클라우드 '캐릭터 시트' 목록: 작품과 상관없이 내 클라우드의 모든 시트(작품설정·캐릭터 시트 보관함 <인물>/character.md·나도메모 공유받은 시트 sheets/*.json). 썸네일은 볼 때만 받음
  const CL_VAULT = '캐릭터 시트 보관함', CL_MEMO = '나도메모 공유받은 시트', CL_IMG = /\.(png|jpe?g|webp)$/i;
  // 12-31 대표님 "이름들이 싹 없어지고 받아지니까": 보관함 그림 설명 속 '이름: …'(영어판 name)을 읽어 보임. 끝의 용도 표시(nado-ref=…)는 떼고 읽음
  const clPicName = alt => { const m = /(?:^|·\s*)(?:이름|name)\s*[:：]\s*([^\]·]+)$/i.exec(String(alt).replace(/(?:^|\s*·\s*)nado-ref=(?:face|outfit|pose|none)\s*$/i, '').trim()); return m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 30) : ''; };
  const clLabel = x => x.title ? x.name + ' · ' + x.title : x.name; // 화면에만. 작품에 넣는 인물 이름은 x.name 그대로
  const clWear = new Set(); // 옷 사진으로 읽은 그림(작품|지문): 다음에 설명 글을 못 읽어도 시트로 다시 나타나지 않게
  // 12-31 이음 검수: '참고 안 함'(nado-ref=none)만 붙은 그림도 시트로 세지 않음(시트 줄에 있는 것은 그대로). '복장 참고' 표시가 있는 옷 사진은 시트로 세지 않음. 앱이 만든 그림이면 셈, 한 줄이라도 표시 없이 쓰였으면 셈 (PC 나도보드 svSheetOk·svRefOk와 같은 기준, 나도메모도 같음). txts: [글 경로, 글], 돌려줌: 그림 경로 → 옷 사진인지
  function clWearOf(files, txts) {
    const wear = new Map();
    for (const [p, tx0] of txts) { const tx = clPicText(tx0); for (const m of tx.matchAll(/(?:^[ \t]*[-*][ \t]*([^:：!\n]+?)[ \t]*[:：][ \t]*)?!\[([^\]]*)\]\(([^)\s]+)\)/gm)) {
      const k = clKey(files, clDir(p) + m[3]), a = m[2].trim(), none = /nado-ref=none$/i.test(a) && !/^[ \t]*[-*][ \t]*(?:시트|sheet)[ \t]*[:：]/i.test(tx.slice(tx.lastIndexOf('\n', m.index) + 1).split('\n', 1)[0]), made = /^(?:만든 그림|Generated)(?=$|[\s·])/.test(a) || /외형 [0-9a-f]{8}/.test(a) || /^(?:AI 캐릭터 그림|AI character image)$/i.test((m[1] || '').trim());
      if (k) wear.set(k, wear.get(k) !== false && (none || !made && /(?:^|·\s*)(?:복장 참고|Outfit ref)(?=$|\s*·)/i.test(a) && !/(?:^|·\s*)(?:복장 참고 끔|Outfit ref off)(?=$|\s*·)/i.test(a)));
    } }
    return wear;
  }
  const clShown = (files, wear, xs) => xs.filter(q => { const k = clKey(files, q); return k && CL_IMG.test(k) && !wear.get(k); }); // 화면에 보일 그림: 파일이 있고 옷 사진이 아닌 것. 목록·자세히 보기·변신 바탕이 모두 이것의 첫 장
  async function clSheetsOf(w, files) {
    const names = new Map(); let wear = new Map(); // 보관함 그림 경로 → 설명 속 이름, 그림 경로 → 옷 사진인지
    const out = [], put = (p0, name, look, src, thin) => { const path = clKey(files, p0), f = files[path]; if (!f || !CL_IMG.test(path) || wear.get(path) || (thin && clWear.has(w.id + '|' + f.h))) return; const at = out.findIndex(x => x.h === f.h); if (at >= 0 && (thin || !out[at].thin)) return; out.splice(at < 0 ? out.length : at, 1, { ...(thin ? { thin } : {}), id: w.id, work: w.name, path, h: f.h, n: f.n || 0, ...(f.p ? { split: true } : {}), name: String(name || '').trim().slice(0, 40) || t('charUnnamed'), look: String(look || '').trim().slice(0, 400), src, ...(names.get(path) && names.get(path) !== name ? { title: names.get(path) } : {}) }); };
    const js = Object.keys(files).filter(p => /^sheets\/[^/]+\.json$/i.test(p)), ms = Object.keys(files).filter(CL_MD).sort(), txt = new Map(); // 12-31 글은 동시 3개로 받아 두고 아래는 원래 차례대로
    const read = async p => { try { txt.set(p, await clText(w.id, files[p].h)); } catch { } }, left = () => [...js, ...ms].filter(p => !txt.has(p));
    await clPool([...js, ...ms], read); if (left().length) await clPool(left(), read); // 12-31 이음 검수: 못 읽은 설명 글은 한 번 더 읽어 봄. 그래도 안 되면 그림은 그대로 보여 줌
    if (left().length) out.partial = true;
    wear = clWearOf(files, ms.map(p => [p, txt.get(p)]));
    for (const [k, v] of wear) clWear[v ? 'add' : 'delete'](w.id + '|' + files[k].h);
    if (w.name === CL_VAULT) for (const p of ms) for (const m of clPicText(txt.get(p)).matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) { const n = clPicName(m[1]); if (n) names.set(clKey(files, clDir(p) + m[2]), n); }
    for (const p of js) { // 나도메모 공유받은 시트
      let j = {}, thin = false; try { j = JSON.parse(txt.get(p)) || {}; } catch { thin = true; }
      put(j.img || Object.keys(files).find(q => q !== p && q.startsWith(p.replace(/\.json$/i, '.'))) || '', j.who || j.tag || j.title, j.look, 'memo', thin);
    }
    for (const p of ms) {
      if (!txt.has(p)) continue; const tx = txt.get(p);
      const ppl = clParse(tx, p);
      for (const c of ppl) for (const x of [c, ...c.forms]) { const s = clShown(files, wear, x.sheets)[0]; if (!s) continue; if (x !== c) names.delete(clKey(files, s)); /* 변신은 모습 이름으로 */ put(s, x === c ? c.name : c.name + ' · ' + x.name, x.look || c.look, w.name === CL_VAULT ? 'vault' : 'work'); }
      if (!ppl.length && /(^|\/)character\.md$/i.test(p)) { // 보관함 <인물>/character.md에 '## 캐릭터' 칸이 없을 때: 폴더 이름·외모 줄·같은 폴더 그림
        const dir = clDir(p), look = (/^\s*[-*]\s*(?:외모|look)\s*[:：]\s*(.+)$/im.exec(tx) || [])[1], pic = (/!\[[^\]]*\]\(([^)\s]+)\)/.exec(clPicText(tx).replace(CL_NONE, '')) || [])[1];
        put(pic ? clNorm(dir + pic) : Object.keys(files).find(q => q.startsWith(dir) && !q.slice(dir.length).includes('/') && CL_IMG.test(q)) || '', dir.replace(/\/$/, '').split('/').pop().replace(/_\d+$/, ''), look, 'vault');
      }
    }
    if (w.name === CL_VAULT) for (const p of Object.keys(files)) { const m = /^([^/.][^/]*)\/[^/]+$/.exec(p); if (m && CL_IMG.test(p)) put(p, m[1].replace(/_\d+$/, ''), '', 'vault', ms.some(q => clDir(q) === m[1] + '/' && !txt.has(q))); }
    return out;
  }
  // thin: 설명 글을 못 읽어 이름·외모를 모르는 줄 → 같은 작품·같은 그림의 앞 줄에 있던 이름·외모를 그대로 씀(빈 값으로 덮지 않음)
  const clKeep = (xs, old) => xs.map(x => { const o = x.thin && old.find(y => y.id === x.id && y.h === x.h); return o ? { ...x, name: o.name, look: o.look, title: o.title, thin: o.thin } : x; });
  /* 12-31 "시트가 바로 안 뜨고 늦음": 모든 작품을 하나씩 다 읽어야 처음 보이던 것 → 캐릭터 시트 보관함 → 공유받은 시트 → 지금 작품 → 나머지 차례로 동시 3개, 받은 데까지 onPart로 먼저 알림.
     같은 그림(지문)은 한 번만이고 어느 작품 것으로 적을지는 예전처럼 작품 차례. 못 읽은 작품은 지난번 줄(old)을 그대로 둠 */
  async function clSheetsAll(ws, onPart, old = []) {
    const cur = work && work.cloud && work.cloud.id, rank = w => w.name === CL_VAULT ? 0 : w.name === CL_MEMO ? 1 : w.id === cur ? 2 : 3;
    const order = ws.map((w, i) => [w, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(a => a[0]), got = new Map();
    const rows = w => { const g = got.get(w.id), was = () => old.filter(x => x.id === w.id); return !g ? was() : g.partial ? [...clKeep(g, old), ...was().filter(x => !g.some(y => y.h === x.h))] : clKeep(g, old); };
    const build = () => {
      const win = new Map(), out = new Map();
      for (const w of ws) for (const x of rows(w)) { const a = win.get(x.h); if (!a) win.set(x.h, x); else if (x.title && !a.title && a.name === x.name) win.set(x.h, { ...a, title: x.title }); } // 작품에도 있는 그림이면 보관함에 적힌 이름을 함께 보임
      for (const w of order) for (const x of rows(w)) if (!out.has(x.h)) out.set(x.h, win.get(x.h));
      return [...out.values()];
    };
    let timer = 0, at = 0, over = false; // 다시 그리기는 0.7초에 한 번까지만
    const part = () => { if (!onPart || over || timer) return; timer = setTimeout(() => { timer = 0; at = Date.now(); if (!over) onPart(build()); }, Math.max(0, at + 700 - Date.now())); };
    try { await clPool(order, async w => { try { got.set(w.id, await clSheetsOf(w, (await A.call('GET', '/v1/cloud/works/' + w.id)).files || {})); part(); } catch { } }); }
    finally { over = true; clearTimeout(timer); }
    const out = build(); if (ws.some(w => !got.has(w.id) || got.get(w.id).partial)) out.partial = true; return out; // 01-01 못 받은 작품이 있으면 화면에 알림
  }
  let clGo = 0; // 다시 받기·로그아웃 뒤 늦게 온 목록은 버림
  async function clSheetList(fresh) { // fresh: 작가가 [새로 고침]을 누름 → 다른 기기가 만들거나 지운 보관함·작품도 반영되게 작품 목록부터 다시
    if (!A.signed()) { clReset(); return clPaint(); }
    const my = ++clGo;
    try {
      if (!cloud) {
        busy = 'cloud'; clPaint(); const r = await clWorks();
        if (my !== clGo) return;
        busy = ''; cloud = r; fresh = false;
      }
      const c = cloud, live = () => my === clGo && cloud === c;
      c.tab = 'sheets'; c.open = null; c.wait = true; c.part = false; clPaint(); // 이미 받은 목록이 있으면 그대로 보이고 뒤에서 새로 받음
      if (fresh) { const r = await clWorks(); if (!live()) return; c.works = r.works; c.all = r.all; c.used = r.used; c.quota = r.quota; }
      const all = await clSheetsAll(c.all || c.works, xs => { if (live()) { c.sheets = xs; clSheetsShow(); } }, c.sheets || []);
      if (!live()) return;
      if (!A.signed()) { const on = $('clSheetsBox'); clReset(); return on ? clPaint() : undefined; } // 받는 사이 로그인이 풀림
      c.sheets = all; c.part = !!all.partial; c.wait = false; clSheetsShow();
    } catch (e) { if (my !== clGo) return; busy = ''; if (cloud) cloud.wait = false; if (e && e.code === 'no_auth') { clReset(); return clPaint(); } return fail(e); }
  }
  const clSheetsBody = () => { const xs = cloud.sheets || []; return '<div class="row"><small class="grow">' + esc(t('cl.sheetsN', { n: xs.length }) + (cloud.wait ? ' · ' + t('cl.loading') : '')) + '</small>' + btn('clSheetsNew', t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' +
    (cloud.part ? '<p class="sub" role="status">' + esc(t('cl.part')) + '</p>' : '') +
    (xs.length ? '<div class="clsheets">' + xs.map(clSheetCard).join('') + '</div>' : cloud.part ? '' : '<p class="sub">' + esc(t(cloud.wait ? 'cl.loading' : 'cl.noSheets')) + '</p>'); };
  function clSheetsShow() { // 시트 탭이 떠 있을 때만 그 칸만 다시 그림 (닫은 창을 다시 열지 않고 스크롤도 그대로)
    const box = $('clSheetsBox'), d = $('dlg'); if (!box || !d.open || !cloud) return;
    const html = clSheetsBody(), y = d.scrollTop; if (box._html === html) return;
    box.querySelectorAll('img.clthumb').forEach(n => clSeen && clSeen.unobserve(n));
    box.innerHTML = html; box._html = html; d.scrollTop = y; box.querySelectorAll('img[data-clw]').forEach(clThumb);
  }
  const clFind = (h, id) => cloud && [...(cloud.open && cloud.open.sheets || []), ...(cloud.sheets || [])].find(x => x.h === h && x.id === id); // 12-31 차례 번호가 아니라 그림 지문과 작품으로(목록이 새로 와도 다른 시트가 들어가지 않게)
  const clSheetCard = x => '<div class="box clsheet"><img class="art clthumb" alt="' + esc(clLabel(x)) + '" data-clw="' + esc(x.id) + '" data-cl="' + esc(x.h) + '" loading="lazy"><b>' + esc(clLabel(x)) + '</b><small>' + esc(x.src === 'memo' ? t('cl.srcMemo') : x.src === 'vault' ? t('cl.srcVault') : x.work) + '</small>' +
    (work && !work.example ? x.split ? '<small>' + esc(t('cl.split')) + '</small>' : btn('clUse:' + x.h + ':' + x.id, t('cl.use'), 'solid', t('tip.clUse')) : '') + '</div>';
  function clUseAsk(h, id) {
    const x = clFind(h, id); if (!x || !work || work.example) return; clPick = { ...x }; // 누른 그 줄(작품·경로·지문)을 붙잡아 둠: 뒤에서 목록이 바뀌어도 이것이 들어감
    modal(t('cl.useT', { name: clLabel(x) }), '<p class="sub">' + esc(t('cl.useWhy')) + '</p><div class="menu">' + work.people.map((p, j) => btn('clUseTo:' + h + ':' + j, esc(p.name || t('charUnnamed')) + (hasSheet(p) ? ' <small>' + esc(t('cl.useSwap')) + '</small>' : ''), 'solid', t('tip.clUseTo'))).join('') +
      btn('clUseTo:' + h + ':new', t('cl.useNew'), 'primary', t('tip.clUseNew'), 0, 'plus') + '</div><div class="row">' + btn('clSheets', t('cl.back2'), 'solid', t('tip.clBack')) + '</div>');
  }
  // 12-31 시트에서 저절로 채운 외모 글이 그대로면 새 시트 것으로 바꿈(없으면 비움). 작가나 AI가 쓴 글, 누가 썼는지 모르는 글은 지우지 않음
  /* 12-31 총괄31 "크레딧을 들여 만든 그림을 저장이 말없이 치우면 안 됨": 지금 시트를 바꾸거나 빼거나 새로 만들 때, 이 작품에서 만든 시트와 이미 이 작품 파일로 저장된 시트를 p.past에 남겨 저장 파일 뒤에 둠(화면·그림 요청에는 안 쓰임).
     고르기만 하고 저장하지 않은 클라우드 시트는 원래 작품에 그대로 있으므로 남기지 않음 */
  const clHere = (c, w = work) => !!(c && c.h && w && w.cloud && (c.work === w.cloud.id || Object.values(w.cloud.hashes || {}).includes(c.h)));
  function keepSheet(p, r) { const xs = p.past || []; if (!r || !r.assetId && !r.ch || xs.some(x => r.ch ? x.ch === r.ch : x.assetId === r.assetId)) return; p.past = [...xs, { ...(r.assetId ? { assetId: r.assetId } : { ch: r.ch, cw: r.cw }), type: r.type || 'image/webp', n: Math.max(0, ...xs.map(x => x.n)) + 1 }]; }
  const keepCloud = (p, w = work) => { const c = p.cloud; if (c && clHere(c, w) && !(p.sheet && p.sheet.ch === c.h)) keepSheet(p, { ch: c.h, cw: c.work, type: N.typeOf(c.path) }); };
  const clWearTo = (p, ref, look) => { if (p.cloud && p.cloud.h !== ref.h) keepCloud(p); const mine = !!(p.look || '').trim() && !clAuto(p); if (!mine) p.look = look || ''; p.cloud = { ...ref, look: look || '' }; clNote.set(p, { h: ref.h, ...(mine ? { was: p.look } : { fill: p.look }) }); };
  function clUseTo(h, j) {
    const x = clPick; if (!x || x.h !== h || !work || work.example) return;
    const ref = { work: x.id, path: x.path, h: x.h, name: x.name };
    let p;
    if (j === 'new') { if (work.people.length >= 12) return modal(t('cl.useT', { name: x.name }), '<p>' + esc(t('cl.useFull')) + '</p>', 'err'); let nm = x.name, n = 2; while (work.people.some(q => q.name === nm)) nm = x.name + ' ' + n++; p = { name: nm, bio: '', look: '', sheet: null }; clWearTo(p, ref, x.look); work.people.push(p); pi = work.people.length - 1; }
    else { p = work.people[+j]; if (!p) return; if (x.thin && p.cloud && p.cloud.h === x.h) p.cloud = { ...p.cloud, work: x.id, path: x.path }; else clWearTo(p, ref, x.look); pi = +j; } // 예전 시트 그림(p.sheet)은 그대로 둠
    saved = false; keep(); page = 1; if ($('dlg').open) $('dlg').close(); render(true);
  }
  const clSize = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + 'GB' : n >= 1048576 ? Math.round(n / 1048576) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
  function clPaint() {
    let body;
    if (!A.signed()) body = '<p>' + esc(t('cl.needLogin')) + '</p>' + btn('login', t('googleStart'), 'primary', t('tip.login'));
    else if (busy === 'cloud') body = '<p class="sub">' + esc(t('cl.loading')) + '</p>';
    else if (!cloud) body = '<p class="sub">' + esc(t('cl.loading')) + '</p>';
    else if (cloud.tab === 'sheets' && !cloud.open) body = clTabs() + '<div id="clSheetsBox">' + clSheetsBody() + '</div><p class="detail">' + esc(t('cl.sheetsNote')) + '</p>';
    else if (!cloud.open) body = clTabs() + '<div class="row"><small class="grow">' + esc(t('cl.used', { used: clSize(cloud.used), quota: clSize(cloud.quota) })) + '</small>' + btn('clList', t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' +
      (cloud.works.length ? '<div class="menu cllist">' + cloud.works.map(w => btn('clOpen:' + w.id, '<b>' + esc(w.name) + '</b><small>' + esc(t('cl.when', { d: w.updatedAt ? new Date(w.updatedAt).toLocaleString(prefs.lang === 'en' ? 'en' : 'ko', { dateStyle: 'medium', timeStyle: 'short' }) : '-' })) + ' · ' + esc(clSize(w.size || 0)) + '</small>', 'solid', t('tip.clOpen'))).join('') + '</div>' : '<p class="sub">' + esc(t('cl.empty')) + '</p>') +
      '<p class="detail">' + esc(t('cl.note')) + '</p>';
    else {
      const o = cloud.open, pic = (p, alt) => { const h = clHash(o, p); return h ? '<img class="clthumb" data-cls="512" alt="' + esc(alt) + '" data-clw="' + esc(o.id) + '" data-cl="' + esc(h) + '">' : '<span class="blank">' + esc(t('cl.noPic')) + '</span>'; };
      body = '<div class="row">' + btn('clBack', t('cl.back'), 'solid', t('tip.clBack'), 0, 'left') + '<b class="grow">' + esc(o.name) + '</b>' + btn('clOpen:' + o.id, t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' + (o.note ? '<p class="detail">' + esc(o.note) + '</p>' : '') +
        (o.people.length ? '<div class="clpeople">' + o.people.map((p, i) => '<div class="box clperson"><div class="row"><h3 class="grow">' + esc(p.name) + '</h3>' + (p.sheets.length ? btn('clForm:' + i, t('cl.form'), 'primary', t('tip.clForm'), est('sheet')) : '') + '</div>' +
          (p.sheets.length ? pic(p.sheets[0], p.name) : '<p class="sub">' + esc(t('cl.noSheet')) + '</p>') +
          (p.forms.length ? '<div class="clforms">' + p.forms.map(f => '<figure>' + (f.sheets.length ? pic(f.sheets[0], p.name + ' · ' + f.name) : '<span class="blank">' + esc(t('cl.noPic')) + '</span>') + '<figcaption>' + esc(t('cl.formOf', { name: f.name })) + '</figcaption></figure>').join('') + '</div>' : '') + '</div>').join('') + '</div>'
          : (o.sheets && o.sheets.length ? '<div class="clsheets">' + o.sheets.map(clSheetCard).join('') + '</div>' : '<p class="sub">' + esc(t('cl.noPeople')) + '</p>'));
    }
    modal(t('cl.title'), body, 'wide cloud');
    document.querySelectorAll('img[data-clw]').forEach(clThumb); // 12-31 작품을 열 때도 보이는 그림부터(예전엔 원본을 한꺼번에)
  }
  // ---- [AI 변신]: 같은 인물의 얼굴·머리·체형은 그대로, 복장(옷·신발·소품)만 바꾼 새 모습 시트. 원래 시트는 지우거나 덮어쓰지 않고 '#### 변신: 모습'으로 덧붙인다 ----
  const OUTFITS = ['school', 'suit', 'sport', 'sleep', 'hanbok', 'winter', 'summer'];
  function clFormAsk(i) {
    const p = cloud && cloud.open && cloud.open.people[i]; if (!p) return;
    modal(t('cl.formT', { name: p.name }), '<p class="sub">' + esc(t('cl.formBody')) + '</p><div class="form"><div><label for="clFormName">' + esc(t('cl.formName')) + '</label><input id="clFormName" maxlength="30" value="" placeholder="' + esc(t('cl.formNamePh')) + '" data-tip="' + esc(t('tip.clFormName')) + '"></div>' +
      '<div><label for="clOutfit">' + esc(t('cl.outfit')) + '</label><textarea id="clOutfit" rows="3" maxlength="400" placeholder="' + esc(t('cl.outfitPh')) + '" data-tip="' + esc(t('tip.clOutfit')) + '"></textarea></div>' +
      '<div class="row wrap">' + OUTFITS.map(k => btn('clOutfit:' + k, t('cl.o.' + k), 'solid', t('tip.clOutfitPick'))).join('') + '</div>' +
      '<p class="detail">' + esc(t('cl.formKeep')) + '</p><div class="row">' + btn('clFormGo:' + i, t('cl.formRun'), 'primary', t('tip.clFormRun'), est('sheet')) + btn('clBackOpen', t('cancel'), '', t('tip.cancel')) + '</div></div>');
  }
  const sha = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
  const formFile = (ch, f) => { const s = x => String(x || '').trim().replace(/[\\/:*?"<>|_\s]+/g, '-'); return ch.en ? 'char_' + s(ch.name) + '_' + s(f) + '_sheet' : '캐릭터_' + s(ch.name) + '_' + s(f) + '_시트'; }; // PC formSheetName과 같은 이름
  async function clFormGo(i) {
    const o = cloud && cloud.open, p = o && o.people[i], nameBox = $('clFormName'), box = $('clOutfit');
    const outfit = box ? box.value.trim() : '', fname = (nameBox && nameBox.value.trim() || t('cl.formNameDef')).replace(/[\r\n#]+/g, ' ').slice(0, 30);
    if (!p) return; if (!outfit) { if (box) box.focus(); return; }
    if (blocked(o.id)) return; if (!A.signed()) return clPaint();
    const basePath = p.sheets[0], baseHash = basePath && clHash(o, basePath); if (!baseHash) return modal(t('cl.title'), '<p>' + esc(t('cl.noSheet')) + '</p>');
    if (!(p.look || '').trim() && !(p.bio || '').trim()) return modal(t('cl.formT', { name: p.name }), '<p>' + esc(t('cl.noLook')) + '</p>' + btn('clBackOpen', t('cl.toWork'), 'primary', t('tip.clBack'))); // 서버는 외모나 소개 하나는 있어야 받음: 보내기 전에 알림(크레딧 안 듦)
    const g = clGen, off = () => { makingKey = ''; makingCl = ''; waitPaint(); }; makingKey = 'clForm'; makingCl = o.id; modal(t('cl.formT', { name: p.name }), '<p class="sub">' + esc(t('cl.making')) + '</p>');
    try {
      const r = await liteCall('/v1/lite/sheet-form', { person: { name: p.name, look: p.look || '', bio: (p.bio || '').slice(0, 300) }, form: { name: fname, outfit }, base: { work: o.id, path: clKey(o.files, basePath), hash: baseHash }, lang: prefs.lang, ...engBody('sheet'), requestId: reqId() });
      if (r && r.lite) status = { ...status, ...r.lite };
      const blob = await A.assetBlob(r.assetId), bytes = await blob.arrayBuffer(), ext = /png/.test(blob.type) ? 'png' : /jpe?g/.test(blob.type) ? 'jpg' : 'webp';
      if (g !== clGen) { off(); return; } // 만드는 사이 계정이 바뀜: 다른 계정으로 올리지 않음
      const dir = clDir(p.md); let rel = 'assets/' + formFile(p, fname) + '.' + ext;
      for (let n = 2; o.files[clNorm(dir + rel)]; n++) rel = 'assets/' + formFile(p, fname) + '_' + n + '.' + ext;
      const src = o.mds[p.md], crlf = /\r\n/.test(src), lines = src.replace(/\r\n?/g, '\n').split('\n');
      let end = lines.findIndex((l, n) => n > p.at && /^#{1,3}[ \t]/.test(l)); if (end < 0) end = lines.length;
      while (end > p.at + 1 && !lines[end - 1].trim()) end--;
      const w = p.en ? ['Form', 'Look', 'sheet', 'AI sheet'] : ['변신', '외모', '시트', 'AI 변신 시트'];
      lines.splice(end, 0, '', '#### ' + w[0] + ': ' + fname, '- ' + w[1] + ': ' + outfit.replace(/\s*\n\s*/g, ' '), '- ' + w[2] + ': ![' + w[3] + '](' + rel + ')');
      const md = new TextEncoder().encode(lines.join(crlf ? '\r\n' : '\n')).buffer, mdH = await sha(md), imgH = await sha(bytes), imgPath = clNorm(dir + rel);
      const { missing } = await A.call('POST', '/v1/cloud/blobs/missing', { hashes: [mdH, imgH] });
      for (const [h, b] of [[mdH, md], [imgH, bytes]]) if (missing.includes(h)) await A.call('PUT', '/v1/cloud/blobs/' + h, b, { raw: true, headers: { 'content-type': 'application/octet-stream' } });
      const c = await A.call('POST', '/v1/cloud/works/' + o.id + '/commit', { base: o.rev, changes: [{ path: imgPath, h: imgH, b: '' }, { path: p.md, h: mdH, b: o.files[p.md].h }] });
      const kept = (c.conflicts || []).find(x => x && x.path === p.md && x.kept !== 'mine');
      off(); refresh(); await clOpen(o.id); if (g !== clGen) return;
      modal(t('cl.formT', { name: p.name }), '<p>' + esc(kept ? t('cl.formConflict') : t('cl.formDone', { name: fname })) + '</p>' + btn('clBackOpen', t('cl.toWork'), 'primary', t('tip.clBack')));
    } catch (e) {
      off(); if (g !== clGen) return;
      if (e && (e.status === 404 || e.code === 'not_found' || e.code === 'http_404')) return modal(t('cl.formT', { name: p.name }), '<p>' + esc(t('cl.formSoon')) + '</p>' + btn('clBackOpen', t('cl.toWork'), 'solid', t('tip.clBack')));
      refresh(); return fail(e);
    }
  }
  const clTabs = () => '<div class="row cltabs">' + btn('clWorks', t('cl.tabWorks'), cloud && cloud.tab === 'sheets' ? 'solid' : 'primary', t('tip.clTabWorks')) + btn('clSheets', t('cl.tabSheets'), cloud && cloud.tab === 'sheets' ? 'primary' : 'solid', t('tip.clTabSheets')) + '</div>';
  let raw0 = '';
  function cloudAction(k, v) {
    if (k === 'cloud' || k === 'clList') { if (k === 'cloud' && cloud && !cloud.open) return clPaint(); if (k === 'cloud' && cloud && cloud.open) return clPaint(); return clList(); }
    if (k === 'clOpen') return clOpen(v);
    if (k === 'clSyn') return clSynList();
    if (k === 'clSynUse') return clSynUse(+v);
    if (k === 'clSheets' || k === 'clSheetsNew') return clSheetList(k === 'clSheetsNew'); // 12-27 클라우드 캐릭터 시트 목록
    if (k === 'clWorks') { if (cloud) { cloud.tab = 'works'; cloud.open = null; } return cloud ? clPaint() : clList(); }
    if (k === 'clUse') { const [, h, id] = raw0.split(':'); return clUseAsk(h, id); }
    if (k === 'clUseTo') { const [, h, j] = raw0.split(':'); return clUseTo(h, j); }
    if (k === 'clDrop') { const p = work && work.people[+v]; if (p && p.cloud) { const s = p.sheet, back = s && s.ch && s.path && s.ch !== p.cloud.h; if (clAuto(p)) p.look = ''; /* 그 시트가 채운 글이 그대로면 함께 뺌 */ keepCloud(p); if (s && s.ch && s.ch === p.cloud.h) { p.sheet = null; keepSheet(p, s); } /* 다시 연 작품: 파일에 든 같은 시트도 함께 뺌 */ if (back) p.cloud = { work: s.cw, path: s.path, h: s.ch, name: p.name, look: p.look }; /* 다시 연 작품에 남아 있던 예전 시트로 */ else delete p.cloud; saved = false; keep(); render(true); } return; } // 클라우드 시트 빼기(예전 시트 그림이 있으면 그것으로)
    if (k === 'clBack') { if (cloud) cloud.open = null; return clPaint(); }
    if (k === 'clBackOpen') return clPaint();
    if (k === 'clForm') return clFormAsk(+v);
    if (k === 'clOutfit') { const box = $('clOutfit'); if (box) { box.value = t('cl.o.' + v + '.d'); box.focus(); } return; }
    if (k === 'clFormGo') return clFormGo(+v);
  }

  // ---- 누름 ----
  const AI = ['make', 'chars', 'refind', 'sheet', 'conti', 'novel', 'draw', 'film'];
  function action(raw) {
    const sure = raw.endsWith('!'), a = sure ? raw.slice(0, -1) : raw, [k, v] = a.split(':'), i = +v;
    if (k === 'mb') { mbOpen = mbOpen === v ? '' : v; return shell(); } // 12-30 맨 위 글자 메뉴 열고 닫기
    if (mbOpen) { mbOpen = ''; shell(); }
    if (XPON() && (k === 'cloud' || k === 'archive') && !sure) return window.LiteXP.open(k); // 12-30 탐색기가 켜지면 [클라우드]·[아카이브]가 탐색기를 엶(꺼져 있으면 지금 창 그대로)
    if (k === 'xp' || k === 'xpRm') return XPON() && window.LiteXP.act(a); // 메뉴 항목을 누르면 메뉴를 닫고 그 동작을 한다
    if (k === 'cloud' || /^cl[A-Z]/.test(k)) { raw0 = a; return cloudAction(k, v); }
    if (k === 'node') { selected = v; document.querySelectorAll('.node').forEach(n => n.classList.toggle('on', n.dataset.action === a)); const pv = $('pv'); if (pv) { pv.innerHTML = nodePreview(); pv.classList.add('open'); opened = true; } fillAssets(); return; }
    if ($('dlg').open) $('dlg').close();
    // AI 일은 예상 비용을 먼저 보이고, 확인 단추(끝에 !)로 실제로 보낸다
    if (k === 'film' && !sure && !status.paid && work.scenes[ep] && work.scenes[ep].cuts[i] && vsecOf(work.scenes[ep].cuts[i]) > 10 && !(multiOf() && work.scenes[ep].cuts.length >= 2)) return doFilm(v); // 12-26 무료의 10초 넘는 영상: 서버가 돌려준 '남은 크레딧 써서 만들까요' 창이 값 확인을 대신함
    if (AI.includes(k) && !sure) {
      if (k === 'sheet') { const p = work.people[i]; if (!p.name.trim() || !(p.bio || '').trim() && !(p.look || '').trim()) return modal(t('charNeedT'), '<p>' + esc(t('charNeed')) + '</p>'); return costAsk(a, t('sheetMake') + ' · ' + p.name, est('sheet')); }
      if (k === 'make' && !(work.synopsis || '').trim()) return modal(t('synNeedT'), '<p>' + t('synNeed') + '</p>');
      const what = { make: t('makeOutline'), chars: t('aiChars'), refind: t('peopleFind'), conti: t('contiMake'), novel: t('novelMake'), draw: t('drawMake') + ' · ' + t('cutN', { n: i + 1 }), film: t('filmMake') + ' · ' + t('cutN', { n: i + 1 }) + ' · ' + t('eng.secN', { s: work.scenes[ep] && work.scenes[ep].cuts[i] ? vsecOf(work.scenes[ep].cuts[i]) : secNow() }) }[k];
      const n = { make: est('outline'), chars: est('outline'), refind: est('outline'), conti: est('conti'), novel: est('novel'), draw: est('image'), film: filmCost(work.scenes[ep] && work.scenes[ep].cuts[i]) }[k];
      return costAsk(a, what, n);
    }
    switch (k) {
      case 'close': return;
      case 'adoptRetry': return adoptLegacy();
      case 'cloudResolve': // 재검수 2: 작가가 직접 고른 해결만 원본을 바꾼다(다른 기기 판은 서버 휴지통 30일)
        if (!sure) return modal(t('conflictFix'), '<p>' + esc(t('conflictFixAsk', { n: Object.keys((work.cloud && work.cloud.pend) || {}).length })) + '</p><div class="row">' + btn('cloudResolve!', t('conflictFixGo'), 'primary', t('tip.conflictFixGo')) + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>');
        if (work.cloud) { work.cloud = { ...work.cloud, pend: {} }; keep(); } return save();
      case 'engines': return engines();
      case 'quota': return quotaShow();
      case 'prefs': return prefsShow();
      case 'updLater': prefs.seenVer = i; savePrefs(); return;
      case 'reload': prefs.seenVer = i; savePrefs(); return location.reload();
      case 'menu': return menu();
      case 'install': return installAsk();
      case 'installGo': return installGo();
      case 'plans': location.href = '../pricing.html'; return;
      case 'pc': return modal(t('toPcTitle'), '<p>' + esc(t('pcSteps')) + '</p><div class="row wrap">' + btn('download', t('dlMake'), 'primary', t('tip.download'), 0, 'save') + pcLink() + '</div>');
      case 'download': return download();
      case 'pub': return pubAsk();
      case 'pubGo': return pubGo();
      case 'pubAck': return pubSend(true);
      case 'pubRetry': return pubRetry();
      case 'pubEdit': return pubAsk(true);
      case 'pubRelogin': return A.logout().then(() => action('login'));
      case 'save': return save();
      case 'login': return A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { clReset(true); switchWork(); render(); refresh(); adoptLegacy(); workBack(); }, e => fail(e));
      case 'logout': if (!flush()) return; copiedNote(); clReset(true); return A.logout().then(() => { clReset(true); status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; switchWork(); render(); });
      case 'lang': prefs.lang = prefs.lang === 'ko' ? 'en' : 'ko'; savePrefs(); if (work && work.example) work = example(); break;
      case 'tips': prefs.tips = !prefs.tips; savePrefs(); hideTip(); break;
      case 'notesBack': prefs.hideNotes = {}; savePrefs(); break;
      case 'mode': mode = i; break;
      case 'newKind': mode = i; homeNew = true; render(false); scrollTo(0, 0); return; // 홈 카드: 그 형식으로 시놉시스 칸
      case 'homeBack': homeNew = false; return render(false);
      case 'homeCl': return clTake(v, ''); // 홈 최근 작품(클라우드만): 라이트가 다 담을 수 있으면 받아서 이어 쓰기, 아니면 클라우드 창 + 안내 // 홈 최근 작품(클라우드): 클라우드 창에서 그 작품(시트 가져오기)
      case 'wmode': work.mode = i; saved = false; keep(); break;
      case 'begin': return begin(sure);
      case 'wopen': return homeOpen(v); // 홈 최근 작품(이 기기): 클라우드가 더 새 판이고 고침이 없으면 받아서, 아니면 이 기기 것을 지난 자리로
      case 'homePull': return clTake(v, '', true); // [클라우드 판 받기]: 이 기기 것(올리지 않은 고침)은 그대로 두고 새 작품으로
      case 'resume': { const at = prefs.at && (!prefs.at.lid || prefs.at.lid === work.lid) ? prefs.at : {}; mode = work.mode; page = at.page >= 0 && at.page <= 4 ? at.page : work.scenes.length ? 3 : 1; ep = Math.min(at.ep || 0, Math.max(0, work.scenes.length - 1)); ci = at.ci || 0; pi = at.pi || 0; return render(false); }
      case 'example': if (!flush()) return; copiedNote(); window.LiteArchive?.stop(); work = example(); mode = 0; page = 3; ep = 0; ci = 1; pi = 0; selected = ''; return render(false);
      case 'back': window.LiteArchive?.stop(); page = -1; syn = ''; homeNew = false; if (work && work.example) { work = loadSaved(); mark(); } return render(false);
      case 'go': window.LiteArchive?.stop(); page = i; if (i === 4) selected = ''; return render(false);
      case 'archive': arFrom = page; arScroll = scrollY; page = 5; return render(false);
      case 'arBack': window.LiteArchive?.stop(); page = arFrom; render(false); scrollTo(0, arScroll); return;
      case 'open': return render(true);
      case 'sheetClose': case 'hide': return render(false);
      case 'scene': ep = i; ci = 0; selected = ''; page = 3; picked.clear(); return render(false);
      case 'sceneOpen': ep = i; ci = 0; page = 2; return render(true);
      case 'cut': ci = i; if (page !== 4) page = 3; return render(true);
      case 'person': pi = i; page = 1; return render(true);
      case 'prev': case 'next': { const n = work.scenes[ep].cuts.length; if (n) ci = (ci + (k === 'prev' ? -1 : 1) + n) % n; break; }
      case 'zoom': { const c = work.scenes[ep] && work.scenes[ep].cuts[ci]; if (c && c.img) zoomOf(t('cutN', { n: ci + 1 }), c.img); return; }
      case 'zoomSheet': { const p = work.people[pi]; if (p && p.sheet) zoomOf(p.name, p.sheet); return; }
      case 'addScene':
        if (!status.paid && work.scenes.length >= 2) return modal(t('sceneMaxT'), '<p>' + esc(t('sceneMax')) + '</p>' + pcLink());
        work.scenes.push({ title: t('sceneNew'), summary: '', heading: '', novel: '', cuts: [] }); ep = work.scenes.length - 1; ci = 0; page = 2; saved = false; keep(); return render(true);
      case 'addCut': work.scenes[ep].cuts.push({ text: '', dir: '', line: '', who: [], img: null, sec: S.CUT_SEC }); ci = work.scenes[ep].cuts.length - 1; saved = false; keep(); return render(true);
      case 'addChar': addChar(); pi = work.people.length - 1; page = 1; return render(true);
      case 'who': { const c = work.scenes[ep].cuts[ci], n = work.people[i].name; c.who = (c.who || []).includes(n) ? c.who.filter(x => x !== n) : [...(c.who || []), n]; saved = false; keep(); break; }
      case 'up': case 'down': moveCut(k === 'up' ? -1 : 1); break;
      case 'remove':
        if (!sure) return modal(t('cutRemove'), '<p>' + esc(t('removeAsk')) + (work.scenes[ep].cuts[ci] && work.scenes[ep].cuts[ci].film ? ' ' + esc(t('removeFilm')) : '') + '</p><div class="row">' + btn('remove!', t('cutRemove'), 'primary', t('tip.cutRemove')) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
        removeCut(); break;
      case 'make': return run('make', redoOutline.bind(null, true));
      case 'chars': return makeChars();
      case 'refind': return refind();
      case 'sheet': return run('sheet:' + i, () => sheetOne(i));
      case 'conti': return doConti(v === undefined ? undefined : i);
      case 'novel': return doNovel();
      case 'draw': return doDraw(v);
      case 'film': return doFilm(v);
      case 'redo': return redoAsk(v);
      case 'redoGo': return redoGo(v);
      case 'drawAll': return drawAll();
      case 'drawAllGo': return drawAllGo(i);
      case 'filmPay': return filmFrom && filmFrom.w === work ? doFilm(v, true, filmFrom) : null;
      case 'play': return play(v !== undefined && work.scenes[ep] ? work.scenes[ep].cuts[i] : null);
      case 'filmWait': { const c = work.scenes[ep] && work.scenes[ep].cuts[i]; return c && c.filmJob ? run('film:' + v, () => filmResume(c, ep, true)) : null; }
      case 'level': level = i; selected = ''; mv = null; break;
      case 'mapZoom': { const vp = $('mapvp'); if (vp) mapZoomAt(i > 0 ? 1.25 : 0.8, vp.clientWidth / 2, vp.clientHeight / 2); return; }
      case 'mapFit': return mapFit();
      case 'auto': return autoAsk();
      case 'revise': return reviseAsk();
      case 'reviseGo': return reviseGo();
      case 'reviseApply': return reviseApply();
      case 'hist': return histShow();
      case 'histBack': return histBack(i);
      case 'xlsx': return exportXlsx();
      case 'results': return resultsShow();
      case 'resGrid': rq.grid = !rq.grid; return resultsShow();
      case 'resGo': { const [, a2, b2] = a.split(':'); ep = +a2; ci = +b2; page = 3; return render(true); }
      case 'resPlay': { const x = resultItems()[i]; return x ? play(x.c, x.ref) : undefined; }
      case 'rate': { const [, n2, v2] = a.split(':'), x = resultItems()[+n2]; if (x) { x.ref.rate = x.ref.rate === +v2 ? 0 : +v2; saved = false; keep(); shell(); } return resultsShow(); }
      case 'retryLast': { const r0 = retry; retry = null; return r0 && r0.w === work ? run(r0.key, r0.fn) : null; }
      case 'retrySeq': { const l = lastSeq; lastSeq = null; return l && l.w === work ? seqGo(l.key, l.list, l.one, l.name) : null; }
      case 'autoGo': return autoGo();
      case 'autoStop': if (autoRun) { autoRun.stop = true; render(); } return;
      case 'join': return joinScene();
      case 'joinStop': return joinStop();
      case 'filmJoin': return filmJoin(a.slice(9));
      case 'joinAgain': return joinJob ? joinRun(joinJob) : null;
      case 'joinEdit': return !joinJob ? null : joinJob.cap ? play(null, joinJob.cap) : joinPick(joinJob);
      case 'filmCap': { const x = filmPick(); return x ? play(x.cut, x.film) : null; }
      case 'seeSave': return seeOut(false);
      case 'seeShare': return seeOut(true);
      case 'joinShow': return joinShow();
      case 'joinSave': return joinSave();
      case 'joinShare': return joinShare();
      case 'mkPick': { const p = work.people[pi], key = a.slice(7); if (!p) break; if (key === '-' || (p.mk && p.mk.k === key)) delete p.mk; else if (MK.BY[key]) p.mk = { k: key, from: p.mk ? p.mk.from : 'word' }; saved = false; keep(); break; } // 12-27 메이크업: 다시 누르면 기본으로
      case 'camPick': { const [, g, key] = a.split(':'), c = work.scenes[ep] && work.scenes[ep].cuts[ci]; if (!c) break;
        if (g === 'focus') { if (!S.FOCUS.includes(key)) break; if (c.focus === key) delete c.focus; else c.focus = key; }
        else { if (S.groupOf(key) !== g) break; if (S.pickOf(c, g) !== key) S.setPick(c, key); else if (g === 'size') delete c.shot; else { delete c.cp[g]; if (!Object.keys(c.cp).length) delete c.cp; } }
        lockByHand(ci); saved = false; keep(); break; }
      case 'lock': { const c = work.scenes[ep] && work.scenes[ep].cuts[i]; if (c) { c.lock = !c.lock; saved = false; keep(); } break; }
      case 'spread': { const sc = work.scenes[ep]; if (!sc || !sc.cuts.length) break; snap(sc, 'spread'); const r = S.spread(sc.cuts, sc.total > 0 ? sc.total : Math.round(S.sumOf(sc.cuts))); saved = false; keep(); render(); if (!r.ok) modal(t('spreadOverT'), '<p>' + esc(r.none ? t('spreadNone') : t('spreadOver', { s: r.over })) + '</p>', 'err'); return; }
      case 'apply': return render(false);
    }
    render();
  }

  // 손으로 고친 글 (작품 정보·인물·씬·컷·소설·지도 편집창)
  document.addEventListener('input', e => {
    const el = e.target; if (el.id === 'syn') { syn = el.value; return; }
    if (el.id === 'home-q') { const q = el.value.trim().toLowerCase(); document.querySelectorAll('.hm-item').forEach(n => { n.hidden = !!q && !n.dataset.name.includes(q); }); return; } // 홈 작품 이름 찾기
    if (el.id === 'rq') { rq.q = el.value; rq.focus = true; return resultsShow(); }
    if (el.id === 'reviseAsk') return;
    if (el.closest && el.closest('#pubForm')) { pubValid(); return; }
    const key = el.dataset.bind; if (!key || !work) return;
    const val = el.value, m = /^([a-z]+)(.*)$/.exec(key), name = m[1], idx = m[2];
    const cutRef = () => work.scenes[ep].cuts[+idx];
    switch (name) {
      case 'syn': work.synopsis = val; break;
      case 'book': work.title = val; break;
      case 'style': work.style = val; break;
      case 'ep': work.scenes[+idx].title = val; break;
      case 'sum': work.scenes[+idx].summary = val; break;
      case 'cast': { const p = work.people[+idx], old = p.name; p.name = val; work.scenes.forEach(x => x.cuts.forEach(c => { c.who = (c.who || []).map(n => n === old ? val : n); })); break; }
      case 'bio': work.people[+idx].bio = val; break;
      case 'look': work.people[+idx].look = val; break;
      case 'novel': work.scenes[+idx].novel = val; break;
      case 'scene': work.scenes[+idx].heading = val; break;
      case 'cut': cutRef().text = val; break;
      case 'dir': cutRef().dir = val; break;
      case 'line': cutRef().line = val; break;
      case 'sec': { const n = Math.round(+val); if (n >= 1 && n <= 60) cutRef().sec = n; break; }
      case 'mtx': cutRef().moveText = val; break;
      case 'ff': case 'ft': { const c = cutRef(), v = val.slice(0, 40); if (v.trim()) c[name] = v; else delete c[name]; break; }
    }
    if (/^(?:cut|dir|line|mtx|ff|ft)$/.test(name) && work.scenes[ep]) lockByHand(+idx);
    saved = false; keep(); shell(); soft(true);
  });
  // 12-27 컷 보호(PC 485a0b9e와 같은 규칙): 작가가 장면·연출·대사를 직접 치거나 카메라를 고르면 그 컷을 잠근다. 잠긴 컷은 [AI 콘티 다시]·[시간 다시 나누기]·[AI 말로 고치기]에서 그대로. AI가 쓴 글은 잠그지 않음
  function lockByHand(i) {
    const c = work.scenes[ep] && work.scenes[ep].cuts[i]; if (!c || c.lock) return; c.lock = true; picked.delete(i);
    const b = document.querySelector('#pv [data-action="lock:' + i + '"]'); if (b) b.outerHTML = lockBtn(c, String(i));
  }
  document.addEventListener('change', e => {
    const d = e.target.dataset || {};
    if (e.target.closest && e.target.closest('#pubForm')) { pubValid(); return; }
    if (d.pick !== undefined) { const n = +d.pick; if (e.target.checked) picked.add(n); else picked.delete(n); soft(); return; }
    if (d.rf) { rq[d.rf] = d.rf === 'min' ? +e.target.value : e.target.value; return resultsShow(); }
    // 12-26 L1 대본 표 고르기: 컷 샷 크기·카메라 무빙·대본 시간, 씬 총 시간·컷 수
    if (d.cutf && work && work.scenes[ep]) { const [f, n] = d.cutf.split(':'), c = work.scenes[ep].cuts[+n]; if (!c) return; if (f.startsWith('cp-')) { const g = f.slice(3), cp = { ...(c.cp || {}) }; if (e.target.value) cp[g] = e.target.value; else delete cp[g]; if (Object.keys(cp).length) c.cp = cp; else delete c.cp; } else if (f === 'sec' || f === 'vsec') c[f] = +e.target.value; else if (e.target.value) c[f] = e.target.value; else delete c[f]; if (f !== 'sec' && f !== 'vsec') lockByHand(+n); saved = false; keep(); shell(); if ((f === 'move' || f === 'vsec' || f === 'shot' || f === 'focus' || f.startsWith('cp-')) && e.target.closest('#pv')) return render(); soft(); return; }
    if (d.scene && work && work.scenes[ep]) { const sc = work.scenes[ep], v = +e.target.value || 0; sc[d.scene] = v; if (d.scene === 'total' && v > 0) { const r = S.spread(sc.cuts, v); if (!r.ok) setTimeout(() => modal(t('spreadOverT'), '<p>' + esc(r.none ? t('spreadNone') : t('spreadOver', { s: r.over })) + '</p>', 'err'), 0); } saved = false; keep(); render(); return; }
    onChange(e);
  });
  function onChange(e) { if (e.target.dataset && e.target.dataset.mk === 'from') { const p = work && work.people[pi]; if (p && p.mk) { const v = e.target.value; p.mk = { ...p.mk, from: v === 'word' ? 'word' : +v }; saved = false; keep(); render(); } return; } if (e.target.dataset && e.target.dataset.eng) { const k = e.target.dataset.eng, en = { ...(prefs.eng || {}) }; if (k === 'sec') en.sec = +e.target.value; else en[k] = e.target.value; prefs.eng = en; savePrefs(); if (k === 'video' || k === 'sec') { prefs.eng.sec = secNow(); savePrefs(); } render(); engines(); return; } if (e.target.dataset && e.target.dataset.once) { noteSet(e.target.dataset.once, e.target.checked); if (!e.target.closest('dialog')) render(); return; } if (e.target.id === 'choose') { ep = +e.target.value; ci = 0; selected = ''; picked.clear(); render(); } }

  // ---- 말풍선: 마우스 올림·키보드 포커스·폰 길게 누르기 (설정에서 끌 수 있음) ----
  const tip = $('tip');
  let tipFor = null, tipTimer = 0, held = false, hold = 0;
  function showTip(el) {
    if (!prefs.tips || !el || !el.dataset || !el.dataset.tip) return;
    const [first, ...rest] = el.dataset.tip.split('\n');
    const host = $('dlg').open ? $('dlg') : document.body; if (tip.parentNode !== host) host.append(tip);
    tip.innerHTML = '<b>' + esc(first) + '</b>' + esc(rest.join('\n'));
    tip.hidden = false; tipFor = el;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8), y = r.bottom + 8;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { clearTimeout(tipTimer); tip.hidden = true; tipFor = null; }
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-tip]'); if (el === tipFor) return; hideTip(); if (el) tipTimer = setTimeout(() => showTip(el), 250); });
  document.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('[data-tip]')) hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) showTip(el); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('pointerdown', e => { held = false; hideTip(); if (e.pointerType === 'mouse') return; const el = e.target.closest('[data-tip]'); if (!el) return; hold = setTimeout(() => { held = true; showTip(el); }, 520); });
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(hold); if (held) setTimeout(hideTip, 1600); });
  document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') clearTimeout(hold); });
  document.addEventListener('contextmenu', e => { if (held || e.target.closest('[data-tip]') && e.pointerType !== 'mouse' && matchMedia('(pointer:coarse)').matches) e.preventDefault(); });
  document.addEventListener('click', e => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; return; } if (mbOpen && !e.target.closest('.mbar')) mbClose(); const b = e.target.closest('[data-action]'); if (b && !b.disabled) { hideTip(); pressed = b; action(b.dataset.action); return; } if (e.target.closest('select,input,textarea,label')) return; const r = e.target.closest('tr[data-row]'); if (r) { hideTip(); action('cut:' + r.dataset.row); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && mbOpen) return mbClose(); if (e.key === 'Escape' && !$('dlg').open && opened) render(false); }); // 아래 창 닫기(고친 글은 그대로)
  addEventListener('scroll', hideTip, { passive: true });
  addEventListener('resize', () => { if (page === 4) render(); });
  addEventListener('beforeunload', e => { if (!saved && work && !work.example && A.signed()) { e.preventDefault(); e.returnValue = ''; } });

  render(); refresh(); setTimeout(newVer, 1500); setTimeout(resumeFilms, 800); adoptLegacy();
  if (new URLSearchParams(location.search).has('install')) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(installAsk, installEvt ? 0 : 1200); }
})();
