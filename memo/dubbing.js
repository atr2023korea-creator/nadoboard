'use strict';
// General-rated reels only. Jobs use the existing authenticated media routes.
// A retry looks up the original request before submitting another paid step.
const MemoDub = (() => {
  const L = (ko, en) => prefs.lang === 'en' ? en : ko;
  const title = () => L('AI 한국어 더빙 · 입 맞춤', 'AI Korean dubbing & lip sync');
  const stop = message => { throw new Error(message); };
  const effects = /^(?:효과음|음악|배경음(?:악)?|웃음(?:소리)?|박수|소리|나레이션|내레이션|sfx|music|bgm|narration)(?:\s*[:：]|$)/i;
  function dialogue(raw) {
    const rows = [], names = new Set();
    for (const line of String(raw || '').split(/\r?\n/)) {
      const clean = line.replace(/\([^()]*\)|\[[^\]]*\]|【[^】]*】/g, '').trim();
      if (!clean || effects.test(clean)) continue;
      const m = /^([^:：]{1,32})[:：]\s*(.*)$/.exec(clean);
      if (m) names.add(m[1].trim());
      rows.push((m ? m[2] : clean).replace(/^[“"]|[”"]$/g, ''));
    }
    return { speaker: [...names][0] || '', multi: names.size > 1, text: rows.join(' ').trim() };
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
      catch { stop(L('원음이 없거나 읽을 수 없어요. 원음 유지 옵션을 끄고 재시도하세요.', 'Cannot decode original audio. Turn off original sound and retry.')); }
      const gain = put(track, 0), end = start + voice.duration;
      gain.setValueAtTime(1, Math.max(0, start - .03)); gain.linearRampToValueAtTime(0, start);
      gain.setValueAtTime(0, end); gain.linearRampToValueAtTime(1, end + .03);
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
  let running = false;
  async function run(items, notify, valid = () => true) {
    const begin = () => session(items,notify,valid);
    return navigator.locks ? navigator.locks.request('memo-dubbing',{ifAvailable:true}, lock=>lock ? begin() : toast(L('다른 창에서 더빙 중이에요.', 'Already dubbing in another tab.'))) : begin();
  }
  async function session(items, notify, valid) {
    if (running) return toast(L('더빙이 진행 중이에요.', 'Dubbing in progress.'));
    if (!prefs.token) return loginFail({code:'no_auth'});
    const token = prefs.token, owner = prefs.email, server = apiOf(), prefix = 'memo-dub:' + server + ':' + owner + ':';
    const guard = () => { if (!valid() || server !== apiOf() || token !== prefs.token || owner !== prefs.email) stop(L('계정이나 작업이 변경됐어요.', 'Account or project changed.')); };
    const api = (method, path, body) => { guard(); return aiCall(method, path, body); };
    running = true;
    try {
      const [prices, {voices}] = await Promise.all([api('GET','/v1/pricing'),api('GET','/v1/ai/voices')]);
      guard();
      if (!prices.memoDub || !voices?.length) stop(L('서버에서 아직 더빙을 지원하지 않아요.', 'Dubbing is unavailable on this server.'));
      const box = el('div', {class:'dub-panel'}, el('p',{class:'muted',text:L('한 장면에 한 사람만 말할 수 있어요. 얼굴이 여러 개면 입을 지정할 수 없어요. 읽을 대사만 남기세요. 빈 대사는 더빙을 건너뜁니다.', 'One speaker per scene. You cannot select a face. Keep only spoken words. Blank lines skip dubbing.')}));
      const speakers = new Map(), rows = [];
      for (const item of items) {
        const parsed = dialogue(item.fields.line);
        const draftKey = prefix+'draft:'+await digest([item.id,item.fields.line,item.text]);
        const previous = await kv.get(draftKey) || (item.sourceId && await kv.get(prefix+'draft-source:'+item.sourceId));
        const name = parsed.speaker || item.who || item.fields.who?.trim() || item.label;
        if (!speakers.has(name)) {
          const voice = el('select', {'aria-label':name}, ...voices.map(v => el('option',{value:v.id, text:L(v.ko,v.en) || v.id})));
          const prev = await kv.get(prefix+'voice:'+name);
          if (voices.some(v => v.id === prev)) voice.value = prev;
          speakers.set(name,voice);
          box.append(el('label',{},name+' · '+L('목소리','Voice'),voice));
        }
        const text = el('textarea',{rows:2, maxlength:prices.tts.maxChars, 'aria-label':item.label});
        text.value = previous?.text ?? (parsed.multi ? '' : parsed.text);
        const start = el('input',{type:'number',min:0,step:'.1',value:previous?.start || 0});
        const keep = el('input',{type:'checkbox',checked:previous?.keep});
        box.append(el('fieldset',{},el('legend',{text:item.label}),
          parsed.multi ? el('strong',{text:L('여러 화자 감지 · 한 사람의 대사만 입력하세요.', 'Multiple speakers. Enter just one line.')}) : null,
          text, el('label',{},L('대사 시작(초)','Speech start (s)'),start),
          el('label',{},keep,L('대사 전후 원음 유지','Keep sound before and after speech'))));
        rows.push({ item,draftKey,name,voice:speakers.get(name),text,start,keep,parsed });
      }
      guard();
      const yes = async (why,extra,key) => (await dialog({title:title(),why,extra,buttons:[{key:'dlg.cancel'},{key,value:'go'}]})) === 'go';
      if (!await yes(L('대사 중의 배경음과 웃음은 교체됩니다. 원본은 따로 보관합니다.', 'Speech replaces all sound in its interval. The original is kept.'),box,'dub.quote')) return;
      const plans = [];
      // Trimmed and edited lines are read exactly as confirmed in the voice form.
      for (const row of rows) {
        const {item, name, parsed} = row, text = row.text.value.trim(), start = Number(row.start.value), voice = row.voice.value;
        if (!text && item.original && !parsed.multi) continue;
        if ((!text && parsed.multi) || !Number.isFinite(start) || start < 0 || (!item.original && start >= item.seconds) || text.length > prices.tts.maxChars) stop(item.label+' · '+L('대사와 시작 시간을 확인하세요.', 'Check dialogue and start time.'));
        const secs = item.original ? checkVideo(item.original,prices.lipsync.maxSeconds) : item.seconds;
        if (text && start>=secs) stop(item.label+' · '+L('대사 시작 시간을 줄이세요.', 'Choose an earlier start.'));
        const tts = text ? Math.max(1, Math.ceil(text.length * prices.tts.per1000 / 1000 - 1e-9)) : 0;
        const lip = text ? cost(secs,prices.lipsync.perSec) : 0;
        const ask = n => item.ask(n) + (text ? '\n한국어 더빙용. 말하는 인물 한 사람의 얼굴과 입을 가리지 않는다. 대사 시작 '+start+'초.' : '');
        const input = item.original ? '' : ask(secs);
        const media = {form:1,workflow:'memo-reels',tier:'fast',seconds:secs,aspect:'9:16'};
        const quote = item.original ? {credits:0} : await api('POST','/v1/ai/video',{...media,dryRun:true,precheck:'reels',prompt:item.text,memoRefCount:item.refs.length});
        const prompt = input ? await api('POST','/v1/ai/text',{task:'reels-video',input,maxTokens:600,memoDubQuote:true}) : {credits:0};
        const total = tts + lip + quote.credits + prompt.credits;
        if (!Number.isSafeInteger(total)) stop(L('가격 확인 실패','Price unavailable'));
        plans.push({item,ask,draftKey:row.draftKey,name,voice,text,start,keep:row.keep.checked,media,tts,lip,input,total,video:quote.credits,writing:prompt.credits});
      }
      if (!plans.length) return notify(L('읽을 대사가 없어요.', 'No dialogue.'));
      const sum = k => plans.reduce((n,p) => n+p[k],0);
      guard();
      if (!await yes(L('최대 '+sum('total')+'크레딧 · 글 '+sum('writing')+' / 영상 '+sum('video')+' / 음성 '+sum('tts')+' / 입 맞춤 '+sum('lip')+'\n긴 대사는 음성 생성 후 중단될 수 있어요. 완료된 단계는 비용이 듭니다.','Up to '+sum('total')+' credits · prompt '+sum('writing')+' / video '+sum('video')+' / voice '+sum('tts')+' / lip sync '+sum('lip')+'\nLong lines may stop after voice generation. Completed steps are charged.'),null,'dub.go')) return;
      guard();
      let approval = Promise.resolve();
      const statuses = new Map(plans.map(p=>[p.item.label,L('대기','Queued')]));
      const report = (p,msg) => { statuses.set(p.item.label,msg); notify([...statuses].map(([k,v])=>k+' · '+v).join('\n')); };
      async function execute(p) {
        const {item,text,start,voice} = p;
        await kv.persist(p.draftKey,{text,start,keep:p.keep});
        const primary = prefix + 'job:' + await digest([item.id,item.sourceId || '',p.input,item.refs?.map(x=>x.sid || rlKey(x))]);
        const link = id => prefix+'resume:'+id;
        const journal = (item.sourceId && await kv.get(link(item.sourceId))) || primary;
        guard();
        const state = await kv.get(journal) || {};
        let originalId = item.sourceId;
        const save = () => kv.persist(journal,state);
        async function step(kind, signature, body, cap) {
          guard();
          const hash = await digest(signature);
          let s = state[kind];
          if (s && s.hash !== hash && !s.asset && !s.result) stop(L('이전 요청을 먼저 끝내 주세요.', 'Resume the previous request first.'));
          if (!s || s.hash !== hash) {
            state[kind] = s = {hash,id:rlRid()};
            await save();
          }
          if (s.result || s.asset) return s.result || s.asset;
          if (!s.job) {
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
          for (let n=0;n<300;n++) {
            await wait(3200);
            const job = await api('GET','/v1/jobs/'+encodeURIComponent(s.job));
            guard();
            if (job.status === 'running') continue;
            if (job.status !== 'done' || !job.assetId) {
              if (job.status === 'failed') { delete state[kind]; await save(); }
              throw {code:job.error || 'ai_failed'};
            }
            s.asset = job.assetId; await save(); return s.asset;
          }
          throw {code:'wait'};
        }
        const get = id => api('GET','/v1/assets/'+encodeURIComponent(id));
        let audio, bytes = item.original;
        if (text) {
          report(p,L('한국어 음성 생성 중','Creating voice'));
          await kv.persist(prefix+'voice:'+p.name,voice);
          const audioId = await step('tts',[text,voice],{voice,text},p.tts);
          const sound = await get(audioId);
          audio = await new OfflineAudioContext(1,1,24000).decodeAudioData(sound.slice().buffer);
          const needed = Math.ceil(start + audio.duration);
          if (start + audio.duration > p.media.seconds) {
            if (bytes || needed > 10) stop(L('대사가 너무 길어요. 문장을 줄이세요.', 'Shorten the line.'));
            const media = {...p.media,seconds:needed}, input = p.ask(needed);
            const videoQuote = await api('POST','/v1/ai/video',{...media,dryRun:true,precheck:'reels',prompt:item.text,memoRefCount:item.refs.length});
            const promptQuote = await api('POST','/v1/ai/text',{task:'reels-video',input,maxTokens:600,memoDubQuote:true});
            const lip = cost(needed,prices.lipsync.perSec);
            const extra = videoQuote.credits + promptQuote.credits + lip + p.tts - p.total;
            if (!Number.isSafeInteger(extra)) stop('price');
            if (extra > 0) {
              const approve = async () => {
                guard();
                if (!await yes(item.label+' · '+needed+L('초로 늘리면 최대 ',' seconds, up to ')+extra+L('크레딧이 추가됩니다. 음성은 이미 만들었습니다.', ' extra credits. Voice already generated.'),null,'dub.go'))
                  stop(L('음성만 완료 · 영상 연장 취소','Voice ready · extension cancelled'));
              };
              const pending = approval.then(approve);
              approval = pending.catch(()=>{});
              await pending;
            }
            Object.assign(p,{media,input,video:videoQuote.credits,writing:promptQuote.credits,lip});
          }
        }
        if (!bytes) {
          report(p,L('영상 준비 중','Preparing video'));
          const sheets = await Promise.all(item.refs.map(async r => ({who:r.who,img:{type:r.type || mime(r.path),data:b64(await rlBytes(r))}})));
          let prompt = await step('text',p.input,{task:'reels-video',input:p.input,maxTokens:600,lang:prefs.lang},p.writing);
          prompt = prompt.trim().replace(/^\x60{3}\w*\s*|\s*\x60{3}$/g,'').trim();
          if (!prompt.toLowerCase().startsWith(item.art.toLowerCase().slice(0,40))) prompt = item.art + '. ' + prompt;
          sheets.forEach((r,i) => { const tag = '[sheet '+(i+1)+']'; if (!prompt.includes(tag)) prompt += ' '+r.who+' '+tag+' follows '+tag+' for face, hair and outfit.'; });
          const videoId = await step('video',prompt,{...p.media,prompt,...(sheets.length ? {sheets} : {})},p.video);
          bytes = await get(videoId);
          guard();
          originalId = videoId;
          await kv.persist(link(videoId),journal);
          await kv.persist(prefix+'draft-source:'+videoId,{text,start,keep:p.keep});
          guard(); await item.store(bytes,false,videoId);
        }
        if (audio) {
          report(p,L('입 맞춤 준비 중','Preparing sync'));
          const seconds = checkVideo(bytes,prices.lipsync.maxSeconds);
          if (start + audio.duration > seconds) stop(L('대사가 영상보다 길어요.', 'Dialogue exceeds the clip.'));
          if (cost(seconds,prices.lipsync.perSec) > p.lip) stop(L('영상이 예상보다 길어요. 원본에서 비용을 다시 확인하세요.', 'Longer video. Confirm a new quote on the original.'));
          const track = await soundtrack(bytes,audio,seconds,start,p.keep);
          report(p,L('입 맞춤 중','Syncing lips'));
          const video = !item.original && state.video?.asset || {type:'video/mp4',data:b64(bytes)};
          const id = await step('lipsync',[state.tts.asset,originalId,start,p.keep,seconds],{video,audio:track},p.lip);
          const out = await get(id);
          guard(); await item.store(out,true,id);
        }
        if (originalId) {
          await kv.del(link(originalId));
          await kv.del(prefix+'draft-source:'+originalId);
        }
        await kv.del(p.draftKey);
        await kv.del(journal);
        report(p,L('완료','Done'));
      }
      let cursor = 0;
      async function worker() {
        while (cursor < plans.length) {
          const p = plans[cursor++];
          try { guard(); await execute(p); }
          catch (e) {
            guard();
            const msg = e.message || e.code || 'network';
            report(p,L('중단 · 같은 설정으로 재시도 · ','Paused · retry with the same settings · ')+msg);
          }
        }
      }
      const free = Math.max(0,(await bgLimit(2))-(await bgList()).length);
      if (!free) stop(L('진행 중인 영상이 끝나면 다시 시도하세요.', 'Wait for active videos to finish.'));
      await Promise.allSettled(Array.from({length:Math.min(2,free,plans.length)},worker));
    } catch (e) {
      if (token === prefs.token && valid()) notify(e.message || e.code || 'network');
    } finally { running = false; }
  }
  return {run,title,dialogue,duration,cost};
})();
