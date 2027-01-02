'use strict';
// General-rated reels only. Jobs use the existing authenticated media routes.
// A retry looks up the original request before submitting another paid step.
const MemoDub = (() => {
  const L = memoLabel;
  const title = () => L('AI 한국어 더빙 · 입 맞춤', 'AI Korean dubbing & lip sync');
  /* 12-29 대표님 "나도메모에 붙은 더빙엔진 빼버리자"(총괄27 전달): 한국어 목소리(TTS)·입 맞춤 단계를 쓰지 않는다.
     밖으로 내주는 dialogue()는 더빙할 대사(text)를 늘 비워 돌려줘(릴스·드라마가 '대사 있으니 더빙·다시 쓰기' 길로 가지 않음, 한 장면 한 화자 제한도 없음),
     안에서는 parseLine()으로 대사 원문을 그대로 읽어 영상 AI 글에 넣는다(영상 엔진 자체 소리로 말함). 서버 호출 꼴·저장 꼴은 그대로 */
  const DUB_OFF = true;
  const stop = message => { throw new Error(message); };
  const effects = /^(?:효과음|음악|배경음(?:악)?|웃음(?:소리)?|박수|소리|발소리|문소리|한숨|숨소리|sfx|music|bgm|sound effects?)(?:\s*[:：]|\s|$)/i;
  /* 12-26 GPT 제안(엔진검증-1226, 언어전환-코드) 대표님 "모조리 적용": ① '자막:' 줄은 화면 글(번역 포함)이라 낭독문에 섞지 않는다(E3)
     ② 줄마다 원문 그대로 남기고(parts) 구절마다 글자로 언어를 읽는다(E1). 메모는 한 장면 한 화자라 줄을 버리지 않는다(셋째 줄도 그대로 읽음) */
  const SUB_LINE = /^(?:자막|번역 자막|subtitles?|captions?)\s*[:：]/i;
  const LANG_RE = [['ko',/\p{Script=Hangul}/u],['ja',/[\p{Script=Hiragana}\p{Script=Katakana}]/u],['th',/\p{Script=Thai}/u],['zh',/\p{Script=Han}/u],['ru',/\p{Script=Cyrillic}/u],['ar',/\p{Script=Arabic}/u],['en',/\p{Script=Latin}/u]];
  const langsOf = s => { const out = []; for (const w of String(s || '').match(/[\p{L}\p{M}]+/gu) || []) { const l = (LANG_RE.find(x => x[1].test(w)) || [''])[0]; if (l && out[out.length-1] !== l) out.push(l); } return out; };
  function parseLine(raw) {
    const rows = [], names = new Set(), parts = [];
    let narration = false, group = false;
    for (const line of String(raw || '').split(/\r?\n|[;；]\s*|\s+\/\s+/)) {
      if (SUB_LINE.test(line.trim())) continue;
      const clean = line.replace(/(?:^|\s)(?:효과음|배경음악|BGM|SFX)\s*[:：].*$/i, '').replace(/\([^()]*\)|\[[^\]]*\]|【[^】]*】/g, '').trim();
      if (/^(?:쿵|쾅|탕|딸깍|짝짝|딩동|찰칵|와장창|두근두근|문 닫히는 소리|바람 소리|파도 소리|빗소리|발자국 소리|정적|무음)[.!… ]*$/.test(clean)) continue;
      if (!clean || effects.test(clean) || /^(?:대사\s*)?(?:없음|없다|무음|침묵|무대사|none|silent|no dialogue|[-—…]+)[.!]?$/i.test(clean)) continue;
      if (/^(?:나레이션|내레이션|narration|voiceover)\s*[:：]/i.test(clean)) { narration = true; continue; }
      const m = /^([^:：]{1,32})[:：]\s*(.*)$/.exec(clean);
      if (m && /^(?:다\s*같이|모두|두\s*사람|여러\s*명|합창|일동|함께|both|everyone)$/i.test(m[1].trim())) group = true;
      if (m && !/^(대사|dialogue)$/i.test(m[1].trim())) {
        for (const name of m[1].split(/\s*(?:,|、|&|\/|와 |과 )\s*/).filter(Boolean)) names.add(name.trim());
      }
      const words = (m ? m[2] : clean).replace(/^[“"]|[”"]$/g, '').trim();
      for (const tag of words.matchAll(/(?:^|[\s/，,])([\p{L}\p{N}_-]{1,20})[:：]/gu)) {
        if (!effects.test(tag[1])) names.add(tag[1]);
      }
      if (words) { rows.push(words); parts.push({ text:words, langs:langsOf(words) }); }
    }
    const langs = [...new Set(parts.flatMap(x => x.langs))];
    return { speaker:[...names][0] || '', multi:group || names.size>1, narration, text:rows.join(' ').trim(), parts, langs };
  }
  const dialogue = raw => { const x = parseLine(raw); return DUB_OFF ? { ...x, text:'', multi:false, narration:false } : x; };
  /* 12-22 대표님 "대사칸이 없는데 말도 안되는 대사를 하는 경우가 꼭 있는데": 폰 릴스·드라마의 영상 AI(DeepInfra Wan 2.7 R2V·Wan 2.6 T2V)는
     소리까지 만들어 오고, 서버가 그 요청에 소리 끄기 칸을 넣지 않아(server/providers/deepinfra-media.js wan27Body·wan26t2vBody) 대사가 빈 장면에도
     지어낸 말소리가 섞였다. 더빙·입 맞춤은 대사가 있을 때만 하므로 그 소리가 그대로 남았다.
     → 대사가 비고 대본에 소리 적힌 것이 없으면 받은 영상에서 소리 트랙(soun)을 뺀다(다시 인코딩 없이 MP4 상자만 고침). 대본에 효과음·배경음이 있으면 살린다 */
  const soundCue = f => /효과음|배경음|음악|BGM|SFX|노래|(?<!목)소리(?!\s*[친치질쳐]|를?\s*지르)/i.test(['line','mood','situation','act'].map(k => f?.[k] || '').join('\n'));
  const QUIET = { 1: '소리: 대사 칸이 비어 있다. 이 샷의 소리는 주변 환경음뿐이고, 인물은 말없이 표정과 몸짓으로 연기한다.',
    2: '소리: 대사 칸이 비어 있다. 이 샷의 소리는 작가 글에 적힌 소리와 주변 환경음이고, 인물은 말없이 표정과 몸짓으로 연기한다.' };
  /* 12-22 대표님 "릴스 버리고 다시 만드니까 안만들어 진다"('요청 형식이 맞지 않습니다' = 서버 bad_request): 새 요청은 글 AI에 인물 표기·소리 줄을 덧붙이는데
     비용 창의 값(상한 memoDubCap)은 덧붙이기 전 글로 물었다. 서버는 글 길이로 크레딧을 잡아 상한보다 크면 bad_request(core.js dubCap) → 같은 줄을 붙인 글로 값을 물음.
     (버리기는 새 기록이라 늘 '새 요청'이 되어 바로 걸렸다. 드라마의 새 장면도 같은 길) */
  /* 12-22 대표님 "가끔씩 영상이 만드는 소리가 마음에 들때가 있으니까 영상소리 일단 만들어서 대사를 하게 되면 더빙,입맞춤 하게 할 수도 있지??"
     → "그런 옵션 선택 할 수 있게 해서 릴스에 넣어줘. 드라마는 대사 없으면 대사는 안 하게만 하고":
     릴스(일반)만 비용 창에 [영상 AI 소리 살리기](기본 켬). 켜면 영상 AI 소리를 그대로 두고 소리 줄(QUIET)도 붙이지 않음. 끄면 drama-38처럼 대사·소리 설명 없는 장면의 소리를 뺌.
     드라마(장면·다시 더빙)는 칸 없이: 대사 빈 장면에 QUIET 줄(말없이 연기)만 붙이고 소리 트랙은 빼지 않음 */
  const isReel = item => (item.making || 'reels') === 'reels';
  /* 01-01 대표님 철칙 9(배경음악은 나도메모 릴스에서만): 릴스·숏드라마가 모두 workflow 'memo-reels'·task 'reels-video'라 서버가 못 가름 → 새로 만드는 일반 릴스(index.html createGeneralReel)만 표시를 보냄.
     글의 가격 확인에도 함께: 서버가 안내문 길이로 값을 셈해, 표시가 다르면 확인한 값을 넘어 거절될 수 있음 */
  const musicOf = item => item.reelMusic === true ? {reelMusic:true} : {};
  const aiSound = () => { try { return localStorage.getItem('nadomemo-ai-sound') !== '0'; } catch { return true; } };
  const aiOn = item => isReel(item) && aiSound();
  // quiet: 0 = 소리 줄 없음, 1·2 = QUIET 줄, 안 줌 = 값 묻기용(붙을 수 있는 가장 긴 글: 창에서 끌 수도 있으므로)
  // 드라마 대사 빈 장면 (12-22 대표님 "드라마는 대사 없으면 대사는 안 하게만 하고" → "응, 살려"): 말만 막고 효과음·배경음은 살리는 줄 (긍정문)
  const QUIET_DRAMA = { 1: '소리: 대사 칸이 비어 있다. 이 샷의 소리는 장면에 어울리는 효과음·배경음·주변 환경음이고, 인물은 말없이 표정과 몸짓으로 연기한다.',
    2: '소리: 대사 칸이 비어 있다. 이 샷의 소리는 작가 글에 적힌 소리와 장면에 어울리는 효과음·배경음·주변 환경음이고, 인물은 말없이 표정과 몸짓으로 연기한다.' };
  const extraLines = (item, text, quiet, more) => { const q = quiet === undefined ? (soundCue(item.fields) ? 2 : 1) : quiet, lines = isReel(item) ? QUIET : QUIET_DRAMA;
    return [item.refs?.length ? RL_ANON : '', !text && lines[q] ? lines[q] : '', ...(more || [])].filter(Boolean); };
  const withExtra = (input, item, text, more) => { const x = extraLines(item, text, undefined, more); return x.length ? input + '\n' + x.join('\n') : input; };
  /* 12-26 GPT 제안 대표님 "나도메모, 라이트에도 모조리 적용": 새 요청부터 글 AI에 함께 보내는 줄 (지난 요청을 이어 받을 때는 그때 글 그대로 = 기록의 state.more)
     ① 대사 원문: 대사 칸의 말을 글자 그대로, 구절마다 적힌 그 언어로 (철칙 20·21 대본 원문이 자동 값보다 앞섬)
     ② 목소리: 말하는 사람 캐릭터 시트의 '- 목소리 묘사(영어):' 한 줄을 글자 그대로 (영상 AI가 자체 소리를 낼 때도 같은 음색으로)
     ③ 등장: 장면 글이 '<이름>이(가) … 들어온다·등장'이라고 적었을 때만 처음엔 화면 밖 → (적힌 초에) 들어옴 → 끝 인원 (대본에 없으면 붙이지 않음). 말하는 사람은 빼고(더빙이 0초 시작) */
  const ENTER = /(?:걸어 들어|뛰어 들어|들어온|들어오|들어선|뛰어든|등장(?!인물)|모습을 드러)/;
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function entryLine(item, parsed) {
    const refs = item.refs || [], f = item.fields || {}, src = [f.situation, f.act].filter(Boolean).join('\n');
    if (!refs.length || !src) return '';
    const found = [];
    const speak = parsed.text ? (parsed.speaker || item.who || '') : '';
    for (const r of refs) {
      const who = String(r.who || '').trim(); if (!who) continue;
      if (speak && sameVoice(speak, { who, tag:'' })) continue; // 메모 더빙은 대사 0초 시작이라 말하는 사람은 처음부터 화면에 둔다(나중에 들어오면 입 맞춤이 얼굴 없이 시작됨)
      const names = [who, ...(who.length >= 3 ? [who.slice(1)] : [])].map(escRe).join('|');
      const re = new RegExp('(?:' + names + ')(?:이|가|은|는|도)\\s[^.!?。\\n]{0,30}?' + ENTER.source);
      for (const sent of src.split(/(?<=[.!?。])\s+|\n/)) {
        if (!re.test(sent)) continue;
        const sec = /(\d+(?:\.\d+)?)\s*초\s*(?:에|쯤|뒤|후|만에)/.exec(sent);
        found.push({ who, sec: sec ? sec[1] : '' }); break;
      }
    }
    if (!found.length) return '';
    return '등장 순서(장면 글대로): ' + found.map(x => x.who + '은(는) 처음에는 화면 밖에 있어 보이지 않다가 ' + (x.sec ? x.sec + '초에 ' : '') + '화면 가장자리로 들어온다').join('. ')
      + '. 들어오는 사람은 말하지 않는다. 끝에는 화면에 ' + refs.length + '명이 보인다.';
  }
  function moreLines(item, parsed, desc) {
    const out = [];
    if (parsed.text) {
      out.push('대사 원문(이 줄이 위 글보다 이김): 소리로 나오는 말은 아래 원문 글자 그대로다. 번역·고쳐 쓰기·덧붙이기·되풀이 없이 구절마다 적힌 그 언어로 말한다. 자막 글은 말하지 않는다. '
        + parsed.parts.map((x, i) => (i + 1) + ') "' + x.text + '"').join(' '));
      if (desc) out.push('말하는 사람의 목소리(캐릭터 시트 목소리 묘사, 글자 그대로): ' + desc);
    }
    const ent = entryLine(item, parsed);
    if (ent) out.push(ent);
    return out;
  }
  const LANG_NAME = { ko:['한국어','Korean'], en:['라틴 글자 말(영어 등)','Latin-script words (English etc.)'], ja:['일본어','Japanese'], zh:['한자(중국어 등)','Han characters (Chinese etc.)'], th:['태국어','Thai'], ru:['키릴 글자 말','Cyrillic words'], ar:['아랍 글자 말','Arabic-script words'] };
  function silence(bytes) { // MP4의 소리 트랙만 뺌. 읽지 못하는 꼴(조각 MP4 등)이면 그대로 돌려줌
    try {
      const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const view = a => new DataView(a.buffer, a.byteOffset, a.length);
      const name = (a, i) => String.fromCharCode(a[i], a[i+1], a[i+2], a[i+3]);
      const boxes = (a, from, to) => { const d = view(a), out = []; for (let i = from; i + 8 <= to;) {
        let size = d.getUint32(i), head = 8; if (size === 1) { size = Number(d.getBigUint64(i + 8)); head = 16; } else if (size === 0) size = to - i;
        if (size < head || i + size > to) return null; out.push({ i, size, head, type: name(a, i + 4) }); i += size; } return out; };
      const kid = (a, b, type) => (boxes(a, b.i + b.head, b.i + b.size) || []).find(x => x.type === type);
      const top = boxes(u8, 0, u8.length);
      if (!top || top.some(b => b.type === 'moof')) return bytes;
      const moov = top.find(b => b.type === 'moov'); if (!moov || moov.head !== 8) return bytes;
      const kids = boxes(u8, moov.i + 8, moov.i + moov.size); if (!kids) return bytes;
      const handler = t => { const m = kid(u8, t, 'mdia'), h = m && kid(u8, m, 'hdlr'); return h ? name(u8, h.i + 16) : ''; };
      const drop = kids.filter(b => b.type === 'trak' && handler(b) === 'soun');
      if (!drop.length || !kids.some(b => b.type === 'trak' && handler(b) === 'vide')) return bytes;
      const cut = drop.reduce((n, b) => n + b.size, 0), end = moov.i + moov.size, nm = new Uint8Array(moov.size - cut);
      nm.set(u8.subarray(moov.i, moov.i + 8)); let w = 8;
      for (const k of kids) if (!drop.includes(k)) { nm.set(u8.subarray(k.i, k.i + k.size), w); w += k.size; }
      const d = view(nm); d.setUint32(0, nm.length);
      for (const t of boxes(nm, 8, nm.length).filter(b => b.type === 'trak')) { // moov 뒤에 있는 데이터 위치는 cut 만큼 당겨짐
        const st = ['mdia', 'minf', 'stbl'].reduce((b, k) => b && kid(nm, b, k), t); if (!st) continue;
        for (const c of boxes(nm, st.i + st.head, st.i + st.size) || []) {
          if (c.type !== 'stco' && c.type !== 'co64') continue;
          const n = d.getUint32(c.i + 12), big = c.type === 'co64';
          for (let j = 0, at = c.i + 16; j < n; j++, at += big ? 8 : 4) {
            const v = big ? Number(d.getBigUint64(at)) : d.getUint32(at);
            if (v >= end) big ? d.setBigUint64(at, BigInt(v - cut)) : d.setUint32(at, v - cut);
          }
        }
      }
      const out = new Uint8Array(u8.length - cut);
      out.set(u8.subarray(0, moov.i)); out.set(nm, moov.i); out.set(u8.subarray(end), moov.i + nm.length);
      return out;
    } catch { return bytes; }
  }
  // Same mvhd duration and rounding as the billing endpoint.
  function duration(bytes) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (let i = 4; i + 24 <= bytes.length; i++) {
      if (bytes[i] !== 109 || data.getUint32(i) !== 0x6d766864) continue;
      const big = bytes[i+4] === 1;
      if (big && i+36 > bytes.length) continue;
      const scale = data.getUint32(i + (big ? 24 : 16));
      if (scale) return (big ? Number(data.getBigUint64(i+28)) : data.getUint32(i+20)) / scale;
    }
    return 0;
  }
  const digest = async v => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(v)))), b => b.toString(16).padStart(2, '0')).join('');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const cost = (seconds, rate) => Math.ceil(seconds - 1e-9) * rate;
  function checkVideo(v, max) {
    const d = duration(v);
    if (!(d > 0 && d <= max) || v.length > 21000000) stop(L('30초, 21MB 이하의 MP4만 사용할 수 있어요.', 'Use an MP4 up to 30 seconds and 21 MB.'));
    return d;
  }
  // Encode an exact-length track. Keep the original outside the spoken interval
  // only when the user opted in and this browser can decode its soundtrack.
  async function soundtrack(bytes, voice, seconds, start, preserve) {
    const rate = 24000, length = Math.ceil(seconds * rate);
    const ctx = new OfflineAudioContext(1, length, rate);
    const put = (buffer, at) => {
      const node = ctx.createBufferSource(), gain = ctx.createGain();
      node.buffer = buffer; node.connect(gain); gain.connect(ctx.destination); node.start(at);
      return gain.gain;
    };
    if (preserve) {
      let track;
      try { track = await ctx.decodeAudioData(bytes.slice().buffer); }
      catch { track = null; } // 12-22 원음 유지가 기본 켬이 되어: 소리 없는 원본(예전에 소리를 뺀 영상)이면 멈추지 않고 대사 목소리만
      if (track) {
        const gain = put(track, 0), end = start + voice.duration;
        gain.setValueAtTime(1, Math.max(0, start - .03)); gain.linearRampToValueAtTime(0, start);
        gain.setValueAtTime(0, end); gain.linearRampToValueAtTime(1, end + .03);
      }
    }
    put(voice, start);
    const samples = (await ctx.startRendering()).getChannelData(0);
    const wav = new Uint8Array(44 + 2*length), view = new DataView(wav.buffer);
    const u32 = (at,n) => view.setUint32(at,n,true), u16 = (at,n) => view.setUint16(at,n,true);
    wav.set(new TextEncoder().encode('RIFF    WAVEfmt ')); wav.set(new TextEncoder().encode('data'),36);
    u32(4,wav.length-8); u32(16,16); u16(20,1); u16(22,1); u32(24,rate); u32(28,rate*2); u16(32,2); u16(34,16); u32(40,length*2);
    samples.forEach((n,i) => view.setInt16(44+i*2, Math.max(-1,Math.min(n,1))*32767,true));
    return { type:'audio/wav', data:b64(wav) };
  }
  // Serialize cost confirmations across batches. Never replace a visible dialog.
  let confirmations = Promise.resolve();
  const confirmCost = (guard, why, extra, key) => {
    const show = async () => {
      while (!$('#dlg-back').hidden || DLG.pop) { guard(); await wait(120); }
      guard();
      return (await dialog({title:L('AI 영상 만들기','Create AI video'),why,extra,buttons:[{key:'dlg.cancel'},{key,value:'go'}]})) === 'go';
    };
    const current=confirmations.then(show);
    confirmations=current.catch(()=>{});
    return current;
  };
  // 서버 작업 실패 까닭: 코드 + 서버 문구(있으면) + 막은 곳·까닭(why.by·why.reason) 그대로 한 줄
  const serverWhy = job => {
    const w = job.why || {}, refund = w.refund === 'refunded' ? L('크레딧 돌려드림','credits refunded') : w.refund === 'not_charged' ? L('크레딧 안 빠짐','not charged') : w.refund ? String(w.refund) : '';
    // 12-28 대표님 "나도보드와 같게 라이트와 메모도 바꿔": 작가 화면엔 호스팅 회사 이름을 쓰지 않음(w.provider 뺌, 모델 id·문구 속 회사 이름은 '엔진')
    const noHost = x => typeof x === 'string' ? x.replace(/^(?:siray|deepinfra|fal|brioi|wanapi|wavespeed)[-_]/i, '').replace(/\b(?:siray|deepinfra|fal(?:\.ai)?|brioi|wan ?api|wavespeed)\b/gi, t('fail.host')) : x;
    return [job.error || 'ai_failed', job.message, w.model, w.reason, w.providerStatus ? String(w.providerStatus) : '', w.providerCode != null ? String(w.providerCode) : '', w.stage, w.detail, w.by, refund] // 12-22 서버가 입맞춤 실패에 model·providerStatus·detail도 줌
      .filter(x => typeof x === 'string' && x.trim()).map(x => noHost(x.trim())).filter((x,i,a) => a.indexOf(x) === i).join(' · ');
  };
  // 말하는 사람 이름 ↔ 시트: 이름 그대로·'이름(시트 제목)'·성 뺀 이름(나도희 → 도희, 철칙과 같음)
  const sameVoice = (name, r) => { const n = String(name || '').replace(/\s*[(（].*$/,'').trim(), who = String(r?.who || '').trim();
    return !!n && !!who && (n === who || String(name).trim() === r.tag || (who.length >= 3 && n === who.slice(1))); };
  let activeJobs = 0;
  const waiting = [];
  async function slot(limit, fn) {
    if (activeJobs >= limit) await new Promise(ok=>waiting.push(ok));
    else activeJobs++;
    try { return await fn(); }
    finally { if (waiting.length) waiting.shift()(); else activeJobs--; }
  }
  /* 12-22 대표님 "메모에 멈추기가 없다": ctl.stop() (맨 위 줄 [멈추기]·숏폼 드라마 [다음 장면부터 멈추기])
     - 아직 시작하지 않은 장면은 보내지 않음
     - 이미 서버에 보낸 요청은 끝까지 받아 저장만 하고, 다음 단계(목소리→영상→입 맞춤)는 새로 보내지 않음 (step 이 새 요청 직전에 halt)
     - 끝나면 '{d}개 만들었고 {n}개 멈췄어요' 한 줄 + [이어서 만들기] (ctl.resume 이 있으면 그것, 없으면 남은 것만 다시 run).
       같은 기록(journal)으로 이어 가므로 이미 만든 단계는 다시 보내지 않음(크레딧 다시 안 나감) */
  async function run(items, notify, valid = () => true, accepted = async () => {}, ctl = {}) {
    if (!prefs.token) return loginFail({code:'no_auth'});
    const token = prefs.token, owner = prefs.email, server = apiOf(), prefix = 'memo-dub:' + server + ':' + owner + ':';
    const guard = () => { if (!valid() || server !== apiOf() || token !== prefs.token || owner !== prefs.email) stop(L('계정이나 작업이 변경됐어요.', 'Account or project changed.')); };
    const api = (method, path, body) => { guard(); return aiCall(method, path, body); };
    const shown = new Set(); // 맨 위 '만드는 중' 줄 (12-22): 이 실행이 띄운 것은 끝날 때 마지막 한 줄만 잠깐 남기고 거둠
    // 12-22 대표님 "릴스도 만들기 했는데 안뜨는데???": 확인 창 전(가격·서버 사전 확인)과 그만둔 때·멈춘 때도 맨 위 줄과 화면 줄에 한 줄
    let halted = false, endWith = null, plans = [];
    const finished = new Set();
    const halt = () => { if (halted) throw {code:'stopped',message:t('stop.one')}; };
    const stopNow = () => { if (halted) return; halted = true; ctl.halted = true; try { ctl.onStop?.(); } catch {} notify(t('stop.waitWhy')); };
    ctl.stop = stopNow;
    const mark = id => { shown.add(id); window.memoMakingStop?.(id,stopNow); }; // 맨 위 줄에 [멈추기]
    const stopped = () => { // 멈춘 뒤 한 줄 + [이어서 만들기]
      const left = plans.filter(p=>!finished.has(p));
      if (plans.length && !left.length) return; // 멈추기 전에 보낸 것으로 다 끝남
      const msg = t('stop.sum',{d:finished.size,n:plans.length ? left.length : items.length});
      notify(msg);
      const again = ctl.resume || (() => run(left.length ? left.map(p=>p.item) : items, notify, valid, accepted));
      endWith = {msg, resume:again};
    };
    const pre = msg => { notify(msg); for (const item of items) { const id = 'dub:'+token+':'+(item.bar || item.id); window.memoMaking?.(id,{kind:item.making || 'reels',title:item.makingTitle || item.label,step:msg}); mark(id); } };
    try {
      pre(t('redo.check'));
      const parsedItems = items.map(item=>({item,parsed:parseLine(item.fields.line)}));
      for (const {item,parsed} of parsedItems) {
        if (!DUB_OFF && (parsed.multi || parsed.narration)) stop(item.label+' · '+L('한 장면에는 한 사람의 대사만 넣어 주세요. 여러 화자는 장면을 나누고 내레이션은 빼 주세요.', 'Use one speaker per scene. Split multiple speakers and remove narration.'));
      }
      const spoken = !DUB_OFF && parsedItems.some(x=>x.parsed.text);
      if (spoken && typeof OfflineAudioContext === 'undefined') stop(L('이 브라우저에서는 입 맞춤용 음성을 만들 수 없어요.', 'This browser does not support voice processing.'));
      const [prices, {voices}] = await Promise.all([api('GET','/v1/pricing'),spoken ? api('GET','/v1/ai/voices') : {voices:[]}]);
      guard();
      if (!prices.memoDub || (spoken && !voices?.length)) stop(L('서버에서 통합 제작을 지원하지 않아요.', 'Integrated generation unavailable.'));
      const box = el('div', {class:'dub-panel'});
      const speakers = new Map();
      const yes = (why,extra,key) => confirmCost(guard,why,extra,key);
      /* 12-22 총괄: 이어 받기만 할 때는 비용 창 없이. execute 와 같은 기록(journal)을 읽기만 해서 본다.
         대사 없는 영상만 제작이고 글 결과와 영상 작업 번호가 모두 남아 있을 때만 '추가 크레딧 없음'(서버도 같은 요청 번호는 한 번만 처리).
         대사가 있으면 목소리를 창에서 고르고 일부 단계만 새로 요청할 수 있어 지금 창을 그대로 둔다(새로 드는 몫만 셈하려면 가격 계산을 바꿔야 함) */
      const peek = async (item, input) => {
        const primary = prefix + 'job:' + await digest([item.id,item.sourceId || '',input,item.refs?.map(x=>x.sid || rlKey(x))]);
        const versions = item.refs?.map(r=>r.h || ''), revision = versions?.some(Boolean) ? await digest(versions) : '';
        const linked = item.sourceId && await kv.get(prefix+'resume:'+item.sourceId);
        let state = await kv.get(linked || primary) || {};
        if (!linked && revision && state.sheetRevision && state.sheetRevision !== revision) state = await kv.get(primary + ':' + revision) || {};
        /* 01-02 나갔다 온 사이 받아 저장소에 넣은 릴스는 제작 기록이 남아, 같은 글을 다시 누르면 새로 만들지 않고 '영상 완료'로 끝났다 → 저장소에 이미 있으면 그 기록은 끝난 것 */
        const made = isReel(item) && state.video?.asset && 'dub-' + state.video.asset;
        if (made && (await kv.get('my-reels') || []).some(x => x.id === made) && await blobClip(await kv.get('reel:' + made))) { for (const k of [linked || primary, primary + ':' + revision]) await kv.drop(k, j => j?.video?.asset === state.video.asset); return {}; }
        return state;
      };
      if (items.some(isReel)) { const keepAi = el('input',{type:'checkbox'}); keepAi.checked = aiSound();
        keepAi.addEventListener('change',() => { try { localStorage.setItem('nadomemo-ai-sound', keepAi.checked ? '1' : '0'); } catch {} });
        /* 12-26 GPT 제안: 소리 표시를 둘로 — 켬 = '스위치 없음'(이 영상 엔진은 소리 끄는 칸이 없어 영상 AI 소리가 남음), 끔 = '강제 무음'(대사·소리 설명이 없으면 받은 영상에서 소리 트랙을 뺌) */
        const soundNow = el('p',{class:'muted',role:'status'}), showSound = () => { soundNow.textContent = t(keepAi.checked ? 'dub.soundNone' : 'dub.soundMute'); };
        keepAi.addEventListener('change',showSound); showSound();
        box.append(el('label',{'data-tip-key':DUB_OFF ? 'tip.aiSoundV' : 'tip.aiSound'},keepAi,t('dub.aiSound')), soundNow); }
      if (items.some(item => !isReel(item))) box.append(el('p',{class:'muted',text:t('dub.soundDrama')}));
      if (spoken) box.append(el('p',{class:'muted',text:L('한국어 대사에 맞춰 입을 움직입니다. 얼굴이 여럿이면 말할 얼굴을 지정할 수 없어요. 대사 중 배경음과 웃음은 교체되며 원본은 따로 보관해요.', 'Korean speech replaces sound during each line. You cannot target one of several faces. Originals are kept.')}));
      for (const {item,parsed} of parsedItems) {
        const name = parsed.speaker || item.who || item.fields.who?.trim() || item.label;
        const line = parsed.text, text = DUB_OFF ? '' : line, start = 0; // line = 대사 원문(영상 AI 글), text = 더빙할 대사(더빙을 뺀 지금은 늘 빈 값)
        if (DUB_OFF && line && !speakers.has(name)) { // 목소리 고르기 없이: 말하는 사람 시트의 '목소리 묘사(영어)' 한 줄만 영상 AI 글에 (영상 엔진 자체 소리도 같은 음색으로)
          const vrefs = (item.refs?.length ? item.refs : item.voiceRefs) || [], ref = vrefs.find(r => sameVoice(name, r)) || (vrefs.length === 1 ? vrefs[0] : null);
          speakers.set(name,{desc:String(ref?.vdesc || '').trim()});
        }
        if (text && !speakers.has(name)) {
          const voice = el('select', {'aria-label':name}, ...voices.map(v=>el('option',{value:v.id,text:L(v.ko,v.en)||v.id})));
          const prev = await kv.get(prefix+'voice:'+name);
          // 12-22: 그 인물 시트의 목소리 설정(이 폰 설정 > PC 시트 '- AI 목소리:')이 먼저, 없으면 예전처럼 지난번 고른 목소리 → 기본
          /* 12-22 대표님 "캐릭터시트의 음성 안따라간다": ① 원본 영상을 다시 쓰는 길([AI 더빙·입맞춤 다시]·영상 다시 쓰기)은 refs 가 비어(시트 그림을 안 보내므로) 시트 목소리를 못 찾았고,
             ② 말하는 사람 이름이 시트 이름과 글자 그대로 같을 때만 찾아(성 뺀 이름·시트 제목·여러 시트) 지난번 고른 목소리나 기본 목소리로 몰래 떨어졌다
             → 장면에 넣은 시트(voiceRefs)에서 같은 인물을 찾고, 하나면 그 시트, 여럿인데 모르면 가운데 창에서 고르게 함 */
          const vrefs = (item.refs?.length ? item.refs : item.voiceRefs) || [];
          let ref = vrefs.find(r => sameVoice(name, r)) || (vrefs.length === 1 ? vrefs[0] : null);
          if (!ref && vrefs.length > 1) {
            const pick = await dialog({title:t('vox.whoT'),why:t('vox.who',{s:item.label,line:text.slice(0,60)}),
              buttons:[{key:'dlg.cancel',tip:'tip.cancel'},...vrefs.map((r,i)=>({key:r.who || r.tag,tip:'tip.voxWho',value:'r'+i}))]});
            if (!/^r\d+$/.test(String(pick || ''))) return pre(t('reels.step.cancel'));
            guard(); ref = vrefs[+pick.slice(1)];
          }
          const sv = ref && window.memoSheetVox ? await window.memoSheetVox(ref) : null;
          voice.value = voices.some(v=>v.id===sv?.id) ? sv.id : voices.some(v=>v.id===prev) ? prev : voices[0].id;
          const range = (k,min,max,step,v,tip) => { const r = el('input',{type:'range',min,max,step,'aria-label':name+' · '+t('vox.'+k),'data-tip-key':tip}), out = el('span',{class:'muted'});
            const show = () => { out.textContent = k==='speed' ? '×'+(+r.value).toFixed(2) : (+r.value>0?'+':'')+r.value; }; r.value = String(v); show(); r.addEventListener('input',show);
            return {r,row:el('label',{},name+' · '+t('vox.'+k)+' ',out,r)}; };
          const speed = range('speed',0.5,2,0.05,sv?.speed ?? 1,'tip.voxSpeed'), pitch = range('pitch',-12,12,1,sv?.pitch ?? 0,'tip.voxPitch');
          speakers.set(name,{voice,speed:speed.r,pitch:pitch.r,emo:sv?.emotion || '',desc:String(ref?.vdesc || '').trim()}); // 12-22 시트의 기본 감정(말투 칸, 자동이면 '') · 12-26 시트 목소리 묘사(영어) 한 줄
          // 12-22 대표님 "목소리 조절 핸들은 생겼던데 그럼 목소리 듣기는??": 고른 목소리·빠르기·높낮이로 이 장면 대사 앞부분을 (시트 목소리 설정의 들어 보기와 같은 방식)
          const heard = el('p',{class:'muted',role:'status'});
          const tryBtn = el('button',{type:'button','data-tip-key':'tip.voxTryDub',text:t('vox.try')});
          tryBtn.addEventListener('click',() => window.memoVoxTry?.({id:voice.value,speed:+speed.r.value,pitch:Math.round(+pitch.r.value),emotion:sv?.emotion || ''},text.slice(0,40),tryBtn,heard,prices));
          window.memoVoxLabel?.(tryBtn,text.slice(0,40),prices); // 12-22: 버튼 글에 크레딧, 한 번 누르면 바로
          box.append(el('label',{},name+' · '+L('한국어 목소리','Korean voice'),voice), speed.row, pitch.row, el('div',{class:'row'},tryBtn), heard, ...(sv ? [el('p',{class:'muted',text:t('dub.fromSheet')})] : []));
        }
        const detail=el('fieldset',{},el('legend',{text:item.label}),
          item.sheetNote ? el('p',{class:'muted',text:item.sheetNote}) : null,
          el('p',{text:text ? name+' · '+text : DUB_OFF && line ? name+' · '+line : L('대사 없음 · 영상만 제작','No dialogue · video only')}));
        const prior = item.sourceId && await kv.get(prefix+'draft-source:'+item.sourceId);
        const keep=el('input',{type:'checkbox',checked:prior ? !!prior.keep : true}); // 12-22 기본 켬: 대사 앞뒤는 영상 AI 원래 소리
        if (text) detail.append(el('label',{},keep,L('대사 전후 원음 유지','Keep original sound outside speech')));
        if (!DUB_OFF && text && (parsed.langs.length > 1 || (parsed.langs[0] && parsed.langs[0] !== 'ko'))) // 12-26 GPT 제안 E1: 다른 언어 구절이 있으면 알림만 (원문은 그대로 보냄)
          detail.append(el('p',{class:'muted',text:t('dub.mixLang',{l:parsed.langs.map(x=>L(...(LANG_NAME[x] || [x,x]))).join(' · ')})}));
        box.append(detail);
        if (text && text.length > prices.tts.maxChars) stop(item.label+' · '+L('대사를 줄여 주세요.', 'Shorten the dialogue.'));
        const secs = item.original ? checkVideo(item.original,prices.lipsync.maxSeconds) : item.seconds;
        if (text && start>=secs) stop(item.label+' · '+L('대사 시작 시간을 줄이세요.', 'Choose an earlier start.'));
        const tts = text ? Math.max(1, Math.ceil(text.length * prices.tts.per1000 / 1000 - 1e-9)) : 0;
        const lip = text ? cost(secs,prices.lipsync.perSec) : 0;
        const ask = n => item.ask(n) + (text ? '\n한국어 더빙용. 말하는 인물 한 사람의 얼굴과 입을 가리지 않는다. 대사 시작 '+start+'초.' : '');
        const input = item.original ? '' : ask(secs);
        const media = {form:1,workflow:'memo-reels',tier:'fast',seconds:secs,aspect:'9:16'};
        const more = moreLines(item, parsed, speakers.get(name)?.desc || '');
        const quote = item.original ? {credits:0} : await api('POST','/v1/ai/video',{...media,dryRun:true,precheck:'reels',prompt:item.text,memoRefCount:item.refs.length});
        const prompt = input ? await api('POST','/v1/ai/text',{task:'reels-video',input:withExtra(input,item,line,more),maxTokens:600,memoDubQuote:true,...musicOf(item)}) : {credits:0}; // 실제로 보낼 글(덧붙인 줄 포함)로 값을 물음
        if (![tts,lip,quote.credits,prompt.credits].every(n=>Number.isSafeInteger(n) && n>=0)) stop(L('가격 확인 실패','Price unavailable'));
        const total = tts + lip + quote.credits + prompt.credits;
        if (!Number.isSafeInteger(total)) stop(L('가격 확인 실패','Price unavailable'));
        // 12-23 대표님 "확인창 때문에 짜증": 단계 사이 추가 비용 창을 없앤 대신, 처음 창에 '대사가 길면 최대'를 함께 (영상 늘림 10초·입 맞춤 최대 길이)
        const longer = text && !item.original && secs < 10 ? await api('POST','/v1/ai/video',{...media,seconds:10,dryRun:true,precheck:'reels',prompt:item.text,memoRefCount:item.refs.length}) : null;
        const extraMax = Math.max(0, (longer?.credits || quote.credits) - quote.credits) + (text && !item.original ? Math.max(0, cost(Math.max(secs, prices.lipsync.maxSeconds), prices.lipsync.perSec) - lip) : 0);
        const was = !text && !item.original ? await peek(item,input) : null;
        const resumeOnly = !!was?.text?.result && !!(was.video?.job || was.video?.asset);
        plans.push({resumeOnly,item,ask,name,tune:DUB_OFF ? null : speakers.get(name),more,text,line,start,keepBox:keep,media,tts,lip,input,total,extraMax:Number.isSafeInteger(extraMax) ? extraMax : 0,video:quote.credits,writing:prompt.credits});
      }
      if (!plans.length) return pre(L('읽을 대사가 없어요.', 'No dialogue.'));
      const sum = k => plans.reduce((n,p) => n+p[k],0);
      guard();
      if (halted) return stopped(); // 비용 확인 전에 멈춤: 아무것도 보내지 않음
      if (plans.every(p=>p.resumeOnly)) pre(t('dub.resumeFree'));
      else if (ctl.auto) pre(L('대기','Queued')); // 12-23 숏폼 드라마 [끝까지 AI로 만들기]: 처음 창에서 이미 합계를 확인함
      else {
        pre(t('reels.step.wait'));
        const me = await api('GET','/v1/me').catch(()=>null), left = typeof me?.credits === 'number' && !me.pass ? me.credits : null; guard();
        if (left != null && left < sum('total')) { await dialog({title:t('dr.allShortT'),why:t('dr.allShort',{sum:sum('total'),left}),bad:true}); return pre(t('reels.step.cancel')); } // 12-23 크레딧이 모자라면 시작 전에
        const more = sum('extraMax') ? t('dub.maxNote',{n:sum('total')+sum('extraMax')}) + (left != null && left < sum('total')+sum('extraMax') ? t('dr.allMaxWarn') : '') : '';
        if (!await yes(DUB_OFF ? t('dub.costV', {n0:sum('total'), n1:sum('writing'), n2:sum('video')}) + more : t('ui.753', {n0:sum('total'), n1:sum('writing'), n2:sum('video'), n3:sum('tts'), n4:sum('lip')}) + more,box,'dub.go')) return pre(t('reels.step.cancel'));
      }
      guard();
      for (const p of plans) {
        p.voice=p.tune?.voice.value || '';
        p.speed=p.tune ? Math.min(2,Math.max(0.5,+p.tune.speed.value || 1)) : 1;
        p.pitch=p.tune ? Math.min(12,Math.max(-12,Math.round(+p.tune.pitch.value) || 0)) : 0;
        p.emo=p.tune?.emo || '';
        p.keep=p.keepBox.checked;
      }
      const limit=await bgLimit(2), free=Math.max(0,limit-(await (typeof bgBusy==='function'?bgBusy:typeof bgMine==='function'?bgMine:bgList)()).length);
      if(!free) { // 12-22 대표님: 동시 한도를 넘으면 화면 가운데 창으로
        void dialog({title:t('jobs.maxT'),why:t('jobs.max',{n:limit}),bad:true});
        stop(L('진행 중인 영상이 끝나면 다시 시도하세요.', 'Wait for active videos to finish.'));
      }
      pre(L('대기','Queued'));
      guard();
      if (halted) return stopped();
      await accepted();
      let approval = Promise.resolve();
      const statuses = new Map(plans.map(p=>[p.item.label,L('대기','Queued')]));
      const report = (p,msg) => {
        p.item.phase?.(msg); statuses.set(p.item.label,msg); notify([...statuses].map(([k,v])=>k+' · '+v).join('\n'));
        const id = 'dub:'+token+':'+(p.item.bar || p.item.id); window.memoMaking?.(id,{kind:p.item.making || 'reels',title:p.item.makingTitle || p.item.label,step:msg}); mark(id);
      };
      async function execute(p) {
        const {item,text,start,voice} = p, line = p.line ?? text; // line: 대사 원문이 있으면 '말없이 연기' 줄·소리 빼기를 하지 않음
        const mute = isReel(item) && !aiSound() && !line && !soundCue(item.fields); // 릴스에서 [영상 AI 소리 살리기]를 끄고, 대사가 비고 대본에 소리가 없으면 받은 영상의 소리 트랙을 뺌 (드라마는 빼지 않음)
        report(p,L('시트 준비 중','Preparing references'));
        const primary = prefix + 'job:' + await digest([item.id,item.sourceId || '',p.input,item.refs?.map(x=>x.sid || rlKey(x))]);
        const link = id => prefix+'resume:'+id;
        const versions = item.refs?.map(r=>r.h || '');
        const revision = versions?.some(Boolean) ? await digest(versions) : '';
        const linked = item.sourceId && await kv.get(link(item.sourceId));
        let journal = linked || primary;
        guard();
        let state = await kv.get(journal) || {};
        if (!linked && revision && state.sheetRevision && state.sheetRevision !== revision) {
          journal = primary + ':' + revision;
          state = await kv.get(journal) || {};
        }
        if (!linked && revision) state.sheetRevision = revision;
        let originalId = item.sourceId;
        const save = () => kv.persist(journal,state);
        // '만드는 중' 목록(rl-pending)에 남길 줄. asset: 이미 다 된 완성 번호. past: 입력이 달라진 지난 영상이라 드라마 장면에는 넣지 않음(저장소에만)
        const waiting = (jobId,asset,past) => {
          const {drScene,...info} = item.bgInfo || {};
          return {jobId,at:Date.now(),owner:typeof bgOwner==='function'?bgOwner():'',...(asset ? {asset} : {}),info:{...info,...(drScene && !past ? {drScene} : {}),making:item.making || 'reels',makingTitle:item.makingTitle || item.label || '',dub:{journal,...(mute ? {mute:1} : {})}}};
        };
        async function step(kind, signature, body, cap) {
          guard();
          const hash = await digest(signature);
          let s = state[kind];
          /* 12-22 대표님 "입맞춤 하나는 계속 안된다"(장면 2 '이전 요청을 먼저 끝내 주세요'에 갇힘): 같은 장면 기록에 입력이 다른 지난 요청(예: 지난번 목소리로 만든 입 맞춤이
             끊겨 완성 번호가 없는 것)이 남아 있으면 영영 멈췄다. 입력이 다르면 지난 요청은 이번에 쓸 수 없으므로 정리하고 새 요청 번호로 한다
             (이번 입력의 비용은 방금 비용 창에서 확인함. 입력이 같으면 hash가 같아 예전처럼 같은 요청 번호로 이어 받아 두 번 나가지 않음) */
          if (s && s.hash !== hash && !s.asset && !s.result) {
            // 남은 작업 번호가 있으면 먼저 서버에 물음 (총괄 단서): 만드는 중이면 맨 위 줄에 보이며 끝날 때까지 기다리고, 실패면 서버 까닭·환불을 한 줄로 남김.
            // 다 된 것도 입력(목소리·대사·영상)이 이번과 달라 이번 결과로 쓸 수 없으므로 기록만 정리 (같은 입력이면 hash가 같아 이 길로 오지 않고 그대로 받아 씀)
            let lost = false; // 12-31 다 된 지난 영상을 저장소에 못 넣음 → 대기표를 남겨 받기만 다시
            if (s.job) {
              let old, miss = 0;
              for (let n=0; n<600; n++) {
                try { old = await api('GET','/v1/jobs/'+encodeURIComponent(s.job)); miss = 0; }
                catch (e) { guard(); if (e.code === 'not_found') { old = null; break; } if (!bgSoft(e) || ++miss >= BG.misses) throw e; await wait(3200 + Math.min(miss,6)*2000); continue; }
                if (old.status !== 'running') break;
                report(p,L('지난 요청이 서버에서 끝나기를 기다리는 중','Waiting for the previous request on the server'));
                await wait(3200);
              }
              if (old?.status === 'failed') report(p,L('지난 요청 실패 · ','Previous request failed · ')+serverWhy(old)+L(' · 새로 요청해요',' · requesting again'));
              // 다 된 지난 결과(영상·입 맞춤)는 이미 크레딧을 쓴 것이라 버리지 않고 고를 수 있게 둠 (릴스: 저장소, 드라마: 장면의 [이전 더빙]·저장소)
              if (old?.status === 'done' && old.assetId && (kind === 'video' || kind === 'lipsync') && item.keepOld) {
                try { lost = await item.keepOld(await api('GET','/v1/assets/'+encodeURIComponent(old.assetId)), kind, old.assetId) === false; if (!lost) report(p,L('지난 요청 결과를 보관함에 두었어요 · 새로 요청해요','Kept the previous result · requesting again')); }
                catch (e) { guard(); if (!bgSoft(e)) throw e; lost = true; } // 받기만 실패: 서버 결과는 남아 있음(180일)
                if (lost && kind === 'video') await bgKeep(waiting(s.job,old.assetId,true)); else lost = false;
              }
            }
            if (kind === 'video' && s.job && !lost && typeof bgDrop === 'function') await bgDrop(s.job);
            delete state[kind]; s = null; await save();
          }
          if (!s || s.hash !== hash) {
            // Honor IDs from a previous app version that had already started the scene.
            const old = item.legacyRequest;
            const id = old && kind==='text' ? old+'-text' : old && kind==='video' ? old : rlRid();
            state[kind] = s = {hash,id};
            await save();
          }
          if (s.result || s.asset) return s.result || s.asset;
          if (!s.job) {
            halt(); // 12-22 [멈추기]: 새 요청은 보내지 않음 (이미 받은 작업 번호가 있으면 아래에서 끝까지 받아 저장)
            let result;
            for (let attempt=0; ; attempt++) {
              try { result = await api('POST','/v1/ai/'+kind,{...body,requestId:s.id,memoDubCap:cap}); break; }
              catch (e) {
                if (e.code !== 'rate_limited' || attempt >= 5) throw e;
                await wait(10000);
              }
            }
            guard();
            if (kind === 'text') {
              if (!result.text?.trim()) throw {code:'ai_empty'};
              s.result = result.text; await save(); return s.result;
            }
            if (!result.jobId) throw {code:'network'};
            s.job = result.jobId; await save();
          }
          item.onJob?.(kind); // 12-22 대표님 "버튼 살아나서 다른 영상 만들 수 있어야": 서버가 작업 번호를 준 순간 부른 화면의 버튼을 풂 (이 실행은 계속 기다려 받음)
          /* 12-22 대표님 "꼭 다 만들어 졌으면서 저장소에 새로고침해도 안뜨다가 만들기를 한번더 누르면 바로 생성 됐다며 뜨는데":
             완성은 이 화면이 3초마다 묻는 것으로만 받았다 → 폰 화면이 꺼지거나 앱을 나가 한 번만 끊겨도(network) 기다리기가 멈추고,
             작업 번호가 이 실행의 기록(journal)에만 있어 앱을 다시 열거나 저장소를 새로고침해도 아무도 묻지 않았다. 다시 누르면 같은 기록으로 이어 받아 그제야 떴다.
             → 영상 작업 번호를 '만드는 중' 목록(rl-pending)에도 남겨 bgCheck(앱 켤 때·화면 돌아올 때·저장소 열 때)가 받아 저장소에 넣고, 잠깐 끊김은 다시 물음 */
          const bgx = kind === 'video' && typeof bgRemember === 'function' ? waiting(s.job) : null;
          if (bgx) { BG.live.add(bgx.jobId); window.memoMaking?.('bg:'+bgx.jobId,null); await bgRemember(bgx); bgShow(); } // 12-22: 같은 작업이 맨 위에 두 줄로 겹치지 않게
          let got = false; // 다 됐으면 폰에 저장할 때까지 이 실행이 맡음(BG.live) → 끝나면 go()에서 놓음
          try {
            let miss = 0;
            for (let n=0;n<600;n++) {
              await wait(3200 + Math.min(miss,6)*2000);
              let job;
              try { job = await api('GET','/v1/jobs/'+encodeURIComponent(s.job)); miss = 0; }
              catch (e) { guard(); if (!bgSoft(e) || ++miss >= BG.misses) throw e; continue; } // 잠깐 끊김은 다시 물음 (작업 번호는 남아 나중에도 받음)
              guard();
              if (job.status === 'running') continue;
              if (job.status !== 'done' || !job.assetId) {
                if (job.status === 'failed') { delete state[kind]; await save(); if (bgx) await bgDrop(bgx.jobId); }
                throw {code:job.error || 'ai_failed',info:job.why,message:serverWhy(job)}; // 12-22: 서버가 돌려준 까닭(코드·문구)을 그대로
              }
              s.asset = job.assetId; await save();
              /* 12-31 "만들어졌다는 표시 뒤에 영상이 없음": 여기서 대기표(rl-pending)를 지우면, 영상을 받다가 끊기거나 저장에 실패했을 때 아무도 다시 받지 않았다.
                 → 완성 번호만 적어 두고, 지우기는 item.store(폰 저장 확인)가 끝난 뒤에 함 */
              if (bgx) await bgMark(bgx.jobId,s.asset);
              got = true; return s.asset;
            }
            throw {code:'wait'};
          } finally { if (bgx && !got) BG.live.delete(bgx.jobId); }
        }
        const get = id => api('GET','/v1/assets/'+encodeURIComponent(id));
        let audio, bytes = item.original;
        p.saved = !!bytes; // 영상이 이미 폰([내 릴스])에 있음: 뒤 단계가 실패해도 영상은 남는다
        const sheets = bytes ? [] : await Promise.all(item.refs.map(rlPreparedSheet));
        guard();
        // 12-22 철칙 10-1 (대표님 "시트 빠져 있다"): 시트를 골랐는데 요청에 붙을 시트가 없거나 모자라면 아무 단계도 보내지 않음(크레딧 안 빠짐) → 가운데 창
        if (!bytes && ((item.needSheet && !sheets.length) || sheets.length !== (item.refs?.length || 0))) throw {code:'no_sheet',message:t('sheet.miss',{s:item.label})};
        if (text) {
          report(p,L('한국어 음성 생성 중','Creating voice'));
          await kv.persist(prefix+'voice:'+p.name,voice);
          const emotion = item.emotion || p.emo || ''; // 12-21 [AI 더빙·입맞춤 다시]의 감정 (서버 EMOTIONS) → 없으면 12-22 시트의 기본 감정 → 둘 다 없으면 자동
          const tune = {...(p.speed !== 1 ? {speed:p.speed} : {}), ...(p.pitch ? {pitch:p.pitch} : {})}, tuned = Object.keys(tune).length ? [tune] : []; // 12-22 시트 목소리 빠르기·높낮이 (기본값이면 예전 요청과 같은 서명)
          const audioId = await step('tts',[...(emotion ? [text,voice,emotion] : [text,voice]), ...tuned],{voice,text,...(emotion ? {emotion} : {}),...tune},p.tts);
          const sound = await get(audioId);
          audio = await new OfflineAudioContext(1,1,24000).decodeAudioData(sound.slice().buffer);
          const needed = Math.ceil(start + audio.duration);
          if (start + audio.duration > p.media.seconds) {
            if (bytes || needed > 10) stop(L('대사가 너무 길어요. 문장을 줄이세요.', 'Shorten the line.'));
            const media = {...p.media,seconds:needed}, input = p.ask(needed);
            const videoQuote = await api('POST','/v1/ai/video',{...media,dryRun:true,precheck:'reels',prompt:item.text,memoRefCount:item.refs.length});
            const promptQuote = await api('POST','/v1/ai/text',{task:'reels-video',input:withExtra(input,item,text,p.more),maxTokens:600,memoDubQuote:true,...musicOf(item)});
            const lip = cost(needed,prices.lipsync.perSec);
            const extra = videoQuote.credits + promptQuote.credits + lip + p.tts - p.total;
            if (!Number.isSafeInteger(extra)) stop('price');
            if (extra > 0) {
              const approve = async () => { guard(); halt(); }; // 12-23: 다시 묻지 않음 (처음 창의 '최대'에 들어 있음)
              const pending = approval.then(approve);
              approval = pending.catch(()=>{});
              await pending;
            }
            Object.assign(p,{media,input,video:videoQuote.credits,writing:promptQuote.credits,lip});
          }
        }
        if (!bytes) {
          report(p,L('영상 준비 중','Preparing video'));
          // 대사가 빈 장면: 소리 한 줄(긍정문)을 글 AI에 함께. 새 요청부터만(이어 받는 지난 요청은 같은 글 그대로)
          // 인물 이름 대신 'the person of [sheet N]'(대표님 "나도리 나도리 하던데")도 새 요청부터
          if (!state.text && !state.video) { state.anon = 1; state.more = 1; if (!line) state.quiet = aiOn(item) ? 0 : soundCue(item.fields) ? 2 : 1; await save(); }
          const extra = state.anon ? extraLines(item, line, state.quiet, state.more ? p.more : []) : []; // 값을 물은 글과 같은 줄 (12-26 대사 원문·목소리·등장 줄은 새 요청부터)
          const asked = extra.length ? p.input + '\n' + extra.join('\n') : p.input;
          let prompt = await step('text',asked,{task:'reels-video',input:asked,maxTokens:600,lang:prefs.lang,...musicOf(item)},p.writing);
          prompt = prompt.trim().replace(/^\x60{3}\w*\s*|\s*\x60{3}$/g,'').trim();
          if (!prompt) stop(L('영상 프롬프트가 비어 있어요.', 'The video prompt is empty.'));
          if (!prompt.toLowerCase().startsWith(item.art.toLowerCase().slice(0,40))) prompt = item.art + '. ' + prompt;
          prompt = rlBindSheets(prompt,item.refs,!!state.anon);
          const videoId = await step('video',prompt,{...p.media,prompt,...(sheets.length ? {sheets} : {}),...musicOf(item)},p.video);
          p.job = state.video?.job; if (p.job) BG.live.add(p.job); // 이어 받는 길(완성 번호가 이미 있음)도 저장할 때까지 이 실행이 맡음
          bytes = await get(videoId);
          if (!isClip(bytes)) throw {code:'save_failed'}; // 12-31 빈 응답·고장 난 응답은 완성으로 치지 않고 같은 번호로 다시 받음
          if (mute) bytes = silence(bytes);
          guard();
          originalId = videoId;
          await kv.persist(link(videoId),journal);
          await kv.persist(prefix+'draft-source:'+videoId,{text,start,keep:p.keep});
          guard(); const stored = await item.store(bytes,false,videoId,videoId); p.saved = true;
          if (stored === false) { const x = waiting(p.job || 'asset-'+videoId,videoId); await bgKeep(x); bgLate(x.jobId); } else if (p.job) await bgDrop(p.job);
          if (p.job) { BG.live.delete(p.job); p.job = ''; } // 폰에 저장된 것을 확인한 뒤에만 대기표를 지움. false: 드라마 장면에는 들어갔지만 저장소에는 못 넣음 → 남겨 다시 받음 (01-02)
        }
        if (audio) {
          report(p,L('입 맞춤 준비 중','Preparing sync')); p.lipping = true;
          const seconds = checkVideo(bytes,prices.lipsync.maxSeconds);
          if (start + audio.duration > seconds) stop(L('대사가 영상보다 길어요.', 'Dialogue exceeds the clip.'));
          const actual = cost(seconds,prices.lipsync.perSec);
          if (actual > p.lip) {
            halt(); // 12-23: 다시 묻지 않음 (처음 창의 '최대'에 들어 있음)
            guard(); p.lip = actual;
          }
          const track = await soundtrack(bytes,audio,seconds,start,p.keep);
          report(p,L('입 맞춤 중','Syncing lips'));
          const video = !item.original && state.video?.asset || {type:'video/mp4',data:b64(bytes)};
          const id = await step('lipsync',[state.tts.asset,originalId,start,p.keep,seconds],{video,audio:track},p.lip);
          const out = await get(id);
          guard(); await item.store(out,true,id,originalId);
        }
        if (originalId) {
          await kv.del(link(originalId));
          await kv.del(prefix+'draft-source:'+originalId);
        }

        await kv.del(journal);
        report(p,audio ? L('더빙과 입 맞춤 완료','Dubbing and lip sync complete') : DUB_OFF ? L('영상 완료','Video complete') : L('영상만 완료 · 읽을 대사 없음','Video only · no spoken line'));
      }
      let cursor = 0;
      async function worker() {
        while (cursor < plans.length) {
          const p = plans[cursor++];
          try {
            guard();
            if (halted) { report(p,t('stop.one')); continue; } // 아직 시작하지 않은 장면: 보내지 않음
            await slot(Math.min(2,free), async () => {
              guard();
              // Leave not-yet-started scenes queued. In-flight work retains its request IDs and results.
              const go = async () => { if (halted || p.item.paused?.()) return report(p,t('stop.one')); try { await execute(p); } finally { if (p.job) { BG.live.delete(p.job); clearTimeout(BG.again); BG.again = setTimeout(bgCheck,20000); } } finished.add(p); }; // 저장 전에 끊겼으면 대기표가 남아 20초 뒤 받기만 다시
              if (halted || p.item.paused?.()) return go();
              if(!navigator.locks) return go();
              await navigator.locks.request('memo-create:'+p.item.id+(p.item.lockTag ? ':'+p.item.lockTag : ''),{ifAvailable:true},lock=>{ // 12-22 릴스는 글마다 따로 (다른 글은 함께, 같은 글은 한 번만)
                if(halted || p.item.paused?.()) return go();
                if(!lock) stop(L('다른 창에서 이미 제작 중이에요.', 'Already generating in another tab.'));
                return go();
              });
            });
          }
          catch (e) {
            guard();
            if (e.code === 'stopped') { report(p,t('stop.one')); continue; }
            if (e.code === 'no_sheet') void dialog({title:t('sheet.missT'),why:e.message,bad:true}); // 멈춤: 실패로 두지 않음 (받은 것은 저장됨, [이어서 만들기]로 남은 단계만)
            const msg = e.message || e.code || 'network';
            if (e.code === 'rate_limited') void dialog({title:t('jobs.maxT'),why:t('jobs.max',{n:BG.max || free}),bad:true}); // 12-22 서버 동시 한도도 가운데 창으로
            /* 12-22 대표님 "릴스만들 때 다 만들어 졌는데 실패했다는 메세지가 떠": 영상은 이미 만들어 저장한 뒤(릴스는 [내 릴스], 드라마는 장면) 입 맞춤(립싱크) 단계가 실패해도
               '중단 · 같은 설정으로 재시도 · ai_failed'만 띄워 릴스 전체가 실패한 것처럼 보였다 → 영상은 저장됐고 입 맞춤만 못 했다고, 크레딧 처리와 함께 */
            if (p.job && isReel(p.item) && (bgSoft(e) || e.code === 'save_failed')) { // 12-31 영상은 다 됐는데 받기·저장만 못 함: 실패가 아니라 다시 받음
              if (e.code === 'save_failed') bgLate(p.job);
              report(p,t(e.code === 'save_failed' ? 'my.keepFail' : 'jobs.later')); continue;
            }
            const back = e.info?.refund === 'refunded' ? L(' · 입 맞춤 크레딧은 돌려드렸어요',' · Lip sync credits were refunded') : e.info?.refund === 'not_charged' ? L(' · 입 맞춤 크레딧은 빠지지 않았어요',' · No lip sync credits were used') : '';
            if (p.saved && p.lipping) report(p,L('영상은 완성해 저장했어요 · 입 맞춤만 못 했어요 · ','Video finished and saved · only lip sync failed · ')+msg+back);
            else report(p,L('중단 · 같은 설정으로 재시도 · ','Paused · retry with the same settings · ')+msg);
            await p.item.failed?.(msg,e.code);
          }
        }
      }
      await Promise.allSettled(Array.from({length:Math.min(2,free,plans.length)},worker));
      if (halted || plans.some(p=>p.item.paused?.() && !finished.has(p))) stopped();
    } catch (e) {
      if (token === prefs.token && valid()) pre(e.message || e.code || 'network');
    } finally { // 마지막 결과 한 줄을 잠깐 남김. 멈췄으면 첫 줄에 '{d}개 만들었고 {n}개 멈췄어요'와 [이어서 만들기]
      let first = true;
      for (const id of shown) {
        const v = window.memoMakingGet?.(id);
        if (endWith) { window.memoMaking?.(id, {...(v || {kind:items[0]?.making || 'reels',title:items[0]?.makingTitle || items[0]?.label}), step:endWith.msg, end:true, ...(first ? {resume:endWith.resume} : {})}); first = false; }
        else window.memoMaking?.(id, v ? {...v,end:true} : null);
      }
    }
  }
  /* 12-21 대표님 "나도메모에서 숏폼 드라마!! 입 맞춤 다시하기!!!": 지금 더빙본의 소리 그대로, 입 맞추기 전 원본 영상에 입만 다시.
     목소리·영상은 다시 만들지 않는다. 크레딧 확인은 한 번. 요청 번호는 기록해 두어 끊겨도 같은 번호로 이어 받는다(두 번 결제 X) */
  async function relip(item, notify, valid = () => true) {
    if (!prefs.token) return loginFail({code:'no_auth'});
    const token = prefs.token, owner = prefs.email, server = apiOf(), prefix = 'memo-dub:' + server + ':' + owner + ':';
    const guard = () => { if (!valid() || server !== apiOf() || token !== prefs.token || owner !== prefs.email) stop(L('계정이나 작업이 변경됐어요.', 'Account or project changed.')); };
    const api = (method, path, body) => { guard(); return aiCall(method, path, body); };
    const bar = (step, end) => window.memoMaking?.('relip:'+item.id,{kind:item.making || 'drama',title:item.makingTitle || item.label || '',step,...(end ? {end} : {})});
    let last = null, halted = false;
    const quit = () => { halted = true; }, halt = () => { if (halted) throw {code:'stopped',message:t('stop.one')}; };
    try {
      bar(t('redo.check')); window.memoMakingStop?.('relip:'+item.id,quit); // 12-22 [멈추기]: 요청을 보내기 전까지

      if (typeof OfflineAudioContext === 'undefined') stop(L('이 브라우저에서는 입 맞춤용 음성을 만들 수 없어요.', 'This browser does not support voice processing.'));
      const prices = await api('GET','/v1/pricing');
      if (!prices.lipsync) stop(L('가격 확인 실패','Price unavailable'));
      const seconds = checkVideo(item.original,prices.lipsync.maxSeconds), lip = cost(seconds,prices.lipsync.perSec);
      let sound;
      try { sound = await new OfflineAudioContext(1,1,24000).decodeAudioData(item.dub.slice().buffer); }
      catch { stop(t('relip.noDub')); }
      const journal = prefix + 'relip:' + await digest([item.id, item.original.length, item.dub.length, seconds]);
      let s = await kv.get(journal);
      if (!s) {
        if (!await confirmCost(guard,t('relip.ask',{n:lip,s:Math.ceil(seconds - 1e-9)}),null,'dub.go')) return false;
        s = {id:rlRid()}; await kv.persist(journal,s);
      }
      halt();
      item.phase?.(L('입 맞춤 중','Syncing lips'));
      bar(L('입 맞춤 중','Syncing lips')); window.memoMakingStop?.('relip:'+item.id,quit);
      if (!s.asset) {
        if (!s.job) {
          const track = await soundtrack(item.original,sound,seconds,0,false);
          halt(); window.memoMakingStop?.('relip:'+item.id,null); // 보낸 뒤에는 결과를 받아 저장만 남음
          let r;
          for (let attempt=0; ; attempt++) {
            try { r = await api('POST','/v1/ai/lipsync',{video:{type:'video/mp4',data:b64(item.original)},audio:track,requestId:s.id,memoDubCap:lip}); break; }
            catch (e) { if (e.code !== 'rate_limited' || attempt >= 5) throw e; await wait(10000); }
          }
          if (!r.jobId) throw {code:'network'};
          s.job = r.jobId; await kv.persist(journal,s);
        }
        for (let n=0; !s.asset; n++) {
          if (n >= 300) throw {code:'wait'};
          await wait(3200);
          const job = await api('GET','/v1/jobs/'+encodeURIComponent(s.job));
          if (job.status === 'running') continue;
          if (job.status !== 'done' || !job.assetId) { if (job.status === 'failed') await kv.del(journal); throw {code:job.error || 'ai_failed',info:job.why,message:serverWhy(job)}; }
          s.asset = job.assetId; await kv.persist(journal,s);
        }
      }
      const out = await api('GET','/v1/assets/'+encodeURIComponent(s.asset));
      guard(); await item.store(out,s.asset);
      await kv.del(journal);
      notify(t('relip.done')); last = t('relip.done');
      return true;
    } catch (e) {
      if (token === prefs.token && valid()) { notify(e.message || e.code || 'network'); last = e.message || e.code || 'network'; } // 장면을 '실패'로 두지 않음: 재시도가 영상을 새로 만들게 되므로. 기록이 남아 있으면 다시 눌렀을 때 같은 요청을 이어 받음
      return false;
    } finally { if (last) bar(last, true); else window.memoMaking?.('relip:'+item.id,null); }
  }
  return {run,relip,title,dialogue,parse:parseLine,off:DUB_OFF,duration,cost,silence};
})();
