// 나도보드 라이트: 자료 탐색기 (12-30 대표님 "라이트에도 만들어", 설계 = 라이트-초보자꼴-계획-1230.md 7장)
// - 바탕: 이음 module/xp-state.js(lite/xp-state.js, 첫 쪽부터 반영·늦은 응답 제외·목록 합치기·미리보기 순위). 꼴: 이음 04 관리배치안·05 라이트 휴대폰 시안
// - 나도보드 자료 탐색기(main 9b1d4514 xp*)는 읽기만, 본체 코드는 옮겨 붙이지 않음. 화면 안 창(별도 창 X)
// - 폴더 나무: 아카이브(소품·탈것·공간·캐릭터 시트) / 클라우드(캐릭터 시트·작품들·라이트에서 올린 것·나도메모에서 올린 것·휴지통)
// - 넣는 길(05): 그림 한 장을 누름 → 위 '넣을 곳'(지금 컷·씬 배경·인물 시트·새 인물) → 아래 단추 하나. 끌어다 놓기도 됨(컷·씬·인물·인물 목록 칸)
//   작가에게 묻는 창을 새로 만들지 않음(대표님 "작가의 손에 자꾸 일거리를 주지마") — 바꾸기도 바로 하고 [되돌리기]로 풂. 아카이브 이용 조건 동의만 지금 그대로
// - 아카이브 그림 = [내 작품에 넣기]와 같은 동의·받기·사용 기록(archive.js takeTo, 대상은 고정 ID) → 지금처럼 AI에 감(lite.js archFor)
// - 클라우드 그림 = 자리(작품 id·경로·지문·크기·이름)만 적고 그림은 기기에 저장하지 않음. 서버가 받기 전까지 AI에 가지 않음 → 칸 아래에 숨기지 않고 알림
// - 크레딧 없음(AI 글자 없음). 오류는 가운데 창. 이모지 X
// - ON = false: 서버가 클라우드 참고 그림을 받기 전까지 꺼 둔다(공개 안 됨). 꺼져 있으면 아무것도 그리지 않고 [클라우드]·[아카이브]는 지금 창 그대로
'use strict';
(function (root) {
  const ON = true; // 12-30 켬: 서버 944ad112 배포(참고 그림 refs·space), 놓은 클라우드 그림은 f20e0c8d로 이 작품 assets/에 실림(총괄29 차례)
  const STR = {
    ko: {
      'xp.title': '자료 탐색기', 'xp.arc': '아카이브', 'xp.cloud': '클라우드',
      'xp.f.prop': '소품', 'xp.f.vehicle': '탈것', 'xp.f.space': '공간', 'xp.f.sheet': '캐릭터 시트',
      'xp.c.sheets': '캐릭터 시트', 'xp.c.works': '작품들', 'xp.c.lite': '라이트에서 올린 것', 'xp.c.memo': '나도메모에서 올린 것', 'xp.c.trash': '휴지통',
      'tip.xp.f.prop': '소품\n나도 공식 소품 그림을 봅니다.', 'tip.xp.f.vehicle': '탈것\n나도 공식 탈것 그림을 봅니다.', 'tip.xp.f.space': '공간\n나도 공식 공간 그림을 봅니다. 씬 배경에 넣을 수 있습니다.', 'tip.xp.f.sheet': '캐릭터 시트\n나도 공식 캐릭터 시트를 봅니다.',
      'tip.xp.c.sheets': '캐릭터 시트\n작품과 따로 보관한 캐릭터 시트 열기', 'tip.xp.c.works': '작품들\n작품별 그림과 시트 보기', 'tip.xp.c.lite': '라이트에서 올린 것\n라이트에서 올린 자료만 보기',
      'tip.xp.c.memo': '나도메모에서 올린 것\n나도메모에서 공유받은 시트 찾기', 'tip.xp.c.trash': '휴지통\n지운 그림을 봅니다. 넣을 수는 없습니다.', 'tip.xp.work': '{name}\n이 작품의 그림과 시트 보기',
      'xp.reload': '새로고침', 'tip.xp.reload': '새로고침\n지금 폴더의 목록을 새로 읽습니다. 작품에 넣은 자료는 그대로입니다.',
      'xp.close': '닫기', 'tip.xp.close': '닫기\n탐색기를 닫습니다. 작품 화면은 그대로입니다.',
      'xp.undo': '되돌리기', 'tip.xp.undo': '되돌리기\n방금 넣은 자료를 한 번씩 되돌립니다. 바꾼 배경·시트는 전 것으로 돌아갑니다. 아카이브 자료는 사용 기록은 남고 이 작품에서만 빠집니다.',
      'xp.arcPage': '아카이브 화면', 'tip.xp.arcPage': '아카이브 화면\n검색·미리보기·사용 기록·이 작품에 넣은 자료를 봅니다.',
      'xp.cloudPage': '클라우드 창', 'tip.xp.cloudPage': '클라우드 창\n작품 목록·시트 보관함·시놉시스 가져오기를 봅니다. 저장은 [저장]을 누를 때만 올라갑니다.',
      'tip.xp.sheet': '{name}\n인물 목록·인물 칸에 놓기', 'tip.xp.pic': '{name}\n컷 레퍼런스에 놓기', 'tip.xp.space': '{name}\n컷 레퍼런스나 씬 배경에 놓기', 'tip.xp.trashPic': '{name}\n휴지통 그림은 보기만 합니다.',
      'xp.loading': '불러오는 중…', 'xp.more': '더 불러오는 중…', 'xp.loadFail': '목록을 불러오지 못했습니다. 폴더를 다시 눌러 주세요.', 'xp.needLogin': '로그인하면 볼 수 있어요.',
      'xp.empty': '이 폴더에는 그림이 없어요.', 'xp.noWorks': '클라우드에 작품이 없어요.', 'xp.pickWork': '왼쪽에서 작품을 고르세요.',
      'xp.liteWait': '라이트에서 올린 자료가 아직 없어요. 출처가 라이트로 남은 파일 판만 여기에 보여요. 예전 자료는 \'작품들\'에서 볼 수 있어요.',
      'xp.trashNote': '지운 그림은 보기만 할 수 있어요.',
      'xp.dest': '넣을 곳', 'tip.xp.dest': '넣을 곳\n고른 그림을 넣을 자리를 바꿉니다. 컷은 참고 그림을 더하고, 씬 배경과 인물 시트는 바꿉니다.',
      'xp.d.cut': '씬 {s} · 컷 {c}', 'xp.d.scene': '씬 {n} 배경', 'xp.d.person': '{name} 시트', 'xp.d.people': '새 인물(인물 목록)',
      'xp.none': '넣을 곳이 없어요. 작품에서 컷·씬·인물을 고른 뒤 여세요.', 'xp.sumNone': '아직 넣은 자료가 없습니다', 'xp.sumN': '{n}개 · {name}', 'xp.sumPeople': '인물 {n}명', 'xp.keptEdited': '{name}은(는) 넣은 뒤 고쳐서 그대로 두었어요.',
      'xp.toCut': '이 컷에 넣기', 'xp.toScene': '이 씬 배경으로 쓰기', 'xp.toPerson': '{name} 시트로 쓰기', 'xp.toPeople': '인물 목록에 넣기',
      'tip.xp.apply': '넣기\n고른 그림을 위 \'넣을 곳\'에 넣습니다. 크레딧은 들지 않습니다.',
      'xp.h.pick': '그림을 한 장 선택하세요.', 'xp.h.space': '배경에는 공간 그림을 선택하세요.', 'xp.h.sheet': '캐릭터 시트를 선택하세요.', 'xp.h.sheetCut': '캐릭터 시트는 인물이나 인물 목록에 넣어 주세요. 시트는 그림 AI에 따로 함께 가요.', 'xp.q.ph': '이름 찾기', 'tip.xp.q': '이름 찾기\n글자를 넣으면 이 폴더에서 이름에 그 글자가 든 자료만 보여요. 아카이브는 서버에서 찾아요.', 'xp.noMatch': '찾는 이름과 맞는 자료가 없어요.', 'xp.part': '일부를 못 받았어요. [새로고침]을 누르면 다시 받아요.',
      'xp.h.split': '미지원: 나눠서 저장된 큰 그림은 아직 넣을 수 없어요.',
      'xp.h.trash': '휴지통 그림은 넣을 수 없어요.', 'xp.dup': '이미 이곳에 넣은 자료입니다.', 'xp.h.ok': '{name} → {to}',
      'xp.failH': '넣지 못했습니다', 'xp.fail': '그림을 받지 못했습니다. 다시 놓아 주세요.', 'xp.full': '컷 참고 그림은 8장까지예요.', 'xp.peopleFull': '인물은 12명까지예요.',
      'xp.moved': '받는 동안 넣을 곳이 바뀌어 넣지 않았어요.', 'xp.exNo': '예시 작품에는 넣을 수 없어요. 새 작품에서 해 주세요.',
      'xp.added': '{name} · {to}에 넣었어요.', 'xp.swapped': '{to}: {old} 대신 {name}을(를) 넣었어요.', 'xp.newPerson': '새 인물 {name}을(를) 넣었어요.',
      'xp.undone': '되돌렸어요.', 'xp.noUndo': '되돌릴 것이 없어요.', 'xp.getting': '그림 받는 중…',
      'xp.slot.cut': '참고 그림', 'tip.xp.slot.cut': '컷 레퍼런스\n이 컷에 참고 그림 추가. 휴대폰은 탐색기에서 그림을 누르고 [이 컷에 넣기].',
      'xp.slot.scene': '배경 그림', 'tip.xp.slot.scene': '씬 배경\n이 씬의 공간 그림을 넣습니다. 새로 넣으면 바뀝니다.',
      'xp.slot.person': '시트 놓기', 'tip.xp.slot.person': '인물 칸\n캐릭터 시트를 놓으면 이 인물의 시트가 됩니다. 되돌리기로 풀 수 있습니다.',
      'xp.slot.people': '시트로 새 인물', 'tip.xp.slot.people': '인물 목록\n이 시트로 새 인물 추가',
      'xp.slot.none': '여기에 끌어다 놓기',
      'xp.notAI': '클라우드 그림은 아직 AI에 가지 않아요(저장만 돼요).', 'tip.xp.notAI': '알림\n지금은 아카이브에서 받은 그림만 그림 AI에 함께 갑니다. 클라우드 그림은 서버가 받게 되면 함께 갑니다.',
      'xp.rm': '빼기', 'tip.xp.rm': '빼기\n이 칸에서 이 그림을 뺍니다. 클라우드 원본은 그대로입니다.',
      'tip.xp.openCloud': '클라우드\n자료 탐색기를 클라우드 폴더로 엽니다.', 'tip.xp.openArc': '아카이브\n자료 탐색기를 아카이브 폴더로 엽니다.',
    },
    en: {
      'xp.title': 'Asset explorer', 'xp.arc': 'Archive', 'xp.cloud': 'Cloud',
      'xp.f.prop': 'Props', 'xp.f.vehicle': 'Vehicles', 'xp.f.space': 'Places', 'xp.f.sheet': 'Character sheets',
      'xp.c.sheets': 'Character sheets', 'xp.c.works': 'Works', 'xp.c.lite': 'Uploaded from Lite', 'xp.c.memo': 'Uploaded from NadoMemo', 'xp.c.trash': 'Trash',
      'tip.xp.f.prop': 'Props\nBrowse official Nado props.', 'tip.xp.f.vehicle': 'Vehicles\nBrowse official Nado vehicles.', 'tip.xp.f.space': 'Places\nBrowse official Nado places. They can be a scene background.', 'tip.xp.f.sheet': 'Character sheets\nBrowse official Nado character sheets.',
      'tip.xp.c.sheets': 'Character sheets\nBrowse character sheets saved across projects', 'tip.xp.c.works': 'Works\nBrowse images and sheets by project', 'tip.xp.c.lite': 'Uploaded from Lite\nShow files uploaded from Lite',
      'tip.xp.c.memo': 'Uploaded from NadoMemo\nFind sheets shared with you in NadoMemo', 'tip.xp.c.trash': 'Trash\nView deleted pictures. They cannot be placed.', 'tip.xp.work': '{name}\nBrowse images and sheets of this project',
      'xp.reload': 'Refresh', 'tip.xp.reload': 'Refresh\nReloads the list of this folder. Items already in your work stay as they are.',
      'xp.close': 'Close', 'tip.xp.close': 'Close\nCloses the explorer. Your work screen stays as it is.',
      'xp.undo': 'Undo', 'tip.xp.undo': 'Undo\nUndoes what you just added, one at a time. A replaced background or sheet goes back to the previous one. Archive items keep their usage record and are only removed from this work.',
      'xp.arcPage': 'Archive screen', 'tip.xp.arcPage': 'Archive screen\nSearch, preview, usage history and items in this work.',
      'xp.cloudPage': 'Cloud window', 'tip.xp.cloudPage': 'Cloud window\nWork list, sheet vault and synopsis import. Saving uploads only when you press [Save].',
      'tip.xp.sheet': '{name}\nDrop on the character list or a character', 'tip.xp.pic': '{name}\nDrop into a cut reference slot', 'tip.xp.space': '{name}\nDrop into a cut reference slot or a scene background', 'tip.xp.trashPic': '{name}\nPictures in the trash are view only.',
      'xp.loading': 'Loading…', 'xp.more': 'Loading more…', 'xp.loadFail': 'Could not load the list. Click the folder again.', 'xp.needLogin': 'Sign in to see this.',
      'xp.empty': 'No pictures in this folder.', 'xp.noWorks': 'No works in your cloud.', 'xp.pickWork': 'Choose a work on the left.',
      'xp.liteWait': 'Nothing uploaded from Lite yet. Only file versions whose source is Lite show here. Older files are under \'Works\'.',
      'xp.trashNote': 'Deleted pictures are view only.',
      'xp.dest': 'Destination', 'tip.xp.dest': 'Destination\nChanges where the picked picture goes. A cut gets another reference; a scene background or character sheet is replaced.',
      'xp.d.cut': 'Scene {s} · cut {c}', 'xp.d.scene': 'Scene {n} background', 'xp.d.person': '{name}\'s sheet', 'xp.d.people': 'New character (character list)',
      'xp.none': 'Nowhere to place it. Choose a cut, scene or character in your work first.', 'xp.sumNone': 'Nothing added yet', 'xp.sumN': '{n} · {name}', 'xp.sumPeople': '{n} characters', 'xp.keptEdited': '{name} was edited after it was added, so it was kept.',
      'xp.toCut': 'Add to this cut', 'xp.toScene': 'Use as scene background', 'xp.toPerson': 'Use as {name}\'s character sheet', 'xp.toPeople': 'Add to character list',
      'tip.xp.apply': 'Add\nPuts the picked picture in the destination above. No credits.',
      'xp.h.pick': 'Pick one picture.', 'xp.h.space': 'Pick a place picture for the background.', 'xp.h.sheet': 'Pick a character sheet.', 'xp.h.sheetCut': 'Put character sheets on a character or the character list. Sheets go to the image AI separately.', 'xp.q.ph': 'Find by name', 'tip.xp.q': 'Find by name\nShows only items in this folder whose name contains those letters. The archive is searched on the server.', 'xp.noMatch': 'No items match that name.', 'xp.part': 'Some items could not be loaded. Press [Refresh] to load them again.',
      'xp.h.split': 'Not supported: this large picture is stored in parts and cannot be placed yet.',
      'xp.h.trash': 'Pictures in the trash cannot be placed.', 'xp.dup': 'This item is already here.', 'xp.h.ok': '{name} → {to}',
      'xp.failH': 'Could not place it', 'xp.fail': 'Could not get the picture. Drop it again.', 'xp.full': 'A cut takes up to 8 reference pictures.', 'xp.peopleFull': 'Up to 12 characters.',
      'xp.moved': 'The target changed while loading, so nothing was placed.', 'xp.exNo': 'You cannot place items in the example. Try it in a new work.',
      'xp.added': 'Added {name} to {to}.', 'xp.swapped': '{to}: replaced {old} with {name}.', 'xp.newPerson': 'Added new character {name}.',
      'xp.undone': 'Undone.', 'xp.noUndo': 'Nothing to undo.', 'xp.getting': 'Getting picture…',
      'xp.slot.cut': 'Reference pictures', 'tip.xp.slot.cut': 'Cut reference\nAdd a reference image to this cut. On a phone, tap a picture in the explorer and press [Add to this cut].',
      'xp.slot.scene': 'Background', 'tip.xp.slot.scene': 'Scene background\nPuts a place picture for this scene. A new one replaces it.',
      'xp.slot.person': 'Drop a sheet', 'tip.xp.slot.person': 'Character\nA character sheet dropped here becomes this character\'s sheet. Undo reverts it.',
      'xp.slot.people': 'New character from sheet', 'tip.xp.slot.people': 'Character list\nAdd a new character from this sheet',
      'xp.slot.none': 'Drag here',
      'xp.notAI': 'Cloud pictures do not go to the AI yet (saved only).', 'tip.xp.notAI': 'Note\nFor now only pictures taken from the archive go to the image AI. Cloud pictures will once the server accepts them.',
      'xp.rm': 'Remove', 'tip.xp.rm': 'Remove\nRemoves this picture from the slot. The cloud original stays.',
      'tip.xp.openCloud': 'Cloud\nOpens the asset explorer at the cloud folder.', 'tip.xp.openArc': 'Archive\nOpens the asset explorer at the archive folder.',
    },
  };
  root.I18N = root.I18N || { ko: {}, en: {} };
  for (const l of ['ko', 'en']) root.I18N[l] = Object.assign(root.I18N[l] || {}, STR[l]);

  const css = `
.xp{position:fixed;z-index:40;left:0;top:0;bottom:0;width:380px;max-width:92vw;display:flex;flex-direction:column;background:var(--panel);border-right:1px solid var(--line);box-shadow:4px 0 18px rgba(0,0,0,.35)}
.xp[hidden]{display:none}
.xp-head{display:flex;align-items:center;gap:6px;padding:10px;border-bottom:1px solid var(--line)}
.xp-head b{margin-right:auto}
.xp-head button,.xp-foot button,.xp-dest button{padding:6px 10px;font-size:13px}
.xp-dest{padding:8px 10px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:4px}
.xp-dest label{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.xp-dest select{flex:1;min-width:0}
.xp-dest small{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xp-qrow{padding:6px 10px;border-bottom:1px solid var(--line)}.xp-qrow input{width:100%;min-height:36px;background:#10171b;border:1px solid var(--line);border-radius:9px;padding:6px 10px}
.xp-body{flex:1;min-height:0;display:grid;grid-template-columns:130px minmax(0,1fr)}
.xp-tree{overflow:auto;border-right:1px solid var(--line);border-bottom:0;padding:6px;display:flex;flex-direction:column;align-items:stretch;gap:2px;height:auto;min-height:0}
.xp-root{font-size:12px;color:var(--muted);margin:8px 4px 2px}
.xp-tree button{display:block;flex:none;height:auto;text-align:left;border:0;background:transparent;padding:6px 8px;border-radius:7px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xp-tree button.on{background:#17342f;color:var(--accent)}
.xp-tree button.sub{padding-left:18px;font-weight:400}
.xp-grid{overflow:auto;padding:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;align-content:start;grid-auto-rows:max-content}
.xp-none{grid-column:1/-1;color:var(--muted);font-size:13px;padding:8px}
.xp-tile{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;min-width:0;gap:4px;padding:4px;text-align:left;background:#10171b;font-size:12px;font-weight:400}
.xp-tile[aria-pressed=true]{border-color:var(--accent);background:#17342f}
.xp-tile .th{flex:none;aspect-ratio:1;border-radius:6px;background:#0b1013;overflow:hidden;display:grid;place-items:center}
.xp-tile .th img{width:100%;height:100%;object-fit:cover}
.xp-tile span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xp-foot{border-top:1px solid var(--line);padding:8px 10px calc(8px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px}
.xp-foot .row{display:flex;gap:6px}
.xp-foot .row .primary{flex:1;min-width:0;display:block;overflow:hidden;text-overflow:ellipsis}
.xp-foot small{color:var(--muted);overflow-wrap:anywhere}
body.xp-drag [data-xpdrop]{outline:2px dashed var(--accent);outline-offset:2px}
[data-xpdrop].xp-over{outline:2px solid var(--accent)!important;background:#17342f}
.xpslot{border:1px dashed var(--line);border-radius:10px;padding:8px;margin:6px 0;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.xpslot>b{font-size:13px;margin-right:auto}
.xpslot .chips{display:flex;flex-wrap:wrap;gap:6px;width:100%}
.xpslot .chip{max-width:100%;overflow-wrap:anywhere;display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:8px;padding:3px 6px;font-size:12px}
.xpslot .chip img{flex:none;width:34px;height:34px;object-fit:cover;border-radius:5px}
.xpslot .chip button{flex:none;padding:2px 8px;font-size:12px}
.xpslot small{color:var(--muted);font-size:12px}
.xpslot .warnline{width:100%;margin:0}
@media(max-width:800px){.xp{left:0;right:0;top:auto;width:auto;max-width:none;height:72vh;border-right:0;border-top:1px solid var(--line);border-radius:14px 14px 0 0}.xp-body{grid-template-columns:112px minmax(0,1fr)}.xp-tree button{white-space:normal}.xp-tree button.sub{padding-left:12px}}
@media(max-width:800px) and (max-height:640px){.xp{height:94vh}}
`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = css; document.head.append(s); };

  const XS = root.XPState;
  const ARC = ['prop', 'vehicle', 'space', 'sheet'], IMG = /\.(png|jpe?g|webp)$/i, MIME = 'application/x-nado-lite-xp', CUT_MAX = 8; // 서버 예정 꼴 b.refs 8개까지
  const VAULT = '캐릭터 시트 보관함', SYN = '시놉시스 보관함', MEMO = '나도메모 공유받은 시트';
  // st: 폴더마다 XPState 상태(첫 쪽부터 반영, 늦은 응답 제외), next: 아카이브 다음 쪽 커서, reg: 이번에 보여 준 자료(끌어 온 ID는 여기 있는 것만 받음)
  const XP = { open: false, src: 'archive', folder: 'prop', st: new Map(), next: new Map(), err: new Map(), reg: new Map(), works: null, sel: '', dest: '', nonce: Math.random().toString(36).slice(2) + Date.now().toString(36), drag: false, undo: [], urls: new Map(), msg: '', q: '', who: null, re: false };
  let C = null, box = null;
  const t = (k, v) => C.t(k, v);
  /* 12-31 이음 검토: 목록을 그리기·읽기 전에 계정부터 대조. 로그아웃했거나 다른 계정으로 들어왔으면 목록·미리보기·선택·찾는 말·되돌리기를 모두 비우고, 열려 있으면 새로 그리고 읽음.
     true = 방금 바뀜(부른 쪽은 앞 계정 것으로 하던 일을 멈춤) */
  function turned() {
    const now = C ? C.turn() : ''; if (now === XP.who) return false;
    const first = XP.who === null; XP.who = now; if (first) return false;
    for (const p of XP.urls.values()) p.then(u => URL.revokeObjectURL(u), () => { });
    for (const m of [XP.st, XP.next, XP.err, XP.reg, XP.urls, want]) m.clear();
    XP.works = XP.all = null; XP.sel = ''; XP.msg = ''; XP.q = ''; XP.undo = []; XP.re = false; XP.nonce = Math.random().toString(36).slice(2) + Date.now().toString(36); dragEnd();
    if (XP.folder.startsWith('w:')) XP.folder = 'sheets'; // 앞 계정의 작품 폴더
    if (XP.open) setTimeout(() => { if (XP.open) { paint(); load(); } }, 0);
    return true;
  }
  const fkey = () => XP.src + ':' + XP.folder + (XP.src === 'archive' && XP.q ? '?' + XP.q : ''); // 아카이브 찾기는 서버(찾는 말마다 목록), 클라우드는 받은 목록을 거름
  // XPState 조건: 계정이 바뀌면 목록·선택·미리보기가 섞이지 않게(계정 값은 이 기기 안 열쇠로만, 서버로 보내지 않음). 라이트는 늘 일반 등급
  const sctx = () => ({ accountId: C.account() || '-', tier: C.tier(), rating: 'all', source: XP.src, scope: '전체', folderId: XP.folder, query: XP.src === 'archive' ? XP.q : '', category: XP.src === 'archive' ? XP.folder : '' });
  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'on') for (const [ev, f] of Object.entries(v)) e.addEventListener(ev, f); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }
  const btn = (label, tip, on, cls, off) => el('button', { type: 'button', class: cls || null, 'data-tip': tip, text: label, disabled: !!off, on: { click: on } });
  const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');

  // ---- 넣을 곳 (05: 지금 컷 · 씬 배경 · 인물 시트 · 새 인물) ----
  function dests() {
    const w = C.work(), cur = C.cur(), out = []; if (!w || w.example) return out;
    if (cur.c) out.push({ id: 'cut', kind: 'cut', h: cur.c, label: t('xp.d.cut', { s: cur.ep + 1, c: cur.ci + 1 }), act: t('xp.toCut') });
    if (cur.s) out.push({ id: 'scene', kind: 'scene', h: cur.s, label: t('xp.d.scene', { n: cur.ep + 1 }), act: t('xp.toScene') });
    (w.people || []).forEach((p, i) => out.push({ id: 'person:' + i, kind: 'person', h: p, label: t('xp.d.person', { name: p.name || '—' }), act: t('xp.toPerson', { name: p.name || '—' }) }));
    out.push({ id: 'people', kind: 'people', h: w, label: t('xp.d.people'), act: t('xp.toPeople') });
    return out;
  }
  function destNow() {
    const ds = dests(), cur = C.cur();
    let d = ds.find(x => x.id === XP.dest);
    if (!d) d = ds.find(x => x.id === (cur.c ? 'cut' : cur.s ? 'scene' : cur.p ? 'person:' + cur.pi : '')) || ds[0] || null; // 처음은 지금 보던 자리
    XP.dest = d ? d.id : '';
    return d;
  }
  const isSheet = x => x.src === 'archive' ? x.type === 'sheet' : !!x.sheet; // 시트 여부는 출처 폴더 대신 자료 종류로(04)
  // 넣을 수 없으면 까닭(05 문구), 되면 ''
  function why(x, d) {
    if (!x) return t('xp.h.pick');
    if (x.trash) return t('xp.h.trash');
    if (x.split) return t('xp.h.split'); // 12-30 이음 (다) ②: 나눠 저장된 큰 그림(파일 칸 p)은 지문만으로 옮겨 적을 수 없음
    if (d.kind === 'cut' && isSheet(x)) return t('xp.h.sheetCut'); // 시트는 컷 참고 그림 칸(refs role)에 자리가 없고 sheets로 따로 감 — 아카이브·클라우드 같은 기준
    if (d.kind === 'scene' && (x.src === 'archive' ? x.type !== 'space' : isSheet(x))) return t('xp.h.space');
    if ((d.kind === 'person' || d.kind === 'people') && !isSheet(x)) return t('xp.h.sheet');
    if (has(x, d)) return t('xp.dup');
    return '';
  }
  function has(x, d) {
    const h = d.h, arc = l => l.assetId === (x.it && x.it.id) && String(l.v) === String(x.it && x.it.v);
    if (x.src === 'archive') return d.kind !== 'people' && (h.arch || []).some(arc);
    if (d.kind === 'cut') return (h.cref || []).some(r => r.h === x.h);
    if (d.kind === 'scene') return !!(h.cplace && h.cplace.h === x.h);
    if (d.kind === 'person') return !!(h.cloud && h.cloud.h === x.h);
    return false;
  }
  function summary(d) {
    if (!d) return t('xp.none');
    const h = d.h, names = d.kind === 'cut' ? (h.arch || []).filter(l => ['prop', 'vehicle', 'space'].includes(l.type)).map(l => l.title).concat((h.cref || []).map(r => r.name))
      : d.kind === 'scene' ? (h.cplace ? [h.cplace.name] : (h.arch || []).filter(l => l.type === 'space').map(l => l.title)).slice(-1)
      : d.kind === 'person' ? (h.cloud && h.cloud.work ? [h.cloud.name || h.name] : (h.arch || []).some(l => l.type === 'sheet') ? (h.arch || []).filter(l => l.type === 'sheet').map(l => l.title).slice(-1) : h.sheet ? [h.name] : []) : null;
    if (!names) return t('xp.sumPeople', { n: (h.people || []).length });
    return names.length ? t('xp.sumN', { n: names.length, name: names[names.length - 1] || '' }) : t('xp.sumNone');
  }

  // ---- 창 ----
  function frame() {
    style();
    if (!box) { box = el('section', { id: 'xp', class: 'xp', 'aria-label': t('xp.title') }); box.hidden = true; document.body.append(box); }
    return box;
  }
  function open(src, dest) {
    if (!ON || !C || !XS) return; turned();
    if ((src === 'archive' || src === 'cloud') && src !== XP.src) { XP.src = src; XP.folder = src === 'archive' ? 'prop' : 'sheets'; XP.sel = ''; XP.msg = ''; XP.q = ''; }
    if (dest) XP.dest = dest; else if (!XP.open) XP.dest = ''; // 새로 열면 지금 보던 자리로
    XP.open = true; frame().hidden = false; paint(); load();
  }
  function close() { XP.open = false; if (box) box.hidden = true; }
  function go(src, folder) { if (turned()) return; XP.src = src; XP.folder = folder; XP.sel = ''; XP.msg = ''; XP.q = ''; paint(); load(); } // 폴더·출처를 바꾸면 선택을 비움(05)
  function paint() {
    if (!XP.open || !box) return; turned();
    const head = el('div', { class: 'xp-head' }, el('b', { text: t('xp.title') }), Object.assign(btn(t('xp.reload'), t('tip.xp.reload'), refresh, '', XP.re || !C.signed()), { id: 'xpReload' }), btn(t('xp.close'), t('tip.xp.close'), close));
    const g = el('div', { class: 'xp-grid', role: 'listbox', 'aria-label': t('xp.title') });
    g.addEventListener('scroll', () => { if (g.scrollTop + g.clientHeight > g.scrollHeight - 160) more(); }, { passive: true });
    const q = el('input', { type: 'search', value: XP.q, placeholder: t('xp.q.ph'), 'aria-label': t('xp.q.ph'), 'data-tip': t('tip.xp.q'), autocomplete: 'off' }); let qt = 0;
    q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { XP.q = q.value.trim(); XP.sel = ''; XP.msg = ''; if (XP.src === 'archive') load(); grid(); foot(); }, 300); });
    box.replaceChildren(head, el('div', { class: 'xp-dest' }), el('div', { class: 'xp-qrow' }, q), el('div', { class: 'xp-body' }, el('nav', { class: 'xp-tree', 'aria-label': t('xp.title') }, ...tree()), g), el('div', { class: 'xp-foot' }));
    grid(); foot();
  }
  function tree() {
    const f = (src, k, name, tip, cls) => btn(name, tip, () => go(src, k), (cls || '') + (XP.src === src && XP.folder === k ? ' on' : ''));
    const out = [el('div', { class: 'xp-root', text: t('xp.arc') }), ...ARC.map(k => f('archive', k, t('xp.f.' + k), t('tip.xp.f.' + k))), btn(t('xp.arcPage'), t('tip.xp.arcPage'), () => { close(); C.arcPage(); }, 'sub'),
      el('div', { class: 'xp-root', text: t('xp.cloud') }), f('cloud', 'sheets', t('xp.c.sheets'), t('tip.xp.c.sheets')), f('cloud', 'works', t('xp.c.works'), t('tip.xp.c.works'))];
    if (XP.src === 'cloud' && (XP.folder === 'works' || XP.folder.startsWith('w:')) && XP.works) for (const w of XP.works.filter(w => ![VAULT, SYN, MEMO].includes(w.name))) out.push(f('cloud', 'w:' + w.id, w.name, t('tip.xp.work', { name: w.name }), 'sub'));
    out.push(f('cloud', 'lite', t('xp.c.lite'), t('tip.xp.c.lite')), f('cloud', 'memo', t('xp.c.memo'), t('tip.xp.c.memo')), f('cloud', 'trash', t('xp.c.trash'), t('tip.xp.c.trash')), btn(t('xp.cloudPage'), t('tip.xp.cloudPage'), () => { close(); C.cloudPage(); }, 'sub'));
    return out;
  }
  const none = s => el('div', { class: 'xp-none', text: s });
  function grid() {
    const g = box && box.querySelector('.xp-grid'); if (!g) return; turned();
    const k = fkey(), s = XP.st.get(k), e = XP.err.get(k);
    if (!C.signed()) return g.replaceChildren(none(t('xp.needLogin')));
    if (XP.src === 'cloud' && XP.folder === 'works') return g.replaceChildren(none(e ? e : XP.works ? (XP.works.length ? t('xp.pickWork') : t('xp.noWorks')) : t('xp.loading')));
    const all = s ? s.items : [], nfc = v => String(v || '').normalize('NFC').toLowerCase(), ql = nfc(XP.q), items = XP.src === 'cloud' && ql ? all.filter(x => nfc(label(x)).includes(ql)) : all; // 01-01 풀린 자모(맥에서 만든 이름)도 같은 이름으로 찾음
    if (!items.length) return g.replaceChildren(none(e ? e : s && !s.pending ? (all.length ? t('xp.noMatch') : XP.folder === 'lite' ? t('xp.liteWait') : t('xp.empty')) : t('xp.loading'))); // 일부만 받았으면 없다고 단정하지 않음
    const kids = items.map(tile);
    if (XP.folder === 'trash') kids.unshift(none(t('xp.trashNote')));
    if (e) kids.push(none(e)); else if (s.pending || s.hasMore) kids.push(none(t('xp.more')));
    g.replaceChildren(...kids);
    thumbs(g);
  }
  function tile(x) {
    XP.reg.set(x.key, x);
    const tip = x.trash ? 'tip.xp.trashPic' : isSheet(x) ? 'tip.xp.sheet' : x.type === 'space' ? 'tip.xp.space' : 'tip.xp.pic';
    const b = el('button', { type: 'button', class: 'xp-tile', 'aria-pressed': String(XP.sel === x.key), 'data-xpid': x.key, draggable: x.trash ? null : 'true', 'data-tip': t(tip, { name: label(x) }) }, el('span', { class: 'th' }), el('span', { text: label(x) }));
    b.addEventListener('click', () => { XP.sel = x.key; XP.msg = ''; box.querySelectorAll('.xp-tile').forEach(n => n.setAttribute('aria-pressed', String(n.dataset.xpid === x.key))); foot(); });
    if (!x.trash) { b.addEventListener('dragstart', e => { if (!e.dataTransfer) return; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData(MIME, JSON.stringify({ id: x.key, n: XP.nonce })); XP.drag = true; document.body.classList.add('xp-drag'); }); b.addEventListener('dragend', dragEnd); }
    return b;
  }
  // 위: 넣을 곳과 지금 붙어 있는 자료 / 아래: 안내 한 줄 + [되돌리기] + 넣기 단추 하나(이름은 넣을 곳 따라 바뀜) — 05
  function foot() {
    if (!box) return; turned();
    const top = box.querySelector('.xp-dest'), f = box.querySelector('.xp-foot'); if (!top || !f) return;
    const ds = dests(), d = destNow(), x = XP.sel && XP.reg.get(XP.sel);
    const sel = el('select', { 'aria-label': t('xp.dest'), 'data-tip': t('tip.xp.dest'), disabled: !ds.length }, ...ds.map(o => el('option', { value: o.id, text: o.label, selected: d && o.id === d.id })));
    sel.addEventListener('change', () => { XP.dest = sel.value; XP.msg = ''; foot(); });
    top.replaceChildren(el('label', {}, el('span', { text: t('xp.dest') }), sel), el('small', { text: summary(d) }));
    const no = d ? why(x, d) : t('xp.none');
    f.replaceChildren(el('small', { 'aria-live': 'polite', text: XP.msg || no || t('xp.h.ok', { name: label(x), to: d.label }) }),
      el('div', { class: 'row' }, btn(t('xp.undo'), t('tip.xp.undo'), undo, 'solid', !XP.undo.length), btn(d ? d.act : t('xp.toCut'), t('tip.xp.apply'), () => put(x, d), 'primary', !!no)));
  }

  // ---- 목록 읽기 (서버 길은 본체와 같음: /v1/archive/search · /v1/cloud) ----
  async function works(fresh) {
    if (XP.works && !fresh) return XP.works;
    const who = XP.who, r = await C.call('GET', '/v1/cloud');
    if (who !== XP.who || who !== C.turn()) throw { code: 'stale' }; // 받는 사이 계정이 바뀜
    const all = (r.works || []).filter(w => w && !w.deleted && !w.deletedAt).map(w => ({ ...w, id: String(w.id), name: String(w.name || w.id), apps: Array.isArray(w.apps) ? w.apps : [] })), is19 = w => String(w.rating) === '19'; // apps·medium·rev는 그대로 둠
    XP.works = all.filter(w => !is19(w)); XP.all = [...XP.works, ...all.filter(is19)]; // all: 캐릭터 시트 목록용(01-02 철칙 28: 시트는 등급으로 나누지 않음)
    return XP.works;
  }
  const label = x => x.title ? x.name + ' · ' + x.title : x.name; // 보관함 그림의 설명 속 이름은 화면에만, 작품에 넣는 이름은 x.name 그대로
  const manifest = async id => (await C.call('GET', '/v1/cloud/works/' + id)).files || {};
  // 클라우드 자료: 목록 ID는 경로까지(같은 그림을 다른 경로에 두면 따로), 미리보기는 지문으로 함께(XPState 안내 2)
  const cl = (w, p, f, more) => ({ kind: 'cloud', id: w.id + ':' + p, version: f.h, key: 'c:' + w.id + ':' + p, src: 'cloud', wid: w.id, path: p, h: f.h, n: f.n || 0, ...(f.p ? { split: true } : {}), name: p.split('/').pop().replace(/\.[^.]+$/, ''), ...more });
  async function pics(w, files, trash, app) {
    const sheets = trash ? [] : await C.sheetsOf(w, files).catch(() => []), mark = new Map(sheets.map(x => [x.h, x]));
    return Object.entries(files).filter(([p, f]) => f && f.h && IMG.test(p) && !!(f.trash || f.deleted) === !!trash && (!app || f.a === app))
      .map(([p, f]) => { const s = mark.get(f.h); return cl(w, p, f, { trash: !!trash, ...(s ? { sheet: true, name: s.name, look: s.look || '' } : {}) }); }).sort((a, b) => a.path.localeCompare(b.path));
  }
  async function page(src, folder, cursor, onPart, old = []) { // old: 새로고침 때 앞 목록(못 읽은 작품의 줄은 그대로 둠)
    if (src === 'archive') {
      const j = await C.call('GET', '/v1/archive/search?' + qs({ scope: 'official', q: XP.q, type: folder, cursor: cursor || '', limit: 40 }));
      return { items: (j.items || []).filter(it => it && it.id && it.type === folder).map(it => ({ kind: 'archive', id: String(it.id), version: String(it.v || ''), key: 'a:' + it.id + ':' + (it.v || ''), src: 'archive', type: folder, name: String(it.title || ''), it })), next: j.next || '' };
    }
    let part = false; // 01-01 못 받은 작품이 있음 → 목록에 알림
    const ws = await works(), all = async (fn) => { const out = []; for (const w of ws) { let files; try { files = await manifest(w.id); } catch { part = true; out.push(...old.filter(x => x.wid === w.id)); continue; } out.push(...await fn(w, files)); } return out; };
    if (folder === 'sheets') {
      // 12-31 보관함·지금 작품부터 받은 데까지 먼저 보임 (같은 그림은 한 번만: 클라우드 창과 같은 clSheetsAll)
      const put = xs => xs.map(s => cl({ id: s.id }, s.path, { h: s.h, n: s.n }, { sheet: true, ...(s.split ? { split: true } : {}), name: s.name, title: s.title || '', look: s.look || '' }));
      const got = await C.sheetsAll(XP.all || ws, xs => onPart && onPart(put(xs)), old.map(x => ({ id: x.wid, path: x.path, h: x.h, n: x.n, ...(x.split ? { split: true } : {}), name: x.name, title: x.title, look: x.look })));
      return { items: put(got), part: !!got.partial };
    }
    if (folder === 'lite') { const out = []; for (const w of XPState.liteWorks(ws)) { try { out.push(...await pics(w, XPState.liteFiles(await manifest(w.id)))); } catch { part = true; out.push(...old.filter(x => x.wid === w.id)); } } return { items: out, part }; } // apps에 lite가 든 작품의 지금 판 a === 'lite'만(이름으로 보충하지 않음)
    if (folder === 'memo') { const w = ws.find(x => x.name === MEMO); return { items: w ? await pics(w, await manifest(w.id)) : [] }; }
    if (folder === 'trash') { const items = await all((w, files) => pics(w, files, true)); return { items, part }; }
    if (folder.startsWith('w:')) { const w = ws.find(x => 'w:' + x.id === folder); return { items: w ? await pics(w, await manifest(w.id)) : [] }; }
    return { items: [] };
  }
  /* 12-31 대표님 "응, 넣어": [새로고침]. 누를 때만 지금 폴더를 새로 읽음(클라우드면 작품 목록부터). 읽는 동안 받아 둔 목록은 그대로 보이고, 실패하면 앞 목록을 남김 */
  async function refresh() {
    if (turned() || XP.re || !C.signed()) return;
    const who = XP.who, k = fkey(), lock = on => { XP.re = on; const b = box && box.querySelector('#xpReload'); if (b) b.disabled = on || !C.signed(); };
    lock(true);
    try {
      if (XP.src === 'cloud') {
        try { await works(true); XP.err.delete(k); }
        catch (e) { if (turned() || who !== XP.who) return; XP.err.set(k, e && e.code === 'no_auth' ? t('xp.needLogin') : t('xp.loadFail')); if (fkey() === k) grid(); return; }
        if (turned() || who !== XP.who) return;
        const nav = box && box.querySelector('.xp-tree'); if (nav) nav.replaceChildren(...tree());
        if (fkey() !== k) return; // 읽는 사이 다른 폴더로 옮김
        if (XP.folder === 'works') return grid();
      }
      await load(false, true);
    } finally { if (who === XP.who) lock(false); }
  }
  async function load(next, fresh) {
    turned(); if (!C.signed()) return; const who = XP.who;
    if (XP.src === 'cloud' && !XP.works) works().then(paint, () => { if (who !== XP.who) return; XP.works = []; XP.all = null; paint(); });
    if (XP.src === 'cloud' && XP.folder === 'works') return;
    const k = fkey(), was = XP.st.get(k);
    if (!next && was && !fresh && !XP.err.has(k)) return; // 받은 목록은 다시 열 때 그대로(새로 받으려면 [새로고침], 실패한 것은 폴더를 다시 눌러도 됨)
    let s; try { s = XS.begin(was, sctx(), next ? was.page + 1 : 1); } catch { return; }
    const ticket = s.pending, now0 = fresh && was ? was.items : []; XP.st.set(k, s); XP.err.delete(k);
    if (!next) grid();
    try {
      const r = await page(XP.src, XP.folder, next ? XP.next.get(k) : '', items => { // 다 받기 전 부분 목록: 같은 요청일 때만, 끌고 있는 중에는 그대로
        if (turned() || (fresh && now0.length)) return; const now = XP.st.get(k); if (!XS.isCurrent(now, ticket)) return; // 새로고침은 다 읽을 때까지 앞 목록 그대로
        XP.st.set(k, { ...now, items }); if (fkey() === k && !XP.drag) grid();
      }, was ? was.items : []);
      if (turned()) return; const now = XP.st.get(k); if (!XS.isCurrent(now, ticket)) return; // 늦게 온 응답은 버림
      XP.st.set(k, XS.accept(now, ticket, r.items, !!r.next)); XP.next.set(k, r.next || ''); if (r.part) XP.err.set(k, t('xp.part')); // 받은 것은 그대로 보이고, 일부를 못 받았다고 아래에 적음
      if (fresh && !r.next && fkey() === k && XP.sel && !r.items.some(x => x.key === XP.sel)) { XP.sel = ''; foot(); } // 고른 자료가 다른 기기에서 지워졌으면 고르기를 풂
    } catch (e) {
      const now = XP.st.get(k); if (!XS.isCurrent(now, ticket)) return;
      XP.st.set(k, fresh && was && !was.pending ? was : XS.reject(now, ticket)); XP.err.set(k, e && e.code === 'no_auth' ? t('xp.needLogin') : t('xp.loadFail')); // 앞쪽 결과·선택은 남김
    }
    if (fkey() === k) grid();
  }
  function more() { const s = XP.st.get(fkey()); if (s && s.hasMore && !s.pending && !XP.err.has(fkey())) load(true); }
  // 미리보기: 보이는 줄부터 가까운 순(XPState.rankPreviews), 한 번에 3개. 그림은 기기에 저장하지 않음
  const want = new Map(); let busyN = 0, io = null;
  function thumbs(g) {
    if (io) io.disconnect(); want.clear();
    io = new IntersectionObserver(es => { for (const e of es) { if (!e.isIntersecting) continue; io.unobserve(e.target); want.set(e.target.dataset.xpid, e.target); } pump(g); }, { root: g, rootMargin: '160px' });
    g.querySelectorAll('.xp-tile').forEach(n => io.observe(n));
  }
  function pump(g) {
    if (!want.size || busyN >= 3) return;
    const cols = Math.max(1, Math.round(g.clientWidth / 98)), tiles = [...g.querySelectorAll('.xp-tile')], row = n => Math.floor(tiles.indexOf(n) / cols);
    const first = Math.floor(g.scrollTop / 120 / 1), last = first + Math.max(1, Math.ceil(g.clientHeight / 120));
    let order; try { order = XS.rankPreviews([...want].map(([key, n]) => ({ key, n, row: Math.max(0, row(n)) })), first, last); } catch { order = [...want].map(([key, n]) => ({ key, n })); }
    for (const o of order) { if (busyN >= 3) break; want.delete(o.key); const x = XP.reg.get(o.key); if (!x) continue; busyN++; thumb(x, o.n.querySelector('.th')).finally(() => { busyN--; pump(g); }); }
  }
  function thumb(x, th) {
    const k = x.src === 'archive' ? x.key : 'c:' + x.h;
    if (!XP.urls.has(k)) XP.urls.set(k, (x.src === 'archive' ? C.call('GET', '/v1/archive/preview?' + qs({ id: x.it.id, v: x.it.v }), undefined, { blob: true }) : C.clSmall(x.wid, x.h)) // 미리보기만 줄인 그림(없으면 원본), 넣기는 원본 지문 그대로
      .then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(e => { XP.urls.delete(k); throw e; })); // 실패한 미리보기는 다음에 다시 받음
    return XP.urls.get(k).then(u => th.replaceChildren(el('img', { src: u, alt: '' })), () => th.replaceChildren(el('small', { text: t('img.gone') })));
  }

  // ---- 넣기 (묻는 창 없음, 되돌리기로 풂. 아카이브 이용 조건 동의만 지금 그대로) ----
  const say = m => { XP.msg = m; foot(); };
  const err = m => C.err(t('xp.failH'), m);
  async function put(x, d) {
    if (turned() || !x || !d) return;
    const w = C.work(); if (!w || w.example) return err(t('xp.exNo'));
    const no = why(x, d); if (no) return say(no);
    const h = d.h, to = d.label, snap = d.kind === 'scene' || d.kind === 'person' ? { arch: (h.arch || []).slice(), cplace: h.cplace, cloud: h.cloud, look: h.look } : null;
    if (d.kind === 'people' && (w.people || []).length >= 12) return err(t('xp.peopleFull'));
    if (d.kind === 'cut' && (h.cref || []).length + (h.arch || []).filter(l => ['prop', 'vehicle', 'space'].includes(l.type)).length >= CUT_MAX) return err(t('xp.full'));
    if (x.src === 'archive') {
      if (!root.LiteArchive || !root.LiteArchive.takeTo) return err(t('xp.fail'));
      let p = null; if (d.kind === 'people') { p = newPerson(w, x.name, ''); } // 새 인물은 받기가 안 되면 다시 뺌
      say(t('xp.getting'));
      let link = null; try { link = await root.LiteArchive.takeTo(x.it, d.kind === 'cut' ? 'cut' : d.kind === 'scene' ? 'scene' : 'sheet', p || h, C.arc); } catch { link = null; }
      const ok = !!link;
      if (C.work() !== w) { say(''); return err(t('xp.moved')); } // 받는 동안 다른 작품이 열림
      if (p && !ok) { const j = w.people.indexOf(p); if (j >= 0) w.people.splice(j, 1); }
      if (p && ok) XP.undo.push({ kind: 'people', w, p, orig: pSig(p) });
      else if (ok && snap) { // 배경은 한 장: 전 공간(아카이브·클라우드)을 빼고 새 것만. 인물은 전 아카이브 시트 연결만 바꿈(클라우드 시트 p.cloud는 그대로 — 지금 시트 길)
        if (d.kind === 'scene') { h.arch = (h.arch || []).filter(l => l === link || l.type !== 'space'); delete h.cplace; } else h.arch = (h.arch || []).filter(l => l === link || l.type !== 'sheet');
        XP.undo.push({ kind: 'snap', h, snap, live: () => (h.arch || []).includes(link) });
      } else if (ok) XP.undo.push({ kind: 'arch', h, link });
      C.keep(); C.rerender(); say(ok ? (p ? t('xp.newPerson', { name: p.name }) : t('xp.added', { name: x.name, to })) : '');
      return;
    }
    const ref = { work: x.wid, path: x.path, h: x.h, n: x.n || 0, name: x.name }; // 서버 예정 꼴 cloud{work,path,hash}로 바로 옮길 수 있게(크기 n은 5MB 넘는지 볼 때)
    let msg = t('xp.added', { name: x.name, to });
    if (d.kind === 'people') { const p = newPerson(w, x.name, x.look, ref); XP.undo.push({ kind: 'people', w, p, orig: pSig(p) }); msg = t('xp.newPerson', { name: p.name }); }
    else if (d.kind === 'person') { const was = h.cloud && h.cloud.work ? h.cloud : null; if (was) msg = t('xp.swapped', { to, old: was.name || h.name, name: x.name });
      C.wearTo(h, ref, x.look); const now = h.cloud; XP.undo.push({ kind: 'snap', h, snap, live: () => h.cloud === now }); }
    else if (d.kind === 'scene') { const was = h.cplace || (h.arch || []).filter(l => l.type === 'space').slice(-1)[0]; if (was) msg = t('xp.swapped', { to, old: was.name || was.title || '', name: x.name });
      const now = h.cplace = ref; h.arch = (h.arch || []).filter(l => l.type !== 'space'); XP.undo.push({ kind: 'snap', h, snap, live: () => h.cplace === now }); } // 배경은 한 장(아카이브 공간 연결도 이 작품에서 뺌, 되돌리면 돌아옴)
    else { h.cref = h.cref || []; h.cref.push(ref); XP.undo.push({ kind: 'cut', h, now: ref }); }
    C.keep(); C.rerender(); say(msg);
  }
  const pSig = p => JSON.stringify([p.name, p.look, p.bio, p.sheet, p.cloud, p.arch, p.mk]); // 넣은 직후 모습(되돌리기 때 달라졌으면 작가가 고친 것)
  function newPerson(w, name0, look, cloud) {
    let nm = String(name0 || '').trim().slice(0, 40) || t('charUnnamed'), n = 2; const base = nm; while (w.people.some(q => q.name === nm)) nm = base + ' ' + n++;
    const p = { name: nm, bio: '', look: look || '', sheet: null }; if (cloud) { p.look = ''; C.wearTo(p, cloud, look); } w.people.push(p); return p;
  }
  function undo() { // 성공한 넣기만 한 번씩, 그 뒤에 바뀐 것은 건드리지 않음
    const u = XP.undo.pop(); if (!u) return say(t('xp.noUndo'));
    if (u.kind === 'snap' && u.live()) { if (u.h.cloud && u.h.cloud.h !== (u.snap.cloud || {}).h && C.leave) C.leave(u.h); /* 이미 저장된 시트는 지난 시트로 남김 */ const put = (k, v) => { if (v === undefined) delete u.h[k]; else u.h[k] = v; }; u.h.arch = u.snap.arch; put('cplace', u.snap.cplace); put('cloud', u.snap.cloud); put('look', u.snap.look); }
    else if (u.kind === 'arch') { u.h.arch = (u.h.arch || []).filter(l => l !== u.link); } // 사용 기록(서버)은 남고 이 작품에서만 빠짐
    else if (u.kind === 'cut') { const j = (u.h.cref || []).indexOf(u.now); if (j >= 0) u.h.cref.splice(j, 1); }
    else if (u.kind === 'people') { const j = u.w.people.indexOf(u.p); if (j < 0) return say(t('xp.noUndo')); if (u.orig !== pSig(u.p)) return say(t('xp.keptEdited', { name: u.p.name })); u.w.people.splice(j, 1); } // 그 사이 고친 인물은 지우지도 덮지도 않음
    C.keep(); C.rerender(); say(t('xp.undone'));
  }
  function remove(kind, i) {
    const cur = C.cur(), h = kind === 'cut' ? cur.c : cur.s; if (!h) return;
    if (kind === 'cut' && h.cref && h.cref[i]) h.cref.splice(i, 1);
    else if (kind === 'scene' && h.cplace) delete h.cplace;
    else return;
    C.keep(); C.rerender();
  }

  // ---- 끌어다 놓기 (이번에 보여 준 목록의 ID + 이번 실행 표가 맞을 때만, 경로·주소는 받지 않음) ----
  let over = null;
  const overSet = n => { if (over === n) return; if (over) over.classList.remove('xp-over'); over = n; if (n) n.classList.add('xp-over'); };
  function dragEnd() { XP.drag = false; document.body.classList.remove('xp-drag'); overSet(null); }
  const hasDrag = e => ON && XP.drag && [...(e.dataTransfer && e.dataTransfer.types || [])].includes(MIME);
  const slotOf = n => (n && n.nodeType === 1 ? n : n && n.parentElement)?.closest?.('[data-xpdrop]') || null;
  const destOfSlot = kind => { const cur = C.cur(), id = kind === 'person' ? 'person:' + cur.pi : kind; return dests().find(d => d.id === id) || null; };
  document.addEventListener('dragover', e => { if (!hasDrag(e)) return; const s = slotOf(e.target); overSet(s); if (!s) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }, true);
  document.addEventListener('dragleave', e => { if (hasDrag(e) && !e.relatedTarget) overSet(null); }, true);
  document.addEventListener('drop', e => {
    if (!hasDrag(e)) return; e.preventDefault(); e.stopPropagation();
    const s = slotOf(e.target); let p = null; try { p = JSON.parse(e.dataTransfer.getData(MIME) || 'null'); } catch { p = null; }
    dragEnd(); if (turned()) return;
    if (!s || !p || p.n !== XP.nonce || typeof p.id !== 'string' || !XP.reg.has(p.id)) return;
    const d = destOfSlot(s.dataset.xpdrop); if (!d) return;
    XP.sel = p.id; XP.dest = d.id; put(XP.reg.get(p.id), d);
  }, true);

  // ---- 놓을 칸 (lite.js 편집창이 부름, 꺼져 있으면 빈 글) ----
  function slot(kind, h) {
    if (!ON || !C || !h) return ''; style(); // 12-31 탐색기를 열기 전에도 놓을 칸이 제 모양으로 보이게
    const esc = C.esc, arch = kind === 'people' ? [] : (h.arch || []).filter(l => kind === 'cut' ? ['prop', 'vehicle', 'space'].includes(l.type) : kind === 'scene' ? l.type === 'space' : l.type === 'sheet');
    const cl = kind === 'cut' ? (h.cref || []) : kind === 'scene' && h.cplace ? [h.cplace] : [];
    const chip = (name, r, i) => '<span class="chip">' + (r ? '<img class="art clpic" alt="' + esc(name) + '" data-clw="' + esc((r.own || r).work) + '" data-cl="' + esc(r.h) + '">' : '') + esc(name) +
      (r ? '<button type="button" data-action="xpRm:' + kind + ':' + i + '" data-tip="' + esc(t('tip.xp.rm')) + '">' + esc(t('xp.rm')) + '</button>' : '') + '</span>';
    const chips = arch.map(l => chip(l.title || '', null)).concat(cl.map((r, i) => chip(r.name || '', r, i)));
    const destId = kind === 'person' ? 'person:' + C.cur().pi : kind;
    return '<div class="xpslot" data-xpdrop="' + kind + '" data-tip="' + esc(t('tip.xp.slot.' + kind)) + '"><b>' + esc(t('xp.slot.' + kind)) + '</b>' +
      '<button type="button" data-action="xp:cloud:' + destId + '" data-tip="' + esc(t('tip.xp.openCloud')) + '">' + esc(t('xp.cloud')) + '</button><button type="button" data-action="xp:archive:' + destId + '" data-tip="' + esc(t('tip.xp.openArc')) + '">' + esc(t('xp.arc')) + '</button>' +
      (kind === 'people' ? '' : '<div class="chips">' + (chips.length ? chips.join('') : '<small>' + esc(t('xp.slot.none')) + '</small>') + '</div>') +
      (cl.length ? '<p class="warnline" tabindex="0" data-tip="' + esc(t('tip.xp.notAI')) + '">' + esc(t('xp.notAI')) + '</p>' : '') + '</div>';
  }
  // 서버 확정 꼴(POST /v1/lite/image, 서버 66b1b8ca): refs[] = { cloud:{work,path,hash}, role, what } 8개까지 · space = { cloud, what } 1장. lite.js drawOne이 스위치가 켜졌을 때만 실음
  //   what = 작가가 본 이름 그대로(파일 이름에서 확장자 뺀 것), 지어내지 않음. 클라우드 그림은 종류를 몰라 컷은 role 'prop'
  //   서버가 그 계정 클라우드에서 직접 읽음(한 장 5MB). 넘친·없는 그림은 archiveDropped로 돌아와 컷 옆 작은 줄로만(lite.js dropLines)
  function plan(s, c) {
    const one = r => { const o = r.own || r; return { cloud: { work: o.work, path: o.path, hash: r.h }, what: String(r.name || '').slice(0, 60) }; }; // 12-30 (다): 클라우드에 실은 뒤에는 이 작품 자리(own), 아니면 원래 자리
    return { refs: (c && c.cref || []).slice(0, CUT_MAX).map(r => ({ ...one(r), role: 'prop' })), space: s && s.cplace ? one(s.cplace) : null };
  }
  // lite.js 단추: xp:cloud[:넣을 곳] · xp:archive[:넣을 곳] · xpRm:<칸>:<번호>
  function act(a) {
    const [k, v, ...rest] = a.split(':');
    if (k === 'xp') return open(v, rest.join(':'));
    if (k === 'xpRm') return remove(v, +rest[0]);
  }
  // lite.js가 다시 그릴 때마다: 넣을 곳·붙어 있는 자료·넣기 단추를 새로
  function sync(ctx) { C = ctx; turned(); if (XP.open) foot(); }
  root.LiteXP = { ON, open, close, slot, act, sync, plan };
})(window);
