// 나도보드 라이트 화면 (시안팀 확정 시안 lite.js 12-24의 배치·동작을 실제 서버 연결로)
// 이 파일에는 프롬프트·스킬 규칙·첨부 순서가 없다. AI 일은 모두 서버 /v1/lite/* (나도 AI 관문)가 한다.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const A = window.LiteApi, N = window.LiteNdc, M = window.LiteMap;
  const PREF = 'nado-lite-prefs', WORK = 'nado-lite-work';
  const prefs = (() => { try { return { lang: 'ko', tips: true, ...JSON.parse(localStorage.getItem(PREF)) }; } catch { return { lang: 'ko', tips: true }; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { } };
  const t = (k, v) => { let s = (window.I18N[prefs.lang] || {})[k] ?? window.I18N.ko[k] ?? k; if (v) for (const x in v) s = s.replaceAll('{' + x + '}', v[x]); return s; };

  // ---- 상태 ----
  const MAX = { novel: 10, image: 10, video: 1, credits: 400 };
  let status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; // 로그인 전에는 시안처럼 무료량 전체를 보인다
  // 라이트 AI 부르기: 아직 체험을 받지 않았으면 사람 확인 토큰을 함께 보낸다(서버가 필요할 때만 확인, 12-24 총괄23 ④)
  const liteCall = async (path, b) => A.call('POST', path, status.started ? b : { ...b, turnstile: await A.human() });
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
  const loadSaved = () => { try { return upgrade(JSON.parse(localStorage.getItem(WORK))); } catch { return null; } };
  { const w = loadSaved(); if (w) { work = w; mode = w.mode; syn = w.synopsis; } }
  const keep = () => { if (work && !work.example) try { localStorage.setItem(WORK, JSON.stringify(work)); } catch { } };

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

  // ---- 그림 ----
  const imgEl = (ref, cls = '', alt = '') => ref && ref.local ? '<div role="img" aria-label="' + esc(alt) + '" class="art" style="background-image:url(' + ref.local + ')"></div>'
    : ref && ref.assetId ? '<div role="img" aria-label="' + esc(alt) + '" class="art ' + cls + '" data-asset="' + esc(ref.assetId) + '"></div>' : '';
  function fillAssets() {
    document.querySelectorAll('[data-asset]').forEach(el => A.assetUrl(el.dataset.asset).then(u => { el.style.backgroundImage = 'url(' + u + ')'; }, () => { el.classList.add('placeholder'); el.textContent = t('img.gone'); }));
  }

  // ---- 버튼·말풍선 (철칙 1: 모든 버튼에 이름+사용법, 브라우저 title 대신 data-tip) ----
  const btn = (a, label, cls = '', tip = '', est = 0) => '<button data-action="' + a + '" class="' + cls + '" data-tip="' + esc(tip || label) + '"' + (busy && busy === a ? ' disabled' : '') + '>' + (busy && busy === a ? '<i class="busy"></i> ' : '') + label + (est ? ' <span class="est">· ' + esc(t('est', { n: est })) + '</span>' : '') + '</button>';
  const est = k => status.prices && status.prices[k] ? status.prices[k] : 0;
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
  function fail(e) {
    if (e && e.code === 'lite_limit' && e.why && (e.why.reason === 'lite_video' || e.why.reason === 'lite_video_credits') && filmKey) {
      if (e.lite) status = { ...status, ...e.lite }; shell();
      const w = e.why, have = w.credits ?? status.credits ?? 0, price = w.price || est('video');
      if (w.reason === 'lite_video_credits' || have < price) return modal(t('filmPayT'), '<p>' + esc(t('filmShort', { short: w.short || Math.max(0, price - have), have, price })) + '</p>', 'err');
      return modal(t('filmPayT'), '<p>' + esc(t('filmAsk', { have, price })) + '</p><div class="row">' + btn('filmPay:' + filmKey, t('filmPayGo'), 'primary', t('tip.filmPayGo'), price) + btn('close', t('filmPayNo'), '', t('tip.filmPayNo')) + '</div>');
    }
    if (e && (e.code === 'lite_limit' || e.code === 'no_credits' || e.code === 'trial_full' || e.code === 'lite_full')) { if (e.lite) status = { ...status, ...e.lite }; shell(); return e.code === 'trial_full' || e.code === 'lite_full' ? modal(t('err.title'), '<p>' + esc(t('err.' + e.code)) + '</p>', 'err') : dry(e.why && e.why.kind); }
    if (e && e.code === 'no_auth') { render(); return modal(t('err.title'), '<p>' + esc(t('err.no_auth')) + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err'); }
    if (e && e.code === 'lite_denied' && e.why && e.why.reason === 'trial_human') e.code = 'lite_human'; // 사람 확인만 못 한 경우는 다시 하면 된다
    if (e && e.code === 'lite_sheet_missing') { render(); const who = (e.why && e.why.names || []).join(', '); return modal(t('err.title'), '<p>' + esc(t('err.lite_sheet_missing').replace('{who}', who)) + '</p>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')), 'err'); }
    const msg = t('err.' + (e && e.code)) !== 'err.' + (e && e.code) ? t('err.' + e.code) : (e && e.message && e.message !== e.code ? e.message : t('err.general'));
    const refund = e && e.why && e.why.refund === 'refunded' ? '<p>' + esc(t('err.refunded')) + '</p>' : '';
    modal(t('err.title'), '<p>' + esc(msg) + '</p>' + refund + (e && e.code ? '<p class="detail">' + esc(e.code + (e.why && e.why.reason ? ' · ' + e.why.reason : '')) + '</p>' : ''), 'err');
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

  // ---- 위쪽 줄·남은 무료량 ----
  function shell() {
    $('actions').innerHTML = (standalone() ? '' : btn('install', t('install'), '', t('tip.install'))) + (A.signed() ? btn('save', saved ? t('saved') : t('save'), '', t('tip.save')) + btn('pc', t('toPc'), 'primary', t('tip.toPc')) : btn('login', t('googleLogin'), '', t('tip.login')));
    const L = status.left || MAX, cr = status.credits ?? MAX.credits;
    $('balance').innerHTML = '<strong>' + t('left') + '</strong>' + [['novel', L.novel, MAX.novel], ['image', L.image, MAX.image], ['video', L.video, MAX.video], ['credits', cr, MAX.credits]].map(([k, v, m], i) =>
      '<span data-tip="' + esc(t('tip.left.' + k)) + '" tabindex="0">' + t('kind.' + k) + '<b>' + v + '</b>/' + m + (i === 3 ? '<span class="bar"><i style="width:' + Math.max(0, Math.min(100, v / m * 100)) + '%"></i></span>' : '') + '</span>').join('');
  }
  async function refresh() {
    if (!A.signed()) return;
    try { const s = await A.call('GET', '/v1/lite/status'); status = s; shell(); } catch (e) { if (e.code === 'no_auth') render(); }
  }

  // ---- 시작 화면 ----
  function start() {
    const media = [t('m.webtoon'), t('m.novel'), t('m.video')];
    return '<section class="hero"><div><div class="tag">' + t('brandLite') + '</div><h1>' + t('hero') + '</h1><p>' + t('heroSub') + '</p><div class="form"><label>' + t('synLabel') + '<textarea id="syn" placeholder="' + esc(t('synPh')) + '" data-tip="' + esc(t('tip.syn')) + '">' + esc(syn) + '</textarea></label><div>' + t('mediaLabel') + '<div class="choices">' +
      media.map((m, i) => btn('mode:' + i, m, mode === i ? 'on' : '', t('tip.mode' + i))).join('') + '</div></div>' +
      (A.signed() ? btn('make', t('makeOutline'), 'primary', t('tip.make'), est('outline')) : btn('login', t('googleStart'), 'primary', t('tip.login'))) +
      '<div id="gsi" hidden></div>' + (work && !work.example ? btn('resume', t('resume', { title: esc(work.title) }), 'text', t('tip.resume')) : '') +
      '</div></div><button class="poster" data-action="example" data-tip="' + esc(t('tip.example')) + '"><span class="art"></span><span class="caption"><em>' + t('exampleTag') + '</em><strong>' + esc(window.LITE_EXAMPLE[prefs.lang === 'en' ? 'en' : 'ko'].title) + '</strong><span>' + t('exampleSub') + '</span><span class="link">' + t('exampleOpen') + '　→</span></span></button></section>';
  }

  // ---- 목차 ----
  const input = (key, v, multi = false, tip = '') => multi ? '<textarea aria-label="' + esc(t('a.edit')) + '" data-bind="' + key + '" data-tip="' + esc(tip || t('tip.editText')) + '">' + esc(v) + '</textarea>' : '<input aria-label="' + esc(t('a.title')) + '" data-bind="' + key + '" value="' + esc(v) + '" data-tip="' + esc(tip || t('tip.editTitle')) + '">';
  const chooseEp = () => '<select id="choose" aria-label="' + esc(t('a.ep')) + '" data-tip="' + esc(t('tip.chooseEp')) + '">' + work.scenes.map((e, i) => '<option value="' + i + '" ' + (ep === i ? 'selected' : '') + '>' + esc(t('epN', { n: i + 1 })) + ' ' + esc(e.title) + '</option>').join('') + '</select>';
  function outline() {
    // 무료 체험은 2씬까지 (12-24 대표님 "무료만 2화" → 12-25 씬, 서버가 정함). 이미 더 많은 씬으로 만든 작품은 그대로
    // 여러 컷 영상 작품(목차 AI가 시놉시스로 판단)이면 한 줄로 알린다
    return (status.paid ? '' : '<p class="detail" tabindex="0" data-tip="' + esc(t('tip.free2ep')) + '">' + esc(t('free2ep')) + '</p>') + (multiOf() ? '<p class="detail" tabindex="0" data-tip="' + esc(t('tip.multiOn')) + '">' + esc(t('multiOn')) + '</p>' : '') + redoBar('outline') + '<p>' + esc(work.synopsis) + '</p><div class="stack">' + work.scenes.map((e, i) => '<div class="box ep"><strong>' + esc(t('epN', { n: i + 1 })) + '</strong><div>' + input('ep' + i, e.title, false, t('tip.epTitle')) + input('sum' + i, e.summary, true, t('tip.epSum')) + '</div></div>').join('') +
      '<div class="gridbar"><small>' + t('outlineHint') + '</small>' + btn('go:1', t('toCast'), 'primary', t('tip.toCast')) + '</div></div>';
  }

  // ---- 캐릭터 ----
  function cast() {
    // 인물이 없어도 [캐릭터 만들기]·[AI 인물 다시 찾기] (12-24 대표님 '심해 출격': 목차를 고친 뒤 인물 다시 찾기)
    const castBar = '<div class="row">' + btn('addChar', t('charAdd'), work.people.length ? '' : 'primary', t('tip.charAdd')) + btn('refind', t('peopleRefind'), '', t('tip.peopleRefind'), est('outline')) + '</div><br>';
    if (!work.people.length) return '<p class="empty">' + t('noPeople') + '</p>' + castBar;
    return (work.people.some(p => p.sheet) ? redoBar('cast') : '') + castBar + '<p>' + t('castHint') + '</p><div class="duo">' + work.people.map((p, i) => '<section class="box char">' + (p.sheet ? imgEl(p.sheet, 'sheet', p.name) : '<div class="placeholder">' + t('noSheetYet') + '</div>') +
      input('cast' + i, p.name, false, t('tip.castName')) + input('bio' + i, p.bio, true, t('tip.castBio')) + input('look' + i, p.look || '', true, t('tip.castLook')) +
      btn('sheet:' + i, p.sheet ? t('sheetAgain') : t('sheetMake'), p.sheet ? '' : 'primary', t('tip.sheet'), est('sheet')) + '</section>').join('') + '</div><br>' + btn('go:2', t('toEp'), 'primary', t('tip.toEp'));
  }

  // ---- 씬 펼치기 (12-25 화 대신 씬: 씬 하나 = 컷 목록) ----
  const multiOf = () => !!(work && work.multi && work.mode === 2); // 여러 컷 영상 작품: 첫 컷만 그림, 그 그림으로 씬의 모든 컷을 영상 하나에
  const whoLine = c => (c.who || []).map(n => { const p = work.people.find(x => x.name === n); return esc(n) + ' ' + (p && p.sheet ? t('sheetAuto') : t('sheetNone')); }).join(' · ');
  function episode() {
    const e = work.scenes[ep], media = [t('m.webtoon'), t('m.novel'), t('m.video')], multi = multiOf() && e.cuts.length >= 2;
    let html = '<div class="gridbar">' + chooseEp() + '<small>' + media[work.mode] + ' · ' + esc(e.summary) + '</small></div><br>';
    // 단계 맨 위 [AI 다시 만들기] (12-24 대표님 "모든 과정에서 다시하기 버튼"): 이 씬의 소설, 또는 콘티·컷 그림 전체·영상
    const redos = work.mode === 1 ? (e.novel ? ['novel'] : []) : e.cuts.length ? ['conti', ...(e.cuts.some(c => c.img) ? ['draw'] : []), ...(work.film && work.film.scene === ep ? ['film'] : [])] : [];
    if (redos.length) html += redoBar(...redos);
    if (work.mode === 1) return html + '<div class="box stack">' + (e.novel ? '<textarea class="read" data-bind="novel' + ep + '" data-tip="' + esc(t('tip.novelText')) + '">' + esc(e.novel) + '</textarea>' : '<p>' + esc(e.summary) + '</p>') + btn('novel', e.novel ? t('novelAgain') : t('novelMake'), 'primary', t('tip.novel'), est('novel')) + '</div>';
    if (!e.cuts.length) return html + '<div class="box stack"><p>' + t('contiNeed') + '</p>' + btn('conti', t('contiMake'), 'primary', t('tip.conti'), est('conti')) + '</div>';
    // [AI 모든 그림 그리기] (12-24 대표님 "콘티 가장 위에 모든 그림 그리기 넣고"): 이 씬에서 그림이 없는 컷을 차례로 (여러 컷 영상은 첫 컷만)
    const todo = emptyCuts().length;
    if (todo || busy === 'drawAll') html += '<div class="row">' + btn('drawAll', busy === 'drawAll' && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('drawAll', { n: todo }), 'primary', t('tip.drawAll'), allProg ? 0 : est('image') * todo) + '</div><br>';
    if (multi) html += '<p class="detail" tabindex="0" data-tip="' + esc(t('tip.multiOn')) + '">' + esc(t('multiCuts', { n: e.cuts.length })) + '</p>';
    html += '<div class="stack"><h3 class="scene-h">' + esc(t('sceneN', { n: ep + 1 })) + (e.heading ? ' · ' + esc(e.heading) : '') + '</h3>';
    e.cuts.forEach((c, ci) => {
      const k = String(ci), shot = multi && ci > 0; // 여러 컷 영상의 둘째 컷부터는 영상 속 장면(그림 없음)
      html += '<article class="box cut">' + (c.img ? imgEl(c.img, '', t('cutN', { n: ci + 1 })) : '<div class="placeholder">' + esc(shot ? t('shotN', { n: ci + 1 }) : t('cutN', { n: ci + 1 })) + '</div>') + '<div><strong>' + esc(t('cutN', { n: ci + 1 })) + '</strong>　<small class="who">' + whoLine(c) + '</small>' + dropLines(c) +
        input('cut' + k, c.text, true, t('tip.cutText')) + (c.line !== undefined ? input('line' + k, c.line || '', false, t('tip.cutLine')) : '') + '<div class="row">' +
        (shot ? '' : btn('draw:' + k, c.img ? t('drawAgain') : t('drawMake'), c.img ? '' : 'primary', t('tip.draw'), est('image'))) +
        (c.img && work.mode !== 1 && !shot ? (multi ? btn('film:' + k, t('filmMulti'), 'primary', t('tip.filmMulti'), est('video')) : btn('film:' + k, t('filmMake'), 'primary', t('tip.film'), est('video'))) : '') + '</div></div></article>';
    });
    html += btn('conti', t('contiAgain'), '', t('tip.contiAgain'), est('conti')) + (work.film ? btn('play', t('filmPlay'), '', t('tip.play')) : '') + '</div>';
    return html;
  }

  // ---- 노드 지도 (보기와 고르기만, 7-0-3) ----
  function nodePreview() {
    const k = selected, e = work.scenes[ep] || { cuts: [] };
    let tag = '', body = '';
    if (k === 'work') { tag = t('map.work'); body = input('book', work.title) + input('syn', work.synopsis, true, t('tip.syn')); }
    else if (/^sc\d+$/.test(k)) { const i = +k.slice(2), x = work.scenes[i]; tag = t('map.ep', { n: i + 1 }); body = input('ep' + i, x.title, false, t('tip.epTitle')) + input('sum' + i, x.summary, true, t('tip.epSum')) + (work.mode === 1 ? '' : input('scene' + i, x.heading || '', false, t('tip.sceneHead')) + (!x.cuts.length ? btn('conti:' + i, t('contiMake'), '', t('tip.conti'), est('conti')) : '')); }
    else if (/^novel\d+$/.test(k)) { tag = t('map.novel'); body = '<h3>' + esc(t('map.novelText')) + '</h3>' + (e.novel ? input('novel' + ep, e.novel, true, t('tip.novelText')) : '<p>' + esc(e.summary) + '</p>') + btn('novel', e.novel ? t('novelAgain') : t('novelMake'), '', t('tip.novel'), est('novel')); }
    else if (/^place/.test(k)) { tag = t('map.place'); body = '<h3>' + esc(k.slice(5)) + '</h3><p>' + t('placeHint') + '</p>'; }
    else if (/^char\d+$/.test(k)) { const i = +k.slice(4), p = work.people[i]; tag = t('map.sheet'); body = (p.sheet ? imgEl(p.sheet, 'sheet', p.name) : '') + input('cast' + i, p.name, false, t('tip.castName')) + input('bio' + i, p.bio, true, t('tip.castBio')) + (window.LiteArchive ? window.LiteArchive.note(p) : '') + btn('sheet:' + i, p.sheet ? t('sheetAgain') : t('sheetMake'), '', t('tip.sheet'), est('sheet')); }
    else if (/^cut\d+$/.test(k)) { const ci = +k.slice(3), c = e.cuts[ci]; tag = t('cutN', { n: ci + 1 }); body = (c.img ? imgEl(c.img) : '') + '<h3>' + t('contiWord') + '</h3>' + input('cut' + ci, c.text, true, t('tip.cutText')) + (window.LiteArchive ? window.LiteArchive.note(c) : '') + (multiOf() && ci > 0 ? '' : btn('draw:' + ci, c.img ? t('drawAgain') : t('drawMake'), '', t('tip.draw'), est('image'))); }
    else return '<p>' + t('map.pick') + '</p>';
    return '<div class="gridbar"><em>' + esc(tag) + '</em>' + btn('hide', t('close'), 'close', t('tip.hide')) + '</div>' + body + btn('apply', t('apply'), 'primary', t('tip.apply'));
  }
  function map() {
    const r = M.render(work, { level, ep, selected }, t, esc);
    if (!r.keys.includes(selected)) selected = r.first || '';
    const r2 = M.render(work, { level, ep, selected }, t, esc);
    return '<div class="gridbar"><div class="row">' + [t('lv.work'), t('lv.ep'), t('lv.scene')].map((n, i) => btn('level:' + i, n, level === i ? 'on' : '', t('tip.level' + i))).join('') + '</div>' + (level ? chooseEp() : '') + '</div><p>' + t('mapHint') + '</p><div class="maplayout"><div class="scroll">' + r2.html + '</div><aside class="box" id="details">' + nodePreview() + '</aside></div>';
  }

  // ---- 그리기 ----
  function render() {
    shell();
    const tabs = [t('tab.outline'), t('tab.cast'), t('tab.ep'), t('tab.map')], media = [t('m.webtoon'), t('m.novel'), t('m.video')];
    if (page >= 0 && !work) page = -1;
    $('work').innerHTML = page < 0 ? start() : '<div class="gridbar"><h2>' + esc(work.title) + ' <em>' + media[work.mode] + '</em>' + (work.example ? ' <em>' + t('exampleTag') + '</em>' : '') + '</h2>' + (page === 4 ? btn('arBack', t('ar.backWork'), '', t('tip.arBack')) : btn('archive', t('ar.open'), '', t('tip.arOpen'))) + btn('back', t('toStart'), 'text', t('tip.back')) + '</div><nav class="nav">' + tabs.map((x, i) => btn('go:' + i, x, page === i ? 'on' : '', t('tip.tab' + i))).join('') + '</nav>' + (page === 4 ? '<div id="archive"></div>' : [outline, cast, episode, map][page]()) + '<br><div class="box gridbar"><small>' + t('pcOnly') + '</small>' + pcLink() + '</div>';
    $('foot').innerHTML = '<div>' + t('footNote') + '</div><div class="foot">' + btn('lang', prefs.lang === 'ko' ? 'English' : '한국어', '', t('tip.lang')) + btn('tips', prefs.tips ? t('tipsOff') : t('tipsOn'), '', t('tip.tips')) + (Object.keys(prefs.hideNotes || {}).length ? btn('notesBack', t('notesBack', { n: Object.keys(prefs.hideNotes).length }), '', t('tip.notesBack')) : '') + (A.signed() ? btn('logout', t('logout'), '', t('tip.logout')) : '') + '</div>';
    const br = document.querySelector('.brand'); br.innerHTML = '<i class="brandmark"></i> ' + t('brand') + ' <em>' + t('lite') + '</em>'; br.dataset.tip = t('tip.home');
    document.documentElement.lang = prefs.lang;
    document.title = t('docTitle');
    if (page === 4 && window.LiteArchive) window.LiteArchive.mount($('archive'), archCtx);
    fillAssets();
  }
  // 아카이브 화면에 넘기는 것 (archive.js). 작품 글은 바꾸지 않고 연결(arch)만 더한다
  const archCtx = {
    t, esc, lang: () => prefs.lang, work: () => work, noteHidden, noteSet, signed: () => A.signed(), fail: e => fail(e), rerender: () => render(),
    keep: () => { saved = false; keep(); shell(); },
    login: () => A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { render(); refresh(); }, e => fail(e)),
    startFrom: text => { syn = String(text).slice(0, 4000); page = -1; if (work && work.example) work = loadSaved(); render(); scrollTo(0, 0); } // 공식 대본 → 예시로 새 이야기 시작(지금 작품은 그대로)
  };

  // ---- 서버 AI 부르기 (모두 /v1/lite/*: 크레딧·개수는 서버가 세고 막는다) ----
  function ctxWork() { return { title: work.title, style: work.style || '', synopsis: work.synopsis, mode: work.mode, multi: multiOf(), people: work.people.map(p => ({ name: p.name, bio: p.bio, look: p.look || '', label: p.sheet && p.sheet.label || '' })), lang: prefs.lang }; }
  // 시트는 있는 것을 다 보내고, 이 컷에 나오는 인물은 서버가 고른다(인물 칸이 비면 앞뒤 5컷). 시트가 모자라면 서버가 그리지 않고 알려 준다
  const sheetsFor = () => work.people.filter(p => p.sheet && p.sheet.assetId).map(p => ({ name: p.name, assetId: p.sheet.assetId }));
  const nearFor = ci => work.scenes[ep].cuts.map((c, i) => ({ d: i - ci, who: c.who || [] })).filter(x => x.d && Math.abs(x.d) <= 5);
  const cutBody = c => ({ text: c.text, dir: c.dir || '', line: c.line || '', who: c.who || [] });
  async function run(key, fn) {
    if (busy) return;
    if (work && work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>' + btn('back', t('exStart'), 'primary', t('tip.back')));
    if (!A.signed()) return modal(t('err.title'), '<p>' + t('err.no_auth') + '</p>' + btn('login', t('login'), 'primary', t('tip.login')), 'err');
    busy = key; render();
    try { const r = await fn(); if (r && r.lite) status = { ...status, ...r.lite }; saved = false; keep(); }
    catch (e) { busy = ''; render(); fail(e); return; }
    busy = ''; render(); refresh();
  }
  const reqId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  async function makeOutline() {
    if (!syn.trim()) return modal(t('synNeedT'), '<p>' + t('synNeed') + '</p>' + btn('example', t('exampleOpen'), '', t('tip.example')));
    if (!A.signed()) return action('login');
    if (busy) return;
    busy = 'make'; render();
    try {
      const r = await liteCall('/v1/lite/outline', { synopsis: syn, mode, lang: prefs.lang, requestId: reqId() });
      work = { mode, title: r.title || t('newWork'), style: r.style || '', synopsis: syn, multi: mode === 2 && !!r.multi, // style: 아이디어에 적은 그림체(시트·컷 그림이 따름), multi: 목차 AI가 시놉시스로 정한 여러 컷 영상 작품
       scenes: (r.scenes || r.episodes).map(e => ({ title: e.title, summary: e.summary, heading: '', novel: '', cuts: [] })), people: r.people.map(p => ({ name: p.name, bio: p.bio || '', look: p.look || '', sheet: null })), film: null };
      if (r.lite) status = { ...status, ...r.lite };
      ep = 0; page = 0; saved = false; keep(); busy = ''; render(); scrollTo(0, 0); refresh();
    } catch (e) { busy = ''; render(); fail(e); }
  }
  const doSheet = i => { const p = work.people[i]; if (!p.name.trim() || !(p.bio || '').trim() && !(p.look || '').trim()) return modal(t('charNeedT'), '<p>' + esc(t('charNeed')) + '</p>'); return run('sheet:' + i, () => sheetOne(i)); };
  // 캐릭터 만들기: 빈 인물 칸을 더한다(AI·크레딧 없음). 이름·소개나 외모를 적고 시트를 만든다
  function addChar() { work.people.push({ name: t('charNew', { n: work.people.length + 1 }), bio: '', look: '', sheet: null }); saved = false; keep(); render(); }
  // 인물 다시 찾기: 고친 목차(씬 제목·요약)와 아이디어에서 인물을 다시 찾아, 없던 인물만 더하고 빈 소개·외모만 채운다. 있던 인물·시트는 지우지 않는다
  const refind = () => run('refind', async () => {
    const r = await liteCall('/v1/lite/people', { work: ctxWork(), scenes: work.scenes.map(e => ({ title: e.title, summary: e.summary })), requestId: reqId() });
    let added = 0;
    for (const p of r.people || []) {
      const o = work.people.find(x => x.name === p.name);
      if (o) { if (!o.bio) o.bio = p.bio || ''; if (!o.look) o.look = p.look || ''; }
      else if (work.people.length < 12) { work.people.push({ name: p.name, bio: p.bio || '', look: p.look || '', sheet: null }); added++; }
    }
    setTimeout(() => modal(t('peopleRefind'), '<p>' + esc(added ? t('refindAdded', { n: added }) : t('refindNone')) + '</p>', '', 'refindResult'), 0);
    return r;
  });
  async function sheetOne(i) {
    const p = work.people[i], r = await liteCall('/v1/lite/sheet', { work: ctxWork(), person: { name: p.name, bio: p.bio, look: p.look || '' }, requestId: reqId() });
    p.sheet = { assetId: r.assetId, type: r.type || 'image/webp', label: r.label || '' }; return r; // label: 컷 그림에서 이름 대신 부를 말(나이·성별·머리·옷)
  }
  const doConti = i => run(i === undefined ? 'conti' : 'conti:' + i, async () => {
    const at = i === undefined ? ep : i, e = work.scenes[at];
    // 무료 체험 중에는 컷 수를 남은 그림 수 안으로(12-24 대표님 "남은 그림 한도내에서 콘티 짜게"): 아직 시트가 없는 인물 몫을 빼고 보낸다. 서버가 자기가 아는 남은 수와 견줘 작은 값으로 맞춘다
    const free = !status.paid, maxCuts = free ? Math.max(0, ((status.left || MAX).image || 0) - work.people.filter(p => !(p.sheet && p.sheet.assetId)).length) : undefined;
    const r = await liteCall('/v1/lite/conti', { work: ctxWork(), scene: { n: at + 1, title: e.title, summary: e.summary, prev: at ? work.scenes[at - 1].summary : '' }, ...(free ? { maxCuts } : {}), requestId: reqId() });
    const list = r.cuts || (r.scenes || []).flatMap(s => s.cuts); // 서버가 씬 하나의 컷 목록을 준다(예전 서버는 scenes)
    e.heading = r.heading ?? ((r.scenes || [])[0] || {}).heading ?? e.heading ?? '';
    e.cuts = list.map(c => ({ text: c.text || '', dir: c.dir || '', line: c.line || '', who: c.who || [], img: null }));
    if (free && maxCuts === 0) setTimeout(() => modal(t('drawAllT'), '<p>' + esc(t('contiNoImage')) + '</p>'), 0); // 그림 몫이 없으면 컷 수는 그대로 짜고 알린다
    return r;
  });
  const doNovel = () => run('novel', async () => {
    const e = work.scenes[ep], r = await liteCall('/v1/lite/novel', { work: ctxWork(), scene: { n: ep + 1, title: e.title, summary: e.summary, prev: ep ? work.scenes[ep - 1].summary : '' }, requestId: reqId() });
    e.novel = r.text; return r;
  });
  const cutAt = k => { const ci = +k, s = work.scenes[ep]; return { s, c: s.cuts[ci], ci }; };
  const doDraw = k => run('draw:' + k, () => drawOne(k));
  async function drawOne(k) {
    const { s, c, ci } = cutAt(k), prev = s.cuts[ci - 1];
    const r = await liteCall('/v1/lite/image', { work: ctxWork(), scene: s.heading || s.title, cut: cutBody(c), prev: prev ? { text: prev.text, who: prev.who || [], assetId: prev.img && prev.img.assetId || '' } : null, sheets: sheetsFor(), near: nearFor(ci), ...(archFor(s, c).length ? { archive: archFor(s, c) } : {}), requestId: reqId() });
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
    drawAllGo(can);
  }
  const cutName = k => t('cutN', { n: +k + 1 });
  const drawAllGo = n => seqGo('drawAll', emptyCuts().slice(0, n), drawOne, cutName);
  // 여러 개를 차례로 만들기 (모든 그림 그리기·시트 전체·컷 그림 전체 다시): 진행은 단추 글자에 n/전체
  async function seqGo(key, list, one, name) {
    if (busy || !list.length) return;
    const failed = [];
    busy = key; allProg = { n: 0, total: list.length }; render();
    for (const k of list) {
      allProg.n++; render();
      try { const r = await one(k); if (r && r.lite) status = { ...status, ...r.lite }; saved = false; keep(); }
      catch (e) {
        // 무료량·크레딧·로그인·시트 없음은 다음 컷도 같으니 멈추고 알린다. 그 밖의 실패는 건너뛰고 끝에 모아 알린다
        if (e && ['no_auth', 'lite_limit', 'no_credits', 'trial_full', 'lite_full', 'lite_sheet_missing', 'lite_denied', 'lite_human'].includes(e.code)) { busy = ''; allProg = null; render(); refresh(); return fail(e); }
        failed.push(k);
      }
    }
    busy = ''; allProg = null; render(); refresh();
    if (failed.length) modal(t('drawAllT'), '<p>' + esc(t('drawAllFailed', { list: failed.map(name).join(', ') })) + '</p>');
  }
  // ---- [AI 다시 만들기]: 단계 전체를 같은 입력(아이디어·앞 단계 결과)으로 새로. 누르기 전에 가운데 창으로 확인, 무료 한도·크레딧 규칙은 그대로 ----
  const redoCuts = () => work.scenes[ep].cuts.map((c, ci) => String(ci)).filter(k => !(multiOf() && +k > 0));
  const redoCost = k => k === 'outline' ? est('outline') : k === 'cast' ? est('sheet') * work.people.length : k === 'conti' ? est('conti') : k === 'novel' ? est('novel') : k === 'draw' ? est('image') * redoCuts().length : est('video');
  function redoBar(...kinds) { return '<div class="row redo">' + kinds.map(k => btn('redo:' + k, busy === 'redo:' + k && allProg ? t('drawAllRun', { n: allProg.n, total: allProg.total }) : t('redo.' + k), '', t('tip.redo.' + k), redoCost(k))).join('') + '</div><br>'; }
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
    if (k === 'film' && work.film && work.film.scene === ep) return doFilm(String(work.film.cut));
  }
  // 목차 다시: 아이디어(시놉시스)·형식 그대로 다시 만든다. 뒤 단계(시트·콘티·그림)는 지우지 않고 같은 자리·같은 이름에 남긴다
  async function redoOutline() {
    const r = await liteCall('/v1/lite/outline', { synopsis: work.synopsis, mode: work.mode, lang: prefs.lang, requestId: reqId() }), old = work;
    work = { ...old, title: r.title || old.title, style: r.style || old.style || '', multi: old.mode === 2 && !!r.multi,
      scenes: (r.scenes || r.episodes).map((e, i) => ({ heading: '', novel: '', cuts: [], ...(old.scenes[i] || {}), title: e.title, summary: e.summary })),
      people: [...r.people.map(p => { const o = old.people.find(x => x.name === p.name); return { name: p.name, bio: p.bio || '', look: p.look || '', sheet: o ? o.sheet : null }; }), ...old.people.filter(o => o.sheet && !r.people.some(p => p.name === o.name))] };
    if (ep >= work.scenes.length) ep = 0;
    return r;
  }
  // 무료 영상 1편을 다 쓴 뒤 (12-24 대표님 "남은 크레딧 써서 나머지 영상도 쓸건지 물어보고 쓰게해"): 서버가 lite_video로 알려 오면 남은 크레딧에서 쓸지 묻고, [만들기]면 useCredits로 다시 보낸다
  let filmKey = '';
  const doFilm = (k, pay = false) => run('film:' + k, async () => {
    filmKey = k;
    const { s, c, ci } = cutAt(k), multi = multiOf() && s.cuts.length >= 2;
    // 여러 컷 영상 (12-25 대표님 "여러 컷을 한 씬에 담아서"): 첫 컷 그림을 첫 장면으로, 이 씬의 컷들(shots)을 서버가 멀티샷 엔진으로 영상 하나에. 길이·값은 한 컷 영상과 같다
    const r = await liteCall('/v1/lite/video', { work: ctxWork(), scene: s.heading || s.title, cut: cutBody(c), ...(multi ? { shots: s.cuts.map(cutBody) } : {}), assetId: c.img.assetId, sheets: sheetsFor(), near: nearFor(ci), seconds: 10, ...(pay ? { useCredits: true } : {}), requestId: reqId() });
    modal(t('filmWait'), '<p>' + t('filmWaitBody') + '</p><p><i class="busy"></i></p>');
    const j = await A.waitJob(r.jobId);
    work.film = { scene: ep, cut: ci, multi, assetId: j.assetId, type: 'video/mp4' };
    setTimeout(play, 0); return { lite: j.lite };
  });
  async function play() {
    if (!work.film) return;
    modal(t('filmTitle'), '<div class="movie"><video controls autoplay playsinline data-tip="' + esc(t('tip.video')) + '"></video></div>');
    try { const u = await A.assetUrl(work.film.assetId); const v = $('dlg').querySelector('video'); if (v) v.src = u; } catch (e) { fail(e); }
  }

  // 저장(클라우드)·PC로 이어 하기(.ndc 묶음)
  async function files() {
    const out = N.textFiles(work);
    for (const a of N.assetNames(work)) { if (!a.id) continue; const b = await A.assetBlob(a.id); out.push({ path: N.pathOf(a), bytes: new Uint8Array(await b.arrayBuffer()) }); }
    return out;
  }
  async function save() {
    if (work.example) return modal(t('exTitle'), '<p>' + t('exBody') + '</p>');
    busy = 'save'; shell();
    try { work.cloud = await A.cloudSave(work.cloud, work.title, await files()); saved = true; keep(); busy = ''; shell(); modal(t('savedT'), '<p>' + t('savedBody') + '</p>', '', 'saved'); }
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

  // ---- 누름 ----
  function action(a) {
    const [k, v] = a.split(':'), i = +v;
    if (k === 'hide') return $('details').classList.remove('open');
    if (k === 'node') { selected = v; document.querySelectorAll('.node').forEach(n => n.classList.toggle('on', n.dataset.action === a)); $('details').innerHTML = nodePreview(); $('details').classList.add('open'); fillAssets(); return; }
    if ($('dlg').open) $('dlg').close();
    switch (k) {
      case 'close': return;
      case 'install': return installAsk();
      case 'installGo': return installGo();
      case 'plans': location.href = '../pricing.html'; return;
      case 'pc': return modal(t('toPcTitle'), '<p>' + t('pcSteps') + '</p>' + btn('download', t('dlMake'), 'primary', t('tip.download')));
      case 'download': return download();
      case 'save': return save();
      case 'login': return A.login(prefs.lang, $('gsi') || $('dlg')).then(() => { render(); refresh(); }, e => fail(e));
      case 'logout': return A.logout().then(() => { status = { left: { ...MAX }, credits: MAX.credits, prices: {} }; render(); });
      case 'lang': prefs.lang = prefs.lang === 'ko' ? 'en' : 'ko'; savePrefs(); if (work && work.example) work = example(); break;
      case 'tips': prefs.tips = !prefs.tips; savePrefs(); hideTip(); break;
      case 'notesBack': prefs.hideNotes = {}; savePrefs(); break;
      case 'mode': mode = i; break;
      case 'make': return makeOutline();
      case 'resume': page = 0; mode = work.mode; break;
      case 'example': work = example(); mode = 0; page = 0; ep = 0; break;
      case 'back': page = -1; if (work && work.example) work = loadSaved(); break;
      case 'go': window.LiteArchive?.stop(); page = i; if (i === 3) selected = ''; break;
      case 'archive': arFrom = page; arScroll = scrollY; page = 4; break;
      case 'arBack': window.LiteArchive?.stop(); page = arFrom; render(); scrollTo(0, arScroll); return;
      case 'sheet': return doSheet(i);
      case 'conti': return doConti(v === undefined ? undefined : i);
      case 'novel': return doNovel();
      case 'draw': return doDraw(v);
      case 'redo': return redoAsk(v);
      case 'addChar': return addChar();
      case 'refind': return refind();
      case 'redoGo': return redoGo(v);
      case 'drawAll': return drawAll();
      case 'drawAllGo': return drawAllGo(i);
      case 'film': return doFilm(v);
      case 'filmPay': return doFilm(v, true);
      case 'play': return play();
      case 'level': level = i; selected = ''; break;
      case 'apply': $('details').classList.remove('open'); break;
    }
    render(); if (['go', 'make', 'example', 'back', 'resume', 'archive'].includes(k)) scrollTo(0, 0);
  }

  // 손으로 고친 글 (목차·캐릭터·컷·소설·지도 미리보기)
  document.addEventListener('input', e => {
    const el = e.target; if (el.id === 'syn') { syn = el.value; return; }
    const key = el.dataset.bind; if (!key || !work) return;
    const val = el.value, m = /^([a-z]+)(.*)$/.exec(key), name = m[1], idx = m[2];
    const cutRef = () => work.scenes[ep].cuts[+idx];
    switch (name) {
      case 'syn': work.synopsis = val; break;
      case 'book': work.title = val; break;
      case 'ep': work.scenes[+idx].title = val; break;
      case 'sum': work.scenes[+idx].summary = val; break;
      case 'cast': { const p = work.people[+idx], old = p.name; p.name = val; work.scenes.forEach(x => x.cuts.forEach(c => { c.who = (c.who || []).map(n => n === old ? val : n); })); break; }
      case 'bio': work.people[+idx].bio = val; break;
      case 'look': work.people[+idx].look = val; break;
      case 'novel': work.scenes[+idx].novel = val; break;
      case 'scene': work.scenes[+idx].heading = val; break;
      case 'cut': cutRef().text = val; break;
      case 'line': cutRef().line = val; break;
    }
    saved = false; keep(); shell();
  });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.once) { noteSet(e.target.dataset.once, e.target.checked); if (!e.target.closest('dialog')) render(); return; } if (e.target.id === 'choose') { ep = +e.target.value; selected = ''; render(); } });

  // ---- 말풍선: 마우스 올림·키보드 포커스·폰 길게 누르기 (설정에서 끌 수 있음) ----
  const tip = $('tip');
  let tipFor = null, tipTimer = 0, held = false, hold = 0;
  function showTip(el) {
    if (!prefs.tips || !el || !el.dataset || !el.dataset.tip) return;
    const [first, ...rest] = el.dataset.tip.split('\n');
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
  document.addEventListener('click', e => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; return; } const b = e.target.closest('[data-action]'); if (b && !b.disabled) { hideTip(); action(b.dataset.action); } }, true);
  addEventListener('scroll', hideTip, { passive: true });
  addEventListener('resize', () => { if (page === 3) render(); });
  addEventListener('beforeunload', e => { if (!saved && work && !work.example && A.signed()) { e.preventDefault(); e.returnValue = ''; } });

  render(); refresh();
  if (new URLSearchParams(location.search).has('install')) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(installAsk, installEvt ? 0 : 1200); }
})();
