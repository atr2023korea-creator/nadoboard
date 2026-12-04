// 나도 관리자 화면 (공유 노트 어드민-설계안.md). 서버 주소: server/admin.js 의 /v1/admin/*
// 지키는 것: 한국어 먼저(I18N.ko → I18N.en), 모든 버튼·메뉴·표 머리에 말풍선(설정에서 끄기), 오류·위험한 행동은 화면 가운데 창,
// 이모지 없음(선 아이콘), 이메일은 서버가 가려서 준 값만(전체 보기는 열람 기록), 사용자 데이터는 글자로만 넣는다(innerHTML 안 씀).
'use strict';
(function () {
  const I18N = {
    ko: {
      'app.title': '나도 관리자', 'app.nav': '관리 메뉴',
      'login.lead': '관리자 명단에 있는 구글 계정으로 로그인한 뒤, 휴대폰 OTP 앱의 6자리를 넣습니다.',
      'login.devEmail': '시험 서버: 이메일', 'login.devCode': '받은 6자리 코드', 'login.otp': 'OTP 앱의 6자리', 'login.as': '{e} 계정으로 로그인했습니다.',
      'btn.devSend': '코드 받기', 'btn.devVerify': '이메일로 로그인', 'btn.back': '뒤로', 'btn.otp': '확인', 'btn.server': '서버 주소',
      'btn.settings': '설정', 'btn.search': '찾기', 'btn.reveal': '전체 이메일 보기', 'btn.adjust': '크레딧 조정', 'btn.unsuspend': '멈춤 풀기',
      'btn.extend': '기한 늘리기', 'btn.issue': '이용권 발행', 'btn.assign': '계정에 붙이기', 'btn.revoke': '취소', 'btn.refund': '환불', 'btn.view': '보기', 'btn.csv': 'CSV 내려받기',
      'btn.block': '막기', 'btn.unblock': '풀기', 'btn.setFunds': '충전액 적기', 'btn.newNotice': '새 공지', 'btn.edit': '고치기', 'btn.reload': '새로 고침',
      'btn.ok': '확인', 'btn.cancel': '닫기', 'btn.copy': '복사', 'btn.logout': '로그아웃', 'btn.close': '닫기', 'btn.more': '더 보기',
      'tip.devSend': '코드 받기\n시험 서버(내 컴퓨터)에서만 보입니다. 이메일로 6자리 코드를 받습니다.',
      'tip.devVerify': '이메일로 로그인\n받은 6자리 코드로 로그인합니다. 시험 서버 전용입니다.',
      'tip.back': '뒤로\n다른 계정으로 다시 로그인합니다.',
      'tip.otp': '확인 (Enter)\nOTP 앱에 보이는 6자리를 넣고 누릅니다. 맞으면 8시간 동안 관리자 화면을 씁니다.',
      'tip.server': '서버 주소\n관리할 나도 서버 주소를 바꿉니다. 보통은 그대로 둡니다.',
      'tip.google': '구글로 로그인\n관리자 명단에 있는 구글 계정만 들어올 수 있습니다.',
      'tip.settings': '설정\n언어, 말풍선 켜기·끄기, 서버 주소를 바꿉니다.',
      'tip.me': '내 계정\n로그인한 관리자와 역할을 보고, 로그아웃합니다.',
      'tip.nav.dash': '대시보드\n가입·결제·크레딧 사용·AI 원가·정책 거절·오류를 한눈에 봅니다.',
      'tip.nav.users': '회원\n이메일 일부로 찾고, 요금제·크레딧·멈춤을 봅니다. 크레딧 조정과 멈춤 풀기를 합니다.',
      'tip.nav.passes': '이용권\n이용권 코드를 발행하고, 목록을 보고, 취소합니다.',
      'tip.nav.orders': '결제\n결제 목록을 보고, 7일 안의 결제를 환불합니다.',
      'tip.nav.settle': '작가 정산\n기간별 작가 몫을 봅니다. 19세는 5:5, 일반은 70%(신규 1년 80%).',
      'tip.nav.pub': '나도컷 게시\n최근 올라온 작품·화를 보고, 신고된 것을 막거나 풉니다.',
      'tip.nav.funds': '외부 AI 잔액\nAnthropic·fal·WaveSpeed 잔액과 경고를 봅니다. 키 값은 나오지 않습니다.',
      'tip.nav.apps': '앱 새 판\n태블릿·PC 앱 사용자에게 띄울 새 판 알림을 보고 고칩니다. 고치기는 대표만.',
      'nav.apps': '앱 새 판', 'ap.note': '앱을 켤 때 여기 빌드 번호가 앱의 빌드 번호보다 크면 [받기] 알림이 뜹니다. 빌드 번호 0 = 알림 없음. 받는 주소를 비우면 서버의 기본 내려받기 주소를 씁니다. 새 판 파일을 먼저 올린 뒤 고치세요.',
      'ap.staff': '직원은 보기만 할 수 있습니다. 바꾸기는 대표가 합니다.', 'ap.app.tablet': '안드로이드 태블릿', 'ap.app.pc': '윈도우 PC',
      'th.app': '앱', 'th.version': '판', 'th.code': '빌드 번호', 'th.url': '받는 주소', 'th.notes': '알림 글', 'th.force': '꼭 받기',
      'tipth.code': '빌드 번호\n앱 안의 빌드 번호(정수)와 비교합니다. 이 값이 더 크면 새 판 알림이 뜹니다. 0이면 알림 없음.', 'tipth.force': '꼭 받기\n예: 앱을 켜면 [나중에] 없이 받기 창이 뜹니다. 큰 버그·보안 고침일 때만.',
      'btn.apEdit': '고치기', 'tip.apEdit': '고치기\n이 앱의 새 판 번호·받는 주소·알림 글을 바꿉니다. 저장하면 1분 안에 앱들이 새 값을 봅니다.',
      'ap.title': '{app} 새 판', 'ap.version': '판 이름 (예: 1.0.2)', 'ap.code': '빌드 번호 (정수, 0 = 알림 없음)', 'ap.url': '받는 주소 (https, 나도·GitHub 주소만. 비우면 기본 내려받기 주소)', 'ap.notes': '알림 글 (한국어)', 'ap.notesEn': '알림 글 (영어)', 'ap.force': '꼭 받아야 하는 판 (모두에게 [나중에] 없이 띄움)',
      'ap.forceMsg': '{app} {v}을(를) 모든 사용자가 꼭 받아야 하는 판으로 정합니다. 앱을 켜면 [나중에] 없이 받기 창이 뜹니다. 큰 버그·보안 고침일 때만 쓰세요.', 'ap.forceOk': '꼭 받기로 정하기',
      'act.POST /v1/admin/app-latest': '앱 새 판 바꾸기',
      'tip.nav.notices': '공지\n나도툴·나도컷에 보일 공지를 쓰고 고칩니다.',
      'tip.nav.log': '기록\n관리자 행동 기록(지울 수 없음)과 서버 오류를 봅니다.',
      'tip.search': '찾기 (Enter)\n이메일 일부나 계정 번호로 찾습니다. 비우면 최근 가입 50명.',
      'tip.searchBox': '검색어\n이메일 일부(예: kim) 또는 계정 번호(u_로 시작).',
      'tip.reveal': '전체 이메일 보기\n가린 이메일을 모두 보여 줍니다. 누가 언제 봤는지 기록에 남습니다.',
      'tip.adjust': '크레딧 조정\n크레딧을 더하거나(+) 뺍니다(-). 사유를 꼭 씁니다. 대표만 할 수 있습니다.',
      'tip.unsuspend': '멈춤 풀기\n정책 거절이 쌓여 멈춘 그림·영상 기능을 바로 풉니다. 거절 기록은 남습니다.',
      'tip.issue': '이용권 발행\n행사·베타테스터용 자유이용권, 기간권, 평생권, 대표 무제한권 코드를 만듭니다. 용도를 고르면 칸이 채워집니다. 코드 원문은 한 번만 보입니다.',
      'tip.extend': '기한 늘리기\n안 쓴 이용권의 코드를 넣어야 하는 기한을 발행일부터 다시 정합니다(최대 5년). 기간권은 쓸 수 있는 날도 바꿀 수 있고, 이미 쓰는 기간권은 받은 날부터 다시 계산합니다. 대표만 할 수 있습니다.',
      'x.ids': '이용권 번호 (띄어쓰기로 구분, 기본은 안 쓴 것 모두. 쓰는 중인 기간권도 넣을 수 있음)', 'x.redeem': '코드를 넣어야 하는 기한 (발행일부터 며칠, 최대 1827 = 5년)', 'x.days': '기간권의 쓸 수 있는 날 (비우면 그대로, 최대 1827. 쓰는 중이면 받은 날부터)', 'x.done': '{n}개의 기한을 늘렸습니다.', 'x.skip': '그대로 둔 것 {n}개 (취소됨, 없는 번호, 쓸 수 있는 날 없이 고른 쓰는 중 이용권)',
      'tip.assign': '계정에 붙이기\n발행한 코드를 그 구글 계정에 바로 넣어 줍니다. 그 계정이 한 번 로그인했어야 합니다.',
      'tip.revoke': '취소\n안 쓴 코드는 못 쓰게, 쓰는 중인 이용권은 바로 끝냅니다.',
      'tip.refund': '환불\n결제하고 7일 안이면 쓴 크레딧 값만 빼고 돌려줍니다. 사유를 꼭 씁니다.',
      'tip.status': '상태로 거르기\n결제됨·환불됨·실패만 골라 봅니다.',
      'tip.month': '달 고르기\n볼 달을 고릅니다.',
      'tip.view': '보기\n고른 달의 내용을 불러옵니다.',
      'tip.csv': 'CSV 내려받기\n지금 보이는 정산 표를 엑셀에서 열 수 있는 파일로 받습니다.',
      'tip.block': '막기\n이 작품(또는 화)을 독자에게 안 보이게 합니다. 사유를 꼭 씁니다.',
      'tip.unblock': '풀기\n막은 작품(또는 화)을 다시 보이게 합니다.',
      'tip.setFunds': '충전액 적기\n업체에 충전한 뒤 지금 잔액(달러)을 적습니다. 그 뒤로는 쓴 원가를 빼서 추정합니다.',
      'tip.newNotice': '새 공지\n나도툴·나도컷에 보일 공지를 씁니다.',
      'tip.edit': '고치기\n이 공지를 고치거나 숨깁니다.',
      'tip.reload': '새로 고침\n이 화면의 내용을 다시 불러옵니다.',
      'tip.ok': '확인 (Enter)\n이대로 진행합니다.',
      'tip.cancel': '닫기 (Esc)\n아무것도 바꾸지 않고 닫습니다.',
      'tip.copy': '복사\n코드를 모두 클립보드에 복사합니다.',
      'tip.logout': '로그아웃\n관리자 세션을 끝냅니다.',
      'tip.more': '더 보기\n이 회원의 자세한 기록을 봅니다.',
      'tip.lang': '언어\n화면 글자를 한국어·영어로 바꿉니다.',
      'tip.tips': '말풍선\n버튼에 마우스를 올리면 나오는 설명을 켜거나 끕니다.',
      'tip.apiBox': '서버 주소\n예: https://nado-api.atr2023korea.workers.dev',
      'btn.fees': '수수료 맞추기', 'tip.fees': '수수료 맞추기\n결제사(포트원·토스) 정산 자료의 실제 수수료로 독자 포인트 충전 기록을 고칩니다. 작가 몫 차이는 고친 날이 든 정산에 더해집니다. 대표만 할 수 있습니다.',
      'fe.items': '정산 자료 (한 줄에 주문 번호, 수수료(원). 엑셀에서 두 칸을 복사해 붙여도 됨)', 'fe.reason': '사유 (예: 12월 토스 정산서)', 'fe.confirm': '{n}건의 수수료를 정산 자료 값으로 고칩니다. 되돌리려면 다시 맞춰야 합니다.', 'fe.bad': '{line}번째 줄을 읽을 수 없습니다. "주문 번호, 수수료(원)" 모양으로 적어 주세요.', 'fe.done': '고침 {a}건, 같음 {b}건, 못 찾음 {c}건', 'fe.missing': '못 찾은 주문 번호: {list}',
      'nav.pricing': '요금제', 'tip.nav.pricing': '요금제\n요금제·추가 크레딧의 값과 판매 여부를 봅니다. 대표는 고칠 수 있고, 저장하면 홈페이지 요금 안내에 바로 나옵니다.',
      'btn.prSave': '바꾼 값 저장', 'tip.prSave': '바꾼 값 저장\n고친 칸만 모아 "바뀌는 것 비교" 창을 띄웁니다. 사유를 적고 확인하면 저장되고 홈페이지에 바로 반영됩니다. 대표만 할 수 있습니다.',
      'pr.plans': '요금제', 'pr.packs': '추가 크레딧 묶음', 'pr.none': '바뀐 칸이 없습니다.', 'pr.cmp': '바뀌는 것 비교', 'pr.cmpMsg': '아래 값으로 바꿉니다. 홈페이지 요금 안내에 바로 나옵니다.\n이미 구독 중인 사람은 다음 결제일부터 새 값이 적용됩니다(올린 요금은 30일 전 안내와 동의가 필요).', 'pr.reason': '바꾸는 사유', 'pr.done': '{n}칸을 바꿨습니다.',
      'pr.unlinked': '주의: 결제 서버가 아직 이 값을 쓰지 않습니다. 지금 요금을 바꾸면 홈페이지 안내와 실제 결제 금액이 달라집니다.', 'pr.changed': '마지막으로 바꾼 때: {t}', 'pr.base': '기본값 {v}',
      'pr.col.item': '항목', 'pr.col.from': '지금', 'pr.col.to': '바뀐 뒤', 'pr.yes': '판매', 'pr.no': '판매 안 함',
      'th.plan2': '요금제', 'th.sale': '판매', 'th.krwM': '요금(원)', 'th.mcred': '월 크레딧', 'th.trial': '가입 체험 크레딧', 'th.allow': '한도(크레딧)', 'th.eps': '편수', 'th.cloud': '클라우드 용량', 'th.pcred': '크레딧', 'th.pkrw': '값(원)',
      'tipth.sale': '판매\n켜면 홈페이지·결제 화면에서 새로 가입할 수 있습니다. 끄면 이미 가입한 사람만 그대로 씁니다.', 'tipth.krwM': '요금(원)\n부가세를 포함한 한 달(30일) 값입니다.', 'tipth.mcred': '월 크레딧\n결제할 때마다 주는 크레딧입니다.', 'tipth.allow': '한도(크레딧)\n헤비 업로더가 하루 또는 한 주마다 받는 크레딧입니다. 남은 것은 넘어가지 않습니다.', 'tipth.eps': '편수\n한도로 만들 수 있는 편수(안내용)입니다.', 'tipth.cloud': '클라우드 용량\n나도 클라우드 저장 용량 등급입니다 (무료 1GB·기본 20GB·크리에이터 100GB·스튜디오 500GB).',
      'tip.prInput': '{name}\n{base}. 숫자를 고친 뒤 [바꾼 값 저장]을 누르세요.', 'tip.prSale': '판매\n켜면 새로 가입할 수 있습니다. 고친 뒤 [바꾼 값 저장]을 누르세요.',
      'per.month': '월', 'per.week': '주', 'per.day': '하루', 'cl.free': '무료 1GB', 'cl.basic': '기본 20GB', 'cl.creator': '크리에이터 100GB', 'cl.studio': '스튜디오 500GB',
      'pl.free': '무료', 'pl.basic': '기본', 'pl.webtoon_w1': '웹툰 주 1편', 'pl.webtoon_d1': '웹툰 하루 1편', 'pl.webtoon_d5': '웹툰 하루 5편', 'pl.webtoon_d10': '웹툰 하루 10편', 'pl.video_w1': '영상 주 1편', 'pl.video_d1': '영상 하루 1편', 'pl.video_d5': '영상 하루 5편', 'pl.video_d10': '영상 하루 10편', 'pl.pass': '이용권 전용', 'pl.creator': '크리에이터 (예전)', 'pl.studio': '스튜디오 (예전)', 'pl.pack100': '추가 100 크레딧', 'pl.pack500': '추가 500 크레딧',
      'fd.sale': '판매', 'fd.krw': '요금', 'fd.monthlyCredits': '월 크레딧', 'fd.trialCredits': '가입 체험 크레딧', 'fd.allowance': '한도', 'fd.episodes': '편수', 'fd.cloud': '클라우드 용량', 'fd.credits': '크레딧',
      'nav.dash': '대시보드', 'nav.users': '회원', 'nav.passes': '이용권', 'nav.orders': '결제', 'nav.settle': '작가 정산', 'nav.pub': '나도컷 게시', 'nav.funds': '외부 AI 잔액', 'nav.notices': '공지', 'nav.log': '기록',
      'dash.users': '회원', 'dash.usersSub': '7일 {a} · 30일 {b} 가입', 'dash.paying': '유료 구독', 'dash.payingSub': '이용권 {a}명', 'dash.paid': '{m} 결제', 'dash.paidSub': '{n}건', 'dash.refund': '{m} 환불', 'dash.refundSub': '{n}건',
      'dash.credits': '크레딧 사용', 'dash.creditsSub': '오늘 {a}', 'dash.ai': 'AI 원가 30일', 'dash.aiSub': 'Anthropic {a} · fal {b} · WaveSpeed {c}', 'dash.rejects': '정책 거절 24시간', 'dash.rejectsSub': '멈춘 계정 {a}', 'dash.funds': '잔액 경고 3일', 'dash.errors': '서버 오류 24시간',
      'th.id': '계정 번호', 'th.email': '이메일', 'th.plan': '요금제', 'th.periodEnd': '기간 끝', 'th.credits': '크레딧', 'th.pass': '이용권', 'th.sub': '구독', 'th.suspended': '멈춤', 'th.created': '가입일', 'th.issued': '발행일',
      'lk.grant': '가입 선물', 'lk.trial': '체험 크레딧', 'lk.allowance': '요금제 크레딧', 'lk.allowance_end': '기간 끝 소멸', 'lk.hold': 'AI 사용 예약', 'lk.settle': 'AI 사용 확정', 'lk.refund': 'AI 실패 돌려줌', 'lk.admin_adjust': '관리자 조정', 'lk.pack': '추가 크레딧', 'lk.pass': '이용권 크레딧', 'lk.pass_refill': '이용권 채움', 'lk.pass_end': '이용권 끝', 'lk.pay_refund': '결제 환불',
      'tk.text': '글 AI', 'tk.image': '그림 AI', 'tk.video': '영상 AI', 'tk.admin': '관리자', 'tk.signup': '가입', 'tk.free': '무료', 'tk.pass_days': '기간권', 'prod.points': '독자 포인트 {n}', 'prod.pass': '기간 이용권', 'sub.active': '구독 중', 'sub.past_due': '결제 밀림', 'sub.canceled': '해지됨', 'sub.cancel': '해지 예약', 'sub.ended': '끝남',
      'th.at': '때', 'th.kind': '종류', 'th.amount': '양', 'th.task': '작업', 'th.note': '메모', 'th.product': '상품', 'th.krw': '금액(원)', 'th.status': '상태', 'th.refund': '환불액', 'th.reason': '사유', 'th.by': '누가 막음',
      'th.passId': '번호', 'th.tail': '끝 4글자', 'th.days': '일수', 'th.redeemBy': '넣는 기한', 'th.usedBy': '쓴 계정', 'th.action': '할 일',
      'th.author': '작가', 'th.net': '순매출(원)', 'th.share': '작가 몫(원)', 'th.adult': '19세 몫(원)',
      'th.work': '작품', 'th.title': '제목', 'th.pen': '필명', 'th.rating': '등급', 'th.eps': '화',
      'th.provider': '업체', 'th.usd': '잔액($)', 'th.source': '잔액 출처', 'th.avg': '3일 평균($)', 'th.need': '필요액($)',
      'th.site': '사이트', 'th.pinned': '맨 위', 'th.hidden': '숨김', 'th.actor': '누가', 'th.target': '대상', 'th.path': '주소', 'th.msg': '이유',
      'tipth.id': '계정 번호\n계정을 드러내지 않는 번호입니다. 검색칸에 넣으면 그 계정을 찾습니다.',
      'tipth.email': '이메일\n개인 정보 보호를 위해 가려서 보여 줍니다.',
      'tipth.credits': '크레딧\n지금 남은 크레딧입니다.',
      'tipth.suspended': '멈춤\n정책 거절이 하루 3번 쌓이면 그림·영상이 멈춥니다. 풀리는 때를 보여 줍니다.',
      'th.storage': '클라우드', 'tipth.storage': '클라우드\n나도 클라우드에 쓴 양 / 요금제 용량입니다. 90%를 넘으면 빨갛게 보입니다.',
      'dash.storage': '클라우드 쓴 양', 'dash.storageSub': '90% 넘은 계정 {a}',
      'tipth.status': '상태\n결제됨·환불됨·실패 등.',
      'tipth.share': '작가 몫\n순매출 × 비율(19세 5:5, 일반 70%, 신규 1년 80%). 차지백은 뺍니다.',
      'tipth.source': '잔액 출처\nAPI = 업체가 알려 준 실제 잔액, 추정 = 적어 둔 충전액 − 그 뒤 쓴 원가.',
      'tipth.generic': '{name}\n이 칸의 값입니다.',
      'u.detail': '회원 자세히', 'u.devices': '로그인 기기', 'u.rejects': '최근 24시간 거절', 'u.ledger': '크레딧 장부 (최근 50줄)', 'u.orders': '결제', 'u.policy': '정책 거절 기록 (원문 없음)', 'u.full': '전체 이메일',
      'u.none': '찾은 회원이 없습니다.', 'u.searchPh': '이메일 일부 또는 계정 번호',
      'adj.title': '크레딧 조정', 'adj.amount': '더할 크레딧 (빼려면 -)', 'adj.reason': '사유 (회원에게는 보이지 않음)', 'adj.confirm': '{id} 계정의 크레딧을 {n} 조정합니다.',
      'uns.title': '멈춤 풀기', 'uns.reason': '사유 (예: 오탐)',
      'btn.hold': '계정 멈추기', 'btn.unhold': '계정 멈춤 풀기', 'tip.hold': '계정 멈추기\n이 계정의 그림·영상·익힘 기능을 관리자가 직접 멈춥니다. 기간(일)과 사유를 적습니다. 0일이면 풀 때까지 멈춥니다. 글 AI·클라우드는 그대로 씁니다.', 'tip.unhold': '계정 멈춤 풀기\n관리자가 멈춘 그림·영상·익힘 기능을 바로 풉니다. 사유를 적습니다.',
      'hold.title': '계정 멈추기', 'hold.days': '기간 (일, 0이면 풀 때까지)', 'hold.reason': '사유 (예: 신고 확인 중)', 'hold.confirm': '{id} 계정의 그림·영상·익힘을 {d} 멈춥니다. 회원에게는 운영팀이 잠시 멈췄다는 안내가 나갑니다.', 'hold.forever': '풀 때까지', 'hold.days2': '{n}일 동안', 'unhold.reason': '사유 (예: 확인 끝)', 'u.held': '관리자 멈춤', 'u.heldForever': '풀 때까지',
      'reveal.title': '전체 이메일 보기', 'reveal.msg': '가린 이메일을 모두 보여 줍니다. 이 열람은 관리자 기록에 남습니다.',
      'p.type': '종류', 'p.type.lifetime': '평생권', 'p.type.days': '기간권', 'p.type.owner': '대표 무제한권', 'p.type.free': '자유이용권', 'p.count': '개수 (1~50)', 'p.days': '쓸 수 있는 날 (기간권·자유이용권, 자유이용권은 0 = 끝 없음)',
      'p.preset': '용도', 'p.preset.custom': '직접 고르기', 'p.preset.event': '행사 체험 — 기간권 3일 · 300 크레딧', 'p.preset.eventFree': '행사 자유이용권 — 1일 · 하루 500 크레딧까지', 'p.preset.beta': '베타테스터 — 자유이용권 30일 · 하루 1,000 크레딧까지',
      'p.presetHint': '고르면 아래 칸이 알맞게 채워집니다. 채운 뒤에도 고칠 수 있습니다.', 'p.plan': '요금제 (쓸 수 있는 기능)', 'p.planHint': '이용권 전용: 모든 글·그림·영상 AI. 기본: 글·그림 AI만 (영상 없음).',
      'p.daily': '하루 크레딧 한도 (자유이용권, 0 = 한도 없음)', 'p.dailyHint': '자유이용권은 크레딧이 줄지 않고 다시 채워집니다. 한도를 두면 하루에 그만큼 쓰면 다음 날까지 멈춥니다. 하루 원가 약 5만 원을 넘게 쓰면 관리자에게 알림이 갑니다.',
      'p.unlimited': '무제한', 'p.dailyCell': '무제한 (하루 {n})', 'p.noEnd': '끝 없음', 'p.credits': '크레딧 (비우면 기본값)', 'p.redeem': '코드를 넣어야 하는 기한(일)', 'p.note': '메모 (예: 회사 작가)',
      'p.result': '발행한 코드', 'p.resultMsg': '코드 원문은 지금 한 번만 보입니다. 복사해서 받을 사람에게 전하세요.', 'p.code': '이용권 코드', 'p.email': '받을 사람 구글 이메일',
      'p.revokeMsg': '{id} 이용권을 취소합니다. 쓰는 중이면 바로 끝나고 남은 이용권 크레딧은 사라집니다.',
      'st.ready': '안 씀', 'st.used': '사용 중', 'st.revoked': '취소됨', 'st.expired': '기한 지남', 'st.paid': '결제됨', 'st.refunded': '환불됨', 'st.failed': '실패', 'st.all': '전체',
      'o.refundMsg': '{id} 결제({krw}원)를 환불합니다. 7일 안이면 쓴 크레딧 값만 빼고 돌려줍니다. 되돌릴 수 없습니다.', 'o.reason': '환불 사유', 'o.done': '{krw}원을 환불했습니다.',
      's.note': '19세 작품은 작가와 회사가 순매출을 5:5로 나눕니다. 일반은 70%, 신규 1년은 80%. 송금은 은행에서 따로 합니다.', 's.none': '이 기간에 정산할 것이 없습니다.',
      'pub.none': '최근 올라온 작품이 없습니다.', 'pub.blockMsg': '{t}을(를) 독자에게 안 보이게 합니다.', 'pub.unblockMsg': '{t}을(를) 다시 보이게 합니다.', 'pub.reason': '사유 (예: 신고 처리)', 'pub.ep': '화 번호 (비우면 작품 전체)', 'pub.epBlocked': '{n} 막음',
      'th.medium': '매체', 'med.webtoon': '웹툰', 'med.novel': '소설', 'med.video': '영상', 'rate.all': '전체', 'rate.12': '12세', 'rate.15': '15세', 'rate.19': '19세', 'pst.live': '공개', 'pst.blocked': '막음', 'pst.review': '검토 대기',
      'btn.approve': '승인', 'tip.approve': '승인\n검토 대기인 작품과 그 화를 독자에게 공개합니다. 막은 화는 그대로 막혀 있습니다.', 'pub.approveMsg': '{t}을(를) 검토했고 독자에게 공개합니다. 막은 화는 그대로 둡니다.', 'pub.approveReason': '검토 승인',
      'pub.reviewN': '검토 대기 {n}개 — 예전에 막힌 작품이 있는 계정의 새 작품·화는 검토 뒤 공개됩니다. 내용을 보고 [승인]을 누르세요.', 'pub.epReview': '{n} 검토 대기',
      'tipth.pubStatus': '상태\n공개: 독자에게 보입니다. 검토 대기: 운영자가 [승인]해야 보입니다. 막음: 운영자가 작품 전체를 막아 안 보입니다.', 'tipth.pubEps': '화\n올라온 화 번호입니다. 빨간 "막음"은 그 화 하나만 막은 것, 파란 "검토 대기"는 [승인]을 기다리는 화입니다.', 'tipth.passStatus': '상태\n안 씀·사용 중·취소됨·기한 지남.',
      'f.note': '키 값은 이 화면과 서버 응답 어디에도 나오지 않습니다. 충전은 각 업체 사이트에서 합니다.', 'f.provider': '업체', 'f.usd': '지금 잔액 (달러)', 'f.api': 'API', 'f.estimate': '추정', 'f.unknown': '모름', 'f.low': '부족', 'f.okay': '충분', 'f.alerts': '최근 알림',
      'n.title': '제목', 'n.body': '내용', 'n.site': '보일 곳', 'n.site.all': '나도툴·나도컷', 'n.site.nadotool': '나도툴', 'n.site.nadocut': '나도컷', 'n.pinned': '맨 위에 고정', 'n.hidden': '숨기기', 'n.none': '공지가 없습니다.',
      'log.admin': '관리자 행동 기록 (지울 수 없음)', 'log.errors': '서버 오류 (최근 200개)', 'log.none': '기록이 없습니다.',
      'act.login': '로그인', 'act.logout': '로그아웃', 'act.login_bad_otp': 'OTP 틀림', 'act.login_denied': '명단에 없는 계정', 'act.reveal_email': '이메일 열람', 'act.credits': '크레딧 조정', 'act.unsuspend': '멈춤 풀기', 'act.hold': '계정 멈추기', 'act.POST /v1/admin/funds': '충전액 적기', 'act.POST /v1/admin/passes': '이용권 발행', 'act.POST /v1/admin/passes/assign': '이용권 계정에 붙이기', 'act.POST /v1/admin/passes/revoke': '이용권 취소', 'act.POST /v1/admin/pay/renew': '정기 결제 돌리기', 'act.POST /v1/admin/rejects/clear': '멈춤 풀기 (예전 주소)', 'act.login_denied': '관리자 아님 (로그인 거절)', 'act.unhold': '계정 멈춤 풀기', 'act.refund': '환불', 'act.chargeback': '차지백', 'act.notice_new': '공지 쓰기', 'act.notice_edit': '공지 고치기', 'act.pub_block': '게시 막기', 'act.pub_unblock': '게시 풀기', 'act.pass_extend': '이용권 기한 늘리기', 'act.pricing': '요금제 바꾸기', 'act.point_fees': '포인트 수수료 맞추기',
      'set.title': '설정', 'set.lang': '언어', 'set.tips': '말풍선 보이기', 'set.api': '서버 주소',
      'me.title': '내 계정', 'me.role.owner': '대표(모든 관리)', 'me.role.staff': '직원(보기·게시·멈춤 풀기·공지)', 'me.until': '{t}까지',
      'yes': '예', 'no': '아니요', 'none': '없음', 'copied': '복사했습니다.', 'saved': '저장했습니다.', 'loading': '불러오는 중…',
      'bar.online': '지금 접속', 'bar.onlineV': '{n}명', 'bar.authors': '작가 수익', 'bar.authorsV': '이번 달 {m}원 · 누적 {t}원', 'bar.dl': '내려받기', 'bar.dlV': '{t}회 · 이번 달 {m}회', 'bar.top': '가장 많이 받은 나라', 'bar.topV': '{c} {n}회', 'bar.none': '아직 없음',
      'tip.bar.online': '지금 접속\n최근 5분 안에 나도 서버를 쓴 계정 수입니다. 서버 메모리에서만 세고 저장하지 않습니다.',
      'tip.bar.authors': '작가 수익\n나도컷 독자 포인트로 작가에게 돌아갈 몫입니다(19세 5:5, 일반 70%, 신규 1년 80%, 차지백 뺌).',
      'tip.bar.dl': '내려받기\n나도보드·스킬·설치판을 내려받은 횟수입니다. 나라 단위로만 세고 IP는 저장하지 않습니다.',
      'tip.bar.top': '가장 많이 받은 나라\n내려받기가 가장 많은 나라입니다. 대시보드에 나라별 막대가 있습니다.',
      'dl.countries': '나라별 내려받기', 'dl.products': '제품별 내려받기', 'dl.none': '아직 내려받기 기록이 없습니다.', 'dl.zz': '모름',
      'dl.p.board-html': '나도보드 (웹 파일)', 'dl.p.board-zip': '나도보드 묶음', 'dl.p.skill': '나도콘티 스킬', 'dl.p.pc': 'PC 설치판', 'dl.p.tablet': '태블릿 앱', 'dl.p.memo': '나도메모',
      'g.left': '남음', 'g.of': '기준 {b}의 {p}%', 'g.expiring': '그중 {u}는 {d}에 사라짐', 'g.gone': '기한 지난 몫 {u} 빠짐', 'g.topup': '충전하러 가기', 'g.unknownMsg': '잔액을 모릅니다. 충전한 뒤 [충전액 적기]로 적어 주세요.', 'g.lowMsg': '부족: 3일치 또는 $20 아래',
      'tip.topup': '충전하러 가기\n이 업체의 결제(충전) 페이지를 새 창으로 엽니다. 충전한 뒤 [충전액 적기]로 지금 잔액을 적으면 게이지가 맞춰집니다.',
      'tip.gauge': '잔액 게이지\n원은 기준(마지막 충전 뒤 가장 많았던 잔액) 대비 남은 비율입니다. 빨간색이면 곧 바닥납니다.',
      'f.expUsd': '그중 기한 있는 몫 (달러, 없으면 비움)', 'f.expAt': '그 몫이 사라지는 날',
      'err.title': '되지 않았습니다', 'err.net': '서버에 연결하지 못했습니다. 인터넷과 서버 주소를 확인해 주세요.', 'err.session': '관리자 세션이 끝났습니다. 다시 로그인해 주세요.',
      'err.pay_failed': '결제사에서 처리하지 못했습니다. 결제사(포트원) 관리 화면에서 이 결제의 상태를 확인해 주세요. 나도 쪽 기록은 바뀌지 않았습니다.', 'err.refund_late': '결제하고 7일이 지나 환불할 수 없습니다. 해지만 됩니다(이번 기간은 끝까지 씀).', 'err.not_ready': '이 서버에는 이 기능이 아직 연결되지 않았습니다.',
      'err.forbidden': '이 일을 할 권한이 없습니다. 대표(owner)만 할 수 있거나, 관리자 명단에 없는 계정입니다.', 'err.bad_code': 'OTP 6자리가 맞지 않습니다. 앱의 새 숫자로 다시 넣어 주세요.', 'err.wait': '너무 많이 틀렸습니다. 15분 뒤에 다시 해 주세요.',
      'err.bad_request': '넣은 값이 올바르지 않습니다. 빈 칸과 숫자 범위를 확인해 주세요.', 'err.not_found': '찾을 수 없습니다.', 'err.google': '구글 로그인을 불러오지 못했습니다. 이 주소가 구글 로그인에 등록되었는지 확인해 주세요.', 'err.required': '{f} 칸을 채워 주세요.',
    },
    en: {
      'app.title': 'Nado Admin', 'app.nav': 'Admin menu',
      'login.lead': 'Sign in with a Google account on the admin list, then enter the 6 digits from your phone OTP app.',
      'login.devEmail': 'Test server: email', 'login.devCode': 'The 6-digit code you got', 'login.otp': '6 digits from the OTP app', 'login.as': 'Signed in as {e}.',
      'btn.devSend': 'Get code', 'btn.devVerify': 'Sign in with email', 'btn.back': 'Back', 'btn.otp': 'Confirm', 'btn.server': 'Server address',
      'btn.settings': 'Settings', 'btn.search': 'Search', 'btn.reveal': 'Show full email', 'btn.adjust': 'Adjust credits', 'btn.unsuspend': 'Lift suspension',
      'btn.extend': 'Extend deadline', 'btn.issue': 'Issue passes', 'btn.assign': 'Attach to account', 'btn.revoke': 'Revoke', 'btn.refund': 'Refund', 'btn.view': 'View', 'btn.csv': 'Download CSV',
      'btn.block': 'Block', 'btn.unblock': 'Unblock', 'btn.setFunds': 'Record top-up', 'btn.newNotice': 'New notice', 'btn.edit': 'Edit', 'btn.reload': 'Reload',
      'btn.ok': 'OK', 'btn.cancel': 'Close', 'btn.copy': 'Copy', 'btn.logout': 'Sign out', 'btn.close': 'Close', 'btn.more': 'More',
      'tip.devSend': 'Get code\nOnly on a test server (your computer). Sends a 6-digit code to the email.',
      'tip.devVerify': 'Sign in with email\nSign in with the 6-digit code. Test server only.',
      'tip.back': 'Back\nSign in again with another account.',
      'tip.otp': 'Confirm (Enter)\nEnter the 6 digits shown in the OTP app. If correct, you can use the admin page for 8 hours.',
      'tip.server': 'Server address\nChange the Nado server to manage. Usually leave it as is.',
      'tip.google': 'Sign in with Google\nOnly Google accounts on the admin list can enter.',
      'tip.settings': 'Settings\nChange language, tooltips on/off and the server address.',
      'tip.me': 'My account\nSee the signed-in admin and role, and sign out.',
      'tip.nav.dash': 'Dashboard\nSign-ups, payments, credit use, AI cost, policy rejections and errors at a glance.',
      'tip.nav.users': 'Members\nFind by part of an email; see plan, credits and suspension. Adjust credits and lift suspensions.',
      'tip.nav.passes': 'Passes\nIssue pass codes, see the list and revoke.',
      'tip.nav.orders': 'Payments\nSee payments and refund those within 7 days.',
      'tip.nav.settle': 'Author payouts\nAuthor shares by period. Adult 50:50, general 70% (80% in the first year).',
      'tip.nav.pub': 'NadoCut posts\nSee recently posted works and episodes; block or unblock reported ones.',
      'tip.nav.funds': 'AI provider balances\nAnthropic, fal and WaveSpeed balances and warnings. Key values never appear.',
      'tip.nav.apps': 'App updates\nSee and edit the new-version notice shown to tablet and PC app users. Only the owner can edit.',
      'nav.apps': 'App updates', 'ap.note': 'When the app starts, if the build number here is higher than the app’s own, a [Get it] notice appears. Build 0 = no notice. If the download address is empty, the server’s default download address is used. Upload the new file first, then edit.',
      'ap.staff': 'Staff can only view. The owner makes changes.', 'ap.app.tablet': 'Android tablet', 'ap.app.pc': 'Windows PC',
      'th.app': 'App', 'th.version': 'Version', 'th.code': 'Build no.', 'th.url': 'Download address', 'th.notes': 'Notice text', 'th.force': 'Required',
      'tipth.code': 'Build no.\nCompared with the build number (integer) inside the app. If this is higher, the update notice appears. 0 = no notice.', 'tipth.force': 'Required\nYes: when the app starts, the download window appears without [Later]. Only for serious bug or security fixes.',
      'btn.apEdit': 'Edit', 'tip.apEdit': 'Edit\nChange this app’s new version number, download address and notice text. Apps see the new values within a minute of saving.',
      'ap.title': '{app} new version', 'ap.version': 'Version name (e.g. 1.0.2)', 'ap.code': 'Build no. (integer, 0 = no notice)', 'ap.url': 'Download address (https, Nado or GitHub only; empty = default download address)', 'ap.notes': 'Notice text (Korean)', 'ap.notesEn': 'Notice text (English)', 'ap.force': 'Required version (shown to everyone without [Later])',
      'ap.forceMsg': 'Make {app} {v} a version every user must get. When the app starts, the download window appears without [Later]. Use only for serious bug or security fixes.', 'ap.forceOk': 'Make it required',
      'act.POST /v1/admin/app-latest': 'Changed app update',
      'tip.nav.notices': 'Notices\nWrite and edit notices shown on NadoTool and NadoCut.',
      'tip.nav.log': 'Logs\nAdmin action log (cannot be deleted) and server errors.',
      'tip.search': 'Search (Enter)\nFind by part of an email or account number. Empty shows the latest 50 sign-ups.',
      'tip.searchBox': 'Search text\nPart of an email (e.g. kim) or an account number (starts with u_).',
      'tip.reveal': 'Show full email\nShows the masked email in full. Who saw it and when is logged.',
      'tip.adjust': 'Adjust credits\nAdd (+) or remove (-) credits. A reason is required. Owner only.',
      'tip.unsuspend': 'Lift suspension\nImmediately lifts the image/video stop caused by repeated policy rejections. The records stay.',
      'tip.issue': 'Issue passes\nCreate free passes for events and beta testers, period, lifetime or owner-unlimited codes. Picking a purpose fills the fields. The code text is shown only once.',
      'tip.extend': 'Extend deadline\nReset the redeem-by date of unused passes, counted from the issue date (up to 5 years). For period passes you can also change the usable days; passes already in use are recalculated from the day they were redeemed. Owner only.',
      'x.ids': 'Pass numbers (space separated; default is all unused. Period passes in use can be added too)', 'x.redeem': 'Days to redeem from the issue date (max 1827 = 5 years)', 'x.days': 'Usable days of period passes (empty = unchanged, max 1827; from the redeem day if in use)', 'x.done': 'Extended {n} passes.', 'x.skip': '{n} left unchanged (revoked, unknown, or in use without usable days)',
      'tip.assign': 'Attach to account\nPut an issued code straight onto that Google account. The account must have signed in once.',
      'tip.revoke': 'Revoke\nUnused codes become unusable; a pass in use ends at once.',
      'tip.refund': 'Refund\nWithin 7 days of payment, refunds minus the value of credits used. A reason is required.',
      'tip.status': 'Filter by status\nShow only paid, refunded or failed.',
      'tip.month': 'Pick a month\nChoose the month to view.',
      'tip.view': 'View\nLoad the chosen month.',
      'tip.csv': 'Download CSV\nSave the payout table shown as a file Excel can open.',
      'tip.block': 'Block\nHide this work (or episode) from readers. A reason is required.',
      'tip.unblock': 'Unblock\nShow a blocked work (or episode) again.',
      'tip.setFunds': 'Record top-up\nAfter topping up with the provider, enter the current balance (USD). Later it is estimated by subtracting cost.',
      'tip.newNotice': 'New notice\nWrite a notice for NadoTool and NadoCut.',
      'tip.edit': 'Edit\nEdit or hide this notice.',
      'tip.reload': 'Reload\nLoad this page again.',
      'tip.ok': 'OK (Enter)\nGo ahead as entered.',
      'tip.cancel': 'Close (Esc)\nClose without changing anything.',
      'tip.copy': 'Copy\nCopy all codes to the clipboard.',
      'tip.logout': 'Sign out\nEnd the admin session.',
      'tip.more': 'More\nSee this member\'s detailed records.',
      'tip.lang': 'Language\nSwitch the page between Korean and English.',
      'tip.tips': 'Tooltips\nTurn the hover explanations on or off.',
      'tip.apiBox': 'Server address\ne.g. https://nado-api.atr2023korea.workers.dev',
      'btn.fees': 'Reconcile fees', 'tip.fees': 'Reconcile fees\nCorrect reader point top-ups with the actual fees from the payment provider (PortOne, Toss) settlement report. The author share difference is added to the payout period that contains the fix. Owner only.',
      'fe.items': 'Settlement data (one per line: order number, fee in KRW. You can paste two columns from Excel)', 'fe.reason': 'Reason (e.g. December Toss report)', 'fe.confirm': 'Set the fee of {n} orders to the settlement values. To undo, reconcile again.', 'fe.bad': 'Cannot read line {line}. Write it as "order number, fee (KRW)".', 'fe.done': 'Fixed {a}, unchanged {b}, not found {c}', 'fe.missing': 'Order numbers not found: {list}',
      'nav.pricing': 'Plans', 'tip.nav.pricing': 'Plans\nSee prices and availability of plans and credit packs. The owner can edit them; saved values show on the homepage pricing right away.',
      'btn.prSave': 'Save changes', 'tip.prSave': 'Save changes\nCollects only the edited cells and opens a "compare changes" window. Enter a reason and confirm to save; the homepage updates right away. Owner only.',
      'pr.plans': 'Plans', 'pr.packs': 'Credit packs', 'pr.none': 'Nothing has changed.', 'pr.cmp': 'Compare changes', 'pr.cmpMsg': 'These values will change. The homepage pricing updates right away.\nExisting subscribers get the new values from their next billing date (a price increase needs 30 days notice and consent).', 'pr.reason': 'Reason for the change', 'pr.done': 'Changed {n} cells.',
      'pr.unlinked': 'Warning: the payment server does not use these values yet. Changing prices now makes the homepage differ from what is actually charged.', 'pr.changed': 'Last changed: {t}', 'pr.base': 'Default {v}',
      'pr.col.item': 'Item', 'pr.col.from': 'Now', 'pr.col.to': 'After', 'pr.yes': 'On sale', 'pr.no': 'Not sold',
      'th.plan2': 'Plan', 'th.sale': 'On sale', 'th.krwM': 'Price (KRW)', 'th.mcred': 'Monthly credits', 'th.trial': 'Sign-up trial credits', 'th.allow': 'Allowance (credits)', 'th.eps': 'Episodes', 'th.cloud': 'Cloud storage', 'th.pcred': 'Credits', 'th.pkrw': 'Price (KRW)',
      'tipth.sale': 'On sale\nWhen on, people can newly sign up on the homepage and checkout. When off, only existing members keep it.', 'tipth.krwM': 'Price (KRW)\nPrice for one month (30 days) including VAT.', 'tipth.mcred': 'Monthly credits\nCredits given on every payment.', 'tipth.allow': 'Allowance (credits)\nCredits heavy uploaders get each day or week. Leftovers do not carry over.', 'tipth.eps': 'Episodes\nEpisodes the allowance covers (for display).', 'tipth.cloud': 'Cloud storage\nNado Cloud storage tier (Free 1GB, Basic 20GB, Creator 100GB, Studio 500GB).',
      'tip.prInput': '{name}\n{base}. Edit the number, then press [Save changes].', 'tip.prSale': 'On sale\nWhen on, people can newly sign up. Press [Save changes] after editing.',
      'per.month': 'Month', 'per.week': 'Week', 'per.day': 'Day', 'cl.free': 'Free 1GB', 'cl.basic': 'Basic 20GB', 'cl.creator': 'Creator 100GB', 'cl.studio': 'Studio 500GB',
      'pl.free': 'Free', 'pl.basic': 'Basic', 'pl.webtoon_w1': 'Webtoon 1 per week', 'pl.webtoon_d1': 'Webtoon 1 per day', 'pl.webtoon_d5': 'Webtoon 5 per day', 'pl.webtoon_d10': 'Webtoon 10 per day', 'pl.video_w1': 'Video 1 per week', 'pl.video_d1': 'Video 1 per day', 'pl.video_d5': 'Video 5 per day', 'pl.video_d10': 'Video 10 per day', 'pl.pass': 'Pass only', 'pl.creator': 'Creator (legacy)', 'pl.studio': 'Studio (legacy)', 'pl.pack100': '100 extra credits', 'pl.pack500': '500 extra credits',
      'fd.sale': 'On sale', 'fd.krw': 'Price', 'fd.monthlyCredits': 'Monthly credits', 'fd.trialCredits': 'Sign-up trial credits', 'fd.allowance': 'Allowance', 'fd.episodes': 'Episodes', 'fd.cloud': 'Cloud storage', 'fd.credits': 'Credits',
      'nav.dash': 'Dashboard', 'nav.users': 'Members', 'nav.passes': 'Passes', 'nav.orders': 'Payments', 'nav.settle': 'Author payouts', 'nav.pub': 'NadoCut posts', 'nav.funds': 'AI balances', 'nav.notices': 'Notices', 'nav.log': 'Logs',
      'dash.users': 'Members', 'dash.usersSub': '{a} in 7 days · {b} in 30 days', 'dash.paying': 'Paid subscribers', 'dash.payingSub': '{a} on passes', 'dash.paid': 'Paid in {m}', 'dash.paidSub': '{n} payments', 'dash.refund': 'Refunded in {m}', 'dash.refundSub': '{n} refunds',
      'dash.credits': 'Credits used', 'dash.creditsSub': 'Today {a}', 'dash.ai': 'AI cost, 30 days', 'dash.aiSub': 'Anthropic {a} · fal {b} · WaveSpeed {c}', 'dash.rejects': 'Policy rejections, 24 h', 'dash.rejectsSub': '{a} suspended', 'dash.funds': 'Balance warnings, 3 days', 'dash.errors': 'Server errors, 24 h',
      'th.id': 'Account no.', 'th.email': 'Email', 'th.plan': 'Plan', 'th.periodEnd': 'Period ends', 'th.credits': 'Credits', 'th.pass': 'Pass', 'th.sub': 'Subscription', 'th.suspended': 'Suspended', 'th.created': 'Joined', 'th.issued': 'Issued',
      'lk.grant': 'Sign-up gift', 'lk.trial': 'Trial credits', 'lk.allowance': 'Plan credits', 'lk.allowance_end': 'Expired at period end', 'lk.hold': 'AI use reserved', 'lk.settle': 'AI use settled', 'lk.refund': 'Returned (AI failed)', 'lk.admin_adjust': 'Admin adjustment', 'lk.pack': 'Extra credits', 'lk.pass': 'Pass credits', 'lk.pass_refill': 'Pass refill', 'lk.pass_end': 'Pass ended', 'lk.pay_refund': 'Payment refund',
      'tk.text': 'Text AI', 'tk.image': 'Image AI', 'tk.video': 'Video AI', 'tk.admin': 'Admin', 'tk.signup': 'Sign-up', 'tk.free': 'Free', 'tk.pass_days': 'Day pass', 'prod.points': 'Reader points {n}', 'prod.pass': 'Day pass', 'sub.active': 'Subscribed', 'sub.past_due': 'Payment overdue', 'sub.canceled': 'Canceled', 'sub.cancel': 'Cancel scheduled', 'sub.ended': 'Ended',
      'th.at': 'When', 'th.kind': 'Kind', 'th.amount': 'Amount', 'th.task': 'Task', 'th.note': 'Note', 'th.product': 'Product', 'th.krw': 'Amount (KRW)', 'th.status': 'Status', 'th.refund': 'Refunded', 'th.reason': 'Reason', 'th.by': 'Blocked by',
      'th.passId': 'No.', 'th.tail': 'Last 4', 'th.days': 'Days', 'th.redeemBy': 'Redeem by', 'th.usedBy': 'Used by', 'th.action': 'Action',
      'th.author': 'Author', 'th.net': 'Net sales (KRW)', 'th.share': 'Author share (KRW)', 'th.adult': 'Adult share (KRW)',
      'th.work': 'Work', 'th.title': 'Title', 'th.pen': 'Pen name', 'th.rating': 'Rating', 'th.eps': 'Episodes',
      'th.provider': 'Provider', 'th.usd': 'Balance ($)', 'th.source': 'Balance source', 'th.avg': '3-day avg ($)', 'th.need': 'Needed ($)',
      'th.site': 'Site', 'th.pinned': 'Pinned', 'th.hidden': 'Hidden', 'th.actor': 'Who', 'th.target': 'Target', 'th.path': 'Address', 'th.msg': 'Reason',
      'tipth.id': 'Account no.\nA number that does not reveal the account. Put it in the search box to find that account.',
      'tipth.email': 'Email\nMasked to protect personal data.',
      'tipth.credits': 'Credits\nCredits left now.',
      'tipth.suspended': 'Suspended\nThree policy rejections in a day stop images and videos. Shows when it lifts.',
      'th.storage': 'Cloud', 'tipth.storage': 'Cloud\nNado Cloud space used / the plan\'s storage. Turns red above 90%.',
      'dash.storage': 'Cloud space used', 'dash.storageSub': '{a} accounts above 90%',
      'tipth.status': 'Status\nPaid, refunded, failed and so on.',
      'tipth.share': 'Author share\nNet sales × rate (adult 50:50, general 70%, 80% in the first year). Chargebacks are subtracted.',
      'tipth.source': 'Balance source\nAPI = actual balance from the provider; estimate = recorded top-up minus cost since.',
      'tipth.generic': '{name}\nThe value in this column.',
      'u.detail': 'Member details', 'u.devices': 'Signed-in devices', 'u.rejects': 'Rejections in 24 h', 'u.ledger': 'Credit ledger (last 50)', 'u.orders': 'Payments', 'u.policy': 'Policy rejections (no prompt text)', 'u.full': 'Full email',
      'u.none': 'No members found.', 'u.searchPh': 'Part of an email or account no.',
      'adj.title': 'Adjust credits', 'adj.amount': 'Credits to add (negative to remove)', 'adj.reason': 'Reason (not shown to the member)', 'adj.confirm': 'Adjust credits of {id} by {n}.',
      'uns.title': 'Lift suspension', 'uns.reason': 'Reason (e.g. false positive)',
      'btn.hold': 'Hold account', 'btn.unhold': 'Release account hold', 'tip.hold': 'Hold account\nAn admin directly stops image, video and Ikhim features for this account. Enter days and a reason. 0 days holds until released. Text AI and cloud keep working.', 'tip.unhold': 'Release account hold\nImmediately releases the image/video/Ikhim hold set by an admin. Enter a reason.',
      'hold.title': 'Hold account', 'hold.days': 'Days (0 = until released)', 'hold.reason': 'Reason (e.g. reviewing a report)', 'hold.confirm': 'Stop images, videos and Ikhim for {id} {d}. The member is told the operations team paused it.', 'hold.forever': 'until released', 'hold.days2': 'for {n} days', 'unhold.reason': 'Reason (e.g. review done)', 'u.held': 'Admin hold', 'u.heldForever': 'Until released',
      'reveal.title': 'Show full email', 'reveal.msg': 'Shows the masked email in full. This viewing is recorded in the admin log.',
      'p.type': 'Type', 'p.type.lifetime': 'Lifetime', 'p.type.days': 'Period', 'p.type.owner': 'Owner unlimited', 'p.type.free': 'Free pass', 'p.count': 'Count (1-50)', 'p.days': 'Days usable (period and free passes; for a free pass 0 = no end)',
      'p.preset': 'Purpose', 'p.preset.custom': 'Choose myself', 'p.preset.event': 'Event trial — period pass, 3 days, 300 credits', 'p.preset.eventFree': 'Event free pass — 1 day, up to 500 credits a day', 'p.preset.beta': 'Beta tester — free pass, 30 days, up to 1,000 credits a day',
      'p.presetHint': 'Picking one fills the fields below. You can still change them.', 'p.plan': 'Plan (features available)', 'p.planHint': 'Pass only: all text, image and video AI. Basic: text and image AI only (no video).',
      'p.daily': 'Daily credit limit (free pass, 0 = no limit)', 'p.dailyHint': 'A free pass never runs out; credits are refilled. With a limit, use stops for the day once that much is used. If one day costs more than about 50,000 KRW, admins are alerted.',
      'p.unlimited': 'Unlimited', 'p.dailyCell': 'Unlimited ({n} a day)', 'p.noEnd': 'No end', 'p.credits': 'Credits (empty = default)', 'p.redeem': 'Days to redeem the code', 'p.note': 'Note (e.g. staff writer)',
      'p.result': 'Issued codes', 'p.resultMsg': 'The code text is shown only now. Copy it and give it to the recipient.', 'p.code': 'Pass code', 'p.email': 'Recipient Google email',
      'p.revokeMsg': 'Revoke pass {id}. If in use it ends at once and the remaining pass credits are removed.',
      'st.ready': 'Unused', 'st.used': 'In use', 'st.revoked': 'Revoked', 'st.expired': 'Expired', 'st.paid': 'Paid', 'st.refunded': 'Refunded', 'st.failed': 'Failed', 'st.all': 'All',
      'o.refundMsg': 'Refund payment {id} ({krw} KRW). Within 7 days, the value of credits used is subtracted. This cannot be undone.', 'o.reason': 'Refund reason', 'o.done': 'Refunded {krw} KRW.',
      's.note': 'Adult works split net sales 50:50 between author and company. General 70%, 80% in the first year. Transfers are made separately at the bank.', 's.none': 'Nothing to pay out in this period.',
      'pub.none': 'No recent posts.', 'pub.blockMsg': 'Hide {t} from readers.', 'pub.unblockMsg': 'Show {t} again.', 'pub.reason': 'Reason (e.g. report handled)', 'pub.ep': 'Episode no. (empty = whole work)', 'pub.epBlocked': '{n} blocked',
      'th.medium': 'Medium', 'med.webtoon': 'Webtoon', 'med.novel': 'Novel', 'med.video': 'Video', 'rate.all': 'All ages', 'rate.12': '12+', 'rate.15': '15+', 'rate.19': '19+', 'pst.live': 'Public', 'pst.blocked': 'Blocked', 'pst.review': 'Awaiting review',
      'btn.approve': 'Approve', 'tip.approve': 'Approve\nPublish a work awaiting review, with its episodes, to readers. Blocked episodes stay blocked.', 'pub.approveMsg': 'You reviewed {t}; it will be published to readers. Blocked episodes stay blocked.', 'pub.approveReason': 'Review approved',
      'pub.reviewN': '{n} awaiting review — new works and episodes from accounts that had a work blocked are published after review. Check them and press [Approve].', 'pub.epReview': '{n} in review',
      'tipth.pubStatus': 'Status\nPublic: readers can see it. Awaiting review: shown after an operator presses [Approve]. Blocked: an operator blocked the whole work.', 'tipth.pubEps': 'Episodes\nPosted episode numbers. A red "blocked" means only that episode is blocked; a blue "in review" episode is waiting for [Approve].', 'tipth.passStatus': 'Status\nUnused, in use, revoked, expired.',
      'f.note': 'Key values never appear on this page or in server responses. Top up on each provider\'s site.', 'f.provider': 'Provider', 'f.usd': 'Current balance (USD)', 'f.api': 'API', 'f.estimate': 'Estimate', 'f.unknown': 'Unknown', 'f.low': 'Low', 'f.okay': 'OK', 'f.alerts': 'Recent alerts',
      'n.title': 'Title', 'n.body': 'Text', 'n.site': 'Show on', 'n.site.all': 'NadoTool and NadoCut', 'n.site.nadotool': 'NadoTool', 'n.site.nadocut': 'NadoCut', 'n.pinned': 'Pin to top', 'n.hidden': 'Hide', 'n.none': 'No notices.',
      'log.admin': 'Admin action log (cannot be deleted)', 'log.errors': 'Server errors (last 200)', 'log.none': 'No records.',
      'act.login': 'Sign in', 'act.logout': 'Sign out', 'act.login_bad_otp': 'Wrong OTP', 'act.login_denied': 'Account not on list', 'act.reveal_email': 'Viewed email', 'act.credits': 'Adjusted credits', 'act.unsuspend': 'Lifted suspension', 'act.hold': 'Held account', 'act.POST /v1/admin/funds': 'Recorded top-up', 'act.POST /v1/admin/passes': 'Issued passes', 'act.POST /v1/admin/passes/assign': 'Assigned pass to account', 'act.POST /v1/admin/passes/revoke': 'Revoked pass', 'act.POST /v1/admin/pay/renew': 'Ran renewals', 'act.POST /v1/admin/rejects/clear': 'Lifted suspension (old route)', 'act.login_denied': 'Not an admin (login refused)', 'act.unhold': 'Released account hold', 'act.refund': 'Refund', 'act.chargeback': 'Chargeback', 'act.notice_new': 'New notice', 'act.notice_edit': 'Edited notice', 'act.pub_block': 'Blocked post', 'act.pub_unblock': 'Unblocked post', 'act.pass_extend': 'Extended pass deadline', 'act.pricing': 'Changed plans', 'act.point_fees': 'Reconciled point fees',
      'set.title': 'Settings', 'set.lang': 'Language', 'set.tips': 'Show tooltips', 'set.api': 'Server address',
      'me.title': 'My account', 'me.role.owner': 'Owner (all admin)', 'me.role.staff': 'Staff (view, posts, suspensions, notices)', 'me.until': 'until {t}',
      'yes': 'Yes', 'no': 'No', 'none': 'None', 'copied': 'Copied.', 'saved': 'Saved.', 'loading': 'Loading…',
      'bar.online': 'Online now', 'bar.onlineV': '{n}', 'bar.authors': 'Author earnings', 'bar.authorsV': 'This month {m} KRW · total {t} KRW', 'bar.dl': 'Downloads', 'bar.dlV': '{t} · this month {m}', 'bar.top': 'Top country', 'bar.topV': '{c} {n}', 'bar.none': 'None yet',
      'tip.bar.online': 'Online now\nAccounts that used the Nado server in the last 5 minutes. Counted only in server memory, not stored.',
      'tip.bar.authors': 'Author earnings\nShares going to authors from NadoCut reader points (adult 50:50, general 70%, 80% in the first year, minus chargebacks).',
      'tip.bar.dl': 'Downloads\nTimes NadoBoard, the skill and installers were downloaded. Counted by country only; IPs are not stored.',
      'tip.bar.top': 'Top country\nThe country with the most downloads. The dashboard has bars by country.',
      'dl.countries': 'Downloads by country', 'dl.products': 'Downloads by product', 'dl.none': 'No downloads recorded yet.', 'dl.zz': 'Unknown',
      'dl.p.board-html': 'NadoBoard (web file)', 'dl.p.board-zip': 'NadoBoard bundle', 'dl.p.skill': 'NadoConti skill', 'dl.p.pc': 'PC installer', 'dl.p.tablet': 'Tablet app', 'dl.p.memo': 'NadoMemo',
      'g.left': 'left', 'g.of': '{p}% of {b}', 'g.expiring': '{u} of it expires on {d}', 'g.gone': 'Expired part {u} removed', 'g.topup': 'Top up', 'g.unknownMsg': 'Balance unknown. After topping up, record it with [Record top-up].', 'g.lowMsg': 'Low: under 3 days of use or $20',
      'tip.topup': 'Top up\nOpens this provider\'s billing (top-up) page in a new window. After topping up, record the balance with [Record top-up] to align the gauge.',
      'tip.gauge': 'Balance gauge\nThe ring shows what is left against the base (highest balance since the last top-up). Red means it will run out soon.',
      'f.expUsd': 'Part with an expiry (USD, empty if none)', 'f.expAt': 'Date that part expires',
      'err.title': 'That did not work', 'err.net': 'Could not reach the server. Check the internet and the server address.', 'err.session': 'The admin session ended. Please sign in again.',
      'err.pay_failed': 'The payment company could not process this. Check the payment status in the PortOne console. Nothing changed on the Nado side.', 'err.refund_late': 'More than 7 days since payment, so it cannot be refunded. Only cancellation is possible (the current period runs to the end).', 'err.not_ready': 'This feature is not connected on this server yet.',
      'err.forbidden': 'You are not allowed to do this. It is owner-only, or the account is not on the admin list.', 'err.bad_code': 'The 6 OTP digits are wrong. Enter the new number from the app.', 'err.wait': 'Too many wrong tries. Try again in 15 minutes.',
      'err.bad_request': 'Something entered is not valid. Check empty fields and number ranges.', 'err.not_found': 'Not found.', 'err.google': 'Could not load Google sign-in. Check this address is registered for Google sign-in.', 'err.required': 'Please fill in {f}.',
    },
  };

  const API_DEFAULT = 'https://nado-api.atr2023korea.workers.dev';
  const GOOGLE_WEB_ID = '1041882452629-r4kpfshkd73p7ggqmsu2u0f36e2ia9j5.apps.googleusercontent.com'; // 공개 값 (승인된 출처에 관리자 화면 주소를 더해야 한다)
  const store = { get(k, d) { try { const v = localStorage.getItem('nado-admin-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('nado-admin-' + k, JSON.stringify(v)); } catch { } } };
  const sess = { get() { try { return JSON.parse(sessionStorage.getItem('nado-admin-session') || 'null'); } catch { return null; } }, set(v) { try { if (v) sessionStorage.setItem('nado-admin-session', JSON.stringify(v)); else sessionStorage.removeItem('nado-admin-session'); } catch { } } };
  const S = { api: store.get('api', API_DEFAULT), lang: store.get('lang', 'ko'), tips: store.get('tips', true), admin: sess.get(), bearer: '', who: '', features: {}, page: 'dash' };

  const $ = id => document.getElementById(id);
  const has = k => ((I18N[S.lang] || I18N.ko)[k] ?? I18N.ko[k]) !== undefined;
  const plName = k => k && has('pl.' + k) ? t('pl.' + k) : k || '';
  const prodName = k => { const [a, b] = String(k || '').split(':'); return a === 'plan' || a === 'pack' ? plName(b) : a === 'points' ? t('prod.points', { n: String(b || '').replace(/^p/, '') }) : a === 'pass' ? t('prod.pass') : k || ''; };
  const kindName = k => k && has('lk.' + k) ? t('lk.' + k) : k || '';
  const taskName = k => k && has('tk.' + k) ? t('tk.' + k) : String(k || '').includes(':') ? prodName(k) : plName(k);
  const subName = v => { if (!v) return ''; const [st, c] = String(v).split(':'); return (has('sub.' + st) ? t('sub.' + st) : st) + (c ? ' · ' + t('sub.cancel') : ''); };
  const t = (k, v) => { let s = (I18N[S.lang] || I18N.ko)[k] ?? I18N.ko[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = s.split('{' + a + '}').join(b); return s; };
  const isLocal = () => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(S.api);
  const num = n => (+n || 0).toLocaleString(S.lang === 'ko' ? 'ko-KR' : 'en-US');
  const when = ms => ms ? new Date(ms).toLocaleString(S.lang === 'ko' ? 'ko-KR' : 'en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
  const day = ms => ms ? new Date(ms).toLocaleDateString(S.lang === 'ko' ? 'ko-KR' : 'en-US', { timeZone: 'Asia/Seoul' }) : '-';
  const maskEmail = e => { const s = String(e || ''), at = s.indexOf('@'); if (at < 0) return s; const n = s.slice(0, at); return n.slice(0, Math.min(2, Math.max(1, n.length - 1))) + '****' + s.slice(at); };
  const monthNow = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);

  // DOM 만들기: 사용자 데이터는 글자(textContent)로만
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'tip') el.dataset.tip = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  const btn = (label, tipKey, onclick, cls) => h('button', { type: 'button', class: cls, tip: t(tipKey), onclick }, label);

  // ---- 말풍선 ----
  const tip = $('tip');
  function showTip(el) {
    if (!S.tips || !el || !el.dataset.tip) return hideTip();
    const [head, ...rest] = el.dataset.tip.split('\n');
    tip.replaceChildren(h('b', { text: head }), rest.join('\n'));
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth || 240, hh = tip.offsetHeight || 60;
    let x = Math.min(Math.max(8, r.left), innerWidth - w - 8), y = r.bottom + 8;
    if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { tip.hidden = true; }
  document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('scroll', hideTip, true);

  function toast(msg) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2200); }

  // ---- 가운데 창 ----
  // fields: [{ name, label, type: text|number|select|textarea|checkbox|month, options: [[값, 글]], value, required }]
  function dialog({ title, msg, fields = [], ok = t('btn.ok'), cancel = true, danger = false, err = false, body = null, onInput = null }) {
    return new Promise(done => {
      hideTip();
      const inputs = {};
      const form = fields.map(f => {
        const id = 'f_' + f.name;
        let el;
        if (f.type === 'select') el = h('select', { id }, f.options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(f.value ?? '') }, l)));
        else if (f.type === 'textarea') el = h('textarea', { id, maxlength: f.max || 2000 }), el.value = f.value ?? '';
        else if (f.type === 'checkbox') el = h('input', { id, type: 'checkbox', checked: !!f.value });
        else el = h('input', { id, type: f.type || 'text', maxlength: f.max || 200, inputmode: f.type === 'number' ? 'numeric' : null }), el.value = f.value ?? '';
        el.dataset.tip = f.label + (f.hint ? '\n' + f.hint : '');
        inputs[f.name] = el;
        return f.type === 'checkbox' ? h('label', {}, el, ' ', f.label) : [h('label', { for: id }, f.label), el];
      });
      if (onInput) for (const [name, el] of Object.entries(inputs)) el.addEventListener('change', () => onInput(inputs, name));
      const close = v => { document.removeEventListener('keydown', key, true); dim.remove(); done(v); };
      const submit = () => {
        const out = {};
        for (const f of fields) {
          const el = inputs[f.name], v = f.type === 'checkbox' ? el.checked : el.value.trim();
          if (f.required && v === '') { dialog({ title: t('err.title'), msg: t('err.required', { f: f.label }), cancel: false, err: true }).then(() => el.focus()); return; }
          out[f.name] = v;
        }
        close(out);
      };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(null); } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') { e.preventDefault(); submit(); } };
      const okBtn = btn(ok, 'tip.ok', submit, danger ? 'primary danger' : 'primary');
      const dim = h('div', { class: 'dim', role: 'presentation' },
        h('div', { class: 'dlg' + (err ? ' err' : ''), role: err ? 'alertdialog' : 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('h3', { text: title }), msg ? h('div', { class: 'msg', text: msg }) : null, body, form,
          h('div', { class: 'btns' }, cancel ? btn(t('btn.cancel'), 'tip.cancel', () => close(null)) : null, okBtn)));
      document.addEventListener('keydown', key, true);
      document.body.append(dim);
      (Object.values(inputs)[0] || okBtn).focus();
    });
  }
  const showError = msg => dialog({ title: t('err.title'), msg, cancel: false, err: true });

  // ---- 서버 부르기 ----
  async function call(method, path, body, auth) {
    let r, j;
    try {
      r = await fetch(S.api + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(auth !== undefined ? (auth ? { authorization: auth } : {}) : S.admin ? { authorization: 'AdminSession ' + S.admin.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      j = await r.json().catch(() => ({}));
    } catch { throw { code: 'net', message: t('err.net') }; }
    if (!r.ok) {
      const code = j.error || 'server';
      if (code === 'no_auth' && auth === undefined && S.admin) { S.admin = null; sess.set(null); showLogin(); throw { code: 'session', message: t('err.session') }; }
      throw { code, message: I18N[S.lang]['err.' + code] || j.message || code };
    }
    return j;
  }
  // 오류는 가운데 창으로
  const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { await showError(e && e.message || String(e)); } };

  // ---- 글자 바꾸기 ----
  function apply() {
    document.documentElement.lang = S.lang;
    document.title = t('app.title');
    for (const el of document.querySelectorAll('[data-i]')) el.textContent = t(el.dataset.i);
    for (const el of document.querySelectorAll('[data-tk]')) el.dataset.tip = t(el.dataset.tk);
    $('nav').setAttribute('aria-label', t('app.nav'));
    $('gbtn').dataset.tip = t('tip.google');
    $('envTag').textContent = S.api.replace(/^https?:\/\//, '');
    $('envTag').dataset.tip = t('tip.apiBox');
  }

  // ---- 로그인 ----
  function showLogin() {
    $('app').hidden = true; $('login').hidden = false;
    $('step1').hidden = false; $('step2').hidden = true;
    $('devLogin').hidden = !isLocal();
    S.bearer = '';
    if (!isLocal()) loadGoogle();
  }
  let gsiLoaded = false;
  function loadGoogle() {
    const render = () => {
      try {
        google.accounts.id.initialize({ client_id: GOOGLE_WEB_ID, ux_mode: 'popup', callback: safe(async r => {
          if (!r || !r.credential) throw { message: t('err.google') };
          const j = await call('POST', '/v1/auth/google', { idToken: r.credential, device: 'nado-admin', scopes: ['cloud:read'] }, '');
          toOtp(j.token, j.user && j.user.email);
        }) });
        google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', width: 330, locale: S.lang });
      } catch { showError(t('err.google')); }
    };
    if (gsiLoaded) return render();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => { gsiLoaded = true; render(); };
    s.onerror = () => showError(t('err.google'));
    document.head.append(s);
  }
  function toOtp(bearer, email) {
    S.bearer = bearer; S.who = email || '';
    $('step1').hidden = true; $('step2').hidden = false;
    $('who2').textContent = t('login.as', { e: S.who });
    $('otp').value = ''; $('otp').focus();
  }
  $('bDevSend').onclick = safe(async () => { const e = $('devEmail').value.trim(); const j = await call('POST', '/v1/auth/start', { email: e }, ''); if (j.devCode) $('devCode').value = j.devCode; $('devCode').focus(); });
  $('bDevVerify').onclick = safe(async () => { const e = $('devEmail').value.trim(); const j = await call('POST', '/v1/auth/verify', { email: e, code: $('devCode').value.trim(), device: 'nado-admin', scopes: ['cloud:read'] }, ''); toOtp(j.token, e); });
  $('bBack').onclick = () => showLogin();
  const submitOtp = safe(async () => {
    const j = await call('POST', '/v1/admin/login', { otp: $('otp').value.trim() }, 'Bearer ' + S.bearer);
    call('POST', '/v1/auth/logout', null, 'Bearer ' + S.bearer).catch(() => { }); // 구글(나도) 로그인 토큰은 관리자 로그인에만 쓰고 바로 버린다
    S.bearer = ''; S.admin = { token: j.token, email: j.email, role: j.role, expires: j.expires }; sess.set(S.admin);
    await start();
  });
  $('bOtp').onclick = submitOtp;
  $('otp').addEventListener('keydown', e => { if (e.key === 'Enter') submitOtp(); });
  $('bServer').onclick = () => settings();

  async function settings() {
    const v = await dialog({ title: t('set.title'), fields: [
      { name: 'lang', label: t('set.lang'), type: 'select', options: [['ko', '한국어'], ['en', 'English']], value: S.lang, hint: t('tip.lang').split('\n')[1] },
      { name: 'tips', label: t('set.tips'), type: 'checkbox', value: S.tips, hint: t('tip.tips').split('\n')[1] },
      { name: 'api', label: t('set.api'), value: S.api, required: true, hint: t('tip.apiBox').split('\n')[1] },
    ] });
    if (!v) return;
    const api = v.api.replace(/\/+$/, '');
    if (!/^https:\/\//.test(api) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)) return showError(t('err.bad_request'));
    const apiChanged = api !== S.api;
    Object.assign(S, { lang: v.lang, tips: v.tips, api });
    store.set('lang', S.lang); store.set('tips', S.tips); store.set('api', S.api === API_DEFAULT ? API_DEFAULT : S.api);
    apply();
    if (apiChanged) { S.admin = null; sess.set(null); showLogin(); }
    else if (!$('app').hidden) { renderNav(); go(S.page); }
  }
  $('bSettings').onclick = settings;
  $('bMe').onclick = async () => {
    const a = S.admin;
    const v = await dialog({ title: t('me.title'), msg: a.email + '\n' + t('me.role.' + a.role) + '\n' + t('me.until', { t: when(a.expires) }), ok: t('btn.logout') });
    if (!v) return;
    await call('POST', '/v1/admin/logout').catch(() => { });
    S.admin = null; sess.set(null); showLogin();
  };

  // ---- 메뉴 ----
  const ICONS = {
    dash: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    passes: 'M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v14',
    pricing: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
    orders: 'M2 7h20v12H2zM2 11h20M6 15h4',
    settle: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    pub: 'M4 4h16v16H4zM4 9h16M9 20V9',
    funds: 'M3 12h4l3-9 4 18 3-9h4',
    notices: 'M3 11l18-8v18L3 13zM7 12v5a2 2 0 0 0 4 0v-3',
    apps: 'M12 3v12M7 10l5 5 5-5M4 19h16',
    log: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8',
  };
  const NAV = [['dash'], ['users'], ['passes'], ['pricing'], ['orders', 'pay'], ['settle', 'points'], ['pub', 'pub'], ['funds', 'funds'], ['notices'], ['apps'], ['log']];
  const icon = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[id]); s.append(p); return s; };
  function renderNav() {
    $('nav').replaceChildren(...NAV.filter(([, f]) => !f || S.features[f]).map(([id]) =>
      h('button', { type: 'button', 'data-page': id, tip: t('tip.nav.' + id), 'aria-current': S.page === id ? 'page' : null, onclick: () => go(id) }, icon(id), t('nav.' + id))));
  }
  const owner = () => S.admin && S.admin.role === 'owner';

  async function start() {
    $('login').hidden = true; $('app').hidden = false;
    const me = await call('GET', '/v1/admin/me');
    S.features = me.features || {};
    $('meEmail').textContent = S.admin.email;
    $('meAv').textContent = (S.admin.email || '?').slice(0, 1).toUpperCase();
    apply(); renderNav(); go(S.page);
  }

  // ---- 화면들 ----
  const main = () => $('main');
  function page(titleKey, ...tools) {
    const head = h('h2', {}, t(titleKey), h('span', { class: 'sp' }), ...tools, btn(t('btn.reload'), 'tip.reload', () => go(S.page)));
    main().replaceChildren(head);
    return main();
  }
  // 표: cols = [[머리 키, 값 함수, 'num'?, 말풍선 키?]]
  function table(cols, rows, { empty = 'log.none', onRow } = {}) {
    if (!rows.length) return h('div', { class: 'tablewrap' }, h('div', { class: 'empty', text: t(empty) }));
    return h('div', { class: 'tablewrap' }, h('table', {},
      h('thead', {}, h('tr', {}, cols.map(([k, , cls, tk]) => h('th', { class: cls, scope: 'col', tabindex: '0', tip: tk ? t(tk) : t('tipth.generic', { name: t(k) }) }, t(k))))),
      h('tbody', {}, rows.map(r => h('tr', { class: onRow ? 'click' : null, onclick: onRow ? () => onRow(r) : null }, cols.map(([, f, cls]) => { const v = f(r); return h('td', { class: cls }, v instanceof Node ? v : v ?? ''); }))))));
  }
  const tag = (text, kind) => h('span', { class: 'tag' + (kind ? ' ' + kind : ''), text });
  const bytes = n => { n = +n || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return (i && n < 10 ? n.toFixed(1) : Math.round(n)) + u[i]; };
  const storageCell = s => s ? (s.used >= s.quota * 0.9 ? tag(bytes(s.used) + ' / ' + bytes(s.quota), 'bad') : bytes(s.used) + ' / ' + bytes(s.quota)) : '';
  // 모든 화면 윗줄: 접속자·작가 수익·내려받기·1위 나라
  const region = c => { if (c === 'ZZ') return t('dl.zz'); try { return new Intl.DisplayNames([S.lang], { type: 'region' }).of(c) || c; } catch { return c; } };
  async function statbar() {
    const bar = $('statbar');
    try {
      const d = await call('GET', '/v1/admin/stats');
      S.stats = d;
      const item = (k, v, tk) => h('div', { class: 'stat', tabindex: '0', tip: t(tk) }, h('span', { class: 'k', text: t(k) }), h('span', { class: 'v', text: v }));
      const dl = d.downloads;
      bar.replaceChildren(...[
        item('bar.online', t('bar.onlineV', { n: num(d.online) }), 'tip.bar.online'),
        d.authors ? item('bar.authors', t('bar.authorsV', { m: num(d.authors.monthKrw), t: num(d.authors.totalKrw) }), 'tip.bar.authors') : null,
        item('bar.dl', t('bar.dlV', { t: num(dl.total), m: num(dl.month) }), 'tip.bar.dl'),
        item('bar.top', dl.top ? t('bar.topV', { c: region(dl.top.country), n: num(dl.top.n) }) : t('bar.none'), 'tip.bar.top')].filter(Boolean));
      bar.hidden = false;
    } catch { bar.hidden = true; } // 윗줄은 보조 정보: 실패해도 창을 띄우지 않음 (본문 오류는 가운데 창)
  }
  // 원형 게이지 (SVG 선)
  function gauge(pct, low) {
    const NS = 'http://www.w3.org/2000/svg', R = 52, C = 2 * Math.PI * R, mk = (tag, a) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const svg = mk('svg', { viewBox: '0 0 120 120', class: 'gauge' + (low ? ' low' : ''), role: 'img', 'aria-label': pct === null ? '-' : pct + '%' });
    svg.append(mk('circle', { cx: 60, cy: 60, r: R, class: 'track' }));
    if (pct !== null) svg.append(mk('circle', { cx: 60, cy: 60, r: R, class: 'bar', 'stroke-dasharray': (C * pct / 100).toFixed(1) + ' ' + C.toFixed(1), transform: 'rotate(-90 60 60)' }));
    const tx = mk('text', { x: 60, y: 67, 'text-anchor': 'middle', class: 'pct' }); tx.textContent = pct === null ? '-' : pct + '%';
    svg.append(tx);
    return svg;
  }
  // 막대 (나라별·제품별)
  const bars = (rows, label) => { const max = Math.max(1, ...rows.map(r => r[1])); return h('div', { class: 'bars' }, rows.map(([k, n]) => h('div', { class: 'brow' }, h('span', { class: 'bk', text: label(k) }), h('span', { class: 'bt' }, h('span', { class: 'bf', style: 'width:' + Math.max(2, Math.round(n / max * 100)) + '%' })), h('span', { class: 'bn', text: num(n) })))); };

  const go = safe(async id => {
    S.page = id; renderNav(); hideTip(); await statbar();
    main().replaceChildren(h('div', { class: 'empty', text: t('loading') }));
    await PAGES[id]();
    main().focus({ preventScroll: true });
  });

  const PAGES = {
    async dash() {
      const d = await call('GET', '/v1/admin/dashboard'), m = page('nav.dash');
      const tile = (k, v, s, warn) => h('div', { class: 'tile' + (warn ? ' warn' : '') }, h('div', { class: 'k', text: k }), h('div', { class: 'v', text: v }), s ? h('div', { class: 's', text: s }) : null);
      m.append(h('div', { class: 'tiles' },
        tile(t('dash.users'), num(d.users.total), t('dash.usersSub', { a: num(d.users.new7), b: num(d.users.new30) })),
        tile(t('dash.paying'), num(d.users.paying), t('dash.payingSub', { a: num(d.users.pass) })),
        tile(t('dash.paid', { m: d.money.month }), num(d.money.paidKrw) + (S.lang === 'ko' ? '원' : ' KRW'), t('dash.paidSub', { n: num(d.money.paidCount) })),
        tile(t('dash.refund', { m: d.money.month }), num(d.money.refundKrw) + (S.lang === 'ko' ? '원' : ' KRW'), t('dash.refundSub', { n: num(d.money.refundCount) }), d.money.refundCount > 0),
        tile(t('dash.credits'), num(d.credits.days30), t('dash.creditsSub', { a: num(d.credits.today) })),
        tile(t('dash.ai'), '$' + num(Object.values(d.aiUsd30).reduce((s, x) => s + x, 0).toFixed(2)), t('dash.aiSub', { a: '$' + d.aiUsd30.anthropic, b: '$' + d.aiUsd30.fal, c: '$' + d.aiUsd30.wavespeed })),
        tile(t('dash.rejects'), num(d.policy.rejects24h), t('dash.rejectsSub', { a: num(d.policy.suspended) }), d.policy.suspended > 0),
        tile(t('dash.funds'), num(d.funds), '', d.funds > 0),
        tile(t('dash.errors'), num(d.errors24h), '', d.errors24h > 0),
        d.storage ? tile(t('dash.storage'), bytes(d.storage.used), t('dash.storageSub', { a: num(d.storage.nearFull) }), d.storage.nearFull > 0) : null));
      if (S.stats) {
        const dl = S.stats.downloads, pname = k => I18N[S.lang]['dl.p.' + k] ? t('dl.p.' + k) : k;
        m.append(h('div', { class: 'cols' },
          h('div', { class: 'panel' }, h('h3', { text: t('dl.countries') }), dl.countries.length ? bars(dl.countries.slice(0, 10), region) : h('div', { class: 'empty', text: t('dl.none') })),
          h('div', { class: 'panel' }, h('h3', { text: t('dl.products') }), Object.keys(dl.products).length ? bars(Object.entries(dl.products).sort((a, b) => b[1] - a[1]), pname) : h('div', { class: 'empty', text: t('dl.none') }))));
      }
    },

    async users(q = store.get('q', '')) {
      const box = h('input', { type: 'search', placeholder: t('u.searchPh'), tip: t('tip.searchBox'), 'aria-label': t('tip.searchBox').split('\n')[0] });
      box.value = q;
      const search = () => { store.set('q', box.value.trim()); PAGES.users(box.value.trim()).catch(e => showError(e.message)); };
      box.addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
      const m = page('nav.users');
      m.append(h('div', { class: 'tools' }, box, btn(t('btn.search'), 'tip.search', search, 'primary')));
      const j = await call('GET', '/v1/admin/users?q=' + encodeURIComponent(q));
      const detail = h('div', {});
      let list = null;
      const reload = async () => { const n = draw((await call('GET', '/v1/admin/users?q=' + encodeURIComponent(q))).items); list.replaceWith(n); list = n; };
      const draw = items => table([
        ['th.id', r => r.id, null, 'tipth.id'], ['th.email', r => r.email, null, 'tipth.email'], ['th.plan', r => plName(r.plan)], ['th.periodEnd', r => r.periodEnd > 8e15 ? '-' : day(r.periodEnd)],
        ['th.credits', r => num(r.credits), 'num', 'tipth.credits'], ['th.pass', r => r.pass ? t('p.type.' + r.pass) : ''], ['th.sub', r => subName(r.sub)],
        ['th.suspended', r => r.held ? tag(t('u.held') + ' ' + (r.held > 8e15 ? t('u.heldForever') : when(r.held)), 'bad') : r.suspended ? tag(when(r.suspended), 'bad') : '', null, 'tipth.suspended'],
        ...(S.features.cloud ? [['th.storage', r => storageCell(r.storage), 'num', 'tipth.storage']] : []), ['th.created', r => day(r.createdAt)],
      ], items, { empty: 'u.none', onRow: r => userDetail(r.id, detail, false, reload) });
      list = draw(j.items);
      m.append(list, detail);
      box.focus();
    },

    async passes() {
      let items = [];
      const m = page('nav.passes', owner() ? btn(t('btn.extend'), 'tip.extend', safe(() => extendPass(items))) : null, owner() ? btn(t('btn.assign'), 'tip.assign', safe(assignPass)) : null, owner() ? btn(t('btn.issue'), 'tip.issue', safe(issuePass), 'primary') : null);
      const j = await call('GET', '/v1/admin/passes');
      items = j.items;
      m.append(table([
        ['th.passId', r => r.id], ['th.kind', r => t('p.type.' + r.type)], ['th.plan', r => plName(r.plan)], ['th.credits', r => r.type === 'owner' || r.type === 'free' ? (r.daily ? t('p.dailyCell', { n: num(r.daily) }) : t('p.unlimited')) : num(r.credits), 'num'], ['th.days', r => r.days || (r.type === 'free' ? t('p.noEnd') : ''), 'num'],
        ['th.note', r => r.note], ['th.tail', r => '…' + r.tail], ['th.status', r => tag(t('st.' + r.status), r.status === 'used' ? 'good' : r.status === 'ready' ? '' : 'bad'), null, 'tipth.passStatus'],
        ['th.issued', r => day(r.createdAt)], ['th.redeemBy', r => day(r.redeemBy)], ['th.usedBy', r => maskEmail(r.usedBy), null, 'tipth.email'],
        ['th.action', r => owner() && (r.status === 'ready' || r.status === 'used') ? btn(t('btn.revoke'), 'tip.revoke', safe(async () => {
          if (!await dialog({ title: t('btn.revoke'), msg: t('p.revokeMsg', { id: r.id }), ok: t('btn.revoke'), danger: true })) return;
          await call('POST', '/v1/admin/passes/revoke', { id: r.id }); toast(t('saved')); go('passes');
        }), 'danger') : ''],
      ], j.items));
    },

    async pricing() {
      const j = await call('GET', '/v1/admin/pricing'), edit = owner(), inputs = [];
      const cell = (group, key, field, d) => {
        if (!(field in d.now)) return '';
        const name = t('pl.' + key) + ' · ' + t('fd.' + field);
        if (!edit) return field === 'sale' ? (d.now.sale ? t('pr.yes') : t('pr.no')) : field === 'cloud' ? t('cl.' + d.now.cloud) : num(d.now[field]);
        let el;
        if (field === 'sale') { el = h('input', { type: 'checkbox', tip: t('tip.prSale'), 'aria-label': name }); el.checked = d.now.sale; }
        else if (field === 'cloud') { el = h('select', { tip: t('tip.prInput', { name, base: t('pr.base', { v: t('cl.' + d.base.cloud) }) }), 'aria-label': name }, j.cloud.map(c => h('option', { value: c, selected: c === d.now.cloud }, t('cl.' + c)))); }
        else { el = h('input', { type: 'number', min: '0', step: '1', class: 'numin', tip: t('tip.prInput', { name, base: t('pr.base', { v: num(d.base[field]) }) }), 'aria-label': name }); el.value = String(d.now[field]); }
        inputs.push({ group, key, field, el, now: d.now[field] });
        return el;
      };
      const m = page('nav.pricing', edit ? btn(t('btn.prSave'), 'tip.prSave', safe(async () => {
        const patch = { plans: {}, packs: {} };
        for (const x of inputs) {
          const v = x.field === 'sale' ? x.el.checked : x.field === 'cloud' ? x.el.value : x.el.value === '' ? null : +x.el.value;
          if (v !== x.now) (patch[x.group][x.key] = patch[x.group][x.key] || {})[x.field] = v;
        }
        const { changes } = await call('POST', '/v1/admin/pricing/preview', { patch });
        if (!changes.length) return dialog({ title: t('pr.cmp'), msg: t('pr.none'), cancel: false });
        const show = (f, v) => f === 'sale' ? (v ? t('pr.yes') : t('pr.no')) : f === 'cloud' ? t('cl.' + v) : num(v);
        const cmp = h('div', { class: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['pr.col.item', 'pr.col.from', 'pr.col.to'].map(k => h('th', { scope: 'col', tabindex: '0', tip: t('tipth.generic', { name: t(k) }) }, t(k))))),
          h('tbody', {}, changes.map(c => h('tr', {}, h('td', { text: t('pl.' + c.key) + ' · ' + t('fd.' + c.field) }), h('td', { class: 'num', text: show(c.field, c.from) }), h('td', { class: 'num', text: show(c.field, c.to) }))))));
        const v = await dialog({ title: t('pr.cmp'), msg: t('pr.cmpMsg') + (j.payLinked ? '' : '\n\n' + t('pr.unlinked')), body: cmp, fields: [{ name: 'reason', label: t('pr.reason'), required: true, max: 200 }], ok: t('btn.prSave'), danger: true });
        if (!v) return;
        const r = await call('POST', '/v1/admin/pricing', { patch, reason: v.reason });
        toast(t('pr.done', { n: num(r.changes.length) })); go('pricing');
      }), 'primary') : null);
      if (!j.payLinked) m.append(h('p', { class: 'note warn', text: t('pr.unlinked') }));
      if (j.changedAt) m.append(h('p', { class: 'note', text: t('pr.changed', { t: when(j.changedAt) }) }));
      const plans = Object.entries(j.plans).map(([key, d]) => ({ key, ...d }));
      m.append(h('h3', { text: t('pr.plans') }), table([
        ['th.plan2', r => t('pl.' + r.key) + ' (' + t('per.' + r.period) + ')'], ['th.sale', r => cell('plans', r.key, 'sale', r), null, 'tipth.sale'], ['th.krwM', r => cell('plans', r.key, 'krw', r), 'num', 'tipth.krwM'],
        ['th.mcred', r => cell('plans', r.key, 'monthlyCredits', r), 'num', 'tipth.mcred'], ['th.trial', r => cell('plans', r.key, 'trialCredits', r), 'num'],
        ['th.allow', r => cell('plans', r.key, 'allowance', r), 'num', 'tipth.allow'], ['th.eps', r => cell('plans', r.key, 'episodes', r), 'num', 'tipth.eps'], ['th.cloud', r => cell('plans', r.key, 'cloud', r), null, 'tipth.cloud'],
      ], plans));
      const packs = Object.entries(j.packs).map(([key, d]) => ({ key, ...d }));
      m.append(h('h3', { text: t('pr.packs') }), table([
        ['th.plan2', r => t('pl.' + r.key)], ['th.pkrw', r => cell('packs', r.key, 'krw', r), 'num'], ['th.pcred', r => cell('packs', r.key, 'credits', r), 'num'],
      ], packs));
    },

    async orders(status = '') {
      const sel = h('select', { tip: t('tip.status'), 'aria-label': t('th.status') }, ['', 'paid', 'refunded', 'failed'].map(s => h('option', { value: s, selected: s === status }, t(s ? 'st.' + s : 'st.all'))));
      sel.onchange = () => PAGES.orders(sel.value).catch(e => showError(e.message));
      const m = page('nav.orders');
      m.append(h('div', { class: 'tools' }, sel));
      const j = await call('GET', '/v1/admin/orders' + (status ? '?status=' + status : ''));
      m.append(table([
        ['th.at', r => when(r.at)], ['th.id', r => r.user, null, 'tipth.id'], ['th.email', r => r.email, null, 'tipth.email'], ['th.product', r => prodName(r.product)], ['th.krw', r => num(r.amount), 'num'],
        ['th.status', r => tag(t('st.' + r.status) || r.status, r.status === 'paid' ? 'good' : 'bad'), null, 'tipth.status'], ['th.refund', r => r.refund ? num(r.refund) : '', 'num'],
        ['th.action', r => owner() && r.refundable ? btn(t('btn.refund'), 'tip.refund', safe(async () => {
          const v = await dialog({ title: t('btn.refund'), msg: t('o.refundMsg', { id: r.id, krw: num(r.amount) }), fields: [{ name: 'reason', label: t('o.reason'), required: true }], ok: t('btn.refund'), danger: true });
          if (!v) return;
          const x = await call('POST', '/v1/admin/refund', { orderId: r.id, reason: v.reason });
          toast(t('o.done', { krw: num(x.refund) })); PAGES.orders(status);
        }), 'danger') : ''],
      ], j.items));
    },

    async settle(month = monthNow()) {
      const mon = h('input', { type: 'month', tip: t('tip.month'), 'aria-label': t('tip.month').split('\n')[0] }); mon.value = month;
      let rows = [];
      const m = page('nav.settle', owner() ? btn(t('btn.fees'), 'tip.fees', safe(reconcileFees)) : null);
      const csv = btn(t('btn.csv'), 'tip.csv', () => {
        const lines = [[t('th.author'), t('th.net'), t('th.share'), t('th.adult')].join(','), ...rows.map(r => ['"' + String(r.author).replace(/"/g, '""') + '"', r.net, r.krw, r.adultKrw].join(','))];
        const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })), download: 'nado-settle-' + mon.value + '.csv' });
        document.body.append(a); a.click(); a.remove();
      });
      m.append(h('div', { class: 'tools' }, mon, btn(t('btn.view'), 'tip.view', () => PAGES.settle(mon.value).catch(e => showError(e.message)), 'primary'), csv), h('p', { class: 'note', text: t('s.note') }));
      const from = Date.parse(month + '-01T00:00:00+09:00'), [y, mm] = month.split('-').map(Number);
      const to = Date.parse(new Date(Date.UTC(y, mm, 1)).toISOString().slice(0, 7) + '-01T00:00:00+09:00');
      const j = await call('GET', '/v1/admin/settle?from=' + from + '&to=' + to);
      rows = j.items;
      csv.disabled = !rows.length;
      m.append(table([['th.author', r => r.author], ['th.net', r => num(r.net), 'num'], ['th.share', r => num(r.krw), 'num', 'tipth.share'], ['th.adult', r => num(r.adultKrw), 'num']], rows, { empty: 's.none' }));
    },

    async pub() {
      const m = page('nav.pub');
      const j = await call('GET', '/v1/admin/pub/recent');
      // 같은 제목의 웹툰·소설·영상이 함께 올라오므로 매체와 작품 주소까지 보여 준다. 등급·상태는 한국어 이름으로 (영어 키 노출 금지)
      const med = r => r.medium ? t('med.' + r.medium) : '', name = r => r.title + ' (' + [med(r), r.id].filter(Boolean).join(' · ') + ')';
      const blockedEps = r => new Set(r.blocked || []);
      const act = (r, unblock) => btn(t(unblock ? 'btn.unblock' : 'btn.block'), unblock ? 'tip.unblock' : 'tip.block', safe(async () => {
        const v = await dialog({ title: t(unblock ? 'btn.unblock' : 'btn.block'), msg: t(unblock ? 'pub.unblockMsg' : 'pub.blockMsg', { t: name(r) }), fields: [{ name: 'n', label: t('pub.ep'), type: 'number' }, { name: 'reason', label: t('pub.reason'), required: true }], ok: t(unblock ? 'btn.unblock' : 'btn.block'), danger: !unblock });
        if (!v) return;
        await call('POST', '/v1/admin/pub/block', { id: r.id, n: v.n === '' ? null : +v.n, reason: v.reason, unblock });
        toast(t('saved')); go('pub');
      }), unblock ? '' : 'danger');
      // 검토 대기: 작품 자체가 review이거나, 막지 않은 화가 review인 것 → [승인] (= 작품 풀기: 막은 화는 그대로)
      const inReview = r => r.status === 'review' || (r.review || []).length > 0;
      const approve = r => btn(t('btn.approve'), 'tip.approve', safe(async () => {
        if (!await dialog({ title: t('btn.approve'), msg: t('pub.approveMsg', { t: name(r) }), ok: t('btn.approve') })) return;
        await call('POST', '/v1/admin/pub/block', { id: r.id, n: null, reason: t('pub.approveReason'), unblock: true });
        toast(t('saved')); go('pub');
      }), 'primary');
      const nReview = j.items.filter(inReview).length;
      if (nReview) m.append(h('p', { class: 'note', text: t('pub.reviewN', { n: num(nReview) }) }));
      m.append(table([
        ['th.work', r => r.id], ['th.title', r => r.title], ...(j.items.some(r => r.medium) ? [['th.medium', r => med(r)]] : []), ['th.pen', r => r.pen], ['th.rating', r => t('rate.' + r.rating)], ['th.status', r => tag(t('pst.' + r.status), r.status === 'blocked' ? 'bad' : r.status === 'review' ? 'warn' : ''), null, 'tipth.pubStatus'],
        ['th.eps', r => { const b = blockedEps(r), rv = new Set(r.review || []); return h('span', {}, (r.episodes || []).map((n, i) => [i ? ', ' : '', b.has(n) ? tag(t('pub.epBlocked', { n }), 'bad') : rv.has(n) ? tag(t('pub.epReview', { n }), 'warn') : String(n)]).flat()); }, null, 'tipth.pubEps'], ['th.action', r => h('span', {}, inReview(r) ? [approve(r), ' '] : null, act(r, false), ' ', act(r, true))],
      ], j.items, { empty: 'pub.none' }));
    },

    async funds() {
      const m = page('nav.funds', owner() ? btn(t('btn.setFunds'), 'tip.setFunds', safe(async () => {
        const v = await dialog({ title: t('btn.setFunds'), msg: t('f.note'), fields: [
          { name: 'provider', label: t('f.provider'), type: 'select', options: [['anthropic', 'Anthropic'], ['fal', 'fal'], ['wavespeed', 'WaveSpeed']], value: 'anthropic' },
          { name: 'usd', label: t('f.usd'), type: 'number', required: true }, { name: 'expUsd', label: t('f.expUsd'), type: 'number' }, { name: 'expAt', label: t('f.expAt'), type: 'date' }] });
        if (!v) return;
        const b = { provider: v.provider, usd: +v.usd };
        if (v.expUsd !== '' && v.expAt) b.expiring = { usd: +v.expUsd, at: Date.parse(v.expAt + 'T23:59:59+09:00') };
        await call('POST', '/v1/admin/funds', b); toast(t('saved')); go('funds');
      }), 'primary') : null);
      m.append(h('p', { class: 'note', text: t('f.note') }));
      const j = await call('GET', '/v1/admin/balances');
      const NAME = { anthropic: 'Anthropic', fal: 'fal', wavespeed: 'WaveSpeed' }, usd = x => '$' + (+x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      m.append(h('div', { class: 'gauges' }, j.providers.map(p => h('div', { class: 'gcard' + (p.low ? ' low' : '') },
        h('h3', { text: NAME[p.provider] || p.provider }),
        h('div', { class: 'gwrap', tabindex: '0', tip: t('tip.gauge') }, gauge(p.pct, p.low)),
        h('div', { class: 'gusd', text: p.usd === null ? '-' : usd(p.usd) + ' ' + t('g.left') }),
        h('div', { class: 'gsub', text: p.usd === null ? t('g.unknownMsg') : t('f.' + p.source) + (p.base ? ' · ' + t('g.of', { b: usd(p.base), p: p.pct }) : '') }),
        p.expiring ? h('div', { class: 'gsub', text: p.expiring.gone ? t('g.gone', { u: usd(p.expiring.usd) }) : t('g.expiring', { u: usd(p.expiring.usd), d: day(p.expiring.at) }) }) : null,
        p.low ? h('div', { class: 'gsub bad', text: t('g.lowMsg') + ' (' + usd(p.need) + ')' }) : null,
        p.billingUrl ? h('a', { class: 'topup', href: p.billingUrl, target: '_blank', rel: 'noopener noreferrer', tip: t('tip.topup') }, t('g.topup')) : null))));
      m.append(h('h3', { text: t('f.alerts') }), table([['th.at', r => when(r.at)], ['th.provider', r => NAME[r.provider] || r.provider], ['th.msg', r => r.reason]], j.alerts || []));
    },

    async notices() {
      const m = page('nav.notices', btn(t('btn.newNotice'), 'tip.newNotice', safe(() => editNotice()), 'primary'));
      const j = await call('GET', '/v1/admin/notices');
      m.append(table([
        ['th.at', r => day(r.at)], ['th.title', r => r.title], ['th.site', r => t('n.site.' + r.site)], ['th.pinned', r => r.pinned ? t('yes') : ''], ['th.hidden', r => r.hidden ? t('yes') : ''],
        ['th.action', r => btn(t('btn.edit'), 'tip.edit', safe(() => editNotice(r)))],
      ], j.items, { empty: 'n.none' }));
    },

    // 앱 새 판 알림 (server/OPS.md 9장): 보기는 직원도, 고치기는 대표만. '꼭 받기'는 확인 창을 한 번 더
    async apps() {
      const m = page('nav.apps');
      m.append(h('p', { class: 'note', text: t('ap.note') }));
      if (!owner()) m.append(h('p', { class: 'note', text: t('ap.staff') }));
      const j = await call('GET', '/v1/admin/app-latest');
      const rows = ['tablet', 'pc'].filter(a => j[a]).map(a => ({ app: a, ...j[a] }));
      m.append(table([
        ['th.app', r => t('ap.app.' + r.app)], ['th.version', r => r.version || ''], ['th.code', r => r.code ? num(r.code) : t('none'), 'num', 'tipth.code'],
        ['th.url', r => r.url ? h('span', { class: 'url', text: r.url }) : ''], ['th.notes', r => [r.notes, r.notesEn].filter(Boolean).join(' / ')],
        ['th.force', r => r.force ? tag(t('yes'), 'bad') : '', null, 'tipth.force'],
        ...(owner() ? [['th.action', r => btn(t('btn.apEdit'), 'tip.apEdit', safe(() => editApp(r)))]] : []),
      ], rows));
    },

    async log(month = monthNow()) {
      const mon = h('input', { type: 'month', tip: t('tip.month'), 'aria-label': t('tip.month').split('\n')[0] }); mon.value = month;
      const m = page('nav.log');
      m.append(h('div', { class: 'tools' }, mon, btn(t('btn.view'), 'tip.view', () => PAGES.log(mon.value).catch(e => showError(e.message)), 'primary')));
      const [a, e] = await Promise.all([call('GET', '/v1/admin/log?month=' + month), call('GET', '/v1/admin/errors')]);
      const act = x => { const k = 'act.' + x; return I18N[S.lang][k] ? t(k) : x; };
      m.append(h('h3', { text: t('log.admin') }), table([
        ['th.at', r => when(r.at)], ['th.actor', r => maskEmail(r.actor)], ['th.action', r => act(r.action)], ['th.target', r => r.target || ''], ['th.amount', r => r.amount ?? '', 'num'], ['th.reason', r => r.reason || ''],
      ], a.items));
      m.append(h('h3', { text: t('log.errors') }), table([['th.at', r => when(r.at)], ['th.path', r => r.path], ['th.msg', r => r.msg]], e.items));
    },
  };

  async function userDetail(id, box, reveal = false, after = null) {
    try {
      const u = await call('GET', '/v1/admin/user?id=' + encodeURIComponent(id) + (reveal ? '&reveal=1' : ''));
      const kv = (k, v) => [h('div', { text: k }), h('div', {}, v)];
      const tools = h('div', { class: 'tools' },
        reveal ? null : btn(t('btn.reveal'), 'tip.reveal', safe(async () => { if (await dialog({ title: t('reveal.title'), msg: t('reveal.msg') })) userDetail(id, box, true, after); })),
        owner() ? btn(t('btn.adjust'), 'tip.adjust', safe(async () => {
          const v = await dialog({ title: t('adj.title'), fields: [{ name: 'amount', label: t('adj.amount'), type: 'number', required: true }, { name: 'reason', label: t('adj.reason'), required: true }] });
          if (!v) return;
          if (!await dialog({ title: t('adj.title'), msg: t('adj.confirm', { id: u.id, n: (+v.amount > 0 ? '+' : '') + num(v.amount) }), danger: true })) return;
          await call('POST', '/v1/admin/credits', { id: u.id, amount: +v.amount, reason: v.reason }); toast(t('saved')); userDetail(id, box, reveal, after); if (after) after().catch(() => { });
        })) : null,
        u.rejects > 0 ? btn(t('btn.unsuspend'), 'tip.unsuspend', safe(async () => {
          const v = await dialog({ title: t('uns.title'), fields: [{ name: 'reason', label: t('uns.reason'), required: true }] });
          if (!v) return;
          await call('POST', '/v1/admin/unsuspend', { id: u.id, reason: v.reason }); toast(t('saved')); userDetail(id, box, reveal, after); if (after) after().catch(() => { });
        })) : null,
        u.held ? btn(t('btn.unhold'), 'tip.unhold', safe(async () => {
          const v = await dialog({ title: t('btn.unhold'), fields: [{ name: 'reason', label: t('unhold.reason'), required: true }] });
          if (!v) return;
          await call('POST', '/v1/admin/unhold', { id: u.id, reason: v.reason }); toast(t('saved')); userDetail(id, box, reveal, after); if (after) after().catch(() => { });
        })) : btn(t('btn.hold'), 'tip.hold', safe(async () => {
          const v = await dialog({ title: t('hold.title'), fields: [{ name: 'days', label: t('hold.days'), type: 'number', value: 7, required: true }, { name: 'reason', label: t('hold.reason'), required: true }] });
          if (!v) return;
          const d = Math.round(+v.days);
          if (!await dialog({ title: t('hold.title'), msg: t('hold.confirm', { id: u.id, d: d > 0 ? t('hold.days2', { n: num(d) }) : t('hold.forever') }), danger: true })) return;
          await call('POST', '/v1/admin/hold', { id: u.id, days: d, reason: v.reason }); toast(t('saved')); userDetail(id, box, reveal, after); if (after) after().catch(() => { });
        })));
      box.replaceChildren(h('div', { class: 'detail' },
        h('h3', { text: t('u.detail') }),
        h('div', { class: 'kv' }, kv(t('th.id'), u.id), kv(t('th.email'), u.email), u.fullEmail ? kv(t('u.full'), u.fullEmail) : null, kv(t('th.plan'), plName(u.plan)), kv(t('th.credits'), num(u.credits)), kv(t('u.devices'), num(u.devices)), kv(t('u.rejects'), num(u.rejects)), u.held ? kv(t('u.held'), tag(u.held > 8e15 ? t('u.heldForever') : when(u.held), 'bad')) : null, u.storage ? kv(t('th.storage'), storageCell(u.storage)) : null),
        tools,
        h('h3', { text: t('u.ledger') }), table([['th.at', r => when(r.at)], ['th.kind', r => kindName(r.kind)], ['th.amount', r => num(r.amount), 'num'], ['th.task', r => taskName(r.task)], ['th.note', r => r.note || '']], u.ledger),
        h('h3', { text: t('u.orders') }), table([['th.at', r => when(r.at)], ['th.product', r => prodName(r.product)], ['th.krw', r => num(r.amount), 'num'], ['th.status', r => t('st.' + r.status), null, 'tipth.status'], ['th.refund', r => r.refund ? num(r.refund) : '', 'num']], u.orders),
        h('h3', { text: t('u.policy') }), table([['th.at', r => when(r.at)], ['th.task', r => taskName(r.task)], ['th.reason', r => r.reason], ['th.by', r => r.by || ''], ['th.status', r => r.cleared ? t('btn.unsuspend') : '']], u.policy || [])));
      box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) { showError(e.message); }
  }

  async function issuePass() {
    // 용도 프리셋: 고르면 칸을 채운다 (행사·베타테스터). 채운 뒤에도 고칠 수 있다
    const PRESET = {
      event: { type: 'days', days: '3', credits: '300', daily: '', plan: 'pass', note: t('p.preset.event').split(' — ')[0] },
      eventFree: { type: 'free', days: '1', credits: '', daily: '500', plan: 'pass', note: t('p.preset.eventFree').split(' — ')[0] },
      beta: { type: 'free', days: '30', credits: '', daily: '1000', plan: 'pass', note: t('p.preset.beta').split(' — ')[0] },
    };
    const v = await dialog({ title: t('btn.issue'), fields: [
      { name: 'preset', label: t('p.preset'), hint: t('p.presetHint'), type: 'select', options: [['custom', t('p.preset.custom')], ['event', t('p.preset.event')], ['eventFree', t('p.preset.eventFree')], ['beta', t('p.preset.beta')]], value: 'custom' },
      { name: 'type', label: t('p.type'), type: 'select', options: [['free', t('p.type.free')], ['days', t('p.type.days')], ['lifetime', t('p.type.lifetime')], ['owner', t('p.type.owner')]], value: 'days' },
      { name: 'plan', label: t('p.plan'), hint: t('p.planHint'), type: 'select', options: [['pass', plName('pass')], ['basic', plName('basic')]], value: 'pass' },
      { name: 'count', label: t('p.count'), type: 'number', value: '1', required: true }, { name: 'days', label: t('p.days'), type: 'number', value: '3' },
      { name: 'credits', label: t('p.credits'), type: 'number' }, { name: 'daily', label: t('p.daily'), hint: t('p.dailyHint'), type: 'number' },
      { name: 'redeemDays', label: t('p.redeem'), type: 'number', value: '30' }, { name: 'note', label: t('p.note'), max: 60 },
    ], onInput: (el, name) => {
      if (name !== 'preset' || !PRESET[el.preset.value]) return;
      for (const [k, val] of Object.entries(PRESET[el.preset.value])) el[k].value = val;
    } });
    if (!v) return;
    const b = { type: v.type, plan: v.plan, count: +v.count, note: v.note, redeemDays: +v.redeemDays || undefined };
    if ((v.type === 'days' || v.type === 'free') && v.days !== '') b.days = +v.days;
    if (v.type === 'free' && v.daily !== '') b.daily = +v.daily;
    if (v.credits !== '' && v.type !== 'free') b.credits = +v.credits;
    const j = await call('POST', '/v1/admin/passes', b);
    const text = j.codes.map(c => c.code).join('\n');
    await dialog({ title: t('p.result'), msg: t('p.resultMsg'), cancel: false, body: h('div', {}, h('div', { class: 'codes', text }), h('div', { class: 'tools' }, btn(t('btn.copy'), 'tip.copy', () => navigator.clipboard.writeText(text).then(() => toast(t('copied')), () => { })))) });
    go('passes');
  }
  async function extendPass(items) {
    const open = items.filter(p => p.status === 'ready' || p.status === 'expired').map(p => p.id).join(' ');
    const v = await dialog({ title: t('btn.extend'), fields: [
      { name: 'ids', label: t('x.ids'), type: 'textarea', value: open, required: true, max: 4000 },
      { name: 'redeemDays', label: t('x.redeem'), type: 'number', value: '1827', required: true }, { name: 'days', label: t('x.days'), type: 'number' }] });
    if (!v) return;
    const r = await call('POST', '/v1/admin/passes/extend', { ids: v.ids.split(/[\s,]+/).filter(Boolean), redeemDays: +v.redeemDays, ...(v.days !== '' ? { days: +v.days } : {}) });
    const skipped = r.skipped.length + r.notFound.length;
    await dialog({ title: t('btn.extend'), msg: t('x.done', { n: num(r.updated.length) }) + (skipped ? '\n' + t('x.skip', { n: num(skipped) }) : ''), cancel: false });
    go('passes');
  }
  // 결제사 정산 자료(주문 번호, 수수료) 붙여 넣기 → 확인 → 맞추기
  async function reconcileFees() {
    const v = await dialog({ title: t('btn.fees'), fields: [{ name: 'items', label: t('fe.items'), type: 'textarea', required: true, max: 200000 }, { name: 'reason', label: t('fe.reason'), required: true, max: 200 }] });
    if (!v) return;
    const items = [];
    for (const [i, line] of v.items.split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const m = /^\s*"?([^",\t]+?)"?\s*[,\t]\s*"?([\d,]+)\s*원?"?\s*$/.exec(line);
      if (!m) return showError(t('fe.bad', { line: i + 1 }));
      items.push({ ref: m[1].trim(), fee: +m[2].replace(/,/g, '') });
    }
    if (!items.length) return;
    if (!await dialog({ title: t('btn.fees'), msg: t('fe.confirm', { n: num(items.length) }), ok: t('btn.fees'), danger: true })) return;
    const r = await call('POST', '/v1/admin/points/fees', { items, reason: v.reason });
    await dialog({ title: t('btn.fees'), msg: t('fe.done', { a: num(r.fixed), b: num(r.same), c: num(r.missing.length) }) + (r.missing.length ? '\n' + t('fe.missing', { list: r.missing.slice(0, 20).join(', ') + (r.missing.length > 20 ? ' …' : '') }) : ''), cancel: false });
    go('settle');
  }
  async function assignPass() {
    const v = await dialog({ title: t('btn.assign'), fields: [{ name: 'code', label: t('p.code'), required: true }, { name: 'email', label: t('p.email'), type: 'email', required: true }] });
    if (!v) return;
    await call('POST', '/v1/admin/passes/assign', { code: v.code, email: v.email }); toast(t('saved')); go('passes');
  }
  async function editApp(r) {
    const name = t('ap.app.' + r.app);
    const v = await dialog({ title: t('ap.title', { app: name }), msg: t('ap.note'), fields: [
      { name: 'version', label: t('ap.version'), value: r.version, max: 20 }, { name: 'code', label: t('ap.code'), type: 'number', value: String(r.code || 0), required: true },
      { name: 'url', label: t('ap.url'), value: r.url, max: 300 }, { name: 'notes', label: t('ap.notes'), type: 'textarea', value: r.notes, max: 500 },
      { name: 'notesEn', label: t('ap.notesEn'), type: 'textarea', value: r.notesEn, max: 500 }, { name: 'force', label: t('ap.force'), type: 'checkbox', value: r.force },
    ] });
    if (!v) return;
    if (v.force && !r.force && !await dialog({ title: t('th.force'), msg: t('ap.forceMsg', { app: name, v: v.version || v.code }), ok: t('ap.forceOk'), danger: true })) return;
    await call('POST', '/v1/admin/app-latest', { app: r.app, version: v.version, code: +v.code, url: v.url, notes: v.notes, notesEn: v.notesEn, force: !!v.force });
    toast(t('saved')); go('apps');
  }
  async function editNotice(n = {}) {
    const v = await dialog({ title: n.id ? t('btn.edit') : t('btn.newNotice'), fields: [
      { name: 'title', label: t('n.title'), value: n.title, required: true, max: 80 }, { name: 'body', label: t('n.body'), type: 'textarea', value: n.body },
      { name: 'site', label: t('n.site'), type: 'select', options: ['all', 'nadotool', 'nadocut'].map(s => [s, t('n.site.' + s)]), value: n.site || 'all' },
      { name: 'pinned', label: t('n.pinned'), type: 'checkbox', value: n.pinned }, { name: 'hidden', label: t('n.hidden'), type: 'checkbox', value: n.hidden },
    ] });
    if (!v) return;
    await call('POST', '/v1/admin/notices', { ...(n.id ? { id: n.id } : {}), ...v }); toast(t('saved')); go('notices');
  }

  // ---- 시작 ----
  apply();
  if (S.admin && S.admin.expires > Date.now()) start().catch(e => { if (e.code !== 'session') { S.admin = null; sess.set(null); showLogin(); showError(e.message); } });
  else { S.admin = null; sess.set(null); showLogin(); }
  window.NadoAdmin = { I18N, S, go, dialog, apply };
})();
