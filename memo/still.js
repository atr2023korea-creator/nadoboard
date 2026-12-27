'use strict';
// A separate general-rated still editor. Never inherit the video draft, rating or audio.
(() => {
  const node=k=>$('#still-'+k), L=memoLabel;
  const fields=['who','mood','place','situation','act','cam'];
  const key=()=> 'memo-still:'+(prefs.email||'').toLowerCase();
  const button=(title,on)=>el('button',{text:title,on:{click:on}});
  const jobs=window.memoImageJobs;
  const ask=async(title,why,ok,extra)=>'yes'===await dialog({title,why,extra,buttons:[
    {key:'dlg.cancel',tip:'tip.cancel'},{key:ok,value:'yes'}]});
  const status=text=>{node('status').textContent=text;};
  const fail=message=>{throw {sheetMessage:message};};
  let volatileDraft=null;
  let pins=[], owner='', busy=false, view=0, imageRun=0, url='', pending=false;
  const shown=()=>S.view==='still' && owner===key();
  window.campCtx['#still-cam']=()=>({texts:['who','place','situation','act'].map(k=>node(k).value),n:new Set(pins.map(p=>p.who)).size}); // 12-27 고르기 창 인물 구성 자동 표시
  const draft=()=>({pins:[...pins],size:node('size').value,art:node('art').value,
    fields:Object.fromEntries(fields.map(k=>[k,node(k).value]))});
  function fit() {
    if (!shown() || window.CSS?.supports?.('field-sizing','content')) return;
    for (const k of fields) {
      const ta=node(k); ta.style.height='auto';
      ta.style.height=(ta.scrollHeight+ta.offsetHeight-ta.clientHeight)+'px';
    }
  }
  function save() {
    if (!shown()) return;
    fit();
    volatileDraft={key:owner,value:draft()};
    try {localStorage.setItem(owner+':draft',JSON.stringify(volatileDraft.value)); volatileDraft=null;}
    catch {status(L('이 기기에 초안을 저장하지 못했어요.','Could not save this draft.'));}
  }
  function controls() {
    for (const el of node('form').querySelectorAll('button,textarea,select')) el.disabled=busy;
    node('add').disabled=busy || pins.length>=REELS.maxSheets;
    node('go').disabled=busy || !jobs;
    node('go').textContent=pending?L('결과 확인','Check result'):t('still.make');
    node('idea').disabled=busy || !pins.length;
  }
  function chips() {
    const row=node('pins'); row.hidden=!pins.length;
    row.replaceChildren(...pins.map((p,i)=>{
      const b=button(p.tag+' ×',()=>{
        pins.splice(i,1);
        node('who').value=node('who').value.split(p.tag).join('').replace(/(^[,\s]+|[,\s]+$)/g,'').replace(/,\s*,/g,', ');
        chips(); save();
      });
      b.setAttribute('aria-label',p.tag+L(' 빼기',' Remove')); return b;
    }));
    controls();
  }
  function fill(data) {
    pins=Array.isArray(data?.pins)?data.pins.map(rlPin):[];
    for (const k of fields) node(k).value=data?.fields?.[k] || '';
    for (const k of ['art','size']) {
      const el=node(k); el.value=data?.[k] || ''; if (el.selectedIndex<0) el.selectedIndex=0;
    }
    chips(); fit();
  }
  for (const k of [...fields,'art','size']) node(k).addEventListener('input',save);
  window.addEventListener('resize',fit);
  node('reset').onclick=async()=>{
    const id=view;
    if (!await ask(t('reels.reset'),L('이미지 입력과 시트 선택을 비울까요? 저장된 그림은 남아요.','Clear this editor? Saved images will remain.'),t('reels.reset')) || !shown() || id!==view) return;
    fill(null); save(); status('');
  };
  node('add').onclick=async()=>{
    const token=prefs.token, before=owner; save();
    const picked=await rlPickSheets(node('add'),pins.length,REELS.maxSheets,false,false);
    if (!picked || !shown() || token!==prefs.token || before!==owner) return;
    const combined=[...pins,...picked.map(rlPin)];
    if (combined.length>REELS.maxSheets || new Set(combined.map(p=>p.who)).size!==combined.length) return status(rlSheetMessage());
    pins=combined;
    const ta=node('who');
    ta.value=[ta.value.trim(),...picked.filter(x=>!ta.value.includes(x.tag)).map(x=>x.tag)].filter(Boolean).join(', ');
    chips(); save(); status('');
  };

  function clearImage() {
    imageRun++; node('result').replaceChildren(); node('result').hidden=true;
    if (url) URL.revokeObjectURL(url); url='';
  }
  async function gallery(index=0,focus=false) {
    clearImage();
    const id=imageRun, k=owner, active=()=>shown() && imageRun===id && owner===k;
    const list=await kv.get(k+':gallery') || [];
    if (!active() || !list[index]) return;
    const item=await kv.get(k+':image:'+list[index]);
    if (!active() || !item?.blob) return;
    const result=node('result'), src=url=URL.createObjectURL(item.blob);
    const prev=button(L('이전','Previous'),()=>gallery(index-1)), next=button(L('다음','Next'),()=>gallery(index+1));
    prev.disabled=index===0; next.disabled=index+1===list.length;
    const download=button(L('다운로드','Download'),()=>{
      const link=el('a',{href:src,download:'nado-'+list[index]+'.'+item.ext}); link.click();
    });
    const reuse=button(L('설정 다시 쓰기','Reuse settings'),async()=>{
      if (busy || !await ask(L('입력 불러오기','Restore settings'),L('이 그림의 시트와 장면 설정으로 바꿀까요?','Replace this draft with the sheets and scene for this image?'),L('불러오기','Restore')) || !active() || busy) return;
      fill(item.draft); save(); status(''); node('form').scrollIntoView({block:'start'});
    });
    result.replaceChildren(el('div',{class:'row still-actions'},prev,el('span',{class:'grow',text:(index+1)+' / '+list.length+' · '+item.size}),next),
      el('img',{src,alt:item.draft.fields.act}),el('div',{class:'row still-actions'},download,reuse));
    result.hidden=false;
    if (focus) result.scrollIntoView({block:'start'});
  }
  async function refresh() {
    const id=view, job=await kv.get(owner);
    if (!shown() || view!==id) return;
    pending=!!job; controls();
    if (pending && !busy && !node('status').textContent) status(L('이전 요청의 결과를 확인할 수 있어요.','Check the previous request.'));
  }
  function enter() {
    view++; owner=key(); pending=false; status('');
    let item=volatileDraft?.key===owner ? volatileDraft.value : null;
    if (!item) { volatileDraft=null; try { item=JSON.parse(localStorage.getItem(owner+':draft')); } catch {} }
    fill(item); void refresh(); void gallery();
  }
  function leave() {
    view++; clearImage(); owner=''; fill(null); status('');
  }
  window.memoStill={enter,leave};
  if (S.view==='still') enter();

  // PC SHEET_NOTE anchors the panel to the user's scene rather than the layout of the reference.
  const SHEET_NOTE = 'The attached image(s) are character sheets: preserve each face, hair, outfit design and colors; the pose, size and composition follow this panel, and the background, the room and the light come from this panel\'s text.';
  function prompt(data,cast) {
    const art=RL_ARTS.find(a=>a[0]===data.art)?.[1];
    if (!art) fail(t('still.hint'));
    return ['Style: '+art, 'Make one full-bleed general-audience still image of one moment. Fully clothed characters. No sheet layout, panels, labels, subtitles or speech balloons.',
      SHEET_NOTE, 'Match each person to their numbered reference. Keep their exact facial identity, hair, body proportions, garment design and accessories. Each sheet represents one person even when showing multiple views. Never copy its pose or repeat that person.',
      ...cast.map((r,i)=>'Image '+(i+1)+' = '+r.tag+' · '+r.who+' '+r.look+' '+r.outfit),
      ...fields.filter(k=>data.fields[k].trim()).map(k=>t('reels.f.'+k)+': '+(k==='cam' ? campAutoCam(data.fields[k].trim(),['who','place','situation','act'].map(f=>data.fields[f]),new Set(cast.map(c=>c.who)).size) : data.fields[k].trim()))].join('\n'); // 12-27 인물 구성 자동
  }
  async function recommend(cast,check,read) {
    const input=JSON.stringify({language:prefs.lang==='en'?'English':'Korean',seconds:5,cast});
    const cap=Math.ceil((Math.ceil((1000+input.length)*1.5)+cast.length*1399)*.0005+1.625);
    const why=rlSheetNote(cast)+'\n\n'+t('ui.647', {n0:cap});
    if (!await ask(t('ri.ask'),why,t('ri.ask'))) return;
    check(); status(t('ri.wait'));
    const images=await read(1024);
    check();
    const answer=await aiCall('POST','/v1/ai/text',{requestId:rlRid(),task:'memo-reel-sheet-idea',rating:'all',input,images,maxTokens:650,memoDubCap:cap},true);
    check();
    let scene;
    try {scene=JSON.parse(answer.text);} catch {}
    if (!scene || fields.some(k=>typeof scene[k]!=='string'||!scene[k].trim()||scene[k].length>800) || scene.who!==cast.map(x=>x.tag).join(', ')) fail(t('ri.failed'));
    const preview=fields.map(k=>t('reels.f.'+k)+' · '+scene[k]).join('\n');
    if (!await ask(t('ri.ready'),preview,t('ri.use'))) return;
    check();
    for (const k of fields) node(k).value=scene[k];
    save(); status(t('ri.used'));
  }

  async function run(idea) {
    if (!shown() || busy) return;
    if (!prefs.token || !prefs.email || apiOf()!==NADO_API_DEFAULT) return problem({code:'no_auth'});
    if (!navigator.onLine) return problem({code:'network'});
    const token=prefs.token, id=view, k=owner, lang=prefs.lang, data=draft();
    const valid=()=>token===prefs.token && k===key() && apiOf()===NADO_API_DEFAULT;
    const visible=()=>valid() && id===view && shown();
    const guard=()=>{if (!valid()) fail(t('ri.changed'));};
    const unchanged=()=>visible() && lang===prefs.lang && JSON.stringify(data)===JSON.stringify(draft());
    const check=()=>{if (!unchanged()) fail(t('ri.changed'));};
    busy=true; controls(); status('');
    async function receive(job) {
      await jobs.receive(job,k,guard,visible,{status:text=>{if(visible())status(text);},save:async image=>{
        guard(); await kv.finishStill(k,job,image);
        if (visible()) {status(L('이미지를 이 기기에 저장했어요.','Saved on this device.')); await gallery(0,true);}
      }});
    }
    try {
      if (!idea) {
        const job=await kv.get(k);
        check();
        if (job) return await receive(job);
        if (pending) return;
      }
      if (!data.pins.length || data.pins.length>3) fail(t('still.hint'));
      if (!idea && (!['place','act','cam'].every(f=>data.fields[f].trim()) || !data.size)) fail(t('still.hint'));
      if (data.pins.some(p=>!p.who || !p.tag || !data.fields.who.includes(p.tag))) fail(L('등장인물 칸의 시트 표기를 유지해 주세요. 선택을 바꾸려면 시트 이름 옆 ×를 누르세요.', 'Keep sheet tags in Characters. Remove a sheet with ×.'));
      status(t('ri.checking'));
      const refs=await riSheetRefs(data.pins);
      check();
      const cast=riSheetCast(refs);
      if (cast.some(c=>[c.tag,c.who].some(x=>x.length>80 || x!==x.trim() || /[\x00-\x1f]/.test(x)))) fail(t('ri.invalidName'));
      const fingerprint=rs=>JSON.stringify([rs.map(rlPin),riSheetCast(rs)]);
      const read=async side=>{
        check();
        const fresh=await riSheetRefs(data.pins);
        check();
        if (fingerprint(refs)!==fingerprint(fresh)) throw rlSheetError();
        const images=[];
        for (const ref of fresh) { images.push(await riSheetImage(ref,side)); check(); }
        return images;
      };
      if (idea) {
        const suggest=()=>recommend(cast,check,read);
        if (!navigator.locks) return await suggest();
        return await navigator.locks.request(k+':idea',{ifAvailable:true},lock=>{
          check();
          if (!lock) fail(L('다른 탭에서 AI 추천을 진행하고 있어요.','A suggestion is in progress in another tab.'));
          return suggest();
        });
      }
      const offer=await jobs.quote(refs.length,check,'cut');
      check();
      const price=offer.model+' · '+offer.cost+L(' 크레딧',' credits');
      const why=price+'\n'+L('일반 이미지 1장 · 요청 크기 ','One general-rated image · requested size ')+data.size+'\n'+rlSheetNote(cast)+'\n\n'+
        L('나도AI와 연결된 그림 생성 공급사에 시트 이미지와 이름, 외모·의상 설정 일부, 그림체와 입력한 장면 설명을 보냅니다. 사용 허락을 받은 시트만 보내세요. 결과는 서버에 보관하고 이 기기에 따로 저장해요.',
          'The selected images, names, appearance and outfit excerpts, style and scene text go to Nado AI and its image providers. Use only authorized sheets. Results are retained on the server and saved separately on this device.');
      if (!await ask(t('still.make'),why,L('동의하고 만들기','Agree and create'))) return;
      check();
      const images=await read(1600);
      if (JSON.stringify(offer)!==JSON.stringify(await jobs.quote(images.length,check,'cut'))) fail(L('가격이나 엔진이 바뀌어 요청을 보내지 않았어요.', 'Price or engine changed. Nothing was submitted.'));
      check();
      const job={id:crypto.randomUUID(),at:Date.now(),draft:data};
      status(L('AI 이미지 생성 요청 중…','Submitting the image…'));
      const submitted=await jobs.submit(job,k,unchanged,{...offer.req,sheet:false,imageUse:'cut',size:data.size,prompt:prompt(data,cast),refs:images});
      if (submitted && visible()) await receive(job);
    } catch(e) {
      if (!visible()) return;
      const code=e.code || 'network';
      const message=e.sheetMessage || (e.code==='sheet_changed' && e.message) || (e.code==='save_failed' ? L('저장 공간을 확인하고 결과를 다시 받아 주세요.', 'Check storage and retrieve the result again.') :
        L('요청을 완료하지 못했어요.','Request failed.')+' · '+code);
      const refund=e.why?.refund;
      const info=[message,e.jobId ? t('fail.job',{v:e.jobId}) : '',refund==='refunded'?L('크레딧을 돌려드렸어요.','Credits refunded.'):refund==='not_charged'?L('크레딧을 사용하지 않았어요.','No charge.'):''].filter(Boolean).join('\n');
      status(info);
      if ($('#dlg-back').hidden) await dialog({title:t('still.title'),why:info,bad:true});
    } finally {
      busy=false;
      if (shown()) {
        if ([t('ri.checking'),t('ri.wait')].includes(node('status').textContent)) status('');
        await refresh();
        if (shown() && view!==id) await gallery();
      }
    }
  }
  node('idea').onclick=()=>run(true);
  node('go').onclick=()=>run(false);
})();
