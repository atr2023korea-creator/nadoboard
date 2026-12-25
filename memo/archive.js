'use strict';
// 12-25 나도 공용 아카이브 (나도메모 판). 설계도: 나도-단톡방/자료/아카이브-설계도-1225.md 1·6·7장, 서버 길: /v1/archive/*
// - 입구: 작품 [그림] 화면의 [아카이브]. 뒤로 가면 그 작품 그림 화면으로, 검색어·종류·상업 거름·스크롤은 그대로 둔다.
// - 찾기·미리보기는 용량 0. [동의하고 내려받아 넣기]를 해야 서버가 그 계정 용량에 센다(같은 파일 다시 받기는 0).
// - 받은 자료는 이 폰의 '작품 보관함'에 목록으로 두고 파일은 필요할 때 서버에서 받는다(클라우드에 같은 파일을 또 올리지 않음).
//   공식 대본은 새 메모(이야기 초안)로도 넣는다. 메모 원문은 건드리지 않는다.
// - 등급: 19 작품에서 열면 19 목록(rating=19, 서버가 성인 확인 계정만 허락), 그 밖은 일반 목록. 새 거름은 없다.
// - 포인트 보상·사본 지우기·일괄 동기화는 첫 판에 없다(설계도 6장).
(() => {
  const STR = {
    ko: {
      'ar.open': '아카이브', 'tip.arOpen': '아카이브 열기\n작품을 유지한 채 소재를 찾습니다. 찾기와 미리보기는 용량을 쓰지 않습니다.',
      'ar.title': '아카이브',
      'ar.community': '작가 소재', 'ar.official': '나도 공식', 'ar.mine': '내가 올린 소재',
      'tip.arScope': '작가 소재·나도 공식·내가 올린 소재\n이 묶음에서 소재를 찾습니다.',
      'ar.searchPh': '소재 이름, 작가, 태그 검색', 'ar.search': '검색', 'tip.arSearch': '검색\n이름, 작가, 태그로 검색합니다.',
      'ar.reset': '초기화', 'tip.arReset': '필터 초기화\n검색어와 필터를 초기화합니다.',
      'ar.all': '전체', 'tip.arAll': '전체\n모든 종류를 표시합니다.', 'tip.arType': '소재 종류\n이 종류만 표시합니다.',
      'ar.commercial': '상업 이용 가능만', 'tip.arCommercial': '상업 이용 가능만\n상업 작품에 쓸 수 있는 소재만 표시합니다.',
      'ar.t.prop': '소품', 'ar.t.vehicle': '탈것', 'ar.t.space': '공간', 'ar.t.sound': '효과음', 'ar.t.script': '공식 대본', 'ar.t.sheet': '공식 시트',
      'ar.sum': '소재 {n}개', 'ar.sum19': '19 소재 {n}개', 'ar.zero': '미리보기는 0MB입니다. 내 작품에 넣은 자료만 개인 용량에 포함됩니다.',
      'ar.none': '맞는 소재가 없어요', 'ar.loading': '불러오는 중…', 'ar.more': '더 보기', 'tip.arMore': '더 보기\n다음 소재를 이어서 불러옵니다.',
      'tip.arCell': '소재 썸네일\n그림 또는 소리와 사용 조건을 확인합니다.',
      'ar.find': '찾기', 'tip.arFind': '찾기\n검색창으로 이동합니다.',
      'ar.up': '올리기', 'tip.arUp': '올리기\n내 자료 중 공유할 것을 고릅니다. 직접 고른 파일만 올라갑니다.',
      'ar.hist': '사용 기록', 'tip.arHist': '사용 기록\n이 작품의 연결 위치와 동의한 조건을 봅니다.',
      'ar.box': '작품 보관함', 'ar.boxNone': '미리보기에서 소재를 골라 넣으세요.', 'tip.arBoxItem': '보관함 자료\n받은 자료를 보거나 듣고 폰에 저장합니다.',
      'ar.official.src': '나도 공식', 'ar.ok': '가능', 'ar.no': '불가', 'ar.need': '필수', 'ar.opt': '선택',
      'ar.d.commercial': '상업 이용', 'ar.d.credit': '작가 표기', 'ar.d.redist': '소재 원본 재배포 금지', 'ar.d.size': '크기 {size}',
      'ar.d.add': '지금 넣으면 늘어나는 용량 {size}', 'ar.d.taken': '이미 받은 자료라 늘어나는 용량이 없습니다', 'ar.d.ver': '버전 {v}',
      'ar.d.status.public': '공개 중', 'ar.d.status.stopped': '공개 중지됨', 'ar.d.status.removed': '운영자가 내림',
      'ar.put': '내 작품에 넣기', 'tip.arPut': '내 작품에 넣기\n선택한 위치와 사용 조건을 확인합니다.',
      'ar.report': '신고', 'tip.arReport': '신고\n문제 유형과 근거를 입력합니다.',
      'ar.stop': '공개 중지', 'tip.arStop': '공개 중지\n새로운 내려받기를 중지합니다.',
      'ar.stopYes': '공개 중지', 'tip.arStopYes': '공개 중지 확인\n기존 사용 기록을 남기고 공개를 중지합니다.',
      'ar.stopQ': '이 소재의 공개를 멈출까요?', 'ar.stopW': '새 검색과 내려받기가 막힙니다. 이미 넣은 작가들의 사용 기록은 그대로 남습니다.',
      'ar.republish': '다시 공개', 'tip.arRepublish': '다시 공개\n이 소재를 다시 검색 목록에 표시합니다.',
      'ar.close': '닫기', 'tip.arClose': '닫기\n현재 창을 닫습니다.',
      'ar.c.title': '넣기 전 확인', 'ar.c.where': '넣을 곳: {work} · 작품 보관함', 'ar.c.author': '작가: {name}',
      'ar.c.credit': '표기 문구: {text}', 'ar.c.add': '늘어나는 용량: {size}', 'ar.c.zero': '늘어나는 용량: 0MB (이미 받은 자료)',
      'ar.c.agree': '이 버전과 사용 조건을 작품에 기록하고 원본을 받습니다. 원본 파일을 다른 곳에 다시 배포할 수 없습니다.',
      'ar.c.yes': '동의하고 내려받아 넣기', 'tip.arTake': '동의하고 내려받아 넣기\n선택한 버전과 사용 조건을 작품에 기록합니다.',
      'ar.taken': '작품 보관함에 넣었어요', 'ar.takenSyn': '작품 보관함과 새 메모(이야기 초안)에 넣었어요', 'ar.takenSheet': '작품 보관함과 캐릭터 시트 보관함({who})에 넣었어요',
      'ar.e.terms.t': '사용 조건이 바뀌었어요', 'ar.e.terms.w': '올린 사람이 조건을 바꿨습니다. 새 조건을 확인하고 다시 동의해 주세요.',
      'ar.e.space.t': '저장 공간이 모자라요', 'ar.e.space.w': '필요 {need} · 사용 {used} / 전체 {quota}. 클라우드에서 필요 없는 파일을 지우거나 요금제를 바꾼 뒤 다시 시도하세요.',
      'ar.e.stopped.t': '공개가 중지된 소재예요', 'ar.e.stopped.w': '올린 사람이나 운영자가 공개를 멈춰 지금은 받을 수 없습니다. 이미 넣은 기록은 남아 있습니다.',
      'ar.e.taken.t': '아직 받지 않은 자료예요', 'ar.e.taken.w': '[내 작품에 넣기]로 동의한 뒤에 원본을 받을 수 있습니다.',
      'ar.e.ready.t': '지금은 올릴 수 없어요', 'ar.e.ready.w': '서버의 그림 검사 준비가 끝나지 않았습니다. 잠시 뒤 다시 시도하세요. 입력한 내용은 그대로 있습니다.',
      'ar.e.other.t': '아카이브에서 문제가 생겼어요', 'ar.e.other.w': '{msg} (코드: {code}) 입력한 내용은 그대로 있습니다.',
      'ar.retry': '다시 시도', 'tip.arRetry': '다시 시도\n입력한 내용으로 돌아갑니다. 같은 작업 번호로 먼저 결과를 확인해 두 번 처리되지 않게 합니다.',
      'ar.cancel': '취소', 'tip.arCancel': '취소\n아무것도 바꾸지 않고 닫습니다.',
      'ar.u.title': '소재 올리기', 'ar.u.file': '파일 고르기', 'tip.arFile': '파일 고르기\n공유할 파일 한 개를 고릅니다. 형식은 이름이 아니라 실제 내용으로 검사합니다.',
      'ar.u.noFile': '고른 파일 없음', 'ar.u.type': '종류', 'tip.arUType': '종류\n올릴 소재의 종류를 고릅니다.',
      'ar.u.name': '이름', 'tip.arUName': '이름\n소재 이름(60자까지).', 'ar.u.desc': '설명', 'tip.arUDesc': '설명\n어떤 소재인지 적습니다(500자까지).',
      'ar.u.tags': '태그(쉼표로 나눔)', 'tip.arUTags': '태그\n쉼표로 나눠 10개까지, 하나에 20자까지.',
      'ar.u.author': '작가 표시 이름', 'tip.arUAuthor': '작가 표시 이름\n목록에 보일 이름(30자까지). 이메일은 보이지 않습니다.',
      'ar.u.commercial': '상업 이용 허락', 'tip.arUCommercial': '상업 이용 허락\n다른 작가가 상업 작품에 써도 되는지 정합니다.',
      'ar.u.credit': '작가 표기 필수', 'tip.arUCredit': '작가 표기 필수\n쓰는 작품에 내 이름을 표기하게 합니다.',
      'ar.u.creditText': '표기 문구', 'tip.arUCreditText': '표기 문구\n작품에 적힐 문구(80자까지).',
      'ar.u.origin': '출처', 'ar.u.mine': '내가 직접 만든 자료', 'tip.arUMine': '내가 직접 만든 자료\n직접 그리거나 녹음했거나 AI로 만든 내 자료입니다.',
      'ar.u.bought': '산 자료', 'tip.arUBought': '산 자료\n구매한 자료입니다. 원본 재배포가 허락된 경우에만 올릴 수 있습니다.',
      'ar.u.redist': '산 자료의 원본 재배포 권한이 있음', 'tip.arURedist': '재배포 권한\n판매처 약관에서 원본을 다시 배포해도 된다고 확인했습니다.',
      'ar.u.rights': '이 파일을 배포할 권한이 있습니다', 'tip.arURights': '배포 권한 확인\n남의 그림·소리·실존 인물이 들어 있지 않고 공유할 권리가 있습니다.',
      'ar.u.agree': '선택한 조건으로 공개하는 데 동의합니다', 'tip.arUAgree': '공개 동의\n다른 작가가 이 조건으로 찾고 받아 쓸 수 있습니다.',
      'ar.u.rating19': '19 작품에서 올려 19 목록에만 보입니다.',
      'ar.u.go': '선택한 소재만 올리기', 'tip.arUGo': '선택한 소재만 올리기\n고른 파일 한 개만 이 조건으로 공개합니다.',
      'ar.u.miss': '빠진 칸이 있어요', 'ar.u.done': '올렸어요. [내가 올린 소재]에서 관리할 수 있어요.', 'ar.u.big': '파일이 너무 커요. 이 종류는 {max}까지 올릴 수 있습니다.',
      'ar.u.needFile': '파일을 하나 골라 주세요.', 'ar.u.needName': '이름을 적어 주세요.', 'ar.u.needRights': '배포 권한과 공개 동의를 모두 확인해 주세요.',
      'ar.u.needRedist': '산 자료는 원본 재배포 권한이 있을 때만 올릴 수 있습니다.', 'ar.u.badType': '이 종류에 맞지 않는 파일이에요. 가능한 형식: {list}',
      'ar.r.title': '신고', 'ar.r.kind': '문제 유형', 'tip.arRKind': '문제 유형\n어떤 문제인지 고릅니다.',
      'ar.r.ev': '근거', 'tip.arREv': '근거\n문제를 확인할 수 있는 내용을 적습니다(5~2000자).',
      'ar.r.k.rights': '권리 침해', 'ar.r.k.minor': '미성년 관련', 'ar.r.k.real_person': '실존 인물', 'ar.r.k.rating': '등급이 맞지 않음', 'ar.r.k.other': '기타',
      'ar.r.go': '신고 접수', 'tip.arRGo': '신고 접수\n이 소재와 버전, 근거를 운영자에게 보냅니다.',
      'ar.r.short': '근거를 5자 이상 적어 주세요.', 'ar.r.done': '신고를 받았어요 (접수 번호 {id})',
      'ar.h.title': '이 작품의 사용 기록', 'ar.h.none': '아직 넣은 소재가 없어요.', 'ar.h.row': '{type} · {name} · {at}', 'ar.h.unlinked': '연결 해제됨 {at}',
      'ar.h.terms': '상업 {c} · 표기 {cr}', 'ar.unlink': '연결 해제', 'tip.arUnlink': '연결 해제\n작품에서 연결만 해제합니다. 받은 사본은 남습니다.',
      'ar.unlinkQ': '이 연결을 해제할까요?', 'ar.unlinkW': '활성 목록에서 빠지고 해제한 때가 기록에 남습니다. 받은 사본은 지우지 않습니다.',
      'ar.down': '폰에 저장', 'tip.arDown': '폰에 저장\n받은 원본 파일을 이 폰에 저장합니다.',
      'ar.toMemo': '새 메모로', 'tip.arToMemo': '새 메모로\n이 대본을 새 메모(이야기 초안)로 엽니다.',
      'ar.copies': '받은 사본', 'tip.arCopies': '받은 사본\n내 계정에 받은 아카이브 원본을 보고, 필요 없는 사본을 지워 용량을 비웁니다.',
      'ar.cp.title': '받은 사본', 'ar.cp.none': '받은 사본이 없어요.', 'ar.cp.sum': '사본 {n}개 · 용량 {used} / {quota}',
      'ar.cp.row': '{size} · 연결 {links}곳 · {day}', 'ar.cp.counted': '용량에 셈', 'ar.cp.free': '용량에 안 셈(같은 파일이 이미 있음)',
      'tip.arCpPick': '사본 고르기\n지울 사본을 고릅니다. 여러 개 고를 수 있습니다.',
      'ar.cp.del': '고른 사본 지우기', 'tip.arCpDel': '고른 사본 지우기\n고른 사본을 지워 용량을 비웁니다. 지우기 전에 한 번 더 묻습니다.',
      'ar.cp.pickNone': '지울 사본을 골라 주세요.',
      'ar.cp.delQ': '고른 사본 {n}개를 지울까요?', 'ar.cp.delW': '내 계정 용량에서 빠집니다. 되돌릴 수 없고, 다시 쓰려면 [내 작품에 넣기]로 다시 받아야 합니다.',
      'ar.cp.delYes': '사본 지우기', 'tip.arCpDelYes': '사본 지우기 확인\n고른 사본을 지웁니다. 되돌릴 수 없습니다.',
      'ar.cp.inUseQ': '연결도 함께 해제할까요?', 'ar.cp.inUseW': '고른 사본 중 작품에 연결된 곳이 {n}곳 있어요. 연결을 해제하면 사용 기록에 해제한 때가 남고 사본을 지웁니다.',
      'ar.cp.unlinkYes': '연결도 해제하고 지우기', 'tip.arCpUnlink': '연결도 해제하고 지우기\n작품 연결을 해제하고 사본을 지웁니다. 사용 기록은 남습니다.',
      'ar.cp.done': '{n}개 지웠어요 · {size} 비움',
      'ar.stopVer': '이 판만 중지', 'tip.arStopVer': '이 판만 공개 중지\n지금 보는 판만 새 내려받기를 막습니다. 다른 판은 그대로입니다.',
      'ar.stopAll': '모든 판 중지', 'tip.arStopAll': '모든 판 공개 중지\n이 소재의 모든 판을 새 검색과 내려받기에서 뺍니다.',
      'ar.republishVer': '이 판 다시 공개', 'tip.arRepublishVer': '이 판 다시 공개\n공개를 멈춘 이 판을 다시 받을 수 있게 합니다.',
      'ar.e.busy.t': '아직 처리 중이에요', 'ar.e.busy.w': '같은 작업을 서버가 처리하고 있습니다. 잠시 뒤 [다시 시도]를 누르면 결과부터 확인합니다.',
      'ar.e.rights.t': '올릴 수 없는 자료예요', 'ar.e.rights.w': '원본 재배포가 허락되지 않은 구매 자료는 올릴 수 없습니다.',
      'ar.e.removed.t': '운영자가 내린 소재예요', 'ar.e.removed.w': '신고 처리로 내려가 지금은 받을 수 없습니다. 이미 넣은 기록은 남아 있습니다.',
      'ar.e.failed.t': '지난번 처리가 실패했어요', 'ar.e.failed.w': '같은 요청이 서버에서 실패했습니다. [다시 시도]를 누르면 새 작업으로 다시 보냅니다.',
      'ar.c.creditGot': '출처 표기: {text}',
    },
    en: {
      'ar.open': 'Archive', 'tip.arOpen': 'Open archive\nFind assets without leaving your work. Browsing and previews use no storage.',
      'ar.title': 'Archive',
      'ar.community': 'Creators', 'ar.official': 'Nado official', 'ar.mine': 'My uploads',
      'tip.arScope': 'Creators · Nado official · My uploads\nBrowse this collection.',
      'ar.searchPh': 'Search name, author or tag', 'ar.search': 'Search', 'tip.arSearch': 'Search\nSearch by name, author or tag.',
      'ar.reset': 'Reset', 'tip.arReset': 'Reset filters\nReset search and filters.',
      'ar.all': 'All', 'tip.arAll': 'All\nShow all types.', 'tip.arType': 'Asset type\nFilter by this type.',
      'ar.commercial': 'Commercial use only', 'tip.arCommercial': 'Commercial use only\nShow assets allowed for commercial use.',
      'ar.t.prop': 'Prop', 'ar.t.vehicle': 'Vehicle', 'ar.t.space': 'Space', 'ar.t.sound': 'Sound effect', 'ar.t.script': 'Official script', 'ar.t.sheet': 'Official sheet',
      'ar.sum': '{n} assets', 'ar.sum19': '{n} 19+ assets', 'ar.zero': 'Previews are 0 MB. Only assets you add to your work count toward your storage.',
      'ar.none': 'No matching assets', 'ar.loading': 'Loading…', 'ar.more': 'More', 'tip.arMore': 'More\nLoad the next assets.',
      'tip.arCell': 'Asset thumbnail\nPreview the image or sound and its terms.',
      'ar.find': 'Find', 'tip.arFind': 'Find\nFocus the search field.',
      'ar.up': 'Upload', 'tip.arUp': 'Upload\nChoose your own asset to share. Only the file you pick is uploaded.',
      'ar.hist': 'Usage', 'tip.arHist': 'Usage history\nSee placements and accepted terms for this work.',
      'ar.box': 'Work library', 'ar.boxNone': 'Pick an asset in the preview to add it.', 'tip.arBoxItem': 'Library item\nView or play a received asset and save it to your phone.',
      'ar.official.src': 'Nado official', 'ar.ok': 'Allowed', 'ar.no': 'Not allowed', 'ar.need': 'Required', 'ar.opt': 'Optional',
      'ar.d.commercial': 'Commercial use', 'ar.d.credit': 'Credit', 'ar.d.redist': 'Redistributing the original file is not allowed', 'ar.d.size': 'Size {size}',
      'ar.d.add': 'Adds {size} to your storage', 'ar.d.taken': 'Already received, so no storage is added', 'ar.d.ver': 'Version {v}',
      'ar.d.status.public': 'Public', 'ar.d.status.stopped': 'Unpublished', 'ar.d.status.removed': 'Removed by staff',
      'ar.put': 'Add to my work', 'tip.arPut': 'Add to my work\nReview destination and terms.',
      'ar.report': 'Report', 'tip.arReport': 'Report\nDescribe the issue and evidence.',
      'ar.stop': 'Unpublish', 'tip.arStop': 'Unpublish\nStop new downloads.',
      'ar.stopYes': 'Unpublish', 'tip.arStopYes': 'Confirm unpublish\nUnpublish and retain usage history.',
      'ar.stopQ': 'Unpublish this asset?', 'ar.stopW': 'New searches and downloads are blocked. Usage history of creators who already added it stays.',
      'ar.republish': 'Publish again', 'tip.arRepublish': 'Publish again\nMake this asset discoverable again.',
      'ar.close': 'Close', 'tip.arClose': 'Close\nClose this window.',
      'ar.c.title': 'Review before adding', 'ar.c.where': 'Destination: {work} · work library', 'ar.c.author': 'Author: {name}',
      'ar.c.credit': 'Credit line: {text}', 'ar.c.add': 'Storage added: {size}', 'ar.c.zero': 'Storage added: 0 MB (already received)',
      'ar.c.agree': 'This version and its terms are saved with the work and the original is downloaded. You may not redistribute the original file.',
      'ar.c.yes': 'Agree, download and add', 'tip.arTake': 'Agree, download and add\nSave this version and its terms with the work.',
      'ar.taken': 'Added to the work library', 'ar.takenSyn': 'Added to the work library and a new memo (story draft)', 'ar.takenSheet': 'Added to the work library and the character sheet library ({who})',
      'ar.e.terms.t': 'The terms changed', 'ar.e.terms.w': 'The uploader changed the terms. Review the new terms and agree again.',
      'ar.e.space.t': 'Not enough storage', 'ar.e.space.w': 'Needs {need} · used {used} of {quota}. Delete files you no longer need in the cloud or change your plan, then try again.',
      'ar.e.stopped.t': 'This asset is unpublished', 'ar.e.stopped.w': 'The uploader or staff stopped sharing it, so it cannot be downloaded now. Records of earlier use stay.',
      'ar.e.taken.t': 'Not received yet', 'ar.e.taken.w': 'Agree with [Add to my work] first to get the original.',
      'ar.e.ready.t': 'Uploads are not available now', 'ar.e.ready.w': 'The server image check is not ready yet. Try again later. Your input is kept.',
      'ar.e.other.t': 'Something went wrong in the archive', 'ar.e.other.w': '{msg} (code: {code}) Your input is kept.',
      'ar.retry': 'Try again', 'tip.arRetry': 'Try again\nReturn to your input. The same job number is checked first so nothing is processed twice.',
      'ar.cancel': 'Cancel', 'tip.arCancel': 'Cancel\nClose without changing anything.',
      'ar.u.title': 'Upload an asset', 'ar.u.file': 'Pick a file', 'tip.arFile': 'Pick a file\nPick one file to share. The format is checked by its real content, not its name.',
      'ar.u.noFile': 'No file picked', 'ar.u.type': 'Type', 'tip.arUType': 'Type\nChoose the kind of asset to upload.',
      'ar.u.name': 'Name', 'tip.arUName': 'Name\nAsset name (up to 60 characters).', 'ar.u.desc': 'Description', 'tip.arUDesc': 'Description\nDescribe the asset (up to 500 characters).',
      'ar.u.tags': 'Tags (separate with commas)', 'tip.arUTags': 'Tags\nUp to 10, separated by commas, 20 characters each.',
      'ar.u.author': 'Author display name', 'tip.arUAuthor': 'Author display name\nName shown in the list (up to 30 characters). Your email is not shown.',
      'ar.u.commercial': 'Allow commercial use', 'tip.arUCommercial': 'Allow commercial use\nChoose whether other creators may use it in commercial works.',
      'ar.u.credit': 'Credit required', 'tip.arUCredit': 'Credit required\nWorks that use it must credit you.',
      'ar.u.creditText': 'Credit line', 'tip.arUCreditText': 'Credit line\nText shown in the work (up to 80 characters).',
      'ar.u.origin': 'Source', 'ar.u.mine': 'Made by me', 'tip.arUMine': 'Made by me\nAn asset you drew, recorded or generated yourself.',
      'ar.u.bought': 'Purchased', 'tip.arUBought': 'Purchased\nA bought asset. It can be uploaded only if redistributing the original is allowed.',
      'ar.u.redist': 'I may redistribute this purchased original', 'tip.arURedist': 'Redistribution right\nI confirmed in the seller terms that the original may be redistributed.',
      'ar.u.rights': 'I have the right to distribute this file', 'tip.arURights': 'Distribution right\nIt contains no one else’s art, sound or real people, and I have the right to share it.',
      'ar.u.agree': 'I agree to publish it with these terms', 'tip.arUAgree': 'Publishing consent\nOther creators can find and use it under these terms.',
      'ar.u.rating19': 'Uploaded from a 19+ work, so it appears only in the 19+ list.',
      'ar.u.go': 'Upload selected asset only', 'tip.arUGo': 'Upload selected asset only\nPublish only the one file you picked, with these terms.',
      'ar.u.miss': 'Something is missing', 'ar.u.done': 'Uploaded. Manage it in [My uploads].', 'ar.u.big': 'The file is too large. This type allows up to {max}.',
      'ar.u.needFile': 'Pick one file.', 'ar.u.needName': 'Enter a name.', 'ar.u.needRights': 'Confirm both the distribution right and publishing consent.',
      'ar.u.needRedist': 'Purchased assets can be uploaded only with the right to redistribute the original.', 'ar.u.badType': 'This file does not fit this type. Allowed formats: {list}',
      'ar.r.title': 'Report', 'ar.r.kind': 'Issue type', 'tip.arRKind': 'Issue type\nChoose what is wrong.',
      'ar.r.ev': 'Evidence', 'tip.arREv': 'Evidence\nDescribe what shows the issue (5 to 2000 characters).',
      'ar.r.k.rights': 'Rights violation', 'ar.r.k.minor': 'Involves a minor', 'ar.r.k.real_person': 'Real person', 'ar.r.k.rating': 'Wrong rating', 'ar.r.k.other': 'Other',
      'ar.r.go': 'Submit report', 'tip.arRGo': 'Submit report\nSend this asset, version and evidence to staff.',
      'ar.r.short': 'Enter at least 5 characters of evidence.', 'ar.r.done': 'Report received (number {id})',
      'ar.h.title': 'Usage history of this work', 'ar.h.none': 'No assets added yet.', 'ar.h.row': '{type} · {name} · {at}', 'ar.h.unlinked': 'Unlinked {at}',
      'ar.h.terms': 'Commercial {c} · Credit {cr}', 'ar.unlink': 'Unlink', 'tip.arUnlink': 'Unlink\nUnlink without deleting your copy.',
      'ar.unlinkQ': 'Unlink this asset?', 'ar.unlinkW': 'It leaves the active list and the unlink time is recorded. Your received copy is not deleted.',
      'ar.down': 'Save to phone', 'tip.arDown': 'Save to phone\nSave the received original file on this phone.',
      'ar.toMemo': 'To new memo', 'tip.arToMemo': 'To new memo\nOpen this script as a new memo (story draft).',
      'ar.copies': 'Copies', 'tip.arCopies': 'Received copies\nSee archive originals you received and delete copies you no longer need to free storage.',
      'ar.cp.title': 'Received copies', 'ar.cp.none': 'No received copies.', 'ar.cp.sum': '{n} copies · storage {used} / {quota}',
      'ar.cp.row': '{size} · {links} links · {day}', 'ar.cp.counted': 'Counts toward storage', 'ar.cp.free': 'Not counted (same file already stored)',
      'tip.arCpPick': 'Select copy\nSelect copies to delete. You can select several.',
      'ar.cp.del': 'Delete selected copies', 'tip.arCpDel': 'Delete selected copies\nDelete the selected copies to free storage. You are asked once more first.',
      'ar.cp.pickNone': 'Select copies to delete.',
      'ar.cp.delQ': 'Delete {n} selected copies?', 'ar.cp.delW': 'They are removed from your storage. This cannot be undone; to use them again, receive them again with [Add to my work].',
      'ar.cp.delYes': 'Delete copies', 'tip.arCpDelYes': 'Confirm delete\nDelete the selected copies. This cannot be undone.',
      'ar.cp.inUseQ': 'Unlink them too?', 'ar.cp.inUseW': 'The selected copies are still linked in {n} places. Unlinking records the time in the usage history, then the copies are deleted.',
      'ar.cp.unlinkYes': 'Unlink and delete', 'tip.arCpUnlink': 'Unlink and delete\nUnlink from works and delete the copies. Usage history stays.',
      'ar.cp.done': '{n} deleted · {size} freed',
      'ar.stopVer': 'This version only', 'tip.arStopVer': 'Unpublish this version\nStop new downloads of this version only. Other versions stay.',
      'ar.stopAll': 'All versions', 'tip.arStopAll': 'Unpublish all versions\nRemove every version of this asset from search and downloads.',
      'ar.republishVer': 'Publish this version', 'tip.arRepublishVer': 'Publish this version again\nLet others download this paused version again.',
      'ar.e.busy.t': 'Still processing', 'ar.e.busy.w': 'The server is working on the same job. Press [Try again] in a moment to check the result first.',
      'ar.e.rights.t': 'This asset cannot be shared', 'ar.e.rights.w': 'Purchased assets whose originals may not be redistributed cannot be uploaded.',
      'ar.e.removed.t': 'Removed by staff', 'ar.e.removed.w': 'It was taken down after a report and cannot be downloaded now. Records of earlier use stay.',
      'ar.e.failed.t': 'The last attempt failed', 'ar.e.failed.w': 'The same request failed on the server. Press [Try again] to send it as a new job.',
      'ar.c.creditGot': 'Credit: {text}',
    },
  };
  Object.assign(I18N.ko, STR.ko); Object.assign(I18N.en, STR.en);

  const css = `
#v-archive{max-width:1040px;padding-bottom:84px}
#v-archive .ar-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:10px;overflow-x:auto}
#v-archive .ar-tabs button{background:transparent;border:0;border-bottom:3px solid transparent;border-radius:0;padding:8px 12px;color:var(--sub);white-space:nowrap}
#v-archive .ar-tabs button[aria-pressed=true]{border-color:var(--acc);color:var(--ink);font-weight:700}
#v-archive .ar-search{display:flex;gap:6px;margin-bottom:8px}
#v-archive .ar-search input{flex:1;min-width:0;font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
#v-archive .ar-types{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}
#v-archive .ar-types button{min-height:36px;padding:4px 12px;border-radius:18px}
#v-archive .ar-types button[aria-pressed=true]{background:var(--chip);border-color:var(--acc);color:var(--acc);font-weight:700}
#v-archive .ar-line{display:flex;align-items:center;gap:8px;margin:6px 0 10px;flex-wrap:wrap}
#v-archive .ar-line label{display:flex;align-items:center;gap:6px;margin-left:auto}
#v-archive .ar-line input{width:20px;height:20px}
#v-archive .ar-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
@media(min-width:700px){#v-archive .ar-grid{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}}
#v-archive .ar-cell{display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:6px;text-align:left;min-height:0}
#v-archive .ar-cell .im{aspect-ratio:4/3;border-radius:8px;background:var(--chip);display:grid;place-items:center;overflow:hidden}
#v-archive .ar-cell .im img{width:100%;height:100%;object-fit:cover}
#v-archive .ar-cell .im .ic{width:34px;height:34px;color:var(--sub)}
#v-archive .ar-cell b{font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#v-archive .ar-cell small{color:var(--sub);font-size:13px}
#v-archive .ar-box{border:1px dashed var(--line);border-radius:12px;padding:10px;margin-top:14px}
#v-archive .ar-box h3{margin:0 0 6px;font-size:15px}
#v-archive .ar-box .chips{display:flex;gap:6px;flex-wrap:wrap}
#v-archive .ar-box .chips button{min-height:36px;padding:4px 12px}
#ar-bar{position:fixed;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line);z-index:5}
#ar-bar button{font-weight:600;padding:8px 4px;overflow-wrap:anywhere}
.ar-cp{display:flex;gap:10px;align-items:flex-start}.ar-cp input{width:20px;height:20px;flex:none;margin-top:2px}
body:not([data-screen=archive]) #ar-bar{display:none}
.ar-dlg .ar-pv{width:100%;max-height:46vh;object-fit:contain;border-radius:10px;background:var(--chip)}
.ar-dlg audio{width:100%}
.ar-dlg dl{display:grid;grid-template-columns:1fr auto;gap:4px 10px;margin:10px 0}
.ar-dlg dd{margin:0;font-weight:700;text-align:right}
.ar-dlg pre{white-space:pre-wrap;max-height:30vh;overflow:auto;background:var(--chip);border-radius:8px;padding:8px;font:inherit;font-size:14px}
.ar-dlg .muted{margin:4px 0}
.ar-form{display:flex;flex-direction:column;gap:8px}
.ar-form label{display:flex;flex-direction:column;gap:4px;font-size:14px}
.ar-form label.ck{flex-direction:row;align-items:flex-start;gap:8px}
.ar-form label.ck input{width:20px;height:20px;flex:none;margin-top:1px}
.ar-form :is(input:not([type=checkbox]):not([type=radio]),select,textarea){font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px 10px}
.ar-form textarea{min-height:70px}
.ar-hist{display:flex;flex-direction:column;gap:8px}
.ar-hist .card{margin:0}
`;
  document.head.append(el('style', { text: css }));

  const AR = { w: null, scope: 'community', q: '', type: '', commercial: false, items: [], next: null, scrollY: 0, cfg: null, urls: new Map(), run: 0, built: false };
  const has = k => !!(I18N[uiLang]?.[k] || I18N.en[k]);
  const typeName = k => has('ar.t.' + k) ? t('ar.t.' + k) : String(k || '');
  const is19 = () => AR.w?.rating === '19';
  const jid = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const q = o => Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const btn = (key, tip, on, cls) => el('button', { class: cls || null, 'data-tip-key': tip, 'data-i18n': key, text: t(key), on: { click: on } });
  const boxKey = () => 'ar-box:' + (AR.w?.id || '');
  const dayOf = ms => { try { return new Date(ms).toLocaleDateString(uiLang); } catch { return ''; } };
  const verOf = d => d.version || d.v;

  // 오류는 가운데 창 (error-dialog-rule). 로그인·인터넷 끊김은 기존 problem()이 맡는다
  async function arErr(e, retry) {
    const code = e?.code || 'network', why = e?.why || {};
    if (code === 'no_auth' || e?.status === 401 || isNet(e)) return problem(e, retry);
    let k = 'other', v = { msg: e?.message || '', code };
    if (code === 'terms_changed') k = 'terms';
    else if (code === 'no_space') { k = 'space'; v = { need: fmtSize(why.need || 0), used: fmtSize(why.used || 0), quota: fmtSize(why.quota || 0) }; }
    else if (code === 'not_found' && why.reason === 'stopped') k = 'stopped';
    else if (code === 'forbidden' && why.reason === 'not_taken') k = 'taken';
    else if (code === 'not_ready') k = 'ready';
    else if (code === 'archive_busy') k = 'busy';
    else if (code === 'no_rights') k = 'rights';
    else if (code === 'job_failed') k = 'failed';
    if ((code === 'not_found' || code === 'forbidden') && why.reason === 'removed') k = 'removed';
    const btns = retry ? [{ key: 'ar.close', tip: 'tip.arClose' }, { key: 'ar.retry', tip: 'tip.arRetry', value: 'retry' }] : [{ key: 'ar.close', tip: 'tip.arClose' }];
    const r = await dialog({ title: t(`ar.e.${k}.t`), why: t(`ar.e.${k}.w`, v), bad: true, buttons: btns });
    if (r === 'retry' && retry) return retry();
  }
  const api = (m, p, b) => aiCall(m, '/v1/archive/' + p, b);
  async function config() { if (!AR.cfg) AR.cfg = await api('GET', 'config'); return AR.cfg; }

  /* ---------- 화면 ---------- */
  function build() {
    if (AR.built) return;
    AR.built = true;
    const tabs = el('div', { class: 'ar-tabs' }, ...['community', 'official', 'mine'].map(s => {
      const b = btn('ar.' + s, 'tip.arScope', () => { AR.scope = s; AR.type = ''; paintTabs(); paintTypes(); search(); });
      b.dataset.scope = s; return b;
    }));
    const input = el('input', { id: 'ar-q', type: 'search', enterkeyhint: 'search', 'data-i18n-ph': 'ar.searchPh', placeholder: t('ar.searchPh'), 'data-tip-key': 'tip.arSearch' });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); AR.q = input.value.trim(); search(); } });
    const ck = el('input', { id: 'ar-com', type: 'checkbox' });
    ck.onchange = () => { AR.commercial = ck.checked; search(); };
    const sec = el('section', { id: 'v-archive', class: 'view', hidden: true },
      tabs,
      el('p', { class: 'muted', 'data-i18n': 'ar.zero', text: t('ar.zero') }),
      el('div', { class: 'ar-search' }, input,
        btn('ar.search', 'tip.arSearch', () => { AR.q = input.value.trim(); search(); }, 'pri'),
        btn('ar.reset', 'tip.arReset', () => { AR.q = ''; input.value = ''; AR.type = ''; AR.commercial = false; ck.checked = false; paintTypes(); search(); })),
      el('div', { class: 'ar-types', id: 'ar-types' }),
      el('div', { class: 'ar-line' }, el('span', { id: 'ar-sum', class: 'muted' }),
        el('label', { 'data-tip-key': 'tip.arCommercial' }, ck, el('span', { 'data-i18n': 'ar.commercial', text: t('ar.commercial') }))),
      el('div', { class: 'ar-grid', id: 'ar-grid' }),
      el('div', { id: 'ar-morebox' }),
      el('div', { class: 'ar-box' }, el('h3', { 'data-i18n': 'ar.box', text: t('ar.box') }), el('div', { class: 'chips', id: 'ar-boxlist' })));
    $('main').append(sec);
    document.body.append(el('div', { id: 'ar-bar' },
      btn('ar.find', 'tip.arFind', () => { input.focus(); input.scrollIntoView({ block: 'center' }); }),
      btn('ar.up', 'tip.arUp', () => upload()),
      btn('ar.hist', 'tip.arHist', () => usage()),
      btn('ar.copies', 'tip.arCopies', () => copies())));
    addEventListener('scroll', () => { if (S.view === 'archive') AR.scrollY = scrollY; }, { passive: true });
  }
  function paintTabs() { document.querySelectorAll('#v-archive .ar-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === AR.scope))); }
  function paintTypes() {
    const types = AR.scope === 'official' ? (AR.cfg?.officialTypes || ['script', 'sheet', 'prop']) : (AR.cfg?.types || ['prop', 'vehicle', 'space', 'sound']);
    const all = el('button', { 'data-tip-key': 'tip.arAll', 'aria-pressed': String(!AR.type), text: t('ar.all'), on: { click: () => { AR.type = ''; paintTypes(); search(); } } });
    $('#ar-types').replaceChildren(all, ...types.map(k => el('button', { 'data-tip-key': 'tip.arType', 'aria-pressed': String(AR.type === k), text: typeName(k), on: { click: () => { AR.type = k; paintTypes(); search(); } } })));
  }
  async function thumb(it, box) {
    if (!it.preview || it.type === 'sound') return;
    const key = it.id + '@' + it.v;
    try {
      let url = AR.urls.get(key);
      if (!url) { const b = await api('GET', 'preview?' + q({ id: it.id, v: it.v })); url = URL.createObjectURL(new Blob([b])); AR.urls.set(key, url); }
      box.replaceChildren(el('img', { src: url, alt: '' }));
    } catch { }
  }
  function cell(it) {
    const im = el('div', { class: 'im' }, svg(it.type === 'sound' ? 'play' : it.type === 'script' ? 'book' : 'image'));
    const src = it.source === 'official' ? t('ar.official.src') : (it.author || '');
    const sub = [src, typeName(it.type), it.commercial ? t('ar.d.commercial') + ' ' + t('ar.ok') : '', it.mine && it.status && it.status !== 'public' ? t('ar.d.status.' + it.status) : ''].filter(Boolean).join(' · ');
    const b = el('button', { class: 'ar-cell', 'data-tip-key': 'tip.arCell', on: { click: () => detail(it) } }, im, el('b', { text: it.title || '—' }), el('small', { text: sub }));
    thumb(it, im);
    return b;
  }
  function paintGrid() {
    $('#ar-sum').textContent = t(is19() ? 'ar.sum19' : 'ar.sum', { n: AR.items.length + (AR.next ? '+' : '') });
    $('#ar-grid').replaceChildren(...(AR.items.length ? AR.items.map(cell) : [el('p', { class: 'muted', text: t('ar.none') })]));
    $('#ar-morebox').replaceChildren(...(AR.next ? [btn('ar.more', 'tip.arMore', () => search(true))] : []));
  }
  async function search(more = false) {
    const run = ++AR.run;
    if (!more) { AR.items = []; AR.next = null; $('#ar-grid').replaceChildren(el('p', { class: 'muted', text: t('ar.loading') })); }
    try {
      const r = await api('GET', 'search?' + q({ scope: AR.scope, q: AR.q, type: AR.type, commercial: AR.commercial ? 1 : '', rating: is19() ? '19' : '', cursor: more ? AR.next : '', limit: 40 }));
      if (run !== AR.run || S.view !== 'archive') return;
      AR.items = more ? AR.items.concat(r.items || []) : (r.items || []); AR.next = r.next || null;
      paintGrid();
    } catch (e) { if (run === AR.run) { $('#ar-grid').replaceChildren(); arErr(e, () => search(more)); } }
  }
  async function paintBox() {
    const list = (await kv.get(boxKey())) || [];
    $('#ar-boxlist').replaceChildren(...(list.length
      ? list.map(x => el('button', { 'data-tip-key': 'tip.arBoxItem', text: x.title + ' · ' + typeName(x.type), on: { click: () => boxOpen(x) } }))
      : [el('span', { class: 'muted', text: t('ar.boxNone') })]));
  }

  async function open(w, again) {
    if (AR.w?.id !== w.id) Object.assign(AR, { w, items: [], next: null, scrollY: 0, q: '', type: '', commercial: false, scope: 'community' });
    build();
    show('archive', w.name + ' · ' + t('ar.title'), w.id); viewHist('archive', again);
    $('#ar-q').value = AR.q; $('#ar-com').checked = AR.commercial;
    paintTabs();
    try { await config(); } catch (e) { return arErr(e, () => open(w, true)); }
    paintTypes(); paintBox();
    if (AR.items.length) { paintGrid(); requestAnimationFrame(() => scrollTo(0, AR.scrollY)); } else search();
  }

  /* ---------- 미리보기·상세 ---------- */
  function termsRows(terms) {
    return el('dl', {},
      el('dt', { text: t('ar.d.commercial') }), el('dd', { text: terms?.commercial ? t('ar.ok') : t('ar.no') }),
      el('dt', { text: t('ar.d.credit') }), el('dd', { text: terms?.credit ? t('ar.need') : t('ar.opt') }));
  }
  async function detail(it) {
    let d;
    try { d = await api('GET', 'item?' + q({ id: it.id, v: it.v })); } catch (e) { return arErr(e, () => detail(it)); }
    let audio = null, pv = null;
    if (d.preview || it.preview || d.type === 'sound') {
      try {
        const b = await api('GET', (d.type === 'sound' ? 'listen?' : 'preview?') + q({ id: d.id || it.id, v: verOf(d) || it.v })); // 효과음은 /listen (받기 전, 0바이트)
        const url = URL.createObjectURL(new Blob([b], d.type === 'sound' ? { type: 'audio/mpeg' } : {}));
        if (d.type === 'sound') audio = el('audio', { src: url, controls: '', preload: 'metadata', 'data-tip-key': 'tip.arCell' });
        else pv = el('img', { class: 'ar-pv', src: url, alt: '' });
      } catch { }
    }
    const src = d.source === 'official' ? t('ar.official.src') : (d.author || '');
    const taken = (d.taken || []).includes(verOf(d));
    const extra = el('div', { class: 'ar-dlg' }, pv, audio,
      el('p', { class: 'muted', text: [typeName(d.type), src, t('ar.d.ver', { v: (d.versions || []).length || 1 }), d.mine && d.status ? t('ar.d.status.' + d.status) : ''].filter(Boolean).join(' · ') }),
      d.desc ? el('p', { text: d.desc }) : null,
      d.excerpt ? el('pre', { text: d.excerpt }) : null,
      termsRows(d.terms),
      el('p', { class: 'muted', text: t('ar.d.redist') }),
      el('p', { class: 'muted', text: t('ar.d.size', { size: fmtSize(d.bytes || 0) }) + ' · ' + (taken || !d.addBytes ? t('ar.d.taken') : t('ar.d.add', { size: fmtSize(d.addBytes) })) }));
    const buttons = [{ key: 'ar.close', tip: 'tip.arClose' }, { key: 'ar.report', tip: 'tip.arReport', value: 'report' }];
    const vst = (d.versions || []).find(x => x.id === verOf(d))?.status;
    if (d.mine && d.status === 'public') buttons.push({ key: 'ar.stop', tip: 'tip.arStop', value: 'stop' });
    if (d.mine && d.status === 'public' && vst === 'stopped') buttons.push({ key: 'ar.republishVer', tip: 'tip.arRepublishVer', value: 'republishVer' });
    if (d.mine && d.status === 'stopped') buttons.push({ key: 'ar.republish', tip: 'tip.arRepublish', value: 'republish' });
    if (!d.mine || d.status === 'public') buttons.push({ key: 'ar.put', tip: 'tip.arPut', value: 'put' });
    const r = await dialog({ title: d.title || it.title, extra, buttons });
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); } // 다른 소재로 바꾸면 소리를 멈춤
    if (r === 'put') return confirmTake(d);
    if (r === 'report') return report(d);
    if (r === 'stop' || r === 'republish') return setStatus(d, r === 'stop' ? 'stopped' : 'public');
    if (r === 'republishVer') return setStatus(d, 'public', verOf(d));
  }

  /* ---------- 넣기 (조건 확인 → take, 같은 작업 번호로 한 번만) ---------- */
  async function confirmTake(d) {
    const v = verOf(d), taken = (d.taken || []).includes(v);
    const extra = el('div', { class: 'ar-dlg' },
      el('p', { text: t('ar.c.where', { work: AR.w.name }) }),
      el('p', { text: t('ar.c.author', { name: d.source === 'official' ? t('ar.official.src') : (d.author || '—') }) }),
      el('p', { class: 'muted', text: typeName(d.type) + ' · ' + t('ar.d.ver', { v: (d.versions || []).length || 1 }) }),
      termsRows(d.terms),
      d.terms?.credit && d.terms?.creditText ? el('p', { text: t('ar.c.credit', { text: d.terms.creditText }) }) : null,
      el('p', { text: taken || !d.addBytes ? t('ar.c.zero') : t('ar.c.add', { size: fmtSize(d.addBytes) }) }),
      el('p', { class: 'muted', text: t('ar.c.agree') }));
    const r = await dialog({ title: t('ar.c.title'), extra, buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.c.yes', tip: 'tip.arTake', value: 'yes' }] });
    if (r !== 'yes') return;
    const key = 'ar-job:' + AR.w.id + ':' + d.id + ':' + v;
    let job = await kv.get(key);
    if (!job || job.terms !== d.terms?.termsVersion) { job = { id: jid('take'), terms: d.terms?.termsVersion }; await kv.set(key, job); }
    return take(d, job, key);
  }
  async function take(d, job, key) {
    const v = verOf(d);
    let res;
    try {
      const was = await api('GET', 'job?' + q({ id: job.id })).catch(() => null); // 다시 시도 전에 같은 작업의 결과부터
      if (was?.state === 'running') throw { code: 'archive_busy' };
      if (was?.state === 'failed') { job.id = jid('take'); await kv.set(key, job); } // 실패한 작업은 새 번호로 다시
      res = was?.state === 'done' && was.result ? was.result
        : await api('POST', 'take', { jobId: job.id, assetId: d.id, versionId: v, termsVersion: d.terms?.termsVersion, agree: true, projectId: String(AR.w.id).slice(0, 100), target: { kind: 'library', id: String(AR.w.id) }, app: 'memo' });
    } catch (e) {
      if (e?.code === 'terms_changed') { await kv.del(key); await arErr(e); return detail({ id: d.id, v: '', title: d.title }); }
      return arErr(e, isNet(e) || e?.code === 'archive_busy' ? () => take(d, job, key) : null);
    }
    await kv.del(key);
    const list = (await kv.get(boxKey())) || [];
    if (!list.some(x => x.usageId === res.usageId)) list.unshift({ usageId: res.usageId, assetId: d.id, v, type: d.type, title: d.title || '', files: res.files || [], credit: res.credit || null, at: Date.now() });
    await kv.set(boxKey(), list);
    let toMemo = false, who = '';
    if (d.type === 'script') toMemo = await scriptToMemo(d.id, v, res.files || []).catch(() => false);
    if (d.type === 'sheet') who = await sheetToVault(d, v, res.files || []).catch(() => '');
    toast(who ? t('ar.takenSheet', { who }) : t(toMemo ? 'ar.takenSyn' : 'ar.taken'));
    paintBox();
  }
  async function fileOf(assetId, v, f) {
    const k = 'ar-file:' + assetId + ':' + v + ':' + f.fileId;
    let b = await kv.get(k);
    if (!b) { b = await api('GET', 'file?' + q({ id: assetId, v, f: f.fileId })); await kv.put(k, b); }
    return b;
  }
  /* 공식 시트 → 캐릭터 시트 보관함 (12-25 총괄24 ②, 보드가 공식 시트를 인물 참고 그림으로 넣는 것과 같게).
     [이름 바꿔 새 시트로 만들기](chdCopy)와 같은 꼴 '<인물>/character.md' + 시트 그림으로 새 인물 폴더를 만들어 commit 한 번. 이름은 소재 제목, 같은 이름이 있으면 ' 2'·' 3'…
     같은 판을 다시 받아도 한 번만(kv 'ar-vault:'). 19 작품은 보관함 길이 달라 넣지 않고 작품 보관함에만 둔다. 나의 공식 소재가 아직 없어 화면 길만 */
  async function sheetToVault(d, v, files) {
    if (d.source !== 'official' || AR.w.rating === '19') return '';
    const done = 'ar-vault:' + d.id + ':' + v; if (await kv.get(done)) return '';
    const imgs = files.filter(f => /^image\//.test(f.type || '') || /\.(png|jpe?g|webp)$/i.test(f.name || ''));
    if (!imgs.length) return '';
    await rlSheetList(); const vault = SH.vault; if (!vault) return '';
    const mf = await manifest(vault.id), have = Object.keys(mf.files || {}), base = chdSafe(d.title) || 'sheet';
    let name = base; for (let i = 2; have.some(p => p.startsWith(name + '/')); i++) name = base + ' ' + i;
    const F = chdF(), changes = [], pics = [];
    for (const [i, f] of imgs.entries()) {
      const raw = await fileOf(d.id, v, f), bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      const ext = ((/\.(png|jpe?g|webp)$/i.exec(f.name || '') || [, /png/.test(f.type || '') ? 'png' : /jpe?g/.test(f.type || '') ? 'jpg' : 'webp'])[1]).toLowerCase();
      const pic = name + (i ? '_' + (i + 1) : '') + '.' + ext, b = await memoPut(bytes);
      changes.push({ path: name + '/' + pic, h: b.h, ...(b.p ? { p: b.p } : {}) }); pics.push(pic);
    }
    const md = [F.chars, '', '### ' + name, ...pics.map(p => '- ' + F.sheet + ': ![](' + p + ')'), ''].join('\n'), a = await memoPut(enc(md));
    changes.unshift({ path: name + '/character.md', h: a.h, ...(a.p ? { p: a.p } : {}) });
    const r = await client.commit(vault.id, mf.rev, changes);
    S.mf[vault.id] = { ...mf, rev: r.rev, files: r.files || mf.files }; await kv.set('mf:' + vault.id, S.mf[vault.id]);
    await kv.set(done, name);
    return name;
  }
  // 공식 대본 → 새 메모(이야기 초안). 메모 원문은 건드리지 않고 새 메모를 하나 더한다
  async function scriptToMemo(assetId, v, files) {
    const f = files.find(x => /text|ndc|markdown/.test(x.type || '') || /\.(ndc|md|txt)$/i.test(x.name || ''));
    if (!f) return false;
    const text = dec(await fileOf(assetId, v, f)).trim();
    if (!text) return false;
    const list = await synAll();
    list.unshift({ id: 'syn-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, imgs: [], at: Date.now(), dirty: true });
    await synPut(list);
    return true;
  }
  async function boxOpen(x) {
    const f = x.files[0];
    if (!f) return;
    let b;
    try { b = await fileOf(x.assetId, x.v, f); } catch (e) { return arErr(e, () => boxOpen(x)); }
    const url = URL.createObjectURL(new Blob([b], { type: f.type || 'application/octet-stream' }));
    const isImg = /^image\//.test(f.type || ''), isAud = /^audio\//.test(f.type || '');
    const audio = isAud ? el('audio', { src: url, controls: '', 'data-tip-key': 'tip.arBoxItem' }) : null;
    const extra = el('div', { class: 'ar-dlg' }, isImg ? el('img', { class: 'ar-pv', src: url, alt: '' }) : audio,
      !isImg && !isAud ? el('pre', { text: dec(b).slice(0, 3000) }) : null,
      el('p', { class: 'muted', text: typeName(x.type) + ' · ' + fmtSize(b.length) + (x.files.length > 1 ? ' · +' + (x.files.length - 1) : '') }),
      x.credit?.text ? el('p', { text: t('ar.c.creditGot', { text: x.credit.text }) }) : null);
    const buttons = [{ key: 'ar.close', tip: 'tip.arClose' }];
    if (x.type === 'script') buttons.push({ key: 'ar.toMemo', tip: 'tip.arToMemo', value: 'memo' });
    buttons.push({ key: 'ar.down', tip: 'tip.arDown', value: 'down' });
    const r = await dialog({ title: x.title, extra, buttons });
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    if (r === 'down') {
      for (const one of x.files) {
        try {
          const bb = one === f ? b : await fileOf(x.assetId, x.v, one);
          const u = URL.createObjectURL(new Blob([bb], { type: one.type || 'application/octet-stream' }));
          const a = el('a', { href: u, download: one.name || 'asset' }); document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 4000);
        } catch (e) { arErr(e); break; }
      }
    }
    if (r === 'memo') { try { if (await scriptToMemo(x.assetId, x.v, x.files)) toast(t('ar.takenSyn')); } catch (e) { arErr(e); } }
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* ---------- 사용 기록·연결 해제 ---------- */
  async function usage() {
    let r;
    try { r = await api('GET', 'usage?' + q({ projectId: String(AR.w.id).slice(0, 100) })); } catch (e) { return arErr(e, () => usage()); }
    const box = (await kv.get(boxKey())) || [];
    const rows = (r.items || []).map(u => {
      const mine = box.find(x => x.usageId === u.usageId);
      const c = el('div', { class: 'card' },
        el('div', { text: t('ar.h.row', { type: typeName(mine?.type || u.target?.kind || ''), name: mine?.title || u.assetId, at: dayOf(u.at) }) }),
        el('div', { class: 'muted', text: (u.authorName ? u.authorName + ' · ' : '') + t('ar.h.terms', { c: u.terms?.commercial ? t('ar.ok') : t('ar.no'), cr: u.terms?.credit ? (u.terms.creditText || t('ar.need')) : t('ar.opt') }) }),
        u.unlinkedAt ? el('div', { class: 'muted', text: t('ar.h.unlinked', { at: dayOf(u.unlinkedAt) }) }) : null);
      if (!u.unlinkedAt) c.append(el('button', { 'data-tip-key': 'tip.arUnlink', text: t('ar.unlink'), on: { click: () => closeDialog('unlink:' + u.usageId) } }));
      return c;
    });
    const extra = el('div', { class: 'ar-dlg ar-hist' }, ...(rows.length ? rows : [el('p', { class: 'muted', text: t('ar.h.none') })]));
    const res = await dialog({ title: t('ar.h.title'), extra, buttons: [{ key: 'ar.close', tip: 'tip.arClose' }] });
    if (typeof res === 'string' && res.startsWith('unlink:')) return unlink(res.slice(7));
  }
  async function unlink(usageId) {
    const ok = await dialog({ title: t('ar.unlinkQ'), why: t('ar.unlinkW'), buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.unlink', tip: 'tip.arUnlink', value: 'yes' }] });
    if (ok !== 'yes') return usage();
    try { await api('POST', 'unlink', { usageId }); } catch (e) { return arErr(e, () => unlink(usageId)); }
    const list = ((await kv.get(boxKey())) || []).filter(x => x.usageId !== usageId); // 활성 목록에서만 뺌. 서버 사본은 남음
    await kv.set(boxKey(), list); paintBox();
    return usage();
  }

  /* ---------- 받은 사본: 보기·지우기 (연결이 남았으면 연결 해제도 함께 물음) ---------- */
  async function copies() {
    let r;
    try { r = await api('GET', 'copies' + (is19() ? '?rating=19' : '')); } catch (e) { return arErr(e, () => copies()); }
    const items = r.items || [], picks = new Set();
    const rows = items.map(c => {
      const ck = el('input', { type: 'checkbox', 'aria-label': c.name || c.sha });
      ck.onchange = () => { if (ck.checked) picks.add(c.sha); else picks.delete(c.sha); };
      return el('label', { class: 'card ar-cp', 'data-tip-key': 'tip.arCpPick' }, ck, el('div', {},
        el('div', { text: c.name || c.assetId }),
        el('div', { class: 'muted', text: t('ar.cp.row', { size: fmtSize(c.bytes || 0), links: c.links || 0, day: dayOf(c.at) }) + ' · ' + t(c.counted ? 'ar.cp.counted' : 'ar.cp.free') })));
    });
    const extra = el('div', { class: 'ar-dlg ar-hist' }, el('p', { class: 'muted', text: t('ar.cp.sum', { n: items.length, used: fmtSize(r.used || 0), quota: fmtSize(r.quota || 0) }) }),
      ...(rows.length ? rows : [el('p', { class: 'muted', text: t('ar.cp.none') })]));
    const res = await dialog({ title: t('ar.cp.title'), extra, buttons: items.length ? [{ key: 'ar.close', tip: 'tip.arClose' }, { key: 'ar.cp.del', tip: 'tip.arCpDel', value: 'del' }] : [{ key: 'ar.close', tip: 'tip.arClose' }] });
    if (res !== 'del') return;
    if (!picks.size) { await dialog({ title: t('ar.cp.pickNone'), bad: true, buttons: [{ key: 'ar.retry', tip: 'tip.arRetry' }] }); return copies(); }
    const ok = await dialog({ title: t('ar.cp.delQ', { n: picks.size }), why: t('ar.cp.delW'), buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.cp.delYes', tip: 'tip.arCpDelYes', value: 'yes' }] });
    if (ok !== 'yes') return copies();
    return copyDelete([...picks], false, items);
  }
  async function copyDelete(shas, unlink, items = []) {
    let r;
    try { r = await api('POST', 'copy-delete', { shas, ...(unlink ? { unlink: true } : {}) }); }
    catch (e) {
      if (e?.code === 'archive_in_use' && !unlink) {
        const n = (e.why?.usages || []).length || 1;
        const ok = await dialog({ title: t('ar.cp.inUseQ'), why: t('ar.cp.inUseW', { n }), buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.cp.unlinkYes', tip: 'tip.arCpUnlink', value: 'yes' }] });
        return ok === 'yes' ? copyDelete(shas, true, items) : copies();
      }
      return arErr(e, () => copyDelete(shas, unlink, items));
    }
    for (const c of items.filter(x => shas.includes(x.sha))) await kv.del('ar-file:' + c.assetId + ':' + c.versionId + ':' + c.fileId); // 이 기기에 받아 둔 파일도 지움
    const gone = new Set((r.unlinked || []).map(x => typeof x === 'string' ? x : x?.usageId));
    if (gone.size) { const list = ((await kv.get(boxKey())) || []).filter(x => !gone.has(x.usageId)); await kv.set(boxKey(), list); paintBox(); }
    toast(t('ar.cp.done', { n: r.deleted || shas.length, size: fmtSize(r.freedBytes || 0) }));
    return copies();
  }

  /* ---------- 내 소재: 공개 중지·다시 공개 ---------- */
  async function setStatus(d, status, versionId) {
    if (status === 'stopped' && !versionId) {
      const many = (d.versions || []).length > 1; // 판이 여럿이면 이 판만 / 모든 판을 고른다
      const ok = await dialog({ title: t('ar.stopQ'), why: t('ar.stopW'), buttons: many
        ? [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.stopVer', tip: 'tip.arStopVer', value: 'ver' }, { key: 'ar.stopAll', tip: 'tip.arStopAll', value: 'yes' }]
        : [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.stopYes', tip: 'tip.arStopYes', value: 'yes' }] });
      if (ok === 'ver') versionId = verOf(d);
      else if (ok !== 'yes') return;
    }
    try { await api('POST', 'status', { assetId: d.id, status, ...(versionId ? { versionId } : {}) }); } catch (e) { return arErr(e, () => setStatus(d, status, versionId)); }
    toast(t('ar.d.status.' + status));
    search();
  }

  /* ---------- 신고 (입력값은 창을 다시 열어도 그대로) ---------- */
  let reportForm = null;
  async function report(d) {
    const kinds = AR.cfg?.reportKinds || ['rights', 'minor', 'real_person', 'rating', 'other'];
    if (!reportForm || reportForm._for !== d.id) {
      const sel = el('select', { 'data-tip-key': 'tip.arRKind' }, ...kinds.map(k => el('option', { value: k, text: has('ar.r.k.' + k) ? t('ar.r.k.' + k) : k })));
      const ev = el('textarea', { maxlength: 2000, 'data-tip-key': 'tip.arREv' });
      reportForm = el('div', { class: 'ar-form' }, el('label', {}, el('span', { text: t('ar.r.kind') }), sel), el('label', {}, el('span', { text: t('ar.r.ev') }), ev));
      Object.assign(reportForm, { _for: d.id, _sel: sel, _ev: ev, _job: jid('rep') });
    }
    const r = await dialog({ title: t('ar.r.title') + ' · ' + (d.title || ''), extra: reportForm, buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.r.go', tip: 'tip.arRGo', value: 'go' }] });
    if (r !== 'go') return;
    const evidence = reportForm._ev.value.trim();
    if (evidence.length < 5) { await dialog({ title: t('ar.u.miss'), why: t('ar.r.short'), bad: true, buttons: [{ key: 'ar.retry', tip: 'tip.arRetry' }] }); return report(d); }
    let res;
    try { res = await api('POST', 'report', { jobId: reportForm._job, assetId: d.id, versionId: verOf(d), kind: reportForm._sel.value, evidence }); }
    catch (e) { return arErr(e, () => report(d)); }
    reportForm = null;
    await dialog({ title: t('ar.r.done', { id: res.reportId || '—' }), buttons: [{ key: 'ar.close', tip: 'tip.arClose' }], once: 'arReportDone' });
  }

  /* ---------- 올리기: 직접 고른 파일 한 개만, 권리·공개 동의 (자동 올리기 없음) ---------- */
  let upForm = null;
  function upBuild() {
    const types = AR.cfg?.types || ['prop', 'vehicle', 'space', 'sound'];
    const f = {};
    const ck = (key, tip, checked) => { const i = el('input', { type: 'checkbox', checked: checked || null }); return [i, el('label', { class: 'ck', 'data-tip-key': tip }, i, el('span', { text: t(key) }))]; };
    const rd = (key, tip, val) => { const i = el('input', { type: 'radio', name: 'ar-origin', value: val, checked: val === 'mine' || null }); return [i, el('label', { class: 'ck', 'data-tip-key': tip }, i, el('span', { text: t(key) }))]; };
    f.file = el('input', { type: 'file', hidden: true });
    f.fileName = el('span', { class: 'muted', text: t('ar.u.noFile') });
    f.type = el('select', { 'data-tip-key': 'tip.arUType' }, ...types.map(k => el('option', { value: k, text: typeName(k) })));
    const accept = () => { f.file.accept = (AR.cfg?.mimes?.[f.type.value] || []).join(',') || (f.type.value === 'sound' ? 'audio/*' : 'image/*'); };
    f.type.onchange = accept; accept();
    f.file.onchange = () => { const x = f.file.files[0]; f.fileName.textContent = x ? x.name + ' · ' + fmtSize(x.size) : t('ar.u.noFile'); };
    f.title = el('input', { maxlength: 60, 'data-tip-key': 'tip.arUName' });
    f.desc = el('textarea', { maxlength: 500, 'data-tip-key': 'tip.arUDesc' });
    f.tags = el('input', { 'data-tip-key': 'tip.arUTags' });
    f.author = el('input', { maxlength: 30, 'data-tip-key': 'tip.arUAuthor' });
    f.creditText = el('input', { maxlength: 80, 'data-tip-key': 'tip.arUCreditText' });
    const [com, comL] = ck('ar.u.commercial', 'tip.arUCommercial', true), [cred, credL] = ck('ar.u.credit', 'tip.arUCredit', false);
    const [, mineL] = rd('ar.u.mine', 'tip.arUMine', 'mine'), [bought, boughtL] = rd('ar.u.bought', 'tip.arUBought', 'purchased');
    const [redist, redistL] = ck('ar.u.redist', 'tip.arURedist'), [rights, rightsL] = ck('ar.u.rights', 'tip.arURights'), [agree, agreeL] = ck('ar.u.agree', 'tip.arUAgree');
    Object.assign(f, { com, cred, bought, redist, rights, agree, job: jid('up') });
    const lab = (key, input) => el('label', {}, el('span', { text: t(key) }), input);
    const form = el('div', { class: 'ar-form' },
      el('div', { class: 'row' }, el('button', { 'data-tip-key': 'tip.arFile', text: t('ar.u.file'), on: { click: () => f.file.click() } }), f.fileName, f.file),
      lab('ar.u.type', f.type), lab('ar.u.name', f.title), lab('ar.u.desc', f.desc), lab('ar.u.tags', f.tags), lab('ar.u.author', f.author),
      comL, credL, lab('ar.u.creditText', f.creditText),
      el('span', { text: t('ar.u.origin') }), mineL, boughtL, redistL, rightsL, agreeL,
      is19() ? el('p', { class: 'muted', text: t('ar.u.rating19') }) : null);
    form._f = f; form._for = AR.w.id;
    return form;
  }
  async function upload() {
    try { await config(); } catch (e) { return arErr(e, () => upload()); }
    if (!upForm || upForm._for !== AR.w.id) upForm = upBuild();
    const r = await dialog({ title: t('ar.u.title'), extra: upForm, buttons: [{ key: 'ar.cancel', tip: 'tip.arCancel' }, { key: 'ar.u.go', tip: 'tip.arUGo', value: 'go' }] });
    if (r !== 'go') return;
    const f = upForm._f, file = f.file.files[0], type = f.type.value;
    const miss = why => dialog({ title: t('ar.u.miss'), why, bad: true, buttons: [{ key: 'ar.retry', tip: 'tip.arRetry' }] }).then(() => upload());
    if (!file) return miss(t('ar.u.needFile'));
    if (!f.title.value.trim()) return miss(t('ar.u.needName'));
    if (!f.rights.checked || !f.agree.checked) return miss(t('ar.u.needRights'));
    if (f.bought.checked && !f.redist.checked) return miss(t('ar.u.needRedist'));
    const mimes = AR.cfg?.mimes?.[type];
    if (mimes?.length && file.type && !mimes.includes(file.type)) return miss(t('ar.u.badType', { list: mimes.join(', ') }));
    const lim = AR.cfg?.limits || {}, max = type === 'sound' ? lim.audio : lim.image;
    if (max && file.size > max) return miss(t('ar.u.big', { max: fmtSize(max) }));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const tags = f.tags.value.split(/[,，]/).map(s => s.trim().slice(0, 20)).filter(Boolean).slice(0, 10);
    const body = {
      jobId: f.job, type, rating: is19() ? '19' : 'all', title: f.title.value.trim().slice(0, 60), desc: f.desc.value.trim().slice(0, 500), tags,
      authorName: f.author.value.trim().slice(0, 30), meta: {},
      terms: { commercial: f.com.checked, credit: f.cred.checked, creditText: f.creditText.value.trim().slice(0, 80) },
      rights: true, agree: true, origin: f.bought.checked ? 'purchased' : 'mine', ...(f.bought.checked ? { redistributable: true } : {}),
      files: [{ name: file.name, type: file.type, data: b64(bytes) }],
      ...(/^image\//.test(file.type) && bytes.length <= 2 * 1048576 ? { preview: { type: file.type, data: b64(bytes) } } : {}),
    };
    try { await api('POST', 'upload', body); }
    catch (e) { return arErr(e, () => upload()); } // 같은 작업 번호로 다시 보내면 서버가 같은 결과를 돌려준다
    upForm = null;
    toast(t('ar.u.done'));
    AR.scope = 'mine'; AR.type = ''; paintTabs(); paintTypes(); search();
  }

  /* ---------- 입구·뒤로 ---------- */
  const up = $('#b-up');
  if (up) up.after(el('button', { id: 'b-archive', 'data-ic': 'stack', 'data-i18n': 'ar.open', 'data-tip-key': 'tip.arOpen', on: { click: () => S.assetsWork && open(S.assetsWork) } }, svg('stack'), t('ar.open')));
  const back = $('#b-back'), was = back.onclick;
  back.onclick = e => { if (S.view === 'archive' && AR.w) { stopMic(); return openAssets(AR.w); } return was?.call(back, e); };
  window.memoArchive = { open };
})();
