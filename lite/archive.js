// 나도보드 라이트: 공용 아카이브 화면 (12-25 대표님 "아카이브는 보드·라이트·메모 모두에서 열린다", 설계도 아카이브-설계도-1225.md 1·6·7장)
// - 입구: 작품 위쪽 [아카이브]. [작품으로 돌아가기]를 누르면 보던 탭·편집값 그대로. 아카이브의 묶음·검색어·종류·고른 소재·스크롤도 그대로 둔다.
// - 찾기·미리보기는 용량 0. [동의하고 내려받아 넣기] 때 서버(/v1/archive/take)가 그 계정 용량에 센다(같은 파일 다시 받기·다른 컷에 넣기는 0).
// - 넣을 곳: 소품·탈것·공간 → 컷 참고 또는 씬 배경 참고, 효과음 → 씬 소리, 공식 시트 → 캐릭터에 연결, 공식 대본 → 예시로 시작(새 시놉시스), 또는 작품 보관함.
//   대상은 고정 ID로 기록한다(컷 순서가 바뀌어도 따라감). 작품 글은 바꾸지 않고 연결만 더한다.
// - 라이트는 늘 일반 등급(rating 'all'). 새 거름 없음. 포인트 보상 없음(설계도 6장).
// - 화면 코드는 서버 규칙을 담지 않는다. 권한·용량·등급은 서버가 확인한다.
'use strict';
(function (root) {
  const STR = {
    ko: {
      'ar.open': '아카이브', 'tip.arOpen': '아카이브 열기\n작품을 유지한 채 소재를 찾습니다. 찾기와 미리보기는 용량을 쓰지 않습니다.',
      'ar.backWork': '작품으로 돌아가기', 'tip.arBack': '뒤로\n작업 중이던 화면으로 돌아갑니다. 편집값은 그대로입니다.',
      'ar.title': '아카이브', 'ar.zero': '미리보기는 0MB입니다. 내 작품에 넣은 자료만 개인 용량에 포함됩니다.',
      'ar.community': '작가 소재', 'ar.official': '나도 공식', 'ar.mine': '내가 올린 소재', 'tip.arScope': '작가 소재·나도 공식·내가 올린 소재\n이 묶음에서 소재를 찾습니다.',
      'ar.searchPh': '소재 이름, 작가, 태그 검색', 'ar.search': '검색', 'tip.arSearch': '검색\n이름, 작가, 태그로 검색합니다.',
      'ar.reset': '필터 초기화', 'tip.arReset': '필터 초기화\n검색어와 필터를 초기화합니다.',
      'ar.all': '전체', 'tip.arAll': '전체\n모든 종류를 표시합니다.', 'tip.arType': '소재 종류\n이 종류만 표시합니다.',
      'ar.commercial': '상업 이용 가능만', 'tip.arCommercial': '상업 이용 가능만\n상업 작품에 쓸 수 있는 소재만 표시합니다.',
      'ar.t.prop': '소품', 'ar.t.vehicle': '탈것', 'ar.t.space': '공간', 'ar.t.sound': '효과음', 'ar.t.script': '공식 대본', 'ar.t.sheet': '공식 시트',
      'ar.sum': '소재 {n}개', 'ar.none': '맞는 소재가 없어요', 'ar.loading': '불러오는 중…', 'ar.more': '더 보기', 'tip.arMore': '더 보기\n다음 소재를 이어서 불러옵니다.',
      'tip.arCell': '소재 썸네일\n그림 또는 소리와 사용 조건을 미리보기에서 확인합니다.',
      'ar.pick': '왼쪽 목록에서 소재를 고르면 여기서 크게 보고 조건을 확인할 수 있어요.',
      'ar.needLogin': '아카이브는 로그인한 뒤에 볼 수 있어요.', 'ar.login': 'Google로 로그인', 'tip.arLogin': '로그인\nGoogle 계정으로 로그인합니다. 찾기와 미리보기는 크레딧을 쓰지 않습니다.',
      'ar.up': '소재 올리기', 'tip.arUp': '소재 올리기\n작품에서 직접 선택한 소재만 공유합니다.',
      'ar.hist': '사용 기록', 'tip.arHist': '사용 기록\n이 작품의 연결 위치와 동의한 조건을 봅니다.',
      'ar.box': '이 작품에 넣은 자료', 'ar.boxNone': '아직 넣은 자료가 없어요. 미리보기에서 [내 작품에 넣기]를 누르세요.', 'tip.arBoxItem': '넣은 자료\n받은 자료를 보거나 듣고 기기에 저장합니다.',
      'ar.official.src': '나도 공식', 'ar.ok': '가능', 'ar.no': '불가', 'ar.need': '필수', 'ar.opt': '선택',
      'ar.d.commercial': '상업 이용', 'ar.d.credit': '작가 표기', 'ar.d.redist': '소재 원본 재배포 금지', 'ar.d.size': '크기 {size}', 'ar.d.ver': '버전 {v}',
      'ar.d.add': '지금 넣으면 늘어나는 용량 {size}', 'ar.d.taken': '이미 받은 자료라 늘어나는 용량이 없습니다',
      'ar.d.status.public': '공개 중', 'ar.d.status.stopped': '공개 중지됨', 'ar.d.status.removed': '운영자가 내림',
      'ar.put': '내 작품에 넣기', 'tip.arPut': '내 작품에 넣기\n선택한 위치와 사용 조건을 확인합니다. AI 생성 비용과는 따로입니다.',
      'ar.report': '신고', 'tip.arReport': '신고\n문제 유형과 근거를 입력합니다.',
      'ar.stop': '공개 중지', 'tip.arStop': '공개 중지\n새로운 내려받기를 중지합니다.',
      'ar.stopYes': '공개 중지 확인', 'tip.arStopYes': '공개 중지 확인\n기존 사용 기록을 남기고 공개를 중지합니다.',
      'ar.stopQ': '이 소재의 공개를 멈출까요?', 'ar.stopW': '새 검색과 내려받기가 막힙니다. 이미 넣은 작가들의 사용 기록은 그대로 남습니다.',
      'ar.republish': '다시 공개', 'tip.arRepublish': '다시 공개\n이 소재를 다시 검색 목록에 표시합니다.',
      'ar.close': '닫기', 'tip.arClose': '닫기\n현재 창을 닫습니다.', 'ar.cancel': '취소', 'tip.arCancel': '취소\n아무것도 바꾸지 않고 닫습니다.',
      'ar.c.title': '넣기 전 확인', 'ar.c.where': '넣을 곳', 'tip.arWhere': '씬·컷 선택\n이 소재를 넣을 위치를 고릅니다.', 'ar.c.author': '작가: {name}',
      'ar.c.credit': '표기 문구: {text}', 'ar.c.add': '늘어나는 용량: {size}', 'ar.c.zero': '늘어나는 용량: 0MB (이미 받은 자료)',
      'ar.c.agree': '이 버전과 사용 조건을 작품에 기록하고 원본을 받습니다. 원본 파일을 다른 곳에 다시 배포할 수 없습니다. AI 크레딧은 쓰지 않습니다.',
      'ar.c.yes': '동의하고 내려받아 넣기', 'tip.arTake': '동의하고 내려받아 넣기\n선택한 버전과 사용 조건을 작품에 기록합니다.',
      'ar.w.library': '작품 보관함', 'ar.w.scene': '씬 {n} · {title}', 'ar.w.cut': '씬 {s} · 컷 {c}', 'ar.w.sheet': '캐릭터 · {name}', 'ar.w.work': '예시로 새 이야기 시작 (지금 작품은 그대로)',
      'ar.taken': '작품에 넣었어요', 'ar.takenScript': '대본을 받았어요. 시작 화면의 시놉시스 칸에 넣었어요.',
      'ar.exNo': '예시 작품에는 소재를 넣을 수 없어요. 시작 화면에서 내 작품을 만든 뒤에 넣어 주세요.',
      'ar.sheetNote': '공식 시트는 캐릭터에 연결만 됩니다. 그림 AI에 함께 보내는 것은 서버 연결 뒤에 열립니다.',
      'ar.e.title': '아카이브에서 문제가 생겼어요',
      'ar.e.terms': '올린 사람이 사용 조건을 바꿨습니다. 새 조건을 확인하고 다시 동의해 주세요.',
      'ar.e.space': '저장 공간이 모자라요. 필요 {need} · 사용 {used} / 전체 {quota}. 클라우드에서 필요 없는 파일을 지우거나 요금제를 바꾼 뒤 다시 시도하세요.',
      'ar.e.stopped': '올린 사람이나 운영자가 공개를 멈춰 지금은 받을 수 없습니다. 이미 넣은 기록은 남아 있습니다.',
      'ar.e.taken': '[내 작품에 넣기]로 동의한 뒤에 원본을 받을 수 있습니다.',
      'ar.e.ready': '서버의 그림 검사 준비가 끝나지 않았습니다. 잠시 뒤 다시 시도하세요. 입력한 내용은 그대로 있습니다.',
      'ar.e.network': '인터넷 연결을 확인해 주세요. 입력한 내용은 그대로 있습니다.',
      'ar.e.other': '{msg} 입력한 내용은 그대로 있습니다.',
      'ar.retry': '다시 시도', 'tip.arRetry': '다시 시도\n입력한 내용으로 돌아갑니다. 같은 작업 번호로 먼저 결과를 확인해 두 번 처리되지 않게 합니다.',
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
      'ar.u.fromWork': '이 작품의 그림에서 고르기', 'tip.arUFromWork': '작품 그림에서 고르기\n이 작품에서 만든 시트·컷 그림 중 하나를 골라 올립니다.',
      'ar.u.picked': '고른 그림: {name}',
      'ar.u.go': '선택한 소재만 올리기', 'tip.arUGo': '선택한 소재만 올리기\n고른 파일 한 개만 이 조건으로 공개합니다.',
      'ar.u.miss': '빠진 칸이 있어요', 'ar.u.done': '올렸어요. [내가 올린 소재]에서 관리할 수 있어요.', 'ar.u.big': '파일이 너무 커요. 이 종류는 {max}까지 올릴 수 있습니다.',
      'ar.u.needFile': '파일을 하나 골라 주세요.', 'ar.u.needName': '이름을 적어 주세요.', 'ar.u.needRights': '배포 권한과 공개 동의를 모두 확인해 주세요.',
      'ar.u.needRedist': '산 자료는 원본 재배포 권한이 있을 때만 올릴 수 있습니다.', 'ar.u.badType': '이 종류에 맞지 않는 파일이에요. 가능한 형식: {list}',
      'ar.r.title': '신고', 'ar.r.kind': '문제 유형', 'tip.arRKind': '문제 유형\n어떤 문제인지 고릅니다.',
      'ar.r.ev': '근거', 'tip.arREv': '근거\n문제를 확인할 수 있는 내용을 적습니다(5~2000자).',
      'ar.r.k.rights': '권리 침해', 'ar.r.k.minor': '미성년 관련', 'ar.r.k.real_person': '실존 인물', 'ar.r.k.rating': '등급이 맞지 않음', 'ar.r.k.other': '기타',
      'ar.r.go': '신고 접수', 'tip.arRGo': '신고 접수\n이 소재와 버전, 근거를 운영자에게 보냅니다.',
      'ar.r.short': '근거를 5자 이상 적어 주세요.', 'ar.r.done': '신고를 받았어요 (접수 번호 {id})',
      'ar.h.title': '이 작품의 사용 기록', 'ar.h.none': '아직 넣은 소재가 없어요.', 'ar.h.unlinked': '연결 해제됨 {at}', 'ar.h.terms': '상업 {c} · 표기 {cr}',
      'ar.unlink': '연결 해제', 'tip.arUnlink': '연결 해제\n작품에서 연결만 해제합니다. 받은 사본은 남습니다.',
      'ar.unlinkQ': '이 연결을 해제할까요?', 'ar.unlinkW': '활성 목록에서 빠지고 해제한 때가 기록에 남습니다. 받은 사본은 지우지 않습니다.',
      'ar.down': '기기에 저장', 'tip.arDown': '기기에 저장\n받은 원본 파일을 이 기기에 저장합니다.',
      'ar.play': '소리 재생·일시정지', 'tip.arAudio': '소리 재생·일시정지\n효과음을 듣거나 멈춥니다. 탐색 막대로 원하는 구간부터 듣고 음량을 조절합니다.',
      'ar.cutRefs': '아카이브 자료 {n}개 연결됨',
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
      'ar.e.busy': '같은 작업을 서버가 처리하고 있습니다. 잠시 뒤 [다시 시도]를 누르면 결과부터 확인합니다.',
      'ar.e.rights': '원본 재배포가 허락되지 않은 구매 자료는 올릴 수 없습니다.',
      'ar.e.removed': '신고 처리로 운영자가 내려 지금은 받을 수 없습니다. 이미 넣은 기록은 남아 있습니다.',
      'ar.c.creditGot': '출처 표기: {text}',
      'ar.h.allPlaces': '모든 위치', 'tip.arHPlace': '위치 고르기\n이 위치(컷·씬·캐릭터)에 넣은 기록만 봅니다.',
    },
    en: {
      'ar.open': 'Archive', 'tip.arOpen': 'Open archive\nFind assets without leaving your work. Browsing and previews use no storage.',
      'ar.backWork': 'Back to my work', 'tip.arBack': 'Back\nReturn to the previous workspace. Your edits stay.',
      'ar.title': 'Archive', 'ar.zero': 'Previews are 0 MB. Only assets you add to your work count toward your storage.',
      'ar.community': 'Creators', 'ar.official': 'Nado official', 'ar.mine': 'My uploads', 'tip.arScope': 'Creators · Nado official · My uploads\nBrowse this collection.',
      'ar.searchPh': 'Search name, author or tag', 'ar.search': 'Search', 'tip.arSearch': 'Search\nSearch by name, author or tag.',
      'ar.reset': 'Reset filters', 'tip.arReset': 'Reset filters\nReset search and filters.',
      'ar.all': 'All', 'tip.arAll': 'All\nShow all types.', 'tip.arType': 'Asset type\nFilter by this type.',
      'ar.commercial': 'Commercial use only', 'tip.arCommercial': 'Commercial use only\nShow assets allowed for commercial use.',
      'ar.t.prop': 'Prop', 'ar.t.vehicle': 'Vehicle', 'ar.t.space': 'Space', 'ar.t.sound': 'Sound effect', 'ar.t.script': 'Official script', 'ar.t.sheet': 'Official sheet',
      'ar.sum': '{n} assets', 'ar.none': 'No matching assets', 'ar.loading': 'Loading…', 'ar.more': 'More', 'tip.arMore': 'More\nLoad the next assets.',
      'tip.arCell': 'Asset thumbnail\nPreview the image or sound and its terms.',
      'ar.pick': 'Pick an asset from the list to see it large and review its terms here.',
      'ar.needLogin': 'Sign in to browse the archive.', 'ar.login': 'Sign in with Google', 'tip.arLogin': 'Sign in\nSign in with your Google account. Browsing and previews use no credits.',
      'ar.up': 'Share an asset', 'tip.arUp': 'Share an asset\nShare only assets you select.',
      'ar.hist': 'Usage', 'tip.arHist': 'Usage history\nSee placements and accepted terms for this work.',
      'ar.box': 'Assets in this work', 'ar.boxNone': 'Nothing added yet. Press [Add to my work] in the preview.', 'tip.arBoxItem': 'Added asset\nView or play a received asset and save it to this device.',
      'ar.official.src': 'Nado official', 'ar.ok': 'Allowed', 'ar.no': 'Not allowed', 'ar.need': 'Required', 'ar.opt': 'Optional',
      'ar.d.commercial': 'Commercial use', 'ar.d.credit': 'Credit', 'ar.d.redist': 'Redistributing the original file is not allowed', 'ar.d.size': 'Size {size}', 'ar.d.ver': 'Version {v}',
      'ar.d.add': 'Adds {size} to your storage', 'ar.d.taken': 'Already received, so no storage is added',
      'ar.d.status.public': 'Public', 'ar.d.status.stopped': 'Unpublished', 'ar.d.status.removed': 'Removed by staff',
      'ar.put': 'Add to my work', 'tip.arPut': 'Add to my work\nReview destination and terms. Separate from AI generation costs.',
      'ar.report': 'Report', 'tip.arReport': 'Report\nDescribe the issue and evidence.',
      'ar.stop': 'Unpublish', 'tip.arStop': 'Unpublish\nStop new downloads.',
      'ar.stopYes': 'Confirm unpublish', 'tip.arStopYes': 'Confirm unpublish\nUnpublish and retain usage history.',
      'ar.stopQ': 'Unpublish this asset?', 'ar.stopW': 'New searches and downloads are blocked. Usage history of creators who already added it stays.',
      'ar.republish': 'Publish again', 'tip.arRepublish': 'Publish again\nMake this asset discoverable again.',
      'ar.close': 'Close', 'tip.arClose': 'Close\nClose this window.', 'ar.cancel': 'Cancel', 'tip.arCancel': 'Cancel\nClose without changing anything.',
      'ar.c.title': 'Review before adding', 'ar.c.where': 'Destination', 'tip.arWhere': 'Scene or shot\nChoose where to put this asset.', 'ar.c.author': 'Author: {name}',
      'ar.c.credit': 'Credit line: {text}', 'ar.c.add': 'Storage added: {size}', 'ar.c.zero': 'Storage added: 0 MB (already received)',
      'ar.c.agree': 'This version and its terms are saved with the work and the original is downloaded. You may not redistribute the original file. No AI credits are used.',
      'ar.c.yes': 'Agree, download and add', 'tip.arTake': 'Agree, download and add\nSave this version and its terms with the work.',
      'ar.w.library': 'Work library', 'ar.w.scene': 'Scene {n} · {title}', 'ar.w.cut': 'Scene {s} · Shot {c}', 'ar.w.sheet': 'Character · {name}', 'ar.w.work': 'Start a new story from this example (current work stays)',
      'ar.taken': 'Added to your work', 'ar.takenScript': 'Script received. It is in the synopsis box on the start screen.',
      'ar.exNo': 'You cannot add assets to the example. Make your own work on the start screen first.',
      'ar.sheetNote': 'Official sheets are only linked to the character. Sending them to image AI opens after the server is connected.',
      'ar.e.title': 'Something went wrong in the archive',
      'ar.e.terms': 'The uploader changed the terms. Review the new terms and agree again.',
      'ar.e.space': 'Not enough storage. Needs {need} · used {used} of {quota}. Delete files you no longer need in the cloud or change your plan, then try again.',
      'ar.e.stopped': 'The uploader or staff stopped sharing it, so it cannot be downloaded now. Records of earlier use stay.',
      'ar.e.taken': 'Agree with [Add to my work] first to get the original.',
      'ar.e.ready': 'The server image check is not ready yet. Try again later. Your input is kept.',
      'ar.e.network': 'Please check your internet connection. Your input is kept.',
      'ar.e.other': '{msg} Your input is kept.',
      'ar.retry': 'Try again', 'tip.arRetry': 'Try again\nReturn to your input. The same job number is checked first so nothing is processed twice.',
      'ar.u.title': 'Share an asset', 'ar.u.file': 'Pick a file', 'tip.arFile': 'Pick a file\nPick one file to share. The format is checked by its real content, not its name.',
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
      'ar.u.fromWork': 'Pick from this work’s images', 'tip.arUFromWork': 'Pick from work images\nChoose one sheet or shot image made in this work to share.',
      'ar.u.picked': 'Picked image: {name}',
      'ar.u.go': 'Share selected asset only', 'tip.arUGo': 'Share selected asset only\nPublish only the one file you picked, with these terms.',
      'ar.u.miss': 'Something is missing', 'ar.u.done': 'Shared. Manage it in [My uploads].', 'ar.u.big': 'The file is too large. This type allows up to {max}.',
      'ar.u.needFile': 'Pick one file.', 'ar.u.needName': 'Enter a name.', 'ar.u.needRights': 'Confirm both the distribution right and publishing consent.',
      'ar.u.needRedist': 'Purchased assets can be uploaded only with the right to redistribute the original.', 'ar.u.badType': 'This file does not fit this type. Allowed formats: {list}',
      'ar.r.title': 'Report', 'ar.r.kind': 'Issue type', 'tip.arRKind': 'Issue type\nChoose what is wrong.',
      'ar.r.ev': 'Evidence', 'tip.arREv': 'Evidence\nDescribe what shows the issue (5 to 2000 characters).',
      'ar.r.k.rights': 'Rights violation', 'ar.r.k.minor': 'Involves a minor', 'ar.r.k.real_person': 'Real person', 'ar.r.k.rating': 'Wrong rating', 'ar.r.k.other': 'Other',
      'ar.r.go': 'Submit report', 'tip.arRGo': 'Submit report\nSend this asset, version and evidence to staff.',
      'ar.r.short': 'Enter at least 5 characters of evidence.', 'ar.r.done': 'Report received (number {id})',
      'ar.h.title': 'Usage history of this work', 'ar.h.none': 'No assets added yet.', 'ar.h.unlinked': 'Unlinked {at}', 'ar.h.terms': 'Commercial {c} · Credit {cr}',
      'ar.unlink': 'Unlink', 'tip.arUnlink': 'Unlink\nUnlink without deleting your copy.',
      'ar.unlinkQ': 'Unlink this asset?', 'ar.unlinkW': 'It leaves the active list and the unlink time is recorded. Your received copy is not deleted.',
      'ar.down': 'Save to device', 'tip.arDown': 'Save to device\nSave the received original file on this device.',
      'ar.play': 'Play or pause', 'tip.arAudio': 'Play or pause\nPlay or pause the sound preview. Seek with the bar and adjust the volume.',
      'ar.cutRefs': '{n} archive assets linked',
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
      'ar.e.busy': 'The server is working on the same job. Press [Try again] in a moment to check the result first.',
      'ar.e.rights': 'Purchased assets whose originals may not be redistributed cannot be uploaded.',
      'ar.e.removed': 'Staff took it down after a report, so it cannot be downloaded now. Records of earlier use stay.',
      'ar.c.creditGot': 'Credit: {text}',
      'ar.h.allPlaces': 'All places', 'tip.arHPlace': 'Choose place\nShow only records for this place (shot, scene or character).',
    },
  };
  root.I18N = root.I18N || { ko: {}, en: {} };
  for (const l of ['ko', 'en']) root.I18N[l] = Object.assign(root.I18N[l] || {}, STR[l]);

  const css = `
.ar-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
.ar-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:12px;overflow-x:auto}
.ar-tabs button{border:0;border-radius:0;border-bottom:2px solid transparent;background:transparent;color:var(--muted);padding:10px 14px;white-space:nowrap}
.ar-tabs button.on{color:var(--accent);border-color:var(--accent)}
.ar-search{display:flex;gap:6px;margin:8px 0}
.ar-search input{flex:1;min-width:0;background:#10171b;border:1px solid var(--line);border-radius:9px;padding:9px 12px}
.ar-types{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.ar-types button{padding:6px 12px;border-radius:18px}
.ar-line{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}
.ar-line label{display:flex;align-items:center;gap:6px;margin-left:auto;color:var(--muted)}
.ar-line input{width:18px;height:18px}
.ar-layout{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:15px;align-items:start}
@media(max-width:860px){.ar-layout{display:block}.ar-layout aside{margin-top:15px}}
.ar-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}
@media(max-width:620px){.ar-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ar-cell{display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:6px;text-align:left;background:var(--panel)}
.ar-cell.on{border-color:#6bd5b8;background:#17342f}
.ar-cell .im{aspect-ratio:4/3;border-radius:8px;background:#10171b;display:grid;place-items:center;overflow:hidden;color:var(--muted);font-size:12px}
.ar-cell .im img{width:100%;height:100%;object-fit:cover}
.ar-cell b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ar-cell small{font-weight:400}
.ar-pv{width:100%;max-height:50vh;object-fit:contain;border-radius:10px;background:#10171b}
.ar-side audio{width:100%;margin:8px 0}
.ar-side dl,#dlg dl.ar-dl{display:grid;grid-template-columns:1fr auto;gap:4px 10px;margin:10px 0}
.ar-side dd,#dlg dl.ar-dl dd{margin:0;font-weight:700;text-align:right}
.ar-side pre,#dlg pre.ar-pre{white-space:pre-wrap;max-height:30vh;overflow:auto;background:#10171b;border-radius:8px;padding:8px;font:inherit;font-size:13px}
.ar-side .row,.ar-box .row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.ar-box{margin-top:15px}
.ar-box .chips{display:flex;flex-wrap:wrap;gap:6px}
.ar-form{display:flex;flex-direction:column;gap:8px}
.ar-form label{display:flex;flex-direction:column;gap:4px;font-size:14px}
.ar-form label.ck{flex-direction:row;align-items:flex-start;gap:8px}
.ar-form label.ck input{width:18px;height:18px;flex:none;margin-top:2px}
.ar-form :is(input:not([type=checkbox]):not([type=radio]),select,textarea){background:#10171b;border:1px solid var(--line);border-radius:9px;padding:8px 10px}
.ar-form textarea{min-height:70px}
#dlg .ar-btns{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;margin-top:14px}
#dlg .ar-list{display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto}
#dlg .ar-list .box{padding:12px}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);

  // ---- 상태 (아카이브를 닫아도 남김) ----
  const AR = { scope: 'community', q: '', type: '', commercial: false, items: [], next: null, sel: null, detail: null, cfg: null, urls: new Map(), run: 0, scrollY: 0, loaded: false };
  let C = null, host = null; // C: lite.js가 넘기는 것 { t, esc, lang, work, keep, signed, login, fail, startFrom, rerender }
  const A = () => root.LiteApi;
  const t = (k, v) => C.t(k, v);
  const has = k => !!(root.I18N[C.lang()]?.[k] || root.I18N.ko[k]);
  const typeName = k => has('ar.t.' + k) ? t('ar.t.' + k) : String(k || '');
  const jid = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const size = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + 'GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(n ? 1 : 0, Math.round((n || 0) / 1024)) + 'KB';
  const verOf = d => d.version || d.v;
  const day = ms => { try { return new Date(ms).toLocaleDateString(C.lang()); } catch { return ''; } };
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  // 화면 조각 (data-action은 쓰지 않음: lite.js의 클릭 처리와 섞이지 않게 각자 듣는다)
  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'on') for (const [ev, f] of Object.entries(v)) e.addEventListener(ev, f); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }
  const btn = (label, tip, on, cls) => el('button', { type: 'button', class: cls || null, 'data-tip': tip, text: label, on: { click: on } });
  const api = (m, p, b) => A().call(m, '/v1/archive/' + p, b);
  const bytesOf = async p => new Uint8Array(await (await A().call('GET', '/v1/archive/' + p, undefined, { blob: true })).arrayBuffer());
  async function config() { if (!AR.cfg) AR.cfg = await api('GET', 'config'); return AR.cfg; }

  // ---- 가운데 창 (lite.js와 같은 <dialog id="dlg">, 오류도 여기) ----
  // once: 안내 창 이름 → [다시 보지 않기] (lite.js와 같은 기억 prefs.hideNotes). 오류·확인·동의 창에는 주지 않는다
  function ask(title, body, buttons, cls = '', once = '') {
    if (once && C.noteHidden(once)) return Promise.resolve(null);
    return new Promise(resolve => {
      const d = document.getElementById('dlg');
      let done = false;
      const finish = v => { if (done) return; done = true; d.onclose = null; if (d.open) d.close(); resolve(v); };
      d.className = cls;
      const skip = once ? el('label', { 'data-tip': t('tip.noteOff'), style: 'display:flex;gap:8px;align-items:center;margin-top:12px' }, el('input', { type: 'checkbox', on: { change: e => C.noteSet(once, e.target.checked) } }), el('span', { text: t('note.off') })) : null;
      d.replaceChildren(el('div', { class: 'gridbar' }, el('h2', { text: title }), btn(t('ar.close'), t('tip.arClose'), () => finish(null))), ...(Array.isArray(body) ? body : [body]).filter(Boolean), skip,
        el('div', { class: 'ar-btns' }, ...buttons.map((b, i) => btn(b.label, b.tip, () => finish(b.value ?? null), i === buttons.length - 1 && b.value ? 'primary' : ''))));
      d.onclose = () => { if (!d.open) finish(null); }; // Esc로 닫아도 같은 값
      if (!d.open) d.showModal();
    });
  }
  const p = (text, cls) => el('p', { class: cls || null, text });
  async function arErr(e, retry) {
    if (e && e.code === 'no_auth') return C.fail(e);
    const code = e && e.code || 'network', why = e && e.why || {};
    let msg;
    if (code === 'network') msg = t('ar.e.network');
    else if (code === 'terms_changed') msg = t('ar.e.terms');
    else if (code === 'no_space') msg = t('ar.e.space', { need: size(why.need), used: size(why.used), quota: size(why.quota) });
    else if (code === 'not_found' && why.reason === 'stopped') msg = t('ar.e.stopped');
    else if (code === 'forbidden' && why.reason === 'not_taken') msg = t('ar.e.taken');
    else if (code === 'not_ready') msg = t('ar.e.ready');
    else if (code === 'archive_busy') msg = t('ar.e.busy');
    else if (code === 'no_rights') msg = t('ar.e.rights');
    else if ((code === 'not_found' || code === 'forbidden') && why.reason === 'removed') msg = t('ar.e.removed');
    else msg = t('ar.e.other', { msg: e && e.message && e.message !== code ? e.message : t('err.general') });
    const r = await ask(t('ar.e.title'), [p(msg), p(code + (why.reason ? ' · ' + why.reason : ''), 'detail')],
      retry ? [{ label: t('ar.close'), tip: t('tip.arClose') }, { label: t('ar.retry'), tip: t('tip.arRetry'), value: 'retry' }] : [{ label: t('ar.close'), tip: t('tip.arClose') }], 'err');
    if (r === 'retry' && retry) return retry();
  }

  // ---- 작품 안 연결 (대상은 고정 ID) ----
  const W = () => C.work();
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  function ids() {
    const w = W(); let ch = false;
    if (!w.archId) { w.archId = 'lite-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); ch = true; }
    for (const s of w.scenes || []) { if (!s.id) { s.id = uid('s'); ch = true; } for (const c of s.cuts || []) if (!c.id) { c.id = uid('c'); ch = true; } }
    for (const x of w.people || []) if (!x.id) { x.id = uid('p'); ch = true; }
    if (ch) C.keep();
    return w.archId;
  }
  function targets(type) {
    const w = W(), out = [];
    if (type === 'script') return [{ kind: 'work', id: ids(), label: t('ar.w.work') }];
    ids();
    if (type === 'sheet') (w.people || []).forEach(x => out.push({ kind: 'sheet', id: x.id, label: t('ar.w.sheet', { name: x.name || '—' }) }));
    if (type === 'prop' || type === 'vehicle' || type === 'space') (w.scenes || []).forEach((s, si) => (s.cuts || []).forEach((c, ci) => out.push({ kind: 'cut', id: c.id, label: t('ar.w.cut', { s: si + 1, c: ci + 1 }) })));
    if (type !== 'sheet') (w.scenes || []).forEach((s, si) => out.push({ kind: 'scene', id: s.id, label: t('ar.w.scene', { n: si + 1, title: s.title || '' }) }));
    out.push({ kind: 'library', id: ids(), label: t('ar.w.library') });
    const ok = AR.cfg && AR.cfg.targets && AR.cfg.targets[type]; // 서버가 정한 종류별 대상만
    return Array.isArray(ok) && ok.length ? (out.filter(x => ok.includes(x.kind)).length ? out.filter(x => ok.includes(x.kind)) : out) : out;
  }
  function holder(target) { // 연결을 담을 자리 { arch: [] }
    const w = W();
    if (target.kind === 'cut') for (const s of w.scenes || []) { const c = (s.cuts || []).find(x => x.id === target.id); if (c) return c; }
    if (target.kind === 'scene') { const s = (w.scenes || []).find(x => x.id === target.id); if (s) return s; }
    if (target.kind === 'sheet') { const x = (w.people || []).find(y => y.id === target.id); if (x) return x; }
    return w;
  }
  function where(target) {
    const w = W();
    if (target.kind === 'cut') { for (const [si, s] of (w.scenes || []).entries()) { const ci = (s.cuts || []).findIndex(x => x.id === target.id); if (ci >= 0) return t('ar.w.cut', { s: si + 1, c: ci + 1 }); } }
    if (target.kind === 'scene') { const si = (w.scenes || []).findIndex(x => x.id === target.id); if (si >= 0) return t('ar.w.scene', { n: si + 1, title: w.scenes[si].title || '' }); }
    if (target.kind === 'sheet') { const x = (w.people || []).find(y => y.id === target.id); if (x) return t('ar.w.sheet', { name: x.name }); }
    return t('ar.w.library');
  }
  function links() {
    const w = W(), out = [];
    const add = h => (h && h.arch || []).forEach(x => out.push(x));
    add(w); (w.people || []).forEach(add); (w.scenes || []).forEach(s => { add(s); (s.cuts || []).forEach(add); });
    return out;
  }
  function dropLink(usageId) {
    const w = W(), cut = h => { if (h && h.arch) h.arch = h.arch.filter(x => x.usageId !== usageId); };
    cut(w); (w.people || []).forEach(cut); (w.scenes || []).forEach(s => { cut(s); (s.cuts || []).forEach(cut); });
    C.keep();
  }

  // ---- 화면 그리기 ----
  function mount(box, ctx) {
    C = ctx; host = box;
    const w = W();
    box.replaceChildren(
      el('div', { class: 'ar-top' }, el('h3', { text: t('ar.title'), style: 'margin:0;margin-right:auto' }), btn(t('ar.up'), t('tip.arUp'), () => upload()), btn(t('ar.hist'), t('tip.arHist'), () => usage()), btn(t('ar.copies'), t('tip.arCopies'), () => copies())),
      p(t('ar.zero')));
    if (!C.signed()) { box.append(el('div', { class: 'box' }, p(t('ar.needLogin')), btn(t('ar.login'), t('tip.arLogin'), () => C.login(), 'primary'))); return; }
    const tabs = el('div', { class: 'ar-tabs' }, ...['community', 'official', 'mine'].map(s => btn(t('ar.' + s), t('tip.arScope'), () => { AR.scope = s; AR.type = ''; AR.sel = null; AR.detail = null; draw(); search(); }, AR.scope === s ? 'on' : '')));
    const input = el('input', { id: 'ar-q', type: 'search', value: AR.q, placeholder: t('ar.searchPh'), 'aria-label': t('ar.search'), 'data-tip': t('tip.arSearch') });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); AR.q = input.value.trim(); search(); } });
    const ck = el('input', { type: 'checkbox', checked: AR.commercial || null });
    ck.addEventListener('change', () => { AR.commercial = ck.checked; search(); });
    box.append(tabs,
      el('div', { class: 'ar-search' }, input, btn(t('ar.search'), t('tip.arSearch'), () => { AR.q = input.value.trim(); search(); }, 'primary'), btn(t('ar.reset'), t('tip.arReset'), () => { AR.q = ''; AR.type = ''; AR.commercial = false; draw(); search(); })),
      el('div', { class: 'ar-types', id: 'ar-types' }),
      el('div', { class: 'ar-line' }, el('span', { id: 'ar-sum', class: 'sub' }), el('label', { 'data-tip': t('tip.arCommercial') }, ck, el('span', { text: t('ar.commercial') }))),
      el('div', { class: 'ar-layout' }, el('div', {}, el('div', { class: 'ar-grid', id: 'ar-grid' }), el('div', { id: 'ar-more', class: 'row' })), el('aside', { class: 'box ar-side', id: 'ar-side' })),
      el('div', { class: 'box ar-box' }, el('h3', { text: t('ar.box'), style: 'margin-top:0' }), el('div', { class: 'chips', id: 'ar-links' })));
    if (!w.example) paintLinks(); else document.getElementById('ar-links').append(p(t('ar.exNo')));
    config().then(() => { paintTypes(); if (AR.loaded) { paintGrid(); paintSide(); requestAnimationFrame(() => scrollTo(0, AR.scrollY)); } else search(); }, e => arErr(e, () => C.rerender()));
  }
  const draw = () => C.rerender(); // lite.js가 다시 그리면 mount가 상태에서 다시 짓는다
  function paintTypes() {
    const box = document.getElementById('ar-types'); if (!box) return;
    const types = AR.scope === 'official' ? (AR.cfg && AR.cfg.officialTypes || ['script', 'sheet', 'prop']) : (AR.cfg && AR.cfg.types || ['prop', 'vehicle', 'space', 'sound']);
    box.replaceChildren(btn(t('ar.all'), t('tip.arAll'), () => { AR.type = ''; paintTypes(); search(); }, AR.type ? '' : 'on'),
      ...types.map(k => btn(typeName(k), t('tip.arType'), () => { AR.type = k; paintTypes(); search(); }, AR.type === k ? 'on' : '')));
  }
  async function thumb(it, box) {
    if (!it.preview || it.type === 'sound') return;
    const key = it.id + '@' + it.v;
    try {
      let url = AR.urls.get(key);
      if (!url) { url = URL.createObjectURL(new Blob([await bytesOf('preview?' + qs({ id: it.id, v: it.v }))])); AR.urls.set(key, url); }
      box.replaceChildren(el('img', { src: url, alt: '' }));
    } catch { }
  }
  function paintGrid() {
    const g = document.getElementById('ar-grid'); if (!g) return;
    document.getElementById('ar-sum').textContent = t('ar.sum', { n: AR.items.length + (AR.next ? '+' : '') });
    g.replaceChildren(...(AR.items.length ? AR.items.map(it => {
      const im = el('div', { class: 'im' }, typeName(it.type));
      const src = it.source === 'official' ? t('ar.official.src') : (it.author || '');
      const sub = [src, typeName(it.type), it.commercial ? t('ar.d.commercial') + ' ' + t('ar.ok') : '', it.mine && it.status && it.status !== 'public' ? t('ar.d.status.' + it.status) : ''].filter(Boolean).join(' · ');
      const b = el('button', { type: 'button', class: 'ar-cell' + (AR.sel && AR.sel.id === it.id ? ' on' : ''), 'data-tip': t('tip.arCell'), on: { click: () => pick(it) } }, im, el('b', { text: it.title || '—' }), el('small', { text: sub }));
      thumb(it, im);
      return b;
    }) : [p(t('ar.none'))]));
    document.getElementById('ar-more').replaceChildren(...(AR.next ? [btn(t('ar.more'), t('tip.arMore'), () => search(true))] : []));
  }
  async function search(more = false) {
    const run = ++AR.run;
    if (!more) { AR.items = []; AR.next = null; const g = document.getElementById('ar-grid'); if (g) g.replaceChildren(p(t('ar.loading'))); }
    try {
      const r = await api('GET', 'search?' + qs({ scope: AR.scope, q: AR.q, type: AR.type, commercial: AR.commercial ? 1 : '', cursor: more ? AR.next : '', limit: 40 }));
      if (run !== AR.run) return;
      AR.items = more ? AR.items.concat(r.items || []) : (r.items || []); AR.next = r.next || null; AR.loaded = true;
      paintGrid();
      if (!more) paintSide();
    } catch (e) { if (run === AR.run) { const g = document.getElementById('ar-grid'); if (g) g.replaceChildren(); arErr(e, () => search(more)); } }
  }
  addEventListener('scroll', () => { if (host && host.isConnected) AR.scrollY = scrollY; }, { passive: true });

  // ---- 미리보기 (넓으면 오른쪽, 좁으면 아래로 이동) ----
  async function pick(it) {
    AR.sel = it; AR.detail = null; paintGrid(); paintSide();
    try {
      const d = await api('GET', 'item?' + qs({ id: it.id, v: it.v }));
      if (AR.sel !== it) return;
      AR.detail = d;
      if (d.preview || it.preview || d.type === 'sound') {
        try { d._url = URL.createObjectURL(new Blob([await bytesOf((d.type === 'sound' ? 'listen?' : 'preview?') + qs({ id: d.id || it.id, v: verOf(d) || it.v }))], d.type === 'sound' ? { type: 'audio/mpeg' } : {})); } catch { }
      }
      if (AR.sel === it) paintSide(true);
    } catch (e) { arErr(e, () => pick(it)); }
  }
  const terms = tm => el('dl', {}, el('dt', { text: t('ar.d.commercial') }), el('dd', { text: tm && tm.commercial ? t('ar.ok') : t('ar.no') }), el('dt', { text: t('ar.d.credit') }), el('dd', { text: tm && tm.credit ? t('ar.need') : t('ar.opt') }));
  function paintSide(jump) {
    const side = document.getElementById('ar-side'); if (!side) return;
    side.querySelectorAll('audio').forEach(a => a.pause()); // 다른 소재로 바꾸면 소리를 멈춤
    const d = AR.detail;
    if (!AR.sel) { side.replaceChildren(p(t('ar.pick'))); return; }
    if (!d) { side.replaceChildren(el('h3', { text: AR.sel.title || '—' }), p(t('ar.loading'))); return; }
    const src = d.source === 'official' ? t('ar.official.src') : (d.author || '');
    const taken = (d.taken || []).includes(verOf(d));
    const buttons = [btn(t('ar.report'), t('tip.arReport'), () => report(d))];
    if (d.mine && d.status === 'public') buttons.push(btn(t('ar.stop'), t('tip.arStop'), () => setStatus(d, 'stopped')));
    if (d.mine && d.status === 'stopped') buttons.push(btn(t('ar.republish'), t('tip.arRepublish'), () => setStatus(d, 'public')));
    const vst = ((d.versions || []).find(x => x.id === verOf(d)) || {}).status;
    if (d.mine && d.status === 'public' && vst === 'stopped') buttons.push(btn(t('ar.republishVer'), t('tip.arRepublishVer'), () => setStatus(d, 'public', verOf(d))));
    if (!d.mine || d.status === 'public') buttons.push(btn(t('ar.put'), t('tip.arPut'), () => confirmTake(d), 'primary'));
    side.replaceChildren(
      d._url && d.type !== 'sound' ? el('img', { class: 'ar-pv', src: d._url, alt: d.title || '' }) : null,
      d._url && d.type === 'sound' ? el('audio', { src: d._url, controls: '', preload: 'metadata', 'aria-label': t('ar.play'), 'data-tip': t('tip.arAudio') }) : null,
      el('h3', { text: d.title || '—' }),
      p([typeName(d.type), src, t('ar.d.ver', { v: (d.versions || []).length || 1 }), d.mine && d.status ? t('ar.d.status.' + d.status) : ''].filter(Boolean).join(' · ')),
      d.desc ? p(d.desc) : null,
      d.excerpt ? el('pre', { text: d.excerpt }) : null,
      terms(d.terms),
      p(t('ar.d.redist')),
      p(t('ar.d.size', { size: size(d.bytes) }) + ' · ' + (taken || !d.addBytes ? t('ar.d.taken') : t('ar.d.add', { size: size(d.addBytes) }))),
      el('div', { class: 'row' }, ...buttons));
    if (jump && matchMedia('(max-width:860px)').matches) side.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- 넣기: 위치·조건 확인 → take (같은 작업 번호로 한 번만) ----
  const JOBS = 'nado-lite-archive-jobs';
  const jobs = () => { try { return JSON.parse(localStorage.getItem(JOBS)) || {}; } catch { return {}; } };
  const saveJobs = j => { try { localStorage.setItem(JOBS, JSON.stringify(j)); } catch { } };
  async function confirmTake(d) {
    if (W().example) return ask(t('ar.c.title'), p(t('ar.exNo')), [{ label: t('ar.close'), tip: t('tip.arClose') }]);
    const v = verOf(d), taken = (d.taken || []).includes(v), list = targets(d.type);
    const sel = el('select', { 'aria-label': t('ar.c.where'), 'data-tip': t('tip.arWhere') }, ...list.map((x, i) => el('option', { value: String(i), text: x.label })));
    const r = await ask(t('ar.c.title'), [
      el('label', { class: 'ar-form' }, el('span', { text: t('ar.c.where') }), sel),
      p(t('ar.c.author', { name: d.source === 'official' ? t('ar.official.src') : (d.author || '—') })),
      p(typeName(d.type) + ' · ' + t('ar.d.ver', { v: (d.versions || []).length || 1 }), 'sub'),
      el('dl', { class: 'ar-dl' }, ...terms(d.terms).children),
      d.terms && d.terms.credit && d.terms.creditText ? p(t('ar.c.credit', { text: d.terms.creditText })) : null,
      d.type === 'sheet' ? p(t('ar.sheetNote'), 'sub') : null,
      p(taken || !d.addBytes ? t('ar.c.zero') : t('ar.c.add', { size: size(d.addBytes) })),
      p(t('ar.c.agree'), 'sub')],
      [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.c.yes'), tip: t('tip.arTake'), value: 'yes' }]);
    if (r !== 'yes') return;
    const target = list[+sel.value] || list[list.length - 1];
    const key = ids() + ':' + d.id + ':' + v + ':' + target.kind + ':' + target.id, all = jobs();
    if (!all[key] || all[key].terms !== (d.terms && d.terms.termsVersion)) { all[key] = { id: jid('take'), terms: d.terms && d.terms.termsVersion }; saveJobs(all); }
    return take(d, target, key);
  }
  async function take(d, target, key) {
    const v = verOf(d), job = jobs()[key];
    let res;
    try {
      const was = await api('GET', 'job?' + qs({ id: job.id })).catch(() => null); // 다시 시도 전에 같은 작업의 결과부터
      if (was && was.state === 'running') throw new (A().ApiError)('archive_busy');
      if (was && was.state === 'failed') { const all = jobs(); job.id = jid('take'); all[key] = job; saveJobs(all); } // 실패한 작업은 새 번호로 다시
      res = was && was.state === 'done' && was.result ? was.result
        : await api('POST', 'take', { jobId: job.id, assetId: d.id, versionId: v, termsVersion: d.terms && d.terms.termsVersion, agree: true, projectId: ids(), target: { kind: target.kind, id: target.id }, app: 'lite' });
    } catch (e) {
      if (e && e.code === 'terms_changed') { const j = jobs(); delete j[key]; saveJobs(j); await arErr(e); return AR.sel && pick(AR.sel); }
      return arErr(e, e && (e.code === 'network' || e.code === 'archive_busy') ? () => take(d, target, key) : null);
    }
    const j = jobs(); delete j[key]; saveJobs(j);
    const link = { usageId: res.usageId, assetId: d.id, v, type: d.type, title: d.title || '', author: d.source === 'official' ? '' : (d.author || ''), terms: d.terms || {}, files: res.files || [], credit: res.credit || null, target: { kind: target.kind, id: target.id }, at: Date.now() };
    if (target.kind === 'work') {
      try {
        const f = (res.files || []).find(x => /text|ndc|markdown/.test(x.type || '') || /\.(ndc|md|txt)$/i.test(x.name || ''));
        const text = f ? new TextDecoder().decode(await bytesOf('file?' + qs({ id: d.id, v, f: f.fileId }))).trim() : '';
        if (text) { C.startFrom(text); return ask(t('ar.taken'), p(t('ar.takenScript')), [{ label: t('ar.close'), tip: t('tip.arClose') }], '', 'arTakenScript'); }
      } catch (e) { return arErr(e); }
      return;
    }
    const h = holder(target);
    h.arch = (h.arch || []).filter(x => x.usageId !== link.usageId).concat(link);
    C.keep();
    AR.detail = Object.assign({}, d, { taken: (d.taken || []).concat(v) });
    paintSide(); paintLinks();
    ask(t('ar.taken'), p(where(target) + ' · ' + (d.title || '')), [{ label: t('ar.close'), tip: t('tip.arClose') }], '', 'arTaken');
  }
  function paintLinks() {
    const box = document.getElementById('ar-links'); if (!box) return;
    const list = links();
    box.replaceChildren(...(list.length ? list.map(x => btn(where(x.target) + ' · ' + x.title, t('tip.arBoxItem'), () => openLink(x))) : [p(t('ar.boxNone'))]));
  }
  async function openLink(x) {
    const f = (x.files || [])[0]; if (!f) return;
    let b;
    try { b = await bytesOf('file?' + qs({ id: x.assetId, v: x.v, f: f.fileId })); } catch (e) { return arErr(e, () => openLink(x)); }
    const url = URL.createObjectURL(new Blob([b], { type: f.type || 'application/octet-stream' }));
    const img = /^image\//.test(f.type || ''), aud = /^audio\//.test(f.type || '');
    const r = await ask(x.title || '—', [
      img ? el('img', { class: 'ar-pv', src: url, alt: '' }) : aud ? el('audio', { src: url, controls: '', style: 'width:100%', 'aria-label': t('ar.play'), 'data-tip': t('tip.arAudio') }) : el('pre', { class: 'ar-pre', text: new TextDecoder().decode(b).slice(0, 3000) }),
      p(where(x.target) + ' · ' + typeName(x.type) + ' · ' + size(b.length), 'sub'),
      x.credit && x.credit.text ? p(t('ar.c.creditGot', { text: x.credit.text })) : x.terms && x.terms.credit ? p(t('ar.c.credit', { text: x.terms.creditText || x.author || '' })) : null],
      [{ label: t('ar.close'), tip: t('tip.arClose') }, { label: t('ar.down'), tip: t('tip.arDown'), value: 'down' }]);
    document.querySelectorAll('#dlg audio').forEach(a => a.pause());
    if (r === 'down') {
      for (const one of x.files) {
        try {
          const bb = one === f ? b : await bytesOf('file?' + qs({ id: x.assetId, v: x.v, f: one.fileId }));
          const u = URL.createObjectURL(new Blob([bb], { type: one.type || 'application/octet-stream' }));
          const a = el('a', { href: u, download: one.name || 'asset' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
        } catch (e) { arErr(e); break; }
      }
    }
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // ---- 사용 기록·연결 해제 ----
  async function usage(targetId = '') {
    if (!C.signed()) return C.login();
    if (W().example) return ask(t('ar.h.title'), p(t('ar.exNo')), [{ label: t('ar.close'), tip: t('tip.arClose') }]);
    let r;
    try { r = await api('GET', 'usage?' + qs({ projectId: ids(), targetId })); } catch (e) { return arErr(e, () => usage(targetId)); }
    const mine = links();
    let pickUnlink = null, place = null;
    const seen = new Map(); mine.forEach(x => { if (x.target && x.target.kind !== 'library' && !seen.has(x.target.id)) seen.set(x.target.id, where(x.target)); });
    const placeSel = seen.size ? el('select', { 'aria-label': t('tip.arHPlace').split('\n')[0], 'data-tip': t('tip.arHPlace') }, el('option', { value: '', text: t('ar.h.allPlaces') }), ...[...seen].map(([id, label]) => el('option', { value: id, text: label, selected: id === targetId || null }))) : null;
    if (placeSel) placeSel.addEventListener('change', () => { place = placeSel.value; document.getElementById('dlg').close(); }); // 위치를 바꾸면 그 위치(targetId)만 다시 부름
    const rows = (r.items || []).map(u => {
      const l = mine.find(x => x.usageId === u.usageId);
      const row = el('div', { class: 'box' },
        el('strong', { text: (l ? where(l.target) : where(u.target || {})) + ' · ' + (l && l.title || u.assetId) }),
        p(day(u.at) + (u.authorName ? ' · ' + u.authorName : '') + ' · ' + t('ar.h.terms', { c: u.terms && u.terms.commercial ? t('ar.ok') : t('ar.no'), cr: u.terms && u.terms.credit ? (u.terms.creditText || t('ar.need')) : t('ar.opt') }), 'sub'),
        u.unlinkedAt ? p(t('ar.h.unlinked', { at: day(u.unlinkedAt) }), 'sub') : null);
      if (!u.unlinkedAt) row.append(btn(t('ar.unlink'), t('tip.arUnlink'), () => { pickUnlink = u.usageId; const d = document.getElementById('dlg'); d.close(); }));
      return row;
    });
    await ask(t('ar.h.title'), [placeSel, el('div', { class: 'ar-list' }, ...(rows.length ? rows : [p(t('ar.h.none'))]))], [{ label: t('ar.close'), tip: t('tip.arClose') }]);
    if (pickUnlink) return unlink(pickUnlink);
    if (place !== null) return usage(place);
  }
  async function unlink(usageId) {
    const ok = await ask(t('ar.unlinkQ'), p(t('ar.unlinkW')), [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.unlink'), tip: t('tip.arUnlink'), value: 'yes' }]);
    if (ok !== 'yes') return usage();
    try { await api('POST', 'unlink', { usageId }); } catch (e) { return arErr(e, () => unlink(usageId)); }
    dropLink(usageId); paintLinks(); // 작품의 활성 연결에서만 뺌. 받은 사본은 서버에 남음
    return usage();
  }

  // ---- 받은 사본: 보기·지우기 (연결이 남았으면 연결 해제도 함께 물음) ----
  async function copies() {
    if (!C.signed()) return C.login();
    let r;
    try { r = await api('GET', 'copies'); } catch (e) { return arErr(e, () => copies()); }
    const items = r.items || [], picks = new Set();
    const rows = items.map(c => {
      const ck = el('input', { type: 'checkbox', 'aria-label': c.name || c.sha });
      ck.addEventListener('change', () => { if (ck.checked) picks.add(c.sha); else picks.delete(c.sha); });
      return el('label', { class: 'box ar-form', style: 'flex-direction:row;gap:10px', 'data-tip': t('tip.arCpPick') }, ck, el('div', {},
        el('strong', { text: c.name || c.assetId }),
        p(t('ar.cp.row', { size: size(c.bytes), links: c.links || 0, day: day(c.at) }) + ' · ' + t(c.counted ? 'ar.cp.counted' : 'ar.cp.free'), 'sub')));
    });
    const res = await ask(t('ar.cp.title'), [p(t('ar.cp.sum', { n: items.length, used: size(r.used), quota: size(r.quota) }), 'sub'), el('div', { class: 'ar-list' }, ...(rows.length ? rows : [p(t('ar.cp.none'))]))],
      items.length ? [{ label: t('ar.close'), tip: t('tip.arClose') }, { label: t('ar.cp.del'), tip: t('tip.arCpDel'), value: 'del' }] : [{ label: t('ar.close'), tip: t('tip.arClose') }]);
    if (res !== 'del') return;
    if (!picks.size) { await ask(t('ar.u.miss'), p(t('ar.cp.pickNone')), [{ label: t('ar.retry'), tip: t('tip.arRetry'), value: 'r' }], 'err'); return copies(); }
    const ok = await ask(t('ar.cp.delQ', { n: picks.size }), p(t('ar.cp.delW')), [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.cp.delYes'), tip: t('tip.arCpDelYes'), value: 'yes' }]);
    if (ok !== 'yes') return copies();
    return copyDelete([...picks], false);
  }
  async function copyDelete(shas, unlink) {
    let r;
    try { r = await api('POST', 'copy-delete', Object.assign({ shas }, unlink ? { unlink: true } : {})); }
    catch (e) {
      if (e && e.code === 'archive_in_use' && !unlink) {
        const n = (e.why && e.why.usages || []).length || 1;
        const ok = await ask(t('ar.cp.inUseQ'), p(t('ar.cp.inUseW', { n })), [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.cp.unlinkYes'), tip: t('tip.arCpUnlink'), value: 'yes' }]);
        return ok === 'yes' ? copyDelete(shas, true) : copies();
      }
      return arErr(e, () => copyDelete(shas, unlink));
    }
    (r.unlinked || []).forEach(x => dropLink(typeof x === 'string' ? x : x && x.usageId)); // 해제된 연결은 작품에서도 뺌
    paintLinks();
    await ask(t('ar.cp.done', { n: r.deleted || shas.length, size: size(r.freedBytes) }), null, [{ label: t('ar.close'), tip: t('tip.arClose') }], '', 'arCopyDone');
    return copies();
  }

  // ---- 내 소재: 공개 중지·다시 공개 ----
  async function setStatus(d, status, versionId) {
    if (status === 'stopped') {
      const many = (d.versions || []).length > 1 && !versionId; // 판이 여럿이면 이 판만 / 모든 판
      const ok = await ask(t('ar.stopQ'), p(t('ar.stopW')), many
        ? [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.stopVer'), tip: t('tip.arStopVer'), value: 'ver' }, { label: t('ar.stopAll'), tip: t('tip.arStopAll'), value: 'yes' }]
        : [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.stopYes'), tip: t('tip.arStopYes'), value: 'yes' }]);
      if (ok === 'ver') versionId = verOf(d);
      else if (ok !== 'yes') return;
    }
    try { await api('POST', 'status', { assetId: d.id, status, ...(versionId ? { versionId } : {}) }); } catch (e) { return arErr(e, () => setStatus(d, status, versionId)); }
    AR.detail = Object.assign({}, d, { status }); paintSide(); search();
  }

  // ---- 신고 (입력값은 다시 열어도 그대로) ----
  let rep = null;
  async function report(d) {
    const kinds = AR.cfg && AR.cfg.reportKinds || ['rights', 'minor', 'real_person', 'rating', 'other'];
    if (!rep || rep.id !== d.id) {
      rep = { id: d.id, job: jid('rep'), sel: el('select', { 'data-tip': t('tip.arRKind') }, ...kinds.map(k => el('option', { value: k, text: has('ar.r.k.' + k) ? t('ar.r.k.' + k) : k }))), ev: el('textarea', { maxlength: '2000', 'data-tip': t('tip.arREv') }) };
    }
    const r = await ask(t('ar.r.title') + ' · ' + (d.title || ''), el('div', { class: 'ar-form' }, el('label', {}, el('span', { text: t('ar.r.kind') }), rep.sel), el('label', {}, el('span', { text: t('ar.r.ev') }), rep.ev)),
      [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.r.go'), tip: t('tip.arRGo'), value: 'go' }]);
    if (r !== 'go') return;
    const evidence = rep.ev.value.trim();
    if (evidence.length < 5) { await ask(t('ar.u.miss'), p(t('ar.r.short')), [{ label: t('ar.retry'), tip: t('tip.arRetry'), value: 'r' }], 'err'); return report(d); }
    let res;
    try { res = await api('POST', 'report', { jobId: rep.job, assetId: d.id, versionId: verOf(d), kind: rep.sel.value, evidence }); } catch (e) { return arErr(e, () => report(d)); }
    rep = null;
    ask(t('ar.r.done', { id: res.reportId || '—' }), null, [{ label: t('ar.close'), tip: t('tip.arClose') }], '', 'arReportDone');
  }

  // ---- 올리기: 작품에서 직접 고른 한 개만 (자동 올리기 없음) ----
  let up = null;
  function workImages() { // 이 작품에서 만든 서버 그림(시트·컷)
    const w = W(), out = [];
    (w.people || []).forEach(x => { if (x.sheet && x.sheet.assetId) out.push({ name: (x.name || '') + ' · ' + typeName('sheet'), assetId: x.sheet.assetId }); });
    (w.scenes || []).forEach((s, si) => (s.cuts || []).forEach((c, ci) => { if (c.img && c.img.assetId) out.push({ name: t('ar.w.cut', { s: si + 1, c: ci + 1 }), assetId: c.img.assetId }); }));
    return out;
  }
  function upBuild() {
    const types = AR.cfg && AR.cfg.types || ['prop', 'vehicle', 'space', 'sound'];
    const f = { job: jid('up'), from: null };
    const ck = (key, tip, on) => { const i = el('input', { type: 'checkbox', checked: on || null }); return [i, el('label', { class: 'ck', 'data-tip': tip }, i, el('span', { text: t(key) }))]; };
    const rd = (key, tip, val) => { const i = el('input', { type: 'radio', name: 'ar-origin', value: val, checked: val === 'mine' || null }); return [i, el('label', { class: 'ck', 'data-tip': tip }, i, el('span', { text: t(key) }))]; };
    f.file = el('input', { type: 'file', hidden: true });
    f.name = el('span', { class: 'sub', text: t('ar.u.noFile') });
    f.type = el('select', { 'data-tip': t('tip.arUType') }, ...types.map(k => el('option', { value: k, text: typeName(k) })));
    const accept = () => { f.file.accept = (AR.cfg && AR.cfg.mimes && AR.cfg.mimes[f.type.value] || []).join(',') || (f.type.value === 'sound' ? 'audio/*' : 'image/*'); };
    f.type.addEventListener('change', accept); accept();
    f.file.addEventListener('change', () => { const x = f.file.files[0]; f.from = null; f.name.textContent = x ? x.name + ' · ' + size(x.size) : t('ar.u.noFile'); });
    const imgs = W().example ? [] : workImages();
    f.pickWork = imgs.length ? el('select', { 'data-tip': t('tip.arUFromWork'), 'aria-label': t('ar.u.fromWork') }, el('option', { value: '', text: t('ar.u.fromWork') }), ...imgs.map((x, i) => el('option', { value: String(i), text: x.name }))) : null;
    if (f.pickWork) f.pickWork.addEventListener('change', () => { const x = imgs[+f.pickWork.value]; f.from = f.pickWork.value === '' ? null : x; if (x) { f.file.value = ''; f.name.textContent = t('ar.u.picked', { name: x.name }); } });
    f.title = el('input', { maxlength: '60', 'data-tip': t('tip.arUName') });
    f.desc = el('textarea', { maxlength: '500', 'data-tip': t('tip.arUDesc') });
    f.tags = el('input', { 'data-tip': t('tip.arUTags') });
    f.author = el('input', { maxlength: '30', 'data-tip': t('tip.arUAuthor') });
    f.creditText = el('input', { maxlength: '80', 'data-tip': t('tip.arUCreditText') });
    const [com, comL] = ck('ar.u.commercial', t('tip.arUCommercial'), true), [cred, credL] = ck('ar.u.credit', t('tip.arUCredit'));
    const [, mineL] = rd('ar.u.mine', t('tip.arUMine'), 'mine'), [bought, boughtL] = rd('ar.u.bought', t('tip.arUBought'), 'purchased');
    const [redist, redistL] = ck('ar.u.redist', t('tip.arURedist')), [rights, rightsL] = ck('ar.u.rights', t('tip.arURights')), [agree, agreeL] = ck('ar.u.agree', t('tip.arUAgree'));
    Object.assign(f, { com, cred, bought, redist, rights, agree });
    const lab = (key, i) => el('label', {}, el('span', { text: t(key) }), i);
    f.form = el('div', { class: 'ar-form' },
      el('div', { class: 'row' }, btn(t('ar.u.file'), t('tip.arFile'), () => f.file.click()), f.pickWork, f.file), f.name,
      lab('ar.u.type', f.type), lab('ar.u.name', f.title), lab('ar.u.desc', f.desc), lab('ar.u.tags', f.tags), lab('ar.u.author', f.author),
      comL, credL, lab('ar.u.creditText', f.creditText), el('span', { text: t('ar.u.origin') }), mineL, boughtL, redistL, rightsL, agreeL);
    f.for = W().archId || W().title;
    return f;
  }
  async function upload() {
    if (!C.signed()) return C.login();
    try { await config(); } catch (e) { return arErr(e, () => upload()); }
    if (!up || up.for !== (W().archId || W().title)) up = upBuild();
    const r = await ask(t('ar.u.title'), up.form, [{ label: t('ar.cancel'), tip: t('tip.arCancel') }, { label: t('ar.u.go'), tip: t('tip.arUGo'), value: 'go' }]);
    if (r !== 'go') return;
    const f = up, type = f.type.value, miss = why => ask(t('ar.u.miss'), p(why), [{ label: t('ar.retry'), tip: t('tip.arRetry'), value: 'r' }], 'err').then(() => upload());
    let file = f.file.files[0] || null, bytes = null, mime = '', name = '';
    if (!file && f.from) {
      try { const bl = await A().assetBlob(f.from.assetId); bytes = new Uint8Array(await bl.arrayBuffer()); mime = bl.type || 'image/webp'; name = (f.from.name || 'image').replace(/[\\/:*?"<>|]/g, '-') + '.' + (mime.split('/')[1] || 'webp'); }
      catch (e) { return arErr(e, () => upload()); }
    }
    if (!file && !bytes) return miss(t('ar.u.needFile'));
    if (!f.title.value.trim()) return miss(t('ar.u.needName'));
    if (!f.rights.checked || !f.agree.checked) return miss(t('ar.u.needRights'));
    if (f.bought.checked && !f.redist.checked) return miss(t('ar.u.needRedist'));
    if (file) { mime = file.type; name = file.name; }
    const mimes = AR.cfg && AR.cfg.mimes && AR.cfg.mimes[type];
    if (mimes && mimes.length && mime && !mimes.includes(mime)) return miss(t('ar.u.badType', { list: mimes.join(', ') }));
    const lim = AR.cfg && AR.cfg.limits || {}, max = type === 'sound' ? lim.audio : lim.image, n = file ? file.size : bytes.length;
    if (max && n > max) return miss(t('ar.u.big', { max: size(max) }));
    if (file) bytes = new Uint8Array(await file.arrayBuffer());
    const tags = f.tags.value.split(/[,，]/).map(s => s.trim().slice(0, 20)).filter(Boolean).slice(0, 10);
    const body = {
      jobId: f.job, type, rating: 'all', title: f.title.value.trim().slice(0, 60), desc: f.desc.value.trim().slice(0, 500), tags,
      authorName: f.author.value.trim().slice(0, 30), meta: {},
      terms: { commercial: f.com.checked, credit: f.cred.checked, creditText: f.creditText.value.trim().slice(0, 80) },
      rights: true, agree: true, origin: f.bought.checked ? 'purchased' : 'mine', ...(f.bought.checked ? { redistributable: true } : {}),
      files: [{ name, type: mime, data: b64(bytes) }],
      ...(/^image\//.test(mime) && bytes.length <= 2 * 1048576 ? { preview: { type: mime, data: b64(bytes) } } : {}),
    };
    try { await api('POST', 'upload', body); } catch (e) { return arErr(e, () => upload()); } // 같은 작업 번호로 다시 보내면 서버가 같은 결과를 돌려준다
    up = null;
    AR.scope = 'mine'; AR.type = ''; AR.sel = null; AR.detail = null; AR.loaded = false;
    await ask(t('ar.u.done'), null, [{ label: t('ar.close'), tip: t('tip.arClose') }], '', 'arUploadDone');
    draw();
  }

  // 컷·씬·캐릭터 미리보기에 붙일 한 줄 (몇 개 연결됐는지)
  const note = h => C && h && h.arch && h.arch.length ? '<p class="sub">' + C.esc(t('ar.cutRefs', { n: h.arch.length })) + '</p>' : '';
  root.LiteArchive = { mount, note, stop: () => { document.querySelectorAll('#ar-side audio, #dlg audio').forEach(a => a.pause()); } };
})(window);
