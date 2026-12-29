// 나도보드 라이트 화면 (시안팀 확정 시안 lite.js 12-24의 배치·동작을 실제 서버 연결로)
// 이 파일에는 프롬프트·스킬 규칙·첨부 순서가 없다. AI 일은 모두 서버 /v1/lite/* (나도 AI 관문)가 한다.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const A = window.LiteApi, N = window.LiteNdc, M = window.LiteMap, S = window.LiteScript; const MK = window.NadoMakeup; // 12-27 메이크업 모드(makeup.js)
  const PREF = 'nado-lite-prefs', WORK = 'nado-lite-work';
  const prefs = (() => { try { return { lang: 'ko', tips: true, ...JSON.parse(localStorage.getItem(PREF)) }; } catch { return { lang: 'ko', tips: true }; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { } };
  const t = (k, v) => { let s = (window.I18N[prefs.lang] || {})[k] ?? window.I18N.ko[k] ?? k; if (v) for (const x in v) s = s.replaceAll('{' + x + '}', v[x]); return s; };

  // ---- 상태 ----
  const MAX = { novel: 10, image: 10, video: 1, credits: 400 };
  let status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; // 로그인 전에는 시안처럼 무료량 전체를 보인다
  // 라이트 AI 부르기: 아직 체험을 받지 않았으면 사람 확인 토큰을 함께 보낸다(서버가 필요할 때만 확인, 12-24 총괄23 ④)
  // 12-26 총괄 지시: 서버가 'wait'(429, 같은 요청이 아직 만들어지는 중)를 주면 창을 띄우지 않고 같은 요청 번호로 3초마다 다시 묻는다(최대 약 150초)
  const liteCall = async (path, b) => {
    const body = status.started ? b : { ...b, turnstile: await A.human() };
    for (let n = 0; ; n++) {
      try { return await A.call('POST', path, body); }
      catch (e) { if (!(e && e.code === 'wait' && b.requestId && n < 50)) throw e; await new Promise(r => setTimeout(r, 3000)); }
    }
  };
  let arFrom = 0, arScroll = 0; // 12-25 아카이브(page 4)를 열기 전 탭·스크롤 (돌아가면 그대로)
  let page = -1, mode = 0, syn = '', ep = 0, level = 2, selected = '', busy = '', work = null, saved = true, allProg = null; // allProg: [AI 모든 그림 그리기] 진행 { n, total }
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
  const keyOf = owner => owner ? WORK + ':' + owner : WORK;
  let workOwner = me();
  const loadFrom = owner => { try { return S.fixCam(filmsToCuts(upgrade(JSON.parse(localStorage.getItem(keyOf(owner)))))); } catch { return null; } };
  const loadSaved = () => loadFrom(workOwner);
  { const w = loadSaved(); if (w) { work = w; mode = w.mode; syn = w.synopsis; } }
  const keep = () => { if (work && !work.example) try { localStorage.setItem(keyOf(workOwner), JSON.stringify(work)); } catch { } };
  // 계정이 바뀌면(로그인·로그아웃) 그 계정의 작품으로 바꿔 연다. 로그인 전(손님) 쓰던 작품은 그 계정에 작품이 없을 때만 넘긴다
  function switchWork() {
    const next = me(); if (next === workOwner) return;
    const guest = workOwner === '' && work && !work.example ? work : null;
    if (work && !work.example) keep();
    workOwner = next; work = loadSaved(); filmLive.clear();
    // 재확인(Codex 12-26): 클라우드에 묶인 손님 작품(cloud.id)은 여기서 넘기지 않는다 → 바로 뒤 adoptLegacy가 이 계정 클라우드 목록에서 같은 id를 확인한 뒤에만 넘김, 확인 안 되면 예전 키 그대로
    if (!work && guest && next && !(guest.cloud && guest.cloud.id)) { work = guest; keep(); try { localStorage.removeItem(WORK); } catch { } }
    if (work) { mode = work.mode; syn = work.synopsis; ep = 0; ci = 0; page = Math.max(page, 0); } else { page = -1; syn = ''; }
    saved = true;
  }
  // 재검수 13: 예전 판은 계정 구분 없는 키(손님 키)에 작품을 두었다. 로그인한 채로 열었는데 이 계정 작품이 없으면,
  //   그 작품이 클라우드에 묶여 있을 때는 이 계정의 클라우드 작품 목록에 있을 때만 넘겨받는다(남의 작품을 가져오지 않게). 클라우드에 안 올린 작품은 손님 작품으로 둔다
  async function adoptLegacy() {
    if (!workOwner || work) return;
    const old = loadFrom(''); if (!old || old.example || !(old.cloud && old.cloud.id)) return;
    // 12-27 고침(총괄25): 예전엔 서버에 없는 GET /v1/cloud/works를 불러 늘 실패 → 조용히 건너뜀. 목록은 GET /v1/cloud(works·trash). 19 등급 작품은 넘기지 않음(그대로)
    let r;
    try { r = await A.call('GET', '/v1/cloud'); }
    catch (e) { if (e && e.code === 'no_auth') return; return modal(t('adopt.failT'), '<p>' + esc(t('adopt.fail', { title: old.title || '' })) + '</p><div class="row">' + btn('adoptRetry', t('adopt.retry'), 'primary', t('tip.adoptRetry')) + btn('close', t('close'), '', t('tip.close')) + '</div>', 'err'); }
    const mine = (r.works || []).find(w => w.id === old.cloud.id); if (!mine || String(mine.rating) === '19') return;
    if (work || me() !== workOwner) return;
    work = old; mode = old.mode; syn = old.synopsis; keep(); try { localStorage.removeItem(WORK); } catch { } render();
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
    : ref && ref.assetId ? '<span role="img" aria-label="' + esc(alt) + '" class="art ' + cls + '" data-asset="' + esc(ref.assetId) + '"></span>' : '';
  /* 12-27 대표님 "라이트에서는 작품마다 캐릭터 시트 넣지 말고 클라우드에서 골라서 정보만 기록하게 하자. 다 받으면 핸드폰 용량 터진다"(총괄26):
     인물 p.cloud = { work, path, h, name, look } — 클라우드 시트의 자리·이름·외모 글만 작품에 적고 그림은 기기에 저장하지 않음(볼 때만 받아 화면에 띄움).
     만들 때는 sheets에 { name, cloud: { work, path, hash } }로 보냄 — 서버가 클라우드 id로 시트를 붙이는 길이 생기기 전에는 서버가 '시트 없음'(크레딧 안 빠짐)으로 돌려줌(철칙 10-1 그대로).
     예전에 작품에 든 시트 그림(p.sheet)은 지우지 않음 */
  const hasSheet = p => !!p && !!(p.cloud && p.cloud.work || p.sheet && (p.sheet.assetId || p.sheet.local));
  const sheetPic = (p, cls) => p.cloud && p.cloud.work ? '<img class="art ' + cls + ' clpic" alt="' + esc(p.name || '') + '" data-clw="' + esc(p.cloud.work) + '" data-cl="' + esc(p.cloud.h) + '">' : imgEl(p.sheet, cls, p.name);
  function clThumb(el) { const w = el.dataset.clw, h = el.dataset.cl, key = w + ':' + h; if (!w || !h || el.dataset.on) return; el.dataset.on = '1';
    if (!clUrls.has(key)) clUrls.set(key, clFile(w, h).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(e => { clUrls.delete(key); throw e; }));
    clUrls.get(key).then(u => { el.src = u; }, () => { el.replaceWith(Object.assign(document.createElement('span'), { className: 'blank', textContent: t('img.gone') })); }); }
  function fillAssets() {
    document.querySelectorAll('img[data-clw]').forEach(clThumb); // 12-27 클라우드 시트(기기에 저장하지 않고 볼 때만 받음)
    document.querySelectorAll('[data-asset]').forEach(el => A.assetUrl(el.dataset.asset).then(u => { el.style.backgroundImage = 'url(' + u + ')'; }, () => { el.classList.add('placeholder'); el.textContent = t('img.gone'); }));
  }

  // ---- 아이콘 (12-26 라이트 시안: 17px 선 그림, 이모지 X) ----
  const PATHS = { upload: 'M12 16V3M6 9l6-6 6 6M4 15v5h16v-5', gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6 M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1', plus: 'M12 4v16M4 12h16', minus: 'M4 12h16', save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8', pc: 'M2 4h20v13H2z M8 21h8 M12 17v4', more: 'M5 12h.1m6.9 0h.1m6.9 0h.1', close: 'M5 5l14 14M5 19L19 5', doc: 'M5 2h10l4 4v16H5z M9 11h6m-6 4h6', cast: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9 M4 21a8 7 0 0 1 16 0', list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11', table: 'M3 4h18v16H3z M3 9h18M3 14h18M9 9v11', map: 'M3 9h6v6H3z M15 3h6v6h-6z M15 15h6v6h-6z M9 12h3V6h3m-3 6v6h3', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5', film: 'M3 6h12v12H3z M15 10l6-4v12l-6-4', img: 'M3 4h18v16H3z M3 16l5-5 4 4 4-5 5 6 M14 8h.1', folder: 'M2 5h8l2 2h10v13H2z', up: 'M5 15l7-7 7 7', play: 'M7 4l12 8-12 8z', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4', split: 'M4 6h16M4 12h16M4 18h16M9 3v6M15 9v6M11 15v6' };
  const icon = k => k ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PATHS[k] + '"/></svg>' : '';

  // ---- 버튼·말풍선 (철칙 1: 모든 버튼에 이름+사용법, 브라우저 title 대신 data-tip) ----
  // ico: 앞에 붙는 선 아이콘. cls에 icon이 있으면 글자 없이 아이콘만 보이고 이름은 aria-label·말풍선으로
  const btn = (a, label, cls = '', tip = '', est = 0, ico = '') => {
    const run = busy && busy === a, only = /(^| )icon( |$)/.test(cls);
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

  // ---- 가운데 창 (오류도 여기, 작은 글씨로 띄우지 않음) ----
  // once: 안내 창 이름. 주면 [다시 보지 않기]가 붙고, 끈 안내는 띄우지 않는다 (오류·확인·동의·결제 창에는 주지 않는다)
  const noteHidden = k => !!(prefs.hideNotes && prefs.hideNotes[k]);
  const noteSet = (k, on) => { const h = { ...(prefs.hideNotes || {}) }; if (on) h[k] = 1; else delete h[k]; prefs.hideNotes = h; savePrefs(); };
  const noteBox = k => '<label class="once" data-tip="' + esc(t('tip.noteOff')) + '" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" data-once="' + esc(k) + '"> ' + esc(t('note.off')) + '</label>';
  function modal(name, html, cls = '', once = '') {
    if (once && noteHidden(once)) return;
    const d = $('dlg'); d.className = cls;
    d.innerHTML = '<div class="gridbar"><h2>' + name + '</h2>' + btn('close', t('close'), '', t('tip.close')) + '</div>' + html + (once ? noteBox(once) : '');
    if (!d.open) d.showModal();
  }
  function dry(kind) {
    modal(t('dry.title'), '<p>' + (kind ? t('dry.kind', { what: t('kind.' + kind) }) + ' ' : '') + t('dry.body') + '</p><div class="row">' + btn('plans', t('plans'), 'primary', t('tip.plans')) + pcLink() + '</div>');
  }
  const clSheetErr = e => !!(e && e.code === 'bad_request' && e.why && /^lite_cloud_sheet_(missing|changed)$/.test(e.why.reason)); // 12-27 서버 96af286c: 클라우드 시트를 못 찾음·바뀜(크레딧 안 빠짐)
  function fail(e) {
    if (clSheetErr(e)) { render(); const w = e.why, who = (w.names || []).join(', '), changed = w.reason === 'lite_cloud_sheet_changed';
      return modal(t('err.title'), '<p>' + esc(w.msg || t(changed ? 'cl.errChanged' : 'cl.errMissing', { who })) + '</p><div class="row wrap">' + (A.signed() ? btn('clSheets', t('cl.pickAgain'), 'primary', t('tip.clPickAgain'), 0, 'folder') : '') + btn('go:1', t('toCast'), changed ? 'solid' : 'primary', t('tip.toCast')) + '</div>', 'err'); }
    if (e && e.code === 'lite_limit' && e.why && (e.why.reason === 'lite_video' || e.why.reason === 'lite_video_long' || e.why.reason === 'lite_video_credits') && filmKey) {
      if (e.lite) status = { ...status, ...e.lite }; shell();
      const w = e.why, have = w.credits ?? status.credits ?? 0, price = w.price || est('video');
      const long = w.reason === 'lite_video_long' || (w.seconds || 0) > (w.freeMax || 10), v = { have, price, s: w.seconds || secNow(), free: w.freeMax || 10 }; // 12-26 10초보다 긴 영상은 크레딧으로만
      if (w.reason === 'lite_video_credits' || have < price) return modal(t('filmPayT'), '<p>' + esc(t(long ? 'filmLongShort' : 'filmShort', { ...v, short: w.short || Math.max(0, price - have) })) + '</p>', 'err');
      return modal(t('filmPayT'), '<p>' + esc(t(long ? 'filmLongAsk' : 'filmAsk', v)) + '</p><div class="row">' + btn('filmPay:' + filmKey, t('filmPayGo'), 'primary', t('tip.filmPayGo'), price) + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>');
    }
    if (e && (e.code === 'lite_limit' || e.code === 'no_credits' || e.code === 'trial_full' || e.code === 'lite_full')) { if (e.lite) status = { ...status, ...e.lite }; shell(); return e.code === 'trial_full' || e.code === 'lite_full' ? modal(t('err.title'), '<p>' + esc(t('err.' + e.code)) + '</p>', 'err') : dry(e.why && e.why.kind); }
    if (e && e.code === 'no_auth') { cloud = null; render(); return modal(t('err.title'), '<p>' + esc(t('err.no_auth')) + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err'); }
    if (e && e.code === 'lite_denied' && e.why && e.why.reason === 'trial_human') e.code = 'lite_human'; // 사람 확인만 못 한 경우는 다시 하면 된다
    if (e && e.code === 'lite_sheet_missing' && !clSheetErr(e) && work && (e.why && e.why.names || []).some(n => { const p = work.people.find(x => x.name === n); return p && p.cloud && p.cloud.work; })) { render(); return modal(t('err.title'), '<p>' + esc(t('cl.srvWait', { who: (e.why.names || []).join(', ') })) + '</p>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')), 'err'); } // 12-27 클라우드 시트를 서버가 아직 못 붙임
    if (e && e.code === 'lite_sheet_missing') { render(); const who = (e.why && e.why.names || []).join(', '); return modal(t('err.title'), '<p>' + esc(t('err.lite_sheet_missing').replace('{who}', who)) + '</p>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')), 'err'); }
    const msg = t('err.' + (e && e.code)) !== 'err.' + (e && e.code) ? t('err.' + e.code) : (e && e.message && e.message !== e.code ? e.message : t('err.general'));
    const refund = e && e.why && e.why.refund === 'refunded' ? '<p>' + esc(t('err.refunded')) + '</p>' : '';
    modal(t('err.title'), '<p>' + esc(msg) + '</p>' + refund + (e && e.code ? '<p class="detail">' + esc(e.code + (e.why && e.why.reason ? ' · ' + e.why.reason : '')) + '</p>' : '') + (retry ? '<div class="row">' + btn('retryLast', t('retry.go'), 'primary', t('tip.retry')) + '</div>' : ''), 'err');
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
  function shell() {
    // 12-26 검수 6: 잔액·횟수는 서버 지금 이용 상태 그대로(counted: 무료 개수를 세는지, creditsMax: 분모, 유료는 없음, max: 무료 한도)
    const MX = { ...MAX, ...(status.max || {}) }, L = status.left || MX, cr = status.credits ?? MX.credits, inWork = work && page >= 0, counted = status.counted ?? !status.paid, crMax = status.creditsMax === undefined ? (status.paid ? null : MX.credits) : status.creditsMax;
    const quota = '<div class="row quota"><span>' + t('left') + '</span>' + (counted ? [['novel', L.novel, MX.novel], ['image', L.image, MX.image], ['video', L.video, MX.video]] : []).map(([k, v, m]) =>
      '<span tabindex="0" data-tip="' + esc(t('tip.left.' + k)) + '">' + t('kind.' + k) + ' <b>' + v + '/' + m + '</b></span>').join('') +
      '<em tabindex="0" data-tip="' + esc(t('tip.left.credits')) + '">' + cr + (crMax ? '/' + crMax : '') + ' ' + t('kind.credits') + '</em></div>'; // 12-26 유료 계정은 잔액만(무료 체험만 '/400')
    $('top').innerHTML = '<a class="brand" href="../index.html" data-tip="' + esc(t('tip.home')) + '"><i class="logo"></i>' + t('brand') + ' <em>' + t('lite') + '</em></a>' +
      (inWork ? '<i class="divider desk"></i><b class="clip grow" id="wtitle">' + esc(work.title) + (work.example ? ' <em>' + t('exampleTag') + '</em>' : '') + '</b>' : '<span class="grow"></span>') + quota + '<i class="divider desk"></i>' +
      (A.signed() ? (inWork ? btn('save', saved ? t('saved') : t('save'), 'solid', t('tip.save'), 0, 'save') + btn('pc', t('toPc'), 'desk', t('tip.toPc'), 0, 'pc') + btn('pub', t('pub'), 'desk', t('tip.pub'), 0, 'upload') : '') : btn('login', t('googleLogin'), 'solid', t('tip.login'))) +
      btn('menu', t('menu'), 'icon', t('tip.menu'), 0, 'more');
    const sv = $('savedNote'); if (sv) sv.textContent = inWork && !work.example ? (saved ? t('savedState') : t('unsaved')) : '';
  }
  async function refresh() {
    if (!A.signed()) return;
    try { const s = await A.call('GET', '/v1/lite/status'); status = s; shell(); } catch (e) { if (e.code === 'no_auth') render(); }
    await loadCat(); if (page === 3) render();
  }
  // 새 판 알림 (12-26 총괄25 앱↔서버 맞춤): 서버 GET /v1/app/latest?app=lite의 code가 이 판보다 크면 가운데 창으로 알림.
  // 관리자가 app:latest:lite에 이 수보다 큰 code를 넣을 때만 뜬다. 화면 파일을 새로 올리면 LITE_CODE도 올린다
  const LITE_CODE = 2026122901;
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

  // ---- 시작 화면 (새 작품): 형식 · 한 줄 시놉시스 → [캐릭터 시트로] (AI·크레딧 없음) ----
  function start() {
    return '<section class="home"><div class="script form"><h1>' + t('newWork') + '</h1><p class="sub">' + t('heroSub') + '</p><fieldset><legend>' + t('mediaLabel') + '</legend><div class="row wrap">' +
      mediaNames().map((m, i) => btn('mode:' + i, m, mode === i ? 'on' : 'solid', t('tip.mode' + i))).join('') + '</div></fieldset>' +
      '<div><label for="syn">' + t('synLabel') + '</label><textarea id="syn" rows="4" placeholder="' + esc(t('synPh')) + '" data-tip="' + esc(t('tip.syn')) + '">' + esc(syn) + '</textarea></div>' +
      btn('begin', t('toCast'), 'primary big', t('tip.begin'), 0, 'right') + (work && !work.example ? btn('resume', t('resume', { title: esc(work.title) }), 'solid', t('tip.resume')) : '') +
      btn('cloud', t('cl.open'), 'solid', t('tip.cloud'), 0, 'folder') + btn('clSyn', t('cl.synImp'), 'solid', t('tip.clSynImp'), 0, 'doc') + btn('example', t('exampleOpen'), 'solid', t('tip.example')) + (A.signed() ? '' : btn('login', t('googleStart'), 'solid', t('tip.login'))) + '<div id="gsi" hidden></div></div></section>';
  }

  // ---- 단계 탭 ----
  function nav() {
    const names = [t('tab.syn'), t('tab.cast'), t('tab.outline'), work.mode === 1 ? t('tab.novel') : t('tab.board'), t('tab.map')], ic = ['doc', 'cast', 'list', 'table', 'map'];
    return names.map((x, i) => btn('go:' + i, x, page === i ? 'current' : '', t('tip.tab' + i + (i === 3 && work.mode === 1 ? 'n' : '')), 0, ic[i])).join('') + '<span class="grow"></span>' + (work.mode !== 1 ? btn('results', t('res.go'), '', t('tip.res'), 0, 'img') : '') +
      (page === 5 ? btn('arBack', t('ar.backWork'), '', t('tip.arBack'), 0, 'left') : btn('archive', t('ar.open'), 'desk', t('tip.arOpen'), 0, 'folder'));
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
  const multiOf = () => !!(work && work.multi && work.mode === 2 && (!vRow() || vRow().multiShot)); // 12-26 여러 컷 영상은 멀티샷을 받는 영상 엔진에서만(고르지 않으면 서버 기본 멀티샷 엔진), 아니면 한 컷 영상 // 여러 컷 영상 작품: 첫 컷만 그림, 그 그림으로 씬의 모든 컷을 영상 하나에
  const whoLine = c => (c.who || []).map(n => { const p = work.people.find(x => x.name === n), mk = p ? mkAt(p, c) : ''; return esc(n) + ' ' + (hasSheet(p) ? t('sheetAuto') : t('sheetNone')) + (mk ? ' · ' + esc(t('mk.cut', { w: MK.name(MK.BY[mk], prefs.lang) })) : ''); }).join(' · ');
  const mkAt = (p, c) => { const si = work.scenes.findIndex(x => x.cuts.includes(c)); return si < 0 ? '' : MK.keyAt(work.scenes, p, si, work.scenes[si].cuts.indexOf(c)); }; // 12-27 이 컷에 걸린 메이크업 키
  const nextBtn = i => i === 1 ? btn('go:2', t('toOutline'), 'solid', t('tip.toOutline'), 0, 'right') : i === 2 ? btn('go:3', work.mode === 1 ? t('toNovel') : t('toBoard'), 'solid', work.mode === 1 ? t('tip.toNovel') : t('tip.toBoard'), 0, 'right') : btn('go:1', t('toCast'), 'solid', t('tip.toCast'), 0, 'right');
  function midSyn() {
    return bar(esc(t('tab.syn')), btn('open', t('edit'), 'phone solid', t('tip.openEdit'))) + '<div class="script form"><h1>' + esc(work.title) + '</h1><small>' + mediaNames()[work.mode] + (work.style ? '　/　' + esc(work.style) : '') + '</small><p>' + esc(work.synopsis || t('synEmpty')) + '</p>' + nextBtn(0) + '</div>';
  }
  function midCast() {
    const list = work.people.map((p, i) => btn('person:' + i, (hasSheet(p) ? sheetPic(p, 'pic') : '') + '<span><b>' + fmt(i) + '　' + esc(p.name || t('charUnnamed')) + '</b><small>' + esc(p.bio || p.look || '') + '</small></span>', 'entry' + (pi === i ? ' on' : ''), t('tip.entryPerson'))).join('');
    return bar(esc(t('tab.cast')), btn('addChar', t('charAdd'), 'solid', t('tip.charAdd'), 0, 'plus')) + '<div class="script form">' + (work.people.length ? '<p class="sub">' + t('castHint') + '</p>' + list : '<p class="empty">' + t('noPeople') + '</p>') +
      '<div class="row wrap">' + (work.people.length ? btn('refind', t('peopleRefind'), 'solid', t('tip.peopleRefind'), est('outline')) : btn('chars', t('aiChars'), 'primary', t('tip.aiChars'), est('outline'))) + (work.people.some(p => p.sheet) ? redoBtn('cast') : '') + '</div>' + nextBtn(1) + '</div>';
  }
  function midOutline() {
    const list = work.scenes.map((s, i) => btn('sceneOpen:' + i, '<span><b>' + fmt(i) + '　' + esc(s.title || t('untitled')) + '</b><small>' + esc(s.summary) + '</small></span>', 'entry' + (ep === i ? ' on' : ''), t('tip.entryScene'))).join('');
    return bar(esc(t('tab.outline')), btn('addScene', t('sceneAdd'), 'solid', t('tip.sceneAdd'), 0, 'plus')) + '<div class="script form">' + (status.paid ? '' : note(t('free2ep'), t('tip.free2ep'))) + (multiOf() ? note(t('multiOn'), t('tip.multiOn')) : '') +
      (list || '<p class="empty">' + t('outlineEmpty') + '</p>') + '<div class="row wrap">' + (work.scenes.length ? redoBtn('outline') : btn('make', t('makeOutline'), 'primary', t('tip.make'), est('outline'))) + '</div>' + (work.scenes.length ? nextBtn(2) : '') + '</div>';
  }
  // [AI 끝까지 만들기] 줄: 도는 중이면 진행·[멈추기], 멈춘 작품은 [AI 이어서 만들기]
  function autoBar() {
    if (busy === 'auto' && autoRun) return '<div class="pad row wrap autobar"><i class="busy"></i><span class="grow">' + esc(t('auto.run', { n: autoRun.n, total: Math.max(autoRun.total, autoRun.n) })) + '</span>' + btn('autoStop', autoRun.stop ? t('auto.stopping') : t('auto.stop'), 'solid', t('tip.autoStop')) + '</div>';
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
    if (work.mode === 1) return bar(head, pick + btn('open', t('novelEdit'), 'phone solid', t('tip.openEdit'))) + autoBar() + '<div class="script"><p>' + esc(s.novel || t('novelEmpty')) + '</p></div>';
    const multi = multiOf() && s.cuts.length >= 2, todo = emptyCuts().length;
    let h = bar(head, pick + btn('addCut', t('cutAdd'), 'solid', t('tip.cutAdd'), 0, 'plus')) + (multi ? '<div class="pad">' + note(t('multiCuts', { n: s.cuts.length }), t('tip.multiOn')) + '</div>' : '');
    // 12-26 L1 대본 표: 시간 구간(영상)·샷 크기·카메라 무빙(영상) 열. 넓은 화면은 표 안에서 바로 고르고, 휴대폰은 장면 글 아래 짧은 줄로 보이고 아래 창에서 고친다
    const vid = work.mode === 2, sp = S.spans(s.cuts), sel = (f, i, keys, cur, kind, tip) => '<select class="cellsel" data-cutf="' + f + ':' + i + '" aria-label="' + esc(t(kind === 'shot' ? 'f.shot' : kind === 'move' ? 'f.move' : kind === 'focus' ? 'f.focus' : 'f.sec')) + '" data-tip="' + esc(t(tip)) + '"><option value="">' + esc(t('notSet')) + '</option>' + keys.map(k => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + esc(t(kind + '.' + k)) + '</option>').join('') + '</select>';
    const secSel = (i, c) => { const v = S.secOf(c), opts = []; for (let x = 1; x <= 30; x++) opts.push(x); if (!opts.includes(v)) opts.push(v); return '<select class="cellsel" data-cutf="sec:' + i + '" aria-label="' + esc(t('f.sec')) + '" data-tip="' + esc(t('tip.cutSec')) + '">' + opts.sort((x, y) => x - y).map(x => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + esc(t('eng.secN', { s: x })) + '</option>').join('') + '</select>'; };
    const camLine = c => [...S.pickKeys(c).map(k => t('shot.' + k)), S.FOCUS.includes(c.focus) ? t('focus.' + c.focus) : '', vid && c.move ? (c.move === 'custom' ? c.moveText || t('move.custom') : t('move.' + c.move)) : ''].filter(Boolean).join(' · ');
    if (s.cuts.length) h += autoBar() + timeBar(s) + '<table class="script2' + (vid ? ' vid' : '') + '"><thead><tr>' + [['cutCol', 'tip.col.cut', ''], ...(vid ? [['timeCol', 'tip.col.time', 'tc']] : []), ['imgCol', 'tip.col.img', ''], ['bodyCol', 'tip.col.body', ''], ['shotCol', 'tip.col.shot', 'xc'], ...(vid ? [['moveCol', 'tip.col.move', 'xc']] : [])].map(([k, tk, cl]) => '<th class="' + cl + '" tabindex="0" data-tip="' + esc(t(tk)) + '">' + esc(t(k)) + '</th>').join('') + '</tr></thead><tbody>' +
      s.cuts.map((c, i) => '<tr data-row="' + i + '" class="' + (ci === i ? 'chosen' : '') + (c.lock ? ' locked' : '') + '"><td><input type="checkbox" class="pick" data-pick="' + i + '"' + (picked.has(i) ? ' checked' : '') + (c.lock ? ' disabled' : '') + ' aria-label="' + esc(t('pick', { n: i + 1 })) + '" data-tip="' + esc(c.lock ? t('tip.pickLocked') : t('tip.pick')) + '">' + (ci === i ? '<em>' + fmt(i) + '</em>' : fmt(i)) + btn('lock:' + i, c.lock ? t('unlock') : t('lock'), 'icon lockb' + (c.lock ? ' on' : ''), c.lock ? t('tip.unlock') : t('tip.lock'), 0, 'lock') + '</td>' +
        (vid ? '<td class="tc"><small>' + esc(t('span', { a: sp[i][0], b: sp[i][1] })) + '</small>' + secSel(i, c) + '</td>' : '') +
        '<td>' + btn('cut:' + i, c.img ? imgEl(c.img, '', t('cutN', { n: i + 1 })) : '<span class="blank">' + esc(multi && i > 0 ? t('shotShort') : t('noImg')) + '</span>', 'cell', t('tip.rowCut')) + '</td><td>' + esc(c.text || t('cutEmpty')) +
        (c.dir ? '<small>' + t('f.dir') + '　' + esc(c.dir) + '</small>' : '') + (c.line ? '<small>' + t('f.line') + '　“' + esc(c.line) + '”</small>' : '') + (c.who && c.who.length ? '<small>' + whoLine(c) + '</small>' : '') +
        (camLine(c) || vid ? '<small class="pc-hide">' + (vid ? esc(t('span', { a: sp[i][0], b: sp[i][1] })) + (camLine(c) ? ' · ' : '') : '') + esc(camLine(c)) + '</small>' : '') + '</td>' +
        '<td class="xc">' + sel('shot', i, S.GROUPS[0].keys, c.shot || '', 'shot', 'tip.cutShot') + sel('focus', i, S.FOCUS, c.focus || '', 'focus', 'tip.cutFocus') + '</td>' + (vid ? '<td class="xc">' + sel('move', i, [...S.MOVES, 'custom'], c.move || '', 'move', 'tip.cutMove') + '</td>' : '') + '</tr>').join('') + '</tbody></table>';
    else h += '<div class="pad"><p class="sub">' + t('contiNeed') + '</p></div>';
    // [AI 콘티 짜기]·[AI 모든 그림 그리기]·단계 [AI 다시 만들기]는 이 씬 전체에 작용한다. 한 컷 그림·영상은 오른쪽 편집창에만 있다
    h += '<div class="pad row wrap">' + (s.cuts.length ? redoBtn('conti') : btn('conti', t('contiMake'), 'primary', t('tip.conti'), est('conti'))) +
      (todo || busy === 'drawAll' ? btn('drawAll', busy === 'drawAll' && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('drawAll', { n: todo }), 'solid', t('tip.drawAll'), allProg ? 0 : est('image') * todo) : '') +
      (s.cuts.some(c => c.img) ? redoBtn('draw') : '') + (filmCi(s) >= 0 ? redoBtn('film') + btn('play:' + filmCi(s), t('filmPlay'), 'solid', t('tip.play'), 0, 'play') : '') + (A.signed() ? btn('engines', t('eng.open'), 'solid', t('tip.engOpen'), 0, 'gear') : '') +
      (work.mode !== 1 && sceneFilms(s).length >= 2 ? btn('join', t('join.go'), 'solid', t('tip.join'), 0, 'film') : '') + (joined && joined.scene === ep ? btn('joinShow', t('join.open'), 'solid', t('tip.joinOpen'), 0, 'play') : '') +
      (s.cuts.length ? btn('revise', picked.size ? t('revise.goN', { n: picked.size }) : t('revise.go'), picked.size ? 'primary' : 'solid', t('tip.revise')) : '') + ((s.hist || []).length ? btn('hist', t('hist.go'), 'solid', t('tip.hist'), 0, 'left') : '') +
      (s.cuts.length ? btn('xlsx', t('xlsx.go'), 'solid', t('tip.xlsx'), 0, 'table') : '') + '</div>' + (work.mode === 0 && s.cuts.some(c => c.img) ? pcOnly('pc.viewer') : '') + (s.cuts.length ? '' : autoBar());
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
  const middle = () => [midSyn, midCast, midOutline, midBoard, midMap][page]();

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
      field('cast' + pi, t('f.name'), p.name, 0, t('tip.castName')) + field('bio' + pi, t('f.bio'), p.bio, 2, t('tip.castBio')) + field('look' + pi, t('f.look'), p.look || '', 3, t('tip.castLook')) + arNote(p) + mkPicker(p) +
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
      (work.mode === 1 ? '' : field('scene' + ep, t('f.heading'), s.heading || '', 0, t('tip.sceneHead'))) + arNote(s) + nextBtn(2));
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
      form(dropLines(c) + field('cut' + k, t('f.text'), c.text, 3, t('tip.cutText')) + field('dir' + k, t('f.dir'), c.dir || '', 0, t('tip.cutDir')) + field('line' + k, t('f.line'), c.line || '', 0, t('tip.cutLine')) + camFields(c, k) +
        '<fieldset><legend>' + t('f.who') + '</legend><div class="row wrap">' + work.people.map((p, i) => btn('who:' + i, esc(p.name || t('charUnnamed')), (c.who || []).includes(p.name) ? 'on' : 'solid', t('tip.who'), 0, 'cast')).join('') + btn('archive', t('ar.open'), '', t('tip.arOpen'), 0, 'folder') + '</div>' + arNote(c) + '</fieldset>' + sheetLinks(c, work.mode === 2, shot) +
        '<div class="row wrap generate">' + (shot ? '' : btn('draw:' + k, c.img ? t('drawAgain') : t('drawMake'), c.img ? 'solid' : 'primary', t('tip.draw'), est('image'), 'img')) +
        '</div>' + (c.img && !shot ? pcOnly('pc.paint') : '') + (c.img && work.mode !== 1 && !shot ? videoBox(s, c, k, multi, making) : '') +
        '<details><summary tabindex="0" data-tip="' + esc(t('tip.cutSettings')) + '">' + t('cutSettings') + '</summary><div class="row wrap">' + btn('up', t('cutUp'), 'solid', t('tip.cutUp'), 0, 'up') + btn('down', t('cutDown'), 'solid', t('tip.cutDown'), 0, 'down') + btn('remove', t('cutRemove'), 'solid', t('tip.cutRemove')) + '</div></details>');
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
      '<div class="grow"><label for="f-vmode' + k + '">' + esc(t('v.mode')) + '</label><select id="f-vmode' + k + '" data-tip="' + esc(t('tip.vmode')) + '"><option>' + esc(t('v.mode.auto')) + '</option>' + ['first', 'sheet', 'text'].map(x => '<option disabled>' + esc(t('v.mode.' + x)) + ' · ' + esc(t('v.soon')) + '</option>').join('') + '</select></div>' +
      (A.signed() ? btn('engines', t('eng.open'), 'solid', t('tip.engOpen'), 0, 'gear') : '') + '</div>' +
      (was ? '<div class="vsub"><small tabindex="0" data-tip="' + esc(t('tip.vdiff')) + '">' + esc(t('v.diff')) + '</small><p class="sub">' + esc(diff.length ? diff.join(' · ') : t('v.same')) + '</p></div>' : '') +
      '<p class="detail">' + esc(t('v.split')) + '</p>' + pcOnly('pc.voice') +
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
    document.body.classList.toggle('home', page < 0);
    $('tabs').innerHTML = page < 0 ? '' : nav();
    $('work').innerHTML = page < 0 ? start() : page === 5 ? '<section class="full"><div class="pad"><div id="archive"></div></div></section>'
      : '<aside>' + tree() + '</aside><section id="mid">' + middle() + '</section><article id="pv" class="' + (opened ? 'open' : '') + '">' + preview() + '</article>';
    $('foot').innerHTML = '<span id="savedNote"></span><span class="grow"></span><span class="desk">' + t('footNote') + '</span>' + (page < 0 ? '' : btn('back', t('newWork'), 'foot', t('tip.newWork'), 0, 'plus') + btn('example', t('exampleOpen'), 'foot', t('tip.example'))); // 시작 화면에는 같은 단추가 있어 아래 줄에서 뺀다
    shell();
    document.documentElement.lang = prefs.lang;
    document.title = t('docTitle');
    if (page === 5 && window.LiteArchive) window.LiteArchive.mount($('archive'), archCtx);
    fillAssets();
    const cur = document.querySelector('tr.chosen'); if (cur && !opened) cur.scrollIntoView({ block: 'nearest' });
    if (work && !work.example && page >= 0) { prefs.at = { page: page === 5 ? arFrom : page, ep, ci, pi }; savePrefs(); } // 다시 열면 마지막 자리로
  }
  // 손으로 고칠 때: 편집창(글을 쓰는 곳)은 그대로 두고 가운데 목록과 왼쪽 구성만 새로 그린다
  function soft() {
    if (page < 0 || page > 3) return;
    const mid = $('mid'), side = document.querySelector('main > aside');
    if (mid) mid.innerHTML = middle();
    if (side) side.innerHTML = tree();
    fillAssets();
  }
  // 아카이브 화면에 넘기는 것 (archive.js). 작품 글은 바꾸지 않고 연결(arch)만 더한다
  const archCtx = {
    t, esc, lang: () => prefs.lang, work: () => work, noteHidden, noteSet, signed: () => A.signed(), fail: e => fail(e), rerender: () => render(),
    keep: () => { saved = false; keep(); shell(); },
    login: () => A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { switchWork(); render(); refresh(); adoptLegacy(); }, e => fail(e)),
    startFrom: text => { syn = String(text).slice(0, 4000); page = -1; if (work && work.example) work = loadSaved(); render(); scrollTo(0, 0); } // 공식 대본 → 예시로 새 이야기 시작(지금 작품은 그대로)
  };

  // ---- 서버 AI 부르기 (모두 /v1/lite/*: 크레딧·개수는 서버가 세고 막는다) ----
  function ctxWork() { return { title: work.title, style: work.style || '', synopsis: work.synopsis, mode: work.mode, multi: multiOf(), people: work.people.map(p => ({ name: p.name, bio: p.bio, look: p.look || '', label: p.sheet && p.sheet.label || '' })), lang: prefs.lang }; }
  // 시트는 있는 것을 다 보내고, 이 컷에 나오는 인물은 서버가 고른다(인물 칸이 비면 앞뒤 5컷). 시트가 모자라면 서버가 그리지 않고 알려 준다
  const sheetsFor = () => work.people.filter(p => p.cloud && p.cloud.work || p.sheet && p.sheet.assetId).map(p => p.cloud && p.cloud.work ? { name: p.name, cloud: { work: p.cloud.work, path: p.cloud.path, hash: p.cloud.h } } : { name: p.name, assetId: p.sheet.assetId }); // 12-27 클라우드 시트는 자리만
  const nearFor = ci => work.scenes[ep].cuts.map((c, i) => ({ d: i - ci, who: c.who || [] })).filter(x => x.d && Math.abs(x.d) <= 5);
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
    if (busy) return;
    if (work && work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    busy = key; render();
    try { const r = await fn(); if (r && r.lite) status = { ...status, ...r.lite }; saved = false; keep(); retry = null; }
    catch (e) { busy = ''; render(); retry = e && !STOP_CODES.includes(e.code) && !clSheetErr(e) && e.code !== 'lite_too_many_shots' ? { key, fn } : null; fail(e); return; }
    busy = ''; render(); refresh();
  }
  const reqId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  const doSheet = i => { const p = work.people[i]; if (!p.name.trim() || !(p.bio || '').trim() && !(p.look || '').trim()) return modal(t('charNeedT'), '<p>' + esc(t('charNeed')) + '</p>'); return run('sheet:' + i, () => sheetOne(i)); };
  // 캐릭터 만들기: 빈 인물 칸을 더한다(AI·크레딧 없음). 이름·소개나 외모를 적고 시트를 만든다
  function addChar() { work.people.push({ name: t('charNew', { n: work.people.length + 1 }), bio: '', look: '', sheet: null }); saved = false; keep(); render(); }
  // 인물 다시 찾기: 고친 목차(씬 제목·요약)와 아이디어에서 인물을 다시 찾아, 없던 인물만 더하고 빈 소개·외모만 채운다. 있던 인물·시트는 지우지 않는다
  const takePeople = list => {
    let added = 0;
    for (const p of list || []) {
      if (!p || !p.name) continue;
      const o = work.people.find(x => x.name === p.name);
      if (o) { if (!o.bio) o.bio = p.bio || ''; if (!o.look) o.look = p.look || ''; }
      else if (work.people.length < 12) { work.people.push({ name: p.name, bio: p.bio || '', look: p.look || '', sheet: null }); added++; }
    }
    return added;
  };
  const refind = () => run('refind', async () => {
    const r = await liteCall('/v1/lite/people', { work: ctxWork(), scenes: work.scenes.map(e => ({ title: e.title, summary: e.summary })), requestId: reqId() });
    const added = takePeople(r.people);
    setTimeout(() => modal(t('peopleRefind'), '<p>' + esc(added ? t('refindAdded', { n: added }) : t('refindNone')) + '</p>', '', 'refindResult'), 0);
    return r;
  });
  /* 12-29 대표님 "나도보드 워크플로우를 그대로 따라가게 해줘"(총괄28): PC [AI 캐릭터](buildCharsPrompt)와 같은 차례 — 시놉시스 → AI 캐릭터 → 캐릭터 시트 → 목차.
     PC 기본 인원(주연 2·조연 3·단역 2)을 보내고, 시놉시스에 이름이 없으면 서버가 지어 붙인다(make: true). 인물 찾기(지어내지 않음)와 같은 길 /v1/lite/people에 칸만 더함 */
  const CAST = { main: 2, sub: 3, extra: 2 };
  async function charsOne() {
    const r = await liteCall('/v1/lite/people', { work: ctxWork(), scenes: work.scenes.map(e => ({ title: e.title, summary: e.summary })), make: true, cast: CAST, requestId: reqId() });
    r.added = takePeople(r.people); return r;
  }
  const makeChars = () => run('chars', async () => {
    const r = await charsOne();
    setTimeout(() => modal(t('aiChars'), '<p>' + esc(r.added ? t('charsMade', { n: r.added }) : t('refindNone')) + '</p>', '', 'refindResult'), 0);
    return r;
  });
  async function sheetOne(i) {
    const p = work.people[i], r = await liteCall('/v1/lite/sheet', { work: ctxWork(), person: { name: p.name, bio: p.bio, look: p.look || '' }, ...engBody('sheet'), requestId: reqId() });
    p.sheet = { assetId: r.assetId, type: r.type || 'image/webp', label: r.label || '' }; return r; // label: 컷 그림에서 이름 대신 부를 말(나이·성별·머리·옷)
  }
  const doConti = i => run(i === undefined ? 'conti' : 'conti:' + i, () => contiOne(i === undefined ? ep : i));
  async function contiOne(at) {
    const e = work.scenes[at];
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
    if (free && maxCuts === 0 && !autoRun) setTimeout(() => modal(t('drawAllT'), '<p>' + esc(t('contiNoImage')) + '</p>'), 0); // 그림 몫이 없으면 컷 수는 그대로 짜고 알린다
    return r;
  }
  const doNovel = () => run('novel', () => novelOne(ep));
  async function novelOne(at) {
    const e = work.scenes[at], r = await liteCall('/v1/lite/novel', { work: ctxWork(), scene: { n: at + 1, title: e.title, summary: e.summary, prev: at ? work.scenes[at - 1].summary : '' }, requestId: reqId() });
    e.novel = r.text; return r;
  }
  const cutAt = k => { const ci = +k, s = work.scenes[ep]; return { s, c: s.cuts[ci], ci }; };
  const doDraw = k => run('draw:' + k, () => drawOne(k));
  async function drawOne(k) {
    const { s, c, ci } = cutAt(k), prev = s.cuts[ci - 1];
    const r = await liteCall('/v1/lite/image', { work: ctxWork(), scene: s.heading || s.title, cut: cutBody(c, false), prev: prev ? { text: prev.text, who: prev.who || [], assetId: prev.img && prev.img.assetId || '' } : null, sheets: sheetsFor(), near: nearFor(ci), ...(archFor(s, c).length ? { archive: archFor(s, c) } : {}), ...engBody('cut'), requestId: reqId() });
    // 12-25 총괄24(PC 70fe06a6과 같은 고침): 그림 AI에 실제로 보낸 글(첨부 안내·시트 번호 포함)을 컷에 남겨, 묶음 내려받기 때 제작 기록(.nado-process)에 적는다
    c.img = { assetId: r.assetId, type: r.type || 'image/webp', ...(r.sent ? { sent: String(r.sent), refs: r.refs || 0, at: Date.now() } : {}), ...(Array.isArray(r.archiveDropped) && r.archiveDropped.length ? { dropped: r.archiveDropped.filter(x => x && (x.title || x.assetId)).slice(0, 6).map(x => ({ title: String(x.title || x.assetId), reason: x.reason === 'person_in_ref' ? 'person_in_ref' : 'no_room' })) } : {}) }; return r;
  }
  /* 12-25 총괄24 ①(서버 5c0dc84f): 이 컷·씬에 연결한 아카이브 공간·사물·탈것 그림을 그림 요청에 함께 (assetId·versionId·fileId, 6개까지, 컷 먼저).
     서버가 받은 계정의 일반 등급 그림인지 보고, 시트를 먼저 붙인 뒤 남은 칸에만 붙인다. 칸이 모자라 빠진 것은 결과 옆 작은 줄로 알림 */
  /* 12-25 서버 753296be: 빠진 까닭(reason)마다 한 줄 — person_in_ref = 시트 인물 컷이라 사람이 든 소재 그림 대신 글만 보냄, no_room = 칸이 모자람.
     줄마다 [다시 보지 않기](기억 arDropPerson·arDropRoom, 아래 줄 [끈 안내 모두 되살리기]에 잡힘). 예전 기록(제목만)은 no_room */
  function dropLines(c) {
    const ds = (c.img && c.img.dropped || []).map(x => typeof x === 'string' ? { title: x, reason: 'no_room' } : x), out = [];
    for (const [reason, key, txt, tip] of [['person_in_ref', 'arDropPerson', 'arDropPerson', 'tip.arDropPerson'], ['no_room', 'arDropRoom', 'arDropped', 'tip.arDropped']]) {
      const list = ds.filter(x => x.reason === reason).map(x => x.title); if (!list.length || noteHidden(key)) continue;
      out.push('<p class="sub" data-tip="' + esc(t(tip)) + '">' + esc(t(txt, { list: list.join(', ') })) + ' <label data-tip="' + esc(t('tip.noteOff')) + '" style="white-space:nowrap"><input type="checkbox" data-once="' + key + '"> ' + esc(t('note.off')) + '</label></p>');
    }
    return out.join('');
  }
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
    if (busy) return;
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    const total = emptyCuts().length, per = est('image'), free = status.paid ? total : (status.left || MAX).image || 0;
    const can = Math.min(total, free, per ? Math.floor((status.credits ?? 0) / per) : total);
    if (!total) return;
    if (can <= 0) return dry('image');
    if (can < total) return modal(t('drawAllT'), '<p>' + esc(t('drawAllLimit', { n: can, total })) + '</p><div class="row">' + btn('drawAllGo:' + can, t('drawAllGo', { n: can }), 'primary', t('tip.drawAllGo'), per * can) + '</div>');
    costAsk('drawAllGo:' + can, t('drawAllGo', { n: can }), per * can);
  }
  const cutName = k => t('cutN', { n: +k + 1 });
  const drawAllGo = n => seqGo('drawAll', emptyCuts().slice(0, n), drawOne, cutName);
  // 여러 개를 차례로 만들기 (모든 그림 그리기·시트 전체·컷 그림 전체 다시): 진행은 단추 글자에 n/전체
  let lastSeq = null;
  async function seqGo(key, list, one, name) {
    if (busy || !list.length) return;
    const failed = [];
    busy = key; allProg = { n: 0, total: list.length }; render();
    for (const k of list) {
      allProg.n++; render();
      try { const r = await one(k); if (r && r.lite) status = { ...status, ...r.lite }; saved = false; keep(); }
      catch (e) {
        // 무료량·크레딧·로그인·시트 없음은 다음 컷도 같으니 멈추고 알린다. 그 밖의 실패는 건너뛰고 끝에 모아 알린다
        if (e && ['no_auth', 'lite_limit', 'no_credits', 'trial_full', 'lite_full', 'lite_sheet_missing', 'lite_denied', 'lite_human'].includes(e.code) || clSheetErr(e)) { busy = ''; allProg = null; render(); refresh(); return fail(e); }
        failed.push(k);
      }
    }
    busy = ''; allProg = null; render(); refresh();
    if (failed.length) { lastSeq = { key, list: failed, one, name }; modal(t('drawAllT'), '<p>' + esc(t('drawAllFailed', { list: failed.map(name).join(', ') })) + '</p><div class="row">' + btn('retrySeq', t('retryFailed'), 'primary', t('tip.retryFailed')) + '</div>', 'err'); }
  }
  // ---- [AI 다시 만들기]: 단계 전체를 같은 입력(아이디어·앞 단계 결과)으로 새로. 누르기 전에 가운데 창으로 확인, 무료 한도·크레딧 규칙은 그대로 ----
  const redoCuts = () => work.scenes[ep].cuts.map((c, ci) => String(ci)).filter(k => !(multiOf() && +k > 0));
  const redoCost = k => k === 'outline' ? est('outline') : k === 'cast' ? est('sheet') * work.people.length : k === 'conti' ? est('conti') : k === 'novel' ? est('novel') : k === 'draw' ? est('image') * redoCuts().length : filmCost(work.scenes[ep] && work.scenes[ep].cuts[filmCi(work.scenes[ep])]);
  function redoAsk(k) {
    if (busy) return;
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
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
    if (k === 'draw') return seqGo('redo:draw', redoCuts(), drawOne, cutName);
    if (k === 'film' && filmCi(work.scenes[ep]) >= 0) return doFilm(String(filmCi(work.scenes[ep])));
  }
  // 목차 다시: 아이디어(시놉시스)·형식 그대로 다시 만든다. 뒤 단계(시트·콘티·그림)는 지우지 않고 같은 자리·같은 이름에 남긴다
  // keepText: 처음 [AI 목차 만들기](12-26 시안: 캐릭터 시트를 먼저 볼 수 있음) — 작가가 먼저 적거나 찾은 인물의 소개·외모와 시트 없는 인물도 그대로 둔다
  async function redoOutline(keepText) {
    // 12-29 PC buildOutlinePrompt처럼 먼저 만든 인물 목록(charStory)으로 목차를 짠다: 인물을 함께 보낸다
    const cast = work.people.filter(p => p.name.trim()).map(p => ({ name: p.name, bio: p.bio || '', look: p.look || '' }));
    const r = await liteCall('/v1/lite/outline', { synopsis: work.synopsis, mode: work.mode, lang: prefs.lang, ...(cast.length ? { people: cast } : {}), requestId: reqId() }), old = work;
    work = { ...old, title: r.title || old.title, style: r.style || old.style || '', multi: old.mode === 2 && !!r.multi,
      scenes: (r.scenes || r.episodes).map((e, i) => ({ heading: '', novel: '', cuts: [], ...(old.scenes[i] || {}), title: e.title, summary: e.summary })),
      people: [...(r.people || []).map(p => { const o = old.people.find(x => x.name === p.name); return { name: p.name, bio: (keepText && o && o.bio) || p.bio || '', look: (keepText && o && o.look) || p.look || '', sheet: o ? o.sheet : null, ...(o && o.mk ? { mk: o.mk } : {}), ...(o && o.cloud ? { cloud: o.cloud } : {}) }; }), ...old.people.filter(o => (o.sheet || keepText && o.name.trim()) && !(r.people || []).some(p => p.name === o.name))] };
    if (ep >= work.scenes.length) ep = 0;
    return r;
  }
  // 무료 영상 1편을 다 쓴 뒤 (12-24 대표님 "남은 크레딧 써서 나머지 영상도 쓸건지 물어보고 쓰게해"): 서버가 lite_video로 알려 오면 남은 크레딧에서 쓸지 묻고, [만들기]면 useCredits로 다시 보낸다
  let filmKey = '';
  const doFilm = (k, pay = false) => run('film:' + k, async () => {
    filmKey = k;
    const { s, c, ci } = cutAt(k);
    // 12-26 검수 4: 이 컷 영상이 이미 접수돼 만드는 중이면 새로 주문하지 않고 그 작업을 다시 기다린다
    if (c.filmJob && c.filmJob.owner === me()) return filmResume(c, ep, true);
    // 12-26 검수 3: 여러 컷 영상은 빈 컷을 먼저 거르고 고른 엔진 한도(컷 수 6~고른 초)와 견준다. 넘으면 보내기 전에 안내(서버도 자르지 않고 돌려줌)
    const valid = s.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()), multi = multiOf() && valid.length >= 2, sec = multi ? multiSec(valid) : vsecOf(c), shotMax = Math.max(6, sec);
    if (multi && valid.length > shotMax) { modal(t('multiMaxT'), '<p>' + esc(t('multiMax', { n: valid.length, max: shotMax })) + '</p><div class="row">' + btn('engines', t('eng.open'), 'primary', t('tip.engOpen'), 0, 'gear') + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>'); return null; }
    // 여러 컷 영상 (12-25 대표님 "여러 컷을 한 씬에 담아서"): 첫 컷 그림을 첫 장면으로, 이 씬의 컷들(shots)을 서버가 멀티샷 엔진으로 영상 하나에
    const r = await liteCall('/v1/lite/video', { work: ctxWork(), scene: s.heading || s.title, cut: cutBody(c, true), ...(multi ? { shots: valid.map(x => cutBody(x, true)) } : {}), assetId: c.img.assetId, sheets: sheetsFor(), near: nearFor(ci), ...vidBody(sec), ...(pay ? { useCredits: true } : {}), requestId: reqId() });
    // 접수 즉시 작업 번호를 작품·컷·계정과 함께 저장(끊기거나 앱을 닫아도 다시 열면 이어받음). 응답의 multi·shots·seconds·engine을 그대로 남긴다
    c.filmJob = { jobId: r.jobId, owner: me(), at: Date.now(), multi: !!r.multi, shots: r.shots || 1, src: srcOf(c, sec), ...(r.seconds ? { seconds: r.seconds } : {}), ...(r.engine ? { engine: r.engine } : {}) }; keep();
    return filmResume(c, ep, true, r.lite);
  });
  // 영상 작업 기다리기: 인터넷이 잠깐 끊겨도 같은 작업 번호로 다시 묻는다. 실패로 끝나면 번호를 지우고(크레딧은 서버가 돌려줌) 다시 만들 수 있게
  async function filmResume(c, sceneAt, show, lite) {
    const job = c.filmJob; if (!job || filmLive.has(job.jobId)) { if (show) modal(t('filmWait'), '<p>' + t('filmWaitBody') + '</p><p><i class="busy"></i></p>'); return null; }
    filmLive.add(job.jobId);
    if (show) modal(t('filmWait'), '<p>' + t('filmWaitBody') + '</p><p><i class="busy"></i></p>');
    try {
      let j;
      for (let miss = 0; ; miss++) {
        try { j = await A.waitJob(job.jobId); break; }
        catch (e) {
          if (e && e.code === 'network' && miss < 60) { await new Promise(r => setTimeout(r, 5000)); continue; }
          if (e && (e.code === 'network' || e.code === 'timeout')) throw e; // 번호는 남김: 다시 열거나 [만드는 중]을 누르면 이어받음
          if (c.filmJob === job) { delete c.filmJob; keep(); } throw e; // 실패·없는 작업
        }
      }
      if (c.film && c.film.assetId) c.filmHist = [c.film, ...(c.filmHist || [])].slice(0, 5); // 지난 영상도 지우지 않고 컷마다 5개까지(결과 모아 보기에서 다시 볼 수 있게)
      c.film = { assetId: j.assetId, type: 'video/mp4', multi: job.multi, shots: job.shots, at: Date.now(), ...(job.src ? { src: job.src } : {}), ...(job.seconds ? { seconds: job.seconds } : {}), ...(job.engine ? { engine: job.engine } : {}) };
      if (c.filmJob === job) delete c.filmJob;
      saved = false; keep();
      if (show) setTimeout(() => play(c), 0); else if (!$('dlg').open) render();
      return { lite: j.lite || lite };
    } finally { filmLive.delete(job.jobId); }
  }
  // 앱을 다시 열면 이 계정의 기다리던 영상 작업을 이어받는다
  function resumeFilms() {
    if (!work || work.example || !A.signed()) return;
    work.scenes.forEach((sc, si) => sc.cuts.forEach(c => { if (c.filmJob && c.filmJob.owner === me() && !filmLive.has(c.filmJob.jobId)) filmResume(c, si, false).then(() => refresh(), () => { if (!$('dlg').open) render(); }); }));
  }
  // 씬에서 가장 나중에 만든 영상의 컷 번호 (없으면 -1)
  const filmCi = sc => { let k = -1; (sc ? sc.cuts : []).forEach((c, i) => { if (c.film && (k < 0 || (c.film.at || 0) >= (sc.cuts[k].film.at || 0))) k = i; }); return k; };
  async function play(c) {
    if (!c || !c.film) { const sc = work.scenes[ep], k = filmCi(sc); c = k >= 0 ? sc.cuts[k] : null; }
    if (!c || !c.film) return;
    modal(t('filmTitle'), '<div class="movie"><video controls autoplay playsinline data-tip="' + esc(t('tip.video')) + '"></video></div>');
    try { const u = await A.assetUrl(c.film.assetId); const v = $('dlg').querySelector('video'); if (v) v.src = u; } catch (e) { fail(e); }
  }


  // ==== 12-26 L3 [AI 끝까지 만들기]: 빈 자리만 차례로 채운다(시트 → 목차 → 콘티 → 그림 → 영상, 소설은 본문). 무료량·크레딧이 모자라면 그 자리에서 멈추고 [AI 이어서 만들기]로 이어 간다 ====
  let autoRun = null; // { stop, n, total, failed }
  function autoPlan() {
    const out = [], vid = work.mode === 2, guess = sc => sc.count > 0 ? sc.count : 4;
    if (!work.people.length) out.push({ kind: 'chars', cost: est('outline') }); // 12-29 PC 차례: 인물 → 시트 → 목차
    work.people.forEach((p, i) => { if (!hasSheet(p) && p.name.trim() && ((p.bio || '').trim() || (p.look || '').trim())) out.push({ kind: 'sheet', i, cost: est('sheet') }); });
    if (!work.scenes.length) out.push({ kind: 'outline', cost: est('outline') });
    work.scenes.forEach((sc, si) => {
      if (work.mode === 1) { if (!(sc.novel || '').trim()) out.push({ kind: 'novel', si, cost: est('novel') }); return; }
      const multi = multiOf();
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
    if (busy || !gate()) return;
    autoRun = { stop: false, n: 0, total: autoPlan().length, failed: [] }; // total은 어림(콘티 전 씬의 컷 수는 짐작) work.auto = { at: Date.now() }; busy = 'auto'; render();
    let stopped = null;
    try {
      for (let guard = 0; guard < 400; guard++) {
        if (autoRun.stop) { stopped = 'user'; break; }
        const step = autoPlan().find(x => !x.guess && !autoRun.failed.some(f => f.kind === x.kind && f.si === x.si && f.ci === x.ci && f.i === x.i));
        if (!step) break;
        autoRun.n++; if (step.si !== undefined) ep = step.si; render();
        try {
          let r;
          if (step.kind === 'chars') { r = await charsOne(); if (!work.people.length) autoRun.failed.push({ kind: 'chars', code: 'empty' }); } // 아무도 못 만들면 되풀이하지 않고 다음 단계로
          else if (step.kind === 'sheet') r = await sheetOne(step.i);
          else if (step.kind === 'outline') r = await redoOutline(true);
          else if (step.kind === 'novel') r = await novelOne(step.si);
          else if (step.kind === 'conti') r = await contiOne(step.si);
          else if (step.kind === 'draw') { if (step.ci < 0) continue; ci = step.ci; r = await drawOne(String(step.ci)); }
          else if (step.kind === 'film') { if (step.ci < 0) continue; ci = step.ci; filmKey = String(step.ci); r = await filmOne(step.si, step.ci); }
          if (r && r.lite) status = { ...status, ...r.lite }; saved = false; keep();
        } catch (e) {
          if (e && (STOP_CODES.includes(e.code) || clSheetErr(e))) { stopped = e; break; }
          autoRun.failed.push({ kind: step.kind, si: step.si, ci: step.ci, i: step.i, code: e && e.code || '' });
        }
      }
    } finally {
      const failed = autoRun.failed; busy = ''; autoRun = null;
      if (stopped || failed.length || autoPlan().length) work.auto = { at: Date.now(), paused: true }; else delete work.auto;
      keep(); render(); refresh();
      if (stopped && stopped !== 'user') fail(stopped);
      else if (failed.length) modal(t('auto.title'), '<p>' + esc(t('auto.failed', { n: failed.length })) + '</p><ul class="steps">' + failed.slice(0, 8).map(f => '<li>' + esc(stepName(f)) + (f.code ? ' · ' + esc(f.code) : '') + '</li>').join('') + '</ul><div class="row">' + btn('autoGo', t('retryFailed'), 'primary', t('tip.retryFailed')) + btn('close', t('close'), '', t('tip.close')) + '</div>', 'err');
      else if (stopped === 'user') modal(t('auto.title'), '<p>' + esc(t('auto.stopped')) + '</p>');
      else if (!work.auto) modal(t('auto.title'), '<p>' + esc(t('auto.done')) + '</p>', '', 'autoDone');
    }
  }
  const stepName = f => f.kind === 'chars' ? t('aiChars') : f.kind === 'sheet' ? t('sheetMake') + ' · ' + (work.people[f.i] || {}).name : f.kind === 'outline' ? t('makeOutline') : t('sceneN', { n: f.si + 1 }) + ' · ' + (f.kind === 'conti' ? t('contiMake') : f.kind === 'novel' ? t('novelMake') : (f.kind === 'draw' ? t('drawMake') : t('filmMake')) + ' · ' + t('cutN', { n: f.ci + 1 }));
  // 끝까지 만들기의 영상 한 편: 창 없이 접수 → 작업 번호 저장 → 기다림 (doFilm과 같은 서버 길·같은 확인)
  async function filmOne(si, at) {
    const s = work.scenes[si], c = s.cuts[at];
    if (c.filmJob && c.filmJob.owner === me()) return filmResume(c, si, false);
    const valid = s.cuts.filter(x => String(x.text || '').trim() || String(x.line || '').trim()), multi = multiOf() && valid.length >= 2, sec = multi ? multiSec(valid) : vsecOf(c);
    if (multi && valid.length > Math.max(6, sec)) throw Object.assign(new Error(t('multiMax', { n: valid.length, max: Math.max(6, sec) })), { code: 'lite_too_many_shots' });
    const r = await liteCall('/v1/lite/video', { work: ctxWork(), scene: s.heading || s.title, cut: cutBody(c, true), ...(multi ? { shots: valid.map(x => cutBody(x, true)) } : {}), assetId: c.img.assetId, sheets: sheetsFor(), near: nearFor(at), ...vidBody(sec), requestId: reqId() });
    c.filmJob = { jobId: r.jobId, owner: me(), at: Date.now(), multi: !!r.multi, shots: r.shots || 1, src: srcOf(c, sec), ...(r.seconds ? { seconds: r.seconds } : {}), ...(r.engine ? { engine: r.engine } : {}) }; keep();
    return filmResume(c, si, false, r.lite);
  }
  // ---- 씬 영상 이어 붙이기 (롱테이크): 이 씬 컷 영상을 차례로 한 파일로. 브라우저 안에서만(서버·크레딧 없음), 저장·공유 ----
  let joinStop = false, joined = null; // joined: { scene, url, blob, ext }
  const sceneFilms = sc => (sc ? sc.cuts : []).filter(c => c.film && c.film.assetId);
  async function joinScene() {
    const sc = work.scenes[ep], list = sceneFilms(sc);
    if (list.length < 2) return modal(t('join.title'), '<p>' + esc(t('join.need')) + '</p>');
    joinStop = false;
    const prog = (i, n) => { const p = $('joinProg'); if (p) p.textContent = t('join.prog', { i, n }); };
    modal(t('join.title'), '<p>' + esc(t('join.body', { n: list.length })) + '</p><p><i class="busy"></i> <span id="joinProg">' + esc(t('join.prep')) + '</span></p><div class="row">' + btn('joinStop', t('auto.stop'), 'solid', t('tip.joinStop')) + '</div>');
    try {
      const urls = []; for (const c of list) urls.push(await A.assetUrl(c.film.assetId));
      const out = await S.join(urls, prog, () => joinStop);
      if (!out) return $('dlg').open && $('dlg').close();
      if (joined && joined.url) URL.revokeObjectURL(joined.url);
      joined = { scene: ep, blob: out.blob, ext: out.ext, url: URL.createObjectURL(out.blob) };
      joinShow();
    } catch (e) { fail(e && e.code ? e : Object.assign(new Error(t('err.join_failed')), { code: 'join_failed' })); }
  }
  const joinName = () => N.safe(work.title) + '_' + t('sceneN', { n: joined.scene + 1 }).replace(/\s+/g, '') + '.' + joined.ext;
  function joinShow() {
    if (!joined) return;
    const share = navigator.canShare && navigator.canShare({ files: [new File([joined.blob], joinName(), { type: joined.blob.type })] });
    modal(t('join.title'), '<div class="movie"><video controls playsinline src="' + joined.url + '" data-tip="' + esc(t('tip.video')) + '"></video></div><p class="detail">' + esc(t('join.note')) + '</p><div class="row">' + btn('joinSave', t('join.save'), 'primary', t('tip.joinSave'), 0, 'save') + (share ? btn('joinShare', t('join.share'), 'solid', t('tip.joinShare')) : '') + '</div>', 'wide');
  }
  function joinSave() { if (!joined) return; const a = document.createElement('a'); a.href = joined.url; a.download = joinName(); document.body.append(a); a.click(); a.remove(); }
  async function joinShare() { if (!joined) return; try { await navigator.share({ files: [new File([joined.blob], joinName(), { type: joined.blob.type })], title: work.title }); } catch (e) { if (e && e.name !== 'AbortError') fail(e); } }

  // ==== 12-26 L4 ====
  // 이전 콘티 되돌리기: AI 콘티 다시·말로 고치기·컷 빼기 전에 그 씬 컷 목록을 10개까지 남긴다(그림·영상 연결도 함께)
  const clone = x => JSON.parse(JSON.stringify(x));
  function snap(sc, why) { if (!sc || !sc.cuts || !sc.cuts.length) return; sc.hist = [{ at: Date.now(), why, cuts: clone(sc.cuts) }, ...(sc.hist || [])].slice(0, 10); }
  const when = at => { const d = new Date(at), z = n => String(n).padStart(2, '0'); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
  function histShow() {
    const sc = work.scenes[ep], list = (sc && sc.hist) || [];
    if (!list.length) return modal(t('hist.title'), '<p>' + esc(t('hist.none')) + '</p>');
    modal(t('hist.title'), '<p class="sub">' + esc(t('hist.body')) + '</p><div class="menu">' + list.map((h, n) => btn('histBack:' + n, esc(when(h.at) + ' · ' + t('hist.why.' + h.why) + ' · ' + t('cutsN', { n: h.cuts.length })), 'solid', t('tip.histBack'), 0, 'left')).join('') + '</div>');
  }
  function histBack(n) { const sc = work.scenes[ep], h = sc && sc.hist && sc.hist[n]; if (!h) return; const cuts = clone(h.cuts); snap(sc, 'restore'); sc.cuts = cuts; picked.clear(); ci = Math.min(ci, Math.max(0, cuts.length - 1)); saved = false; keep(); render(); modal(t('hist.title'), '<p>' + esc(t('hist.done')) + '</p>', '', 'histDone'); }
  // 고른 컷만 [AI 말로 고치기]: 장면·연출·대사·샷·무빙·시간만 고친다(인물 이름·시트·잠근 컷은 그대로). 앞뒤를 견주고 고른 뒤에만 바꾸며, 바꾼 뒤에도 되돌릴 수 있다
  const picked = new Set();
  let revised = null; // { scene, at: [컷 번호], cuts: [새 컷 칸] }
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
    busy = 'revise'; render();
    try {
      const r = await liteCall('/v1/lite/revise', { work: ctxWork(), scene: { n: ep + 1, title: sc.title, summary: sc.summary, heading: sc.heading || '' }, cuts: list.map(i => ({ i, ...cutBody(sc.cuts[i], vid), dir: sc.cuts[i].dir || '' })), ask, requestId: reqId() });
      if (r && r.lite) status = { ...status, ...r.lite };
      const got = (r.cuts || []).filter(x => x && list.includes(x.i));
      busy = ''; render(); refresh();
      if (!got.length) return modal(t('revise.title'), '<p>' + esc(t('revise.empty')) + '</p>');
      revised = { scene: ep, cuts: got.map(x => ({ i: x.i, text: String(x.text ?? sc.cuts[x.i].text ?? ''), dir: S.pickStrip(String(x.dir ?? sc.cuts[x.i].dir ?? '')), line: String(sc.cuts[x.i].line ?? ''), /* 스크립트 2.0: 대사 원문·화자는 그대로(돌아온 대사는 버림) */ ...(S.SHOTS.includes(x.shot) ? { shot: x.shot } : {}), ...(S.MOVES.includes(x.move) ? { move: x.move } : {}), ...(+x.sec > 0 ? { sec: Math.round(+x.sec) } : {}) })) };
      reviseCompare();
    } catch (e) {
      busy = ''; render();
      if (e && (e.status === 404 || e.code === 'not_found' || e.code === 'http_404')) return modal(t('revise.title'), '<p>' + esc(t('revise.soon')) + '</p>' + pcLink());
      fail(e);
    }
  }
  function reviseCompare() {
    const sc = work.scenes[revised.scene], row = (k, a, b) => (a || '') === (b || '') ? '' : '<tr><th>' + esc(t(k)) + '</th><td>' + esc(a || '-') + '</td><td><em>' + esc(b || '-') + '</em></td></tr>';
    const body = revised.cuts.map(x => { const c = sc.cuts[x.i] || {}; return '<h3>' + esc(t('cutN', { n: x.i + 1 })) + '</h3><table class="cmp"><thead><tr><th></th><th>' + esc(t('revise.before')) + '</th><th>' + esc(t('revise.after')) + '</th></tr></thead><tbody>' +
      (row('f.text', c.text, x.text) + row('f.dir', c.dir, x.dir) + (x.shot ? row('f.shot', S.pickOf(c, S.groupOf(x.shot)) && t('shot.' + S.pickOf(c, S.groupOf(x.shot))), t('shot.' + x.shot)) : '') + (x.move ? row('f.move', c.move && t('move.' + c.move), t('move.' + x.move)) : '') + (x.sec ? row('f.sec', String(S.secOf(c)), String(x.sec)) : '') || '<tr><td colspan="3">' + esc(t('v.same')) + '</td></tr>') + '</tbody></table>'; }).join('');
    modal(t('revise.cmp'), body + '<p class="detail">' + esc(t('revise.keepNote')) + '</p><div class="row">' + btn('reviseApply', t('revise.apply'), 'primary', t('tip.reviseApply')) + btn('close', t('revise.drop'), '', t('tip.reviseDrop')) + '</div>', 'wide');
  }
  function reviseApply() {
    if (!revised) return; const sc = work.scenes[revised.scene]; if (!sc) return;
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
      if (c.img && (c.img.assetId || c.img.local)) out.push({ ...base, kind: 'image', ref: c.img });
      [c.film, ...(c.filmHist || [])].forEach((f, h) => { if (f && f.assetId) out.push({ ...base, kind: 'video', ref: f, old: h > 0 }); });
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
  let retry = null; // { key, fn }

  // 저장(클라우드)·PC로 이어 하기(.ndc 묶음)
  async function files() {
    const out = N.textFiles(work);
    for (const a of N.assetNames(work)) { if (!a.id) continue; const b = await A.assetBlob(a.id); out.push({ path: N.pathOf(a), bytes: new Uint8Array(await b.arrayBuffer()) }); }
    return out;
  }
  async function save() {
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>');
    busy = 'save'; shell();
    try {
      const res = await A.cloudSave(work.cloud, work.title, await files()), cf = res.conflicts || []; delete res.conflicts; work.cloud = res; saved = true; keep(); busy = ''; shell();
      // 12-26 검수 2: 다른 기기에서 같은 파일을 고쳤으면 원본·사본 경로를 나눠 알린다(가운데 창)
      const left = Object.keys(res.pend || {}), fix = left.length ? '<div class="row">' + btn('cloudResolve', t('conflictFix'), 'solid', t('tip.conflictFix')) + '</div>' : '';
      if (cf.length) return modal(t('conflictT'), '<p>' + esc(t('conflictBody')) + '</p><ul>' + cf.map(x => '<li>' + esc(x.kept === 'mine' ? t('conflictMine', { path: x.path, copy: x.savedAs || '' }) : x.kept === 'server' && !x.savedAs ? t('conflictServer', { path: x.path }) : t('conflictCopy', { path: x.path, copy: x.savedAs || '' })) + '</li>').join('') + '</ul><p class="detail">' + esc(t('conflictHold')) + '</p>' + fix, 'err');
      if (left.length) return modal(t('savedT'), '<p>' + t('savedBody') + '</p><p class="detail">' + esc(t('conflictLeft', { n: left.length })) + '</p>' + fix);
      modal(t('savedT'), '<p>' + t('savedBody') + '</p>', '', 'saved');
    }
    catch (e) { busy = ''; shell(); fail(e); }
  }
  async function download() {
    busy = 'download';
    try {
      const fs = work.example ? N.textFiles(work) : await files(), root = N.safe(work.title) + '/';
      const blob = N.zip(fs.map(f => ({ path: root + f.path, bytes: f.bytes })));
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = N.safe(work.title) + '.zip'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      busy = ''; modal(t('dlDone'), '<p>' + esc(t('dlDoneBody', { file: N.safe(work.title) + '.zip', n: fs.length })) + '</p>' + pcLink(), '', 'dlDone');
    } catch (e) { busy = ''; fail(e); }
  }

  /* ---- 나도컷에 올리기 (12-27 대표님 "응, 만들어", 총괄26·영상·새해 담당 1227). AI·크레딧 없음, 서버에 이미 있는 /v1/pub/* 길만 씀(PC 나도보드 게시와 같은 길) ----
     웹툰: 컷 그림 → 폭 800px WebP 조각(컷 하나 = 조각 하나) + 대사는 말풍선 글자 층(layer, 나도컷이 글자로 그리고 영어 번역은 서버가 함)
     소설: 본문 ndc(medium novel) / 영상: 컷 영상 + 첫 그림 ndc(medium video). 작품은 처음 한 번 만들고(work.pub.id) 뒤로는 같은 작품에 화를 더함.
     등급은 일반(all)만(라이트는 19 작품을 다루지 않음), 유료 구간은 무료 그대로. 정책·그림 검사는 서버 자동 검사만(새로 막는 검사 없음), 답은 가운데 창 */
  const PUB_SITE = 'https://nadocut.com/webtoon/';
  let pubPend = null; // 검토 확인(needs_ack) 뒤 다시 보낼 것
  const pubHex = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('');
  async function pubWebp(blob) { // 폭 800px WebP (나도컷 결정 2026-12-02). 줄이지 못하면 그대로
    try {
      const bm = await createImageBitmap(blob), h = Math.max(1, Math.round(bm.height * 800 / bm.width)), cv = document.createElement('canvas'); cv.width = 800; cv.height = h;
      cv.getContext('2d').drawImage(bm, 0, 0, 800, h); const out = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      return { blob: out && out.size ? out : blob, h };
    } catch { return { blob, h: 1200 }; }
  }
  async function pubPut(blobs) { // 없는 것만 올림 → { 해시: 'assets/<해시>.<ext>' }
    const hs = await Promise.all(blobs.map(pubHex)), paths = {};
    const { missing = [] } = await A.call('POST', '/v1/pub/blobs/missing', { hashes: [...new Set(hs)] });
    for (let i = 0; i < blobs.length; i++) {
      const h = hs[i]; if (paths[h]) continue;
      if (!missing.includes(h)) { paths[h] = 'assets/' + h + '.' + N.extOf(blobs[i].type || ''); continue; }
      pubStage('send', t('pub.step', { i: i + 1, n: blobs.length }));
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
  const pubMedium = () => work.mode === 1 ? 'novel' : work.mode === 2 ? 'video' : 'webtoon';
  const pubFirst = () => { for (const sc of work.scenes) for (const c of sc.cuts) if (c.img && (c.img.assetId || c.img.local)) return c.img; return null; };
  const pubCoverHtml = () => { const m = pubMedium(), f = m === 'novel' ? null : pubFirst(); return m === 'novel' ? '<p class="sub pubcover">' + esc(t('pub.noCover')) + '</p>' : f ? '<div class="pubcover">' + imgEl(f, 'pubart', t('pub.coverAlt')) + '<small>' + esc(t('pub.autoCover')) + '<br>' + esc(t('pub.coverFirst')) + '</small></div>' : ''; };
  const pubSum = x => '<div class="pubcover">' + (pubMedium() === 'novel' ? '' : (f => f ? imgEl(f, 'pubart', t('pub.coverAlt')) : '')(pubFirst())) + '<div><b>' + esc(x.wTitle) + '</b>' + esc(t('pub.sumLine', { pen: x.wPen, n: x.n, ep: x.epT })) + '<br><small>' + esc(t('pub.scope')) + '</small></div></div>';
  function pubAsk(again) {
    if (!work || !work.scenes.length) return modal(t('pubT'), '<p>' + esc(t('pub.empty')) + '</p>', 'err');
    if (!gate()) return;
    const p = work.pub || {}, sc = work.scenes[ep] || work.scenes[0], d = again && pubDraft || {}, m = pubMedium();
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
  function pubStage(k, extra = '') {
    const x = pubPend || pubDraft; if (!x) return;
    const steps = ['prep', 'send', 'check'].map((s, i) => { const at = ['prep', 'send', 'check'].indexOf(k); return '<li class="' + (i < at ? 'done' : i === at ? 'now' : '') + '">' + esc(t('pub.st.' + s)) + (i === at && extra ? ' · ' + esc(extra) : '') + '</li>'; }).join('');
    modal(t('pub.going'), '<div role="status">' + pubSum(x) + '<ol class="pubsteps">' + steps + '</ol><p class="detail">' + esc(t('pub.stayNote')) + '</p></div>');
  }
  async function pubGo() {
    if (busy || !work || !pubValid()) return;
    const v = id => { const x = $(id); return x ? x.value.trim() : ''; }, p = work.pub || {};
    const title = p.id ? '' : v('pubTitle').slice(0, 60), pen = p.id ? '' : v('pubPen').slice(0, 20), n = Math.round(+v('pubN')), epT = v('pubEpT').slice(0, 60) || work.title;
    pubDraft = { title, pen, n: String(n), epT, rights: true, wTitle: p.id ? p.title || work.title : title, wPen: p.id ? p.pen || prefs.pubPen || '' : pen };
    if (!p.id) { prefs.pubPen = pen; savePrefs(); }
    busy = 'pub'; pubPend = null; pubStage('prep');
    try {
      const medium = pubMedium();
      let body, cover = '';
      if (medium === 'novel') {
        if (!work.scenes.some(e => (e.novel || '').trim())) throw { pubEmpty: true };
        body = { title: epT, ndc: N.episode(work).replace(/^episode: 1$/m, 'episode: ' + n) };
      } else if (medium === 'webtoon') {
        const cuts = work.scenes.flatMap(sc => sc.cuts).filter(c => c.img && c.img.assetId); if (!cuts.length) throw { pubEmpty: true };
        const pics = []; for (const c of cuts) pics.push(await pubWebp(await A.assetBlob(c.img.assetId)));
        const paths = await pubPut(pics.map(x => x.blob)); cover = paths[0];
        const b = []; cuts.forEach((c, s) => String(c.line || '').split(/\n+/).map(pubSay).filter(Boolean).slice(0, 6).forEach((tx, k) => {
          const H = pics[s].h; b.push({ s, x: k % 2 ? 560 : 240, y: Math.min(H - 50, 70 + k * 110), bw: 440, bh: 90, t: tx.slice(0, 500) });
        }));
        body = { title: epT, images: paths, ...(b.length ? { layer: { v: 1, lang: 'ko', w: 800, b } } : {}), text: cuts.map(c => c.line || '').join('\n').slice(0, 100000) };
      } else {
        const list = []; work.scenes.forEach((sc, si) => sc.cuts.forEach((c, ci) => { if (c.img || (c.film && c.film.assetId)) list.push({ si, ci, c }); })); if (!list.length) throw { pubEmpty: true };
        let ndc = N.episode(work).replace(/^episode: 1$/m, 'episode: ' + n).replace(/^medium: short$/m, 'medium: video');
        for (const x of list) {
          const name = '1화_' + (x.si + 1) + '-' + (x.ci + 1) + '_결과', blobs = [];
          if (x.c.img) blobs.push((await pubWebp(await A.assetBlob(x.c.img.assetId))).blob);
          if (x.c.film && x.c.film.assetId) blobs.push(await A.assetBlob(x.c.film.assetId));
          const got = await pubPut(blobs); let k = 0;
          if (x.c.img) { const at = got[k++]; if (!cover) cover = at; ndc = ndc.split('](' + N.pathOf({ name, ref: x.c.img }) + ')').join('](' + at + ')'); }
          if (x.c.film && x.c.film.assetId) ndc = ndc.split('](' + N.pathOf({ name, ref: { type: x.c.film.type || 'video/mp4' } }) + ')').join('](' + got[k] + ')');
        }
        body = { title: epT, ndc };
      }
      pubPend = { ...pubDraft, body, n, medium, title, pen, cover, at: Date.now() };
      await pubSend(false);
    } catch (e) { busy = ''; shell(); pubFail(e); }
  }
  // 접수가 애매할 때(연결 끊김): 내 나도컷 목록에서 이미 올라갔는지 먼저 보고, 같은 작품·회차를 겹쳐 만들지 않음
  async function pubCheck(x) {
    let mine; try { mine = await A.call('GET', '/v1/pub/mine'); } catch { return 'unknown'; }
    const ws = (mine && mine.works) || [];
    if (!(work.pub && work.pub.id)) { const w = ws.find(w => w.title === x.title && w.pen === x.pen && w.medium === x.medium && !(w.episodes || []).length); if (w) { work.pub = { id: w.id, n: 0, title: x.title, pen: x.pen }; keep(); } }
    const w = work.pub && work.pub.id && ws.find(w => w.id === work.pub.id), e = w && (w.episodes || []).find(e => +e.n === +x.n && (+e.updatedAt || 0) >= x.at - 120000);
    return e ? 'posted' : 'not';
  }
  function pubDone(x) {
    work.pub = { ...work.pub, n: Math.max(work.pub.n || 0, x.n) }; keep(); pubPend = null; pubDraft = null; busy = ''; shell();
    modal(t('pub.doneT'), '<div role="status">' + pubSum(x) + '<p>' + esc(t('pub.done', { title: x.wTitle, n: x.n })) + '</p></div><div class="row pubfoot">' + btn('close', t('pub.back'), '', t('tip.pubBack')) + '<a class="btn primary" href="' + esc(PUB_SITE + '#' + work.pub.id + '--' + x.n) + '" target="_blank" rel="noopener" data-tip="' + esc(t('tip.pubOpen')) + '">' + esc(t('pub.open')) + '</a></div>');
    fillAssets();
  }
  async function pubSend(ack) {
    const x = pubPend; if (!x) return; busy = 'pub';
    try {
      if (!work.pub || !work.pub.id) {
        pubStage('check', t('pub.makingWork'));
        const j = await A.call('POST', '/v1/pub/works', { rights: true, title: x.title, pen: x.pen, synopsis: (work.synopsis || '').slice(0, 500), rating: 'all', ai: true, lang: 'ko', medium: x.medium, ...(x.cover ? { cover: x.cover } : {}), ...(ack ? { ack: true } : {}) });
        work.pub = { id: j.id, n: 0, title: x.title, pen: x.pen }; keep();
      }
      pubStage('check', t('pub.sending'));
      await A.call('PUT', '/v1/pub/works/' + work.pub.id + '/episodes/' + x.n, { ...x.body, ...(ack ? { ack: true } : {}) });
      pubDone(x);
    } catch (e) {
      if (e && e.code === 'network') { pubStage('check', t('pub.checking')); if (await pubCheck(x) === 'posted') return pubDone(x); }
      busy = ''; shell(); pubFail(e);
    }
  }
  async function pubRetry() { // [다시 시도]: 올린 파일·작품은 그대로 두고 남은 것만
    const x = pubPend; if (!x) return pubAsk(true); if (busy) return;
    busy = 'pub'; pubStage('check', t('pub.checking'));
    const s = await pubCheck(x); busy = '';
    if (s === 'posted') return pubDone(x);
    return pubSend(false);
  }
  function pubFail(e) {
    if (e && e.pubEmpty) return modal(t('pubT'), '<p>' + esc(t('pub.empty')) + '</p>', 'err');
    if (e && e.code === 'needs_ack' && pubPend) return modal(t('pub.ackT'), '<p>' + esc(e.message || t('pub.ackT')) + '</p><div class="row pubfoot">' + btn('close', t('cancel'), '', t('tip.cancel')) + btn('pubAck', t('pub.ackGo'), 'primary', t('tip.pubAck')) + '</div>', 'err');
    if (e && (e.code === 'forbidden' && !(work.pub && work.pub.id) || e.code === 'no_auth')) return modal(t('pub.failT'), '<p>' + esc(t('pub.relogin')) + '</p>' + btn('pubRelogin', t('pub.reloginGo'), 'primary', t('tip.pubRelogin')), 'err');
    if (e && (e.code === 'not_found' || e.code === 'forbidden') && work.pub && work.pub.id) { work.pub = null; pubPend = null; keep(); return modal(t('pub.failT'), '<p>' + esc(t('pub.gone')) + '</p>', 'err'); }
    const why = e && e.code === 'network' ? t('pub.netWhy') : e && e.message && e.message !== e.code ? e.message : t('pub.failWhy'); // 서버 답(정책·등급·하루 한도 등)은 서버 글 그대로
    const x = pubPend || pubDraft;
    return modal('<span class="puberr">' + esc(t('pub.failT')) + '</span>', (x && x.wTitle ? pubSum(x) : '') + '<p>' + esc(why) + '</p><p class="detail">' + esc(t('pub.keepNote')) + '</p><div class="row pubfoot">' + btn('pubEdit', t('pub.edit'), '', t('tip.pubEdit')) + (pubPend ? btn('pubRetry', t('pub.retry'), 'primary', t('tip.pubRetry')) : '') + '</div>', 'err');
  }

  // ---- 새 작품: 시놉시스·형식만으로 작업실을 연다 (AI·크레딧 없음, 12-26 시안 '캐릭터 시트로 이동은 무료') ----
  function begin(sure) {
    if (!syn.trim()) return modal(t('synNeedT'), '<p>' + t('synNeed') + '</p>' + btn('example', t('exampleOpen'), '', t('tip.example')));
    if (!sure && work && !work.example && (work.scenes.length || work.people.length)) return modal(t('newWork'), '<p>' + esc(t('beginAsk', { title: work.title })) + '</p><div class="row">' + btn('begin!', t('beginGo'), 'primary', t('tip.beginGo')) + btn('close', t('cancel'), '', t('tip.cancel')) + '</div>');
    work = { mode, title: t('newWork'), style: '', synopsis: syn.trim(), multi: false, scenes: [], people: [], film: null };
    ep = 0; pi = 0; ci = 0; selected = ''; page = 1; saved = false; keep(); render(false); scrollTo(0, 0);
  }
  // AI 일을 누르기 전 공통 확인: 진행 중이면 막고, 예시 작품·로그인 전이면 가운데 창
  function gate() {
    if (busy) return false;
    if (work && work.example) { modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back'))); return false; }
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
  const redoBtn = k => btn('redo:' + k, busy === 'redo:' + k && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('redo.' + k), 'solid', t('tip.redo.' + k), redoCost(k));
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
  const CL_MD = p => /(^|\/)(작품설정|setting)\.md$/i.test(p) || /(^|\/)character\.md$/i.test(p);
  const clDir = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
  const clNorm = p => { const out = []; for (const s of String(p).split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); };
  const CL_FORM = /^####[ \t]+(?:(?:변신|모습|form|transformation)[ \t]*[:：][ \t]*)?(.*?)\s*$/i;
  function clParse(text, md) {
    const out = [], lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'), pics = s => [...String(s).matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map(x => x[1]);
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
        if (ps.length) { if (/^(시트|sheet)$/i.test(k)) cur.sheets.push(...ps); else if (!cur.ai) cur.ai = ps[0]; return; }
        if (/^(외모|look)$/i.test(k)) cur.look = m[2].trim();
        else if (cur === ch && m[2].trim() && /^(역할|나이|특징|성격|소개|role|age|traits?|personality|bio)$/i.test(k)) ch.bio += (ch.bio ? ' / ' : '') + k + ': ' + m[2].trim(); // 소개 칸(PC 역할·나이·특징·성격): 외모 줄이 없을 때 서버가 bio로 씀
        return;
      }
      if (cur === ch && line.trim() && !/^\s*([-*]\s|<!--|!\[|#)/.test(line)) ch.bio += (ch.bio ? ' / ' : '') + line.trim(); // 라이트가 쓰는 소개(목록 아닌 줄)
      if (/^\s*[-*]\s+!\[[^\]]*\]\(([^)]+)\)\s*$/.test(line) && !cur.ai) cur.ai = pics(line)[0];
    });
    for (const x of out.flatMap(c => [c, ...c.forms])) { if (!x.sheets.length && x.ai) x.sheets.push(x.ai); x.sheets = x.sheets.map(p => clNorm(clDir(md) + p)); }
    return out;
  }
  const clFile = (id, h) => A.call('GET', '/v1/cloud/works/' + id + '/files/' + h, undefined, { blob: true });
  const clHash = (o, p) => { const f = o.files[p] || o.files[(() => { try { return decodeURI(p); } catch { return p; } })()]; return f && f.h; };
  async function clList() {
    if (!A.signed()) { cloud = null; return clPaint(); }
    busy = 'cloud'; clPaint();
    try { const r = await A.call('GET', '/v1/cloud'); cloud = { works: (r.works || []).filter(w => String(w.rating) !== '19'), used: r.used || 0, quota: r.quota || 0, open: null }; }
    catch (e) { busy = ''; if (e && e.code === 'no_auth') { cloud = null; return clPaint(); } return fail(e); }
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
    if (!A.signed()) { cloud = null; return clPaint(); }
    busy = 'cloud'; clPaint();
    try {
      if (!cloud) { const r = await A.call('GET', '/v1/cloud'); cloud = { works: (r.works || []).filter(w => String(w.rating) !== '19'), used: r.used || 0, quota: r.quota || 0, open: null }; }
      const w = cloud.works.find(x => x.name === CL_SYN), out = [];
      if (w) { const files = (await A.call('GET', '/v1/cloud/works/' + w.id)).files || {};
        for (const p of Object.keys(files).filter(p => /^[^/]+\.md$/i.test(p))) { try { out.push({ ...synSplit(await (await clFile(w.id, files[p].h)).text()), at: files[p].t || 0 }); } catch { } } }
      cloud.syns = out.filter(x => x.title).sort((a, b) => b.at - a.at);
    } catch (e) { busy = ''; if (e && e.code === 'no_auth') { cloud = null; return clPaint(); } return fail(e); }
    busy = '';
    const when = n => n ? new Date(n).toLocaleString(prefs.lang === 'en' ? 'en' : 'ko', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    modal(t('cl.synT'), '<p class="sub">' + esc(t('cl.synWhy')) + '</p>' + (cloud.syns.length ? '<div class="menu cllist">' + cloud.syns.map((x, i) => { const first = x.text === x.title ? '' : x.text.split('\n').find(l => l.trim()) || '';
      return btn('clSynUse:' + i, '<b>' + esc(x.title) + '</b><small>' + esc([when(x.at), first.slice(0, 80)].filter(Boolean).join(' · ')) + '</small>', 'solid', t('tip.clSynUse')); }).join('') + '</div>' : '<p>' + esc(t('cl.synNone')) + '</p>') +
      '<div class="row">' + btn('clWorks', t('cl.back'), 'solid', t('tip.clBack'), 0, 'left') + '</div>', 'wide cloud');
  }
  function clSynUse(i) {
    const x = cloud && cloud.syns && cloud.syns[i]; if (!x) return;
    syn = (x.text === x.title ? x.title : x.title + '\n' + x.text).slice(0, 4000); page = -1; if (work && work.example) work = loadSaved(); // 공식 대본 예시 시작(startFrom)과 같게: 지금 작품은 그대로
    if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0);
  }
  async function clOpen(id) {
    const w = cloud && cloud.works.find(x => x.id === id); if (!w) return;
    if (w.name === CL_SYN) return clSynList(); // 시놉시스 보관함은 메모 목록으로
    busy = 'cloud'; clPaint();
    try {
      const r = await A.call('GET', '/v1/cloud/works/' + id), files = r.files || {}, mds = {};
      for (const p of Object.keys(files).filter(CL_MD).sort()) mds[p] = await (await clFile(id, files[p].h)).text();
      cloud.open = { id, name: r.name || w.name, rev: r.rev, files, mds, people: Object.entries(mds).flatMap(([p, s]) => clParse(s, p)) };
      if (!cloud.open.people.length) { const xs = await clSheetsOf(w, files), all = cloud.sheets || (cloud.sheets = []); cloud.open.sheets = xs.map(x => all.find(y => y.h === x.h) || (all.push(x), x)); } // 12-27 '나도메모 공유받은 시트'·보관함처럼 '## 캐릭터' 칸이 없는 작품도 시트를 보여 줌
    } catch (e) { busy = ''; clPaint(); return fail(e); }
    busy = ''; clPaint();
  }
  // 12-27 클라우드 '캐릭터 시트' 목록: 작품과 상관없이 내 클라우드의 모든 시트(작품설정·캐릭터 시트 보관함 <인물>/character.md·나도메모 공유받은 시트 sheets/*.json). 썸네일은 볼 때만 받음
  const CL_VAULT = '캐릭터 시트 보관함', CL_MEMO = '나도메모 공유받은 시트', CL_IMG = /\.(png|jpe?g|webp)$/i;
  async function clSheetsOf(w, files) {
    const out = [], put = (path, name, look, src) => { const f = files[path] || files[clNorm(path)]; if (!f || !CL_IMG.test(path) || out.some(x => x.h === f.h)) return; out.push({ id: w.id, work: w.name, path: files[path] ? path : clNorm(path), h: f.h, name: String(name || '').trim().slice(0, 40) || t('charUnnamed'), look: String(look || '').trim().slice(0, 400), src }); };
    for (const p of Object.keys(files).filter(p => /^sheets\/[^/]+\.json$/i.test(p))) { // 나도메모 공유받은 시트
      let j = {}; try { j = JSON.parse(await (await clFile(w.id, files[p].h)).text()); } catch { }
      put(j.img || Object.keys(files).find(q => q !== p && q.startsWith(p.replace(/\.json$/i, '.'))) || '', j.who || j.tag || j.title, j.look, 'memo');
    }
    for (const p of Object.keys(files).filter(CL_MD).sort()) {
      let tx = ''; try { tx = await (await clFile(w.id, files[p].h)).text(); } catch { continue; }
      const ppl = clParse(tx, p);
      for (const c of ppl) for (const x of [c, ...c.forms]) if (x.sheets[0]) put(x.sheets[0], x === c ? c.name : c.name + ' · ' + x.name, x.look || c.look, w.name === CL_VAULT ? 'vault' : 'work');
      if (!ppl.length && /(^|\/)character\.md$/i.test(p)) { // 보관함 <인물>/character.md에 '## 캐릭터' 칸이 없을 때: 폴더 이름·외모 줄·같은 폴더 그림
        const dir = clDir(p), look = (/^\s*[-*]\s*(?:외모|look)\s*[:：]\s*(.+)$/im.exec(tx) || [])[1], pic = (/!\[[^\]]*\]\(([^)\s]+)\)/.exec(tx) || [])[1];
        put(pic ? clNorm(dir + pic) : Object.keys(files).find(q => q.startsWith(dir) && !q.slice(dir.length).includes('/') && CL_IMG.test(q)) || '', dir.replace(/\/$/, '').split('/').pop().replace(/_\d+$/, ''), look, 'vault');
      }
    }
    if (w.name === CL_VAULT) for (const p of Object.keys(files)) { const m = /^([^/.][^/]*)\/[^/]+$/.exec(p); if (m && CL_IMG.test(p)) put(p, m[1].replace(/_\d+$/, ''), '', 'vault'); }
    return out;
  }
  async function clSheetList() {
    if (!A.signed()) { cloud = null; return clPaint(); }
    busy = 'cloud'; clPaint();
    try {
      if (!cloud) { const r = await A.call('GET', '/v1/cloud'); cloud = { works: (r.works || []).filter(w => String(w.rating) !== '19'), used: r.used || 0, quota: r.quota || 0, open: null }; }
      const all = [];
      for (const w of cloud.works) { let files = {}; try { files = (await A.call('GET', '/v1/cloud/works/' + w.id)).files || {}; } catch { continue; } for (const x of await clSheetsOf(w, files)) if (!all.some(y => y.h === x.h)) all.push(x); }
      cloud.sheets = all; cloud.tab = 'sheets'; cloud.open = null;
    } catch (e) { busy = ''; if (e && e.code === 'no_auth') { cloud = null; return clPaint(); } return fail(e); }
    busy = ''; clPaint();
  }
  const clSheetCard = (x, i) => '<div class="box clsheet"><img class="art clthumb" alt="' + esc(x.name) + '" data-clw="' + esc(x.id) + '" data-cl="' + esc(x.h) + '" loading="lazy"><b>' + esc(x.name) + '</b><small>' + esc(x.src === 'memo' ? t('cl.srcMemo') : x.src === 'vault' ? t('cl.srcVault') : x.work) + '</small>' +
    (work && !work.example ? btn('clUse:' + i, t('cl.use'), 'solid', t('tip.clUse')) : '') + '</div>';
  function clUseAsk(i) {
    const x = cloud && cloud.sheets && cloud.sheets[i]; if (!x || !work || work.example) return;
    modal(t('cl.useT', { name: x.name }), '<p class="sub">' + esc(t('cl.useWhy')) + '</p><div class="menu">' + work.people.map((p, j) => btn('clUseTo:' + i + ':' + j, esc(p.name || t('charUnnamed')) + (hasSheet(p) ? ' <small>' + esc(t('cl.useSwap')) + '</small>' : ''), 'solid', t('tip.clUseTo'))).join('') +
      btn('clUseTo:' + i + ':new', t('cl.useNew'), 'primary', t('tip.clUseNew'), 0, 'plus') + '</div><div class="row">' + btn('clSheets', t('cl.back2'), 'solid', t('tip.clBack')) + '</div>');
  }
  function clUseTo(i, j) {
    const x = cloud && cloud.sheets && cloud.sheets[i]; if (!x || !work || work.example) return;
    const ref = { work: x.id, path: x.path, h: x.h, name: x.name, look: x.look };
    let p;
    if (j === 'new') { if (work.people.length >= 12) return modal(t('cl.useT', { name: x.name }), '<p>' + esc(t('cl.useFull')) + '</p>', 'err'); let nm = x.name, n = 2; while (work.people.some(q => q.name === nm)) nm = x.name + ' ' + n++; p = { name: nm, bio: '', look: x.look, sheet: null, cloud: ref }; work.people.push(p); pi = work.people.length - 1; }
    else { p = work.people[+j]; if (!p) return; p.cloud = ref; if (!(p.look || '').trim() && x.look) p.look = x.look; pi = +j; } // 예전 시트 그림(p.sheet)은 그대로 둠
    saved = false; keep(); page = 1; if ($('dlg').open) $('dlg').close(); render(true);
  }
  const clSize = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + 'GB' : n >= 1048576 ? Math.round(n / 1048576) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
  function clPaint() {
    let body;
    if (!A.signed()) body = '<p>' + esc(t('cl.needLogin')) + '</p>' + btn('login', t('googleStart'), 'primary', t('tip.login'));
    else if (busy === 'cloud') body = '<p class="sub">' + esc(t('cl.loading')) + '</p>';
    else if (!cloud) body = '<p class="sub">' + esc(t('cl.loading')) + '</p>';
    else if (cloud.tab === 'sheets' && !cloud.open) body = clTabs() + '<div class="row"><small class="grow">' + esc(t('cl.sheetsN', { n: (cloud.sheets || []).length })) + '</small>' + btn('clSheets', t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' +
      ((cloud.sheets || []).length ? '<div class="clsheets">' + cloud.sheets.map(clSheetCard).join('') + '</div>' : '<p class="sub">' + esc(t('cl.noSheets')) + '</p>') + '<p class="detail">' + esc(t('cl.sheetsNote')) + '</p>';
    else if (!cloud.open) body = clTabs() + '<div class="row"><small class="grow">' + esc(t('cl.used', { used: clSize(cloud.used), quota: clSize(cloud.quota) })) + '</small>' + btn('clList', t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' +
      (cloud.works.length ? '<div class="menu cllist">' + cloud.works.map(w => btn('clOpen:' + w.id, '<b>' + esc(w.name) + '</b><small>' + esc(t('cl.when', { d: w.updatedAt ? new Date(w.updatedAt).toLocaleString(prefs.lang === 'en' ? 'en' : 'ko', { dateStyle: 'medium', timeStyle: 'short' }) : '-' })) + ' · ' + esc(clSize(w.size || 0)) + '</small>', 'solid', t('tip.clOpen'))).join('') + '</div>' : '<p class="sub">' + esc(t('cl.empty')) + '</p>') +
      '<p class="detail">' + esc(t('cl.note')) + '</p>';
    else {
      const o = cloud.open, pic = (p, alt) => { const h = clHash(o, p); return h ? '<img alt="' + esc(alt) + '" data-cl="' + esc(h) + '">' : '<span class="blank">' + esc(t('cl.noPic')) + '</span>'; };
      body = '<div class="row">' + btn('clBack', t('cl.back'), 'solid', t('tip.clBack'), 0, 'left') + '<b class="grow">' + esc(o.name) + '</b>' + btn('clOpen:' + o.id, t('cl.reload'), 'solid', t('tip.clReload')) + '</div>' +
        (o.people.length ? '<div class="clpeople">' + o.people.map((p, i) => '<div class="box clperson"><div class="row"><h3 class="grow">' + esc(p.name) + '</h3>' + (p.sheets.length ? btn('clForm:' + i, t('cl.form'), 'primary', t('tip.clForm'), est('sheet')) : '') + '</div>' +
          (p.sheets.length ? pic(p.sheets[0], p.name) : '<p class="sub">' + esc(t('cl.noSheet')) + '</p>') +
          (p.forms.length ? '<div class="clforms">' + p.forms.map(f => '<figure>' + (f.sheets.length ? pic(f.sheets[0], p.name + ' · ' + f.name) : '<span class="blank">' + esc(t('cl.noPic')) + '</span>') + '<figcaption>' + esc(t('cl.formOf', { name: f.name })) + '</figcaption></figure>').join('') + '</div>' : '') + '</div>').join('') + '</div>'
          : (o.sheets && o.sheets.length ? '<div class="clsheets">' + o.sheets.map(x => clSheetCard(x, (cloud.sheets || []).indexOf(x))).join('') + '</div>' : '<p class="sub">' + esc(t('cl.noPeople')) + '</p>'));
    }
    modal(t('cl.title'), body, 'wide cloud');
    clFill(); document.querySelectorAll('img[data-clw]').forEach(clThumb);
  }
  function clFill() {
    const o = cloud && cloud.open; if (!o) return;
    document.querySelectorAll('img[data-cl]').forEach(el => { const h = el.dataset.cl, key = o.id + ':' + h;
      if (!clUrls.has(key)) clUrls.set(key, clFile(o.id, h).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(e => { clUrls.delete(key); throw e; }));
      clUrls.get(key).then(u => { el.src = u; }, () => { el.replaceWith(Object.assign(document.createElement('span'), { className: 'blank', textContent: t('img.gone') })); }); });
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
    if (busy) return; if (!A.signed()) return clPaint();
    const basePath = p.sheets[0], baseHash = basePath && clHash(o, basePath); if (!baseHash) return modal(t('cl.title'), '<p>' + esc(t('cl.noSheet')) + '</p>');
    if (!(p.look || '').trim() && !(p.bio || '').trim()) return modal(t('cl.formT', { name: p.name }), '<p>' + esc(t('cl.noLook')) + '</p>' + btn('clBackOpen', t('cl.toWork'), 'primary', t('tip.clBack'))); // 서버는 외모나 소개 하나는 있어야 받음: 보내기 전에 알림(크레딧 안 듦)
    busy = 'clForm'; modal(t('cl.formT', { name: p.name }), '<p class="sub">' + esc(t('cl.making')) + '</p>');
    try {
      const r = await liteCall('/v1/lite/sheet-form', { person: { name: p.name, look: p.look || '', bio: (p.bio || '').slice(0, 300) }, form: { name: fname, outfit }, base: { work: o.id, path: basePath, hash: baseHash }, lang: prefs.lang, ...engBody('sheet'), requestId: reqId() });
      if (r && r.lite) status = { ...status, ...r.lite };
      const blob = await A.assetBlob(r.assetId), bytes = await blob.arrayBuffer(), ext = /png/.test(blob.type) ? 'png' : /jpe?g/.test(blob.type) ? 'jpg' : 'webp';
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
      busy = ''; refresh(); await clOpen(o.id);
      modal(t('cl.formT', { name: p.name }), '<p>' + esc(kept ? t('cl.formConflict') : t('cl.formDone', { name: fname })) + '</p>' + btn('clBackOpen', t('cl.toWork'), 'primary', t('tip.clBack')));
    } catch (e) {
      busy = '';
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
    if (k === 'clSheets') return clSheetList(); // 12-27 클라우드 캐릭터 시트 목록
    if (k === 'clWorks') { if (cloud) { cloud.tab = 'works'; cloud.open = null; } return cloud ? clPaint() : clList(); }
    if (k === 'clUse') return clUseAsk(+v);
    if (k === 'clUseTo') { const [, i, j] = raw0.split(':'); return clUseTo(+i, j); }
    if (k === 'clDrop') { const p = work && work.people[+v]; if (p && p.cloud) { delete p.cloud; saved = false; keep(); render(true); } return; } // 클라우드 시트 빼기(예전 시트 그림이 있으면 그것으로)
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
      case 'login': return A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { switchWork(); render(); refresh(); adoptLegacy(); }, e => fail(e));
      case 'logout': keep(); cloud = null; return A.logout().then(() => { cloud = null; status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; switchWork(); render(); });
      case 'lang': prefs.lang = prefs.lang === 'ko' ? 'en' : 'ko'; savePrefs(); if (work && work.example) work = example(); break;
      case 'tips': prefs.tips = !prefs.tips; savePrefs(); hideTip(); break;
      case 'notesBack': prefs.hideNotes = {}; savePrefs(); break;
      case 'mode': mode = i; break;
      case 'wmode': work.mode = i; saved = false; keep(); break;
      case 'begin': return begin(sure);
      case 'resume': { const at = prefs.at || {}; mode = work.mode; page = at.page >= 0 && at.page <= 4 ? at.page : work.scenes.length ? 3 : 1; ep = Math.min(at.ep || 0, Math.max(0, work.scenes.length - 1)); ci = at.ci || 0; pi = at.pi || 0; return render(false); }
      case 'example': window.LiteArchive?.stop(); work = example(); mode = 0; page = 3; ep = 0; ci = 1; pi = 0; selected = ''; return render(false);
      case 'back': window.LiteArchive?.stop(); page = -1; syn = ''; if (work && work.example) work = loadSaved(); return render(false);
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
      case 'filmPay': return doFilm(v, true);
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
      case 'resPlay': { const x = resultItems()[i]; if (x) { modal(t('filmTitle'), '<div class="movie"><video controls autoplay playsinline data-tip="' + esc(t('tip.video')) + '"></video></div>'); A.assetUrl(x.ref.assetId).then(u => { const vv = $('dlg').querySelector('video'); if (vv) vv.src = u; }, fail); } return; }
      case 'rate': { const [, n2, v2] = a.split(':'), x = resultItems()[+n2]; if (x) { x.ref.rate = x.ref.rate === +v2 ? 0 : +v2; saved = false; keep(); shell(); } return resultsShow(); }
      case 'retryLast': { const r0 = retry; retry = null; return r0 ? run(r0.key, r0.fn) : null; }
      case 'retrySeq': { const l = lastSeq; lastSeq = null; return l ? seqGo(l.key, l.list, l.one, l.name) : null; }
      case 'autoGo': return autoGo();
      case 'autoStop': if (autoRun) { autoRun.stop = true; render(); } return;
      case 'join': return joinScene();
      case 'joinStop': joinStop = true; return;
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
    saved = false; keep(); shell(); soft();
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
  document.addEventListener('click', e => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; return; } const b = e.target.closest('[data-action]'); if (b && !b.disabled) { hideTip(); action(b.dataset.action); return; } if (e.target.closest('select,input,textarea,label')) return; const r = e.target.closest('tr[data-row]'); if (r) { hideTip(); action('cut:' + r.dataset.row); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlg').open && opened) render(false); }); // 아래 창 닫기(고친 글은 그대로)
  addEventListener('scroll', hideTip, { passive: true });
  addEventListener('resize', () => { if (page === 4) render(); });
  addEventListener('beforeunload', e => { if (!saved && work && !work.example && A.signed()) { e.preventDefault(); e.returnValue = ''; } });

  render(); refresh(); setTimeout(newVer, 1500); setTimeout(resumeFilms, 800); adoptLegacy();
  if (new URLSearchParams(location.search).has('install')) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(installAsk, installEvt ? 0 : 1200); }
})();
