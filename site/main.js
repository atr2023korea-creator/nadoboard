/* 나도보드 홈페이지: 번역 사전(한국어가 원본, 영어는 그 번역) + 사용법 말풍선 + 물방울 */
const I18N = {
  ko: {
    'title': '나도보드 · 누구나 작가가 될 수 있으니까',
    'brand': '나도보드',
    'nav.label': '주 메뉴',
    'nav.start': '창작의 시작', 'nav.why': '나도의 약속',
    'btn.prefs': '설정',
    'prefs.h': '설정',
    'prefs.tips': '사용법 말풍선 보이기',
    'prefs.tips.desc': '버튼과 메뉴에 마우스를 올리면 이름과 사용법을 보여 줍니다. 익숙해지면 끄세요.',
    'prefs.lang': '화면 언어',

    'tip.brand': '나도보드\n맨 위로 갑니다.',
    'tip.nav.start': '창작의 시작\n글에서, 그림에서 시작하는 방법으로 갑니다.',
    'tip.nav.why': '나도의 약속\n나도보드가 꿈꾸는 것으로 갑니다.',
    'tip.lang': '언어 바꾸기\n누르면 한국어와 English가 번갈아 바뀝니다. 고른 언어는 기억합니다.',
    'tip.prefs': '설정\n사용법 말풍선을 켜고 끄거나 화면 언어를 바꿉니다.',
    'tip.prefs.tips': '사용법 말풍선 보이기\n끄면 이 말풍선이 더 이상 뜨지 않습니다. 설정에서 언제든 다시 켤 수 있습니다.',
    'tip.lang.ko': '한국어\n화면을 한국어로 봅니다. 한국어가 원본입니다.',
    'tip.lang.en': 'English\n화면을 영어로 봅니다. 영어판은 한국어의 번역입니다.',
    'tip.cta': '내가 잘하는 것부터\n글에서 시작할지, 그림에서 시작할지 고르는 곳으로 내려갑니다.',
    'tip.motion': '물방울 멈추기 / 재생하기\n움직이는 물방울을 멈추거나 다시 움직입니다. 컴퓨터의 "애니메이션 줄이기"가 켜져 있으면 멈춘 채로 시작합니다.',
    'tip.github': 'GitHub 저장소\n편집기, 형식 규격, Claude 스킬, 예시 작품이 공개되어 있습니다. 새 탭에서 열립니다.',
    'tip.spec': '나도콘티 형식 규격\n.ndc 파일을 어떻게 쓰는지 정한 규칙입니다. 새 탭에서 열립니다.',

    'hero.h': '누구나<br><em>작가</em>가 될 수<br>있으니까.',
    'hero.p': '개발자인 저는 웹툰 작가가 되고 싶습니다. 그 마음에서 ‘나도’가 시작됐습니다. 당신에게도 오래 품어 온 이야기가 있다면, 꺼내 놓을 자리를 만들고 싶습니다.',
    'hero.cta': '내가 잘하는 것부터&nbsp; ↓',
    'scene.alt': '작은 초록 물방울들이 큰 물방울로 모여 들어 합쳐지고 다시 흩어지는 장면',
    'motion.stop': '물방울 멈추기', 'motion.play': '물방울 재생하기',

    'start.write.h': '글에서 시작하는 사람',
    'start.write.p': '상황과 대사를 써 보세요. AI의 도움으로 머릿속 장면에 어울리는 구도와 분위기를 구체화할 수 있게 만들겠습니다.',
    'start.draw.h': '그림에서 시작하는 사람',
    'start.draw.p': '스케치와 레퍼런스를 모아 보세요. AI와 인물의 말투를 고민하고 컷 사이에 어떤 사건이 필요한지 살필 수 있게 만들겠습니다.',

    'cut.alt': '비에 젖은 골목에서 노란 우산을 쓴 인물이 빛나는 문으로 다가가는 웹툰 컷',
    'cut.cap': '가상 작품 · 비가 그치면',

    'flow.h': '창작자의 화면과<br>AI의 원고를 잇습니다.',
    'flow.p': '하나의 <code>.ndc</code> 프로젝트 안에 글, 그림, 대사와 레퍼런스를 모으는 편집기를 구상하고 있습니다.',
    'flow.1': 'Claude와 Markdown으로 원고를 쓰고 다듬습니다.',
    'flow.2': 'Claude가 컷마다 이미지 프롬프트를 제안합니다.',
    'flow.3': '작가가 힉스필드에 프롬프트와 레퍼런스를 옮겨 컷을 생성합니다.',

    'why.h': '웹툰 한 편으로 시작하는 꿈.',
    'why.p': '개발자가 웹툰을 그리고, 그림 작가가 이야기를 쓰고, 그 이야기가 언젠가 애니메이션이나 영화가 되는 곳. ‘나도 할 수 있다’는 말을 더 많은 사람이 자기 이야기로 만들 수 있게 나도보드를 구상하고 있습니다.',

    'foot.note': '제품 구상 · 함께 만들어 가는 중입니다',
    'foot.maker': '나도콘티(.ndc) 형식과 나도보드 편집기는 대한민국의 Jihyun Kim이 만들었습니다. 2026년 11월 29일 처음 공개.',
    'foot.spec': '형식 규격',

    /* ---------- 공통 메뉴 ---------- */
    'nav.make': '만드는 것', 'nav.install': '설치·다운로드',
    'tip.nav.make': '만드는 것\n나도콘티 형식, 나도보드 편집기, Claude 연동을 자세히 봅니다.',
    'tip.nav.install': '설치·다운로드\n편집기와 Claude 스킬·커넥터를 내려받고 설치하는 방법을 봅니다.',
    'tip.brand.home': '나도보드\n첫 화면으로 돌아갑니다.',
    'home.more': '무엇을 만드는지 자세히&nbsp; →',
    'home.install': '설치·다운로드&nbsp; →',

    /* ---------- 만드는 것 ---------- */
    'title.make': '나도보드 · 만드는 것',
    'mk.kicker': '만드는 것',
    'mk.h': '머릿속 장면을<br><em>AI가 읽는 원고</em>로.',
    'mk.lead': '사람은 화면에서, AI는 텍스트에서 능률이 오릅니다. 나도보드는 웹툰 원고를 사람에게는 화이트보드 같은 표로, AI에게는 칸이 정확히 나뉜 텍스트로 보여 줘서 그 둘 사이의 간격을 없앱니다.',
    'mk.three.h': '세 가지를 만들고 있습니다',
    'mk.three.p': '파일 형식 하나, 그 형식을 편집하는 편집기 하나, 그리고 둘을 사용자 자신의 Claude와 잇는 연결.',
    'mk.t1.h': '나도콘티 (.ndc)',
    'mk.t1.p': '웹툰 대본·콘티를 위한 공개 텍스트 형식. 순수 마크다운이라 메모장으로도 쓸 수 있고, 어떤 AI에 붙여넣어도 바로 이해합니다.',
    'mk.t2.h': '나도보드 편집기',
    'mk.t2.p': '나도콘티를 화이트보드 표처럼 편집하는 파일 하나짜리 웹 편집기. 설치 없이 크롬에서 엽니다.',
    'mk.t3.h': '내 Claude와 연동',
    'mk.t3.p': '개발자의 API 토큰이 아니라 사용자 자신의 Claude(구독)로 얼개와 그림 프롬프트를 만듭니다. 스킬, 아티팩트, 커넥터 세 가지 길.',

    'mk.fmt.h': '나도콘티: 웹툰 대본의 공개 형식',
    'mk.fmt.p': '작품 폴더 하나가 작품 하나입니다. 화마다 .ndc 파일 하나, 모든 화가 함께 참고하는 작품설정과 전체 목차, 그리고 그림 폴더. 목표는 영화 시나리오의 Fountain처럼 웹툰 대본의 공개 표준이 되는 것입니다.',
    'mk.p1.h': 'AI 친화가 최우선',
    'mk.p1.p': '파일 속은 100% 사람이 읽을 수 있는 마크다운입니다. 제목 단계(## 씬, ### 컷, #### 칸)만 알면 됩니다.',
    'mk.p2.h': '그림은 파일 안에 넣지 않는다',
    'mk.p2.p': 'assets/ 폴더에 진짜 그림 파일로 두고 경로만 적습니다. 그림 이름만 봐도 무슨 그림인지 압니다.',
    'mk.p3.h': '토큰은 최소로',
    'mk.p3.p': '같은 정보를 두 번 쓰지 않고, 빈 칸은 제목째 생략합니다. AI에게 불필요한 글을 주지 않습니다.',
    'mk.p4.h': '누구나 쓸 수 있는 공개 규격',
    'mk.p4.p': '규격은 <a href="https://github.com/atr2023korea-creator/nadoboard/blob/main/NDC-SPEC.md" target="_blank" rel="noopener">NDC-SPEC.md</a>에 공개되어 있고 CC BY 4.0으로 자유롭게 쓰고 고칠 수 있습니다.',
    'mk.cells.h': '컷 하나에 들어가는 칸',
    'mk.cells.c1': '칸', 'mk.cells.c2': '누가', 'mk.cells.c3': '내용',
    'cell.conti': '콘티', 'cell.scene': '장면', 'cell.intent': '연출 의도', 'cell.dialogue': '대사',
    'cell.refs': '레퍼런스', 'cell.prompt': '프롬프트', 'cell.result': '결과',
    'who.artist': '그림작가', 'who.writer': '글작가', 'who.anyone': '누구나', 'who.ai': 'AI', 'who.aiman': 'AI·사람',
    'cell.conti.p': '러프 콘티 그림 한 장. 있으면 AI가 구도와 카메라를 이 그림에 맞춥니다.',
    'cell.scene.p': '무엇이 보이나. 그림 프롬프트의 본체입니다.',
    'cell.intent.p': '독자가 무엇을 느껴야 하나. AI가 조명·색감·구도로 해석합니다.',
    'cell.dialogue.p': '한 줄에 하나, "이름: 대사". 속마음·외침은 괄호로. 그림 안에 글자로 그리지 않습니다.',
    'cell.refs.p': '참고할 그림이나 링크. "용도: 그림/주소" 한 줄에 하나.',
    'cell.prompt.p': '이 컷을 그림 AI에게 보낼 때 쓴 프롬프트를 남깁니다.',
    'cell.result.p': '뽑은 그림 목록. 쓰기로 한 그림은 "채택"으로 표시합니다.',
    'mk.cells.note': '<b>쓰지 않은 칸은 제목째 생략합니다.</b> 칸을 이렇게 나누면 머릿속 그림이 한 덩어리 말로 나오지 않아서, AI가 추측하지 않고 정확한 프롬프트를 만듭니다.',

    'mk.ed.h': '나도보드 편집기',
    'mk.ed.p': '표의 칸과 파일의 제목이 1:1로 맞아서, 화면에서 쓴 것이 어떤 텍스트로 저장될지 언제든 예측할 수 있습니다.',
    'mk.e1.h': '화이트보드 같은 표',
    'mk.e1.p': '씬과 컷을 줄로, 칸을 열로 씁니다. 컷 번호(#씬-컷)는 순서대로 자동으로 매겨지고, 컷과 씬을 위아래로 옮길 수 있습니다.',
    'mk.e2.h': '콘티·레퍼런스 넣기',
    'mk.e2.p': '그림을 끌어다 놓거나 붙여넣기(Ctrl+V)로 넣습니다. 그림 주소를 넣으면 그림을 가져와 작품 폴더에 담습니다.',
    'mk.e3.h': '작품 설정',
    'mk.e3.p': '그림체, 세계관, 캐릭터(외모·말투·그림)를 적어 두면 모든 화가 함께 참고하고, AI는 그 인물의 외모를 지킵니다.',
    'mk.e4.h': '파일 내용 보기 · AI용 복사',
    'mk.e4.p': '저장될 텍스트를 옆에 그대로 보여 주고, 한 번에 복사해서 Claude 같은 AI 채팅에 붙여넣을 수 있습니다.',
    'mk.e5.h': '시놉시스로 얼개 만들기',
    'mk.e5.p': '줄거리와 장르만 고르면 논문과 공개 자료에서 정리한 장르·이야기 구조 지식으로 씬·컷 뼈대를 만듭니다.',
    'mk.e6.h': '트리 방식',
    'mk.e6.p': '목차(부 → 화)부터 짜고 화를 하나씩 펼칩니다. 앞뒤 화의 요약과 관련 복선을 함께 넘겨 가지끼리 어긋나지 않게 합니다.',
    'mk.e7.h': '프롬프트·결과는 접어 두기',
    'mk.e7.p': '사람이 쓰는 칸이 아니라 AI가 AI에게 주는 칸이라 평소에는 접혀 있습니다.',
    'mk.e8.h': '사용법 말풍선 · 한국어/English',
    'mk.e8.p': '모든 버튼에 마우스를 올리면 사용법이 뜹니다(설정에서 끄기). 화면도 파일 칸 이름도 고른 언어로 씁니다.',

    'mk.cl.h': '사용자 자신의 Claude로',
    'mk.cl.p': '나도보드는 개발자의 API 토큰으로 돌지 않습니다. 쓰는 사람이 이미 가진 Claude가 나도콘티를 읽고 씁니다. 필요한 만큼 골라 쓰세요.',
    'mk.cl.c1': '방법', 'mk.cl.c2': '어디서', 'mk.cl.c3': '하는 일',
    'mk.cl.r1.a': '스킬', 'mk.cl.r1.b': 'Claude 앱·웹, Claude Code',
    'mk.cl.r1.c': 'Claude에게 나도콘티 형식, 장르·구조 지식, 트리 방식을 가르칩니다. "이 시놉시스로 얼개 만들어 줘" 한마디면 됩니다.',
    'mk.cl.r2.a': '아티팩트판 편집기', 'mk.cl.r2.b': 'claude.ai 안',
    'mk.cl.r2.c': '편집기 안의 [Claude로 바로 만들기] 버튼이 보는 사람 자신의 Claude로 얼개와 그림 프롬프트를 만듭니다. 작품은 zip 하나로 저장합니다.',
    'mk.cl.r3.a': '커넥터 (MCP)', 'mk.cl.r3.b': 'Claude 데스크톱 앱, Claude Code',
    'mk.cl.r3.c': 'Claude가 내 컴퓨터의 작품 폴더를 직접 읽고 씁니다. 작품 폴더 밖은 건드리지 않고, 덮어쓰기 전에 백업을 남깁니다.',

    'mk.fl.h': '한 컷이 그림이 되기까지',
    'mk.fl.p': '시놉시스와 캐릭터 시트는 일반 AI로도 충분히 잘 만들 수 있습니다. 나도보드는 그 다음 단계인 컷 단위 대본부터 다룹니다.',
    'mk.f1.h': '얼개', 'mk.f1.p': '시놉시스로 목차와 씬·컷 뼈대를 만듭니다.',
    'mk.f2.h': '대본', 'mk.f2.p': '컷마다 장면·연출 의도·대사·레퍼런스를 채웁니다. 그림작가는 콘티를 얹습니다.',
    'mk.f3.h': '프롬프트', 'mk.f3.p': 'Claude가 대본과 작품 설정을 보고 컷마다 그림 AI용 프롬프트를 제안합니다.',
    'mk.f4.h': '그림', 'mk.f4.p': '작가가 힉스필드 같은 그림 AI에 프롬프트와 레퍼런스를 옮겨 컷을 만들고, 고른 그림을 결과 칸에 채택합니다.',

    'mk.rd.h': '앞으로의 길',
    'mk.rd.p': '웹툰 한 편에서 시작해 같은 원고로 애니메이션과 영화까지 넓히는 것이 장기 목표입니다.',
    'mk.rd.now': '지금', 'mk.rd.tag': '공개됨',
    'mk.rd.n1': '나도콘티 형식 v0.2와 나도보드 편집기',
    'mk.rd.n2': '시놉시스로 얼개 만들기 (한 번에 · 트리 방식)',
    'mk.rd.n3': 'Claude 연동 세 가지: 스킬, 아티팩트, 커넥터',
    'mk.rd.next': '다음',
    'mk.rd.x1': '빈 칸 질문: 연출 의도가 비면 Claude가 "어떤 느낌이었으면 하나요?"',
    'mk.rd.x2': '일관성 검사: 캐릭터 외모·말투가 화마다 어긋나는지',
    'mk.rd.x3': '그림 생성 연결: 프롬프트 → 내가 고른 그림 AI → 결과 칸',
    'mk.rd.x4': '세로 스크롤 웹툰 이미지로 내보내기',
    'mk.rd.later': '그 다음',
    'mk.rd.l1': '형식 v0.3 후보: 작가끼리 남기는 메모, 칸 크기, 카메라',
    'mk.rd.l2': '커넥터를 클릭 한 번으로 설치',
    'mk.rd.l3': '블렌더 애드온: 작품 폴더 → 애니매틱 → 애니메이션·영상',
    'mk.next.h': '직접 써 보세요',
    'mk.next.p': '편집기는 파일 하나입니다. 내려받아 크롬으로 열면 끝.',
    'mk.next.btn': '설치·다운로드&nbsp; →',

    /* ---------- 설치·다운로드 ---------- */
    'title.start': '나도보드 · 설치 가이드와 다운로드',
    'tip.dl.editor': '나도보드 편집기 내려받기\nnadoboard.html 파일 하나를 내려받습니다. 크롬이나 엣지로 열면 바로 씁니다.',
    'tip.dl.all': '전체 묶음 내려받기\n편집기, 커넥터, 스킬, 예시 작품, 형식 규격이 든 zip을 내려받습니다. 압축을 풀어서 씁니다.',
    'tip.dl.skill': '나도콘티 스킬 내려받기\nClaude 앱·웹에 올리는 스킬 zip을 내려받습니다. 압축을 풀지 말고 그대로 올립니다.',
    'st.kicker': '설치 가이드 · 다운로드',
    'st.h': '파일 하나로<br><em>지금</em> 시작하기.',
    'st.lead': '편집기는 설치가 필요 없습니다. 내려받아 크롬으로 열면 됩니다. Claude 연동은 필요할 때 하나씩 더하세요.',
    'st.dl.h': '내려받기',
    'st.dl.p': '버전 0.2 · 2026년 11월 29일. 처음이라면 편집기만 받아도 충분합니다.',
    'st.d1.h': '나도보드 편집기',
    'st.d1.p': '웹툰 대본·콘티를 표로 쓰는 편집기. 파일 하나, 설치 없음.',
    'st.d1.meta': 'HTML 파일 · 약 145KB · 크롬·엣지',
    'st.d2.h': '전체 묶음',
    'st.d2.p': '편집기, 커넥터(MCP), Claude 스킬 원본, 예시 작품 "나도웹툰", 형식 규격. 커넥터를 쓰려면 이것이 필요합니다.',
    'st.d2.meta': 'zip · 약 120KB · 압축을 풀어서 사용',
    'st.d3.h': '나도콘티 스킬',
    'st.d3.p': 'Claude 앱·웹에 올리면 내 Claude가 나도콘티를 읽고 쓰고, 시놉시스로 얼개를 만듭니다.',
    'st.d3.meta': 'zip · 약 9KB · 압축을 풀지 말고 그대로 올리기',
    'st.d.btn': '내려받기&nbsp; ↓',
    'st.dl.note': '소스 코드와 바뀐 내역은 <a href="https://github.com/atr2023korea-creator/nadoboard" target="_blank" rel="noopener">GitHub</a>에 있습니다. 편집기와 도구 코드는 MIT, 형식 규격과 문서는 CC BY 4.0입니다.',

    'st.need.h': '필요한 것',
    'st.n1.h': '크롬 또는 엣지', 'st.n1.p': '편집기를 열 때. 작품 폴더에 바로 저장하는 기능은 크롬·엣지에서 됩니다.',
    'st.n2.h': 'Claude 계정', 'st.n2.p': '스킬이나 아티팩트로 Claude와 함께 쓸 때. 사용자 자신의 Claude를 씁니다.',
    'st.n3.h': 'Node.js', 'st.n3.p': '커넥터를 쓸 때만. nodejs.org에서 설치합니다.',

    'st.g1.h': '1. 편집기 열기', 'st.g1.pill': '약 1분 · 설치 없음',
    'st.g1.s1.h': '편집기를 내려받습니다',
    'st.g1.s1.p': '위의 [내려받기]로 <code>nadoboard.html</code>을 받습니다. 예시 작품도 보고 싶다면 전체 묶음을 받아 압축을 풉니다.',
    'st.g1.s2.h': '크롬이나 엣지로 엽니다',
    'st.g1.s2.p': '파일을 두 번 누르거나, 크롬 창에 끌어다 놓습니다. 기본 브라우저가 다르면 파일을 오른쪽 클릭 → 연결 프로그램 → Chrome.',
    'st.g1.s3.h': '작품 폴더를 엽니다',
    'st.g1.s3.p': '[열기] (<kbd>Ctrl</kbd>+<kbd>O</kbd>)를 눌러 작품 폴더를 고릅니다. 예시는 전체 묶음의 <code>samples/나도웹툰</code>. 처음이면 바로 컷부터 써도 됩니다.',
    'st.g1.s4.h': '폴더 사용을 허락합니다',
    'st.g1.s4.p': '크롬이 "이 사이트에서 파일을 보고 수정하도록 허용할까요?"라고 물으면 허용합니다. 편집기는 고른 폴더 안에만 저장합니다.',
    'st.g1.s5.h': '쓰고 저장합니다',
    'st.g1.s5.p': '버튼에 마우스를 올리면 사용법이 보입니다. 저장은 <kbd>Ctrl</kbd>+<kbd>S</kbd>. 대본(.ndc), 작품 설정, 그림(assets)이 작품 폴더에 저장됩니다.',
    'st.g1.note': '<b>다른 브라우저에서는</b> 폴더에 바로 저장할 수 없어서 작품 전체를 zip 하나로 저장하고, 열 때도 그 zip을 고릅니다. 화면 언어는 [설정]에서 English로 바꿀 수 있습니다.',

    'st.g2.h': '2. Claude 스킬 설치', 'st.g2.pill': '선택 · 약 2분',
    'st.g2.p': '스킬을 올리면 내 Claude가 나도콘티 형식과 장르·구조 지식, 트리 방식을 알게 됩니다.',
    'st.g2.s1.h': '스킬 zip을 내려받습니다',
    'st.g2.s1.p': '위의 [나도콘티 스킬]에서 <code>nadoconti-skill.zip</code>을 받습니다. <b>압축을 풀지 않습니다.</b>',
    'st.g2.s2.h': 'Claude 설정에서 스킬을 올립니다',
    'st.g2.s2.p': 'Claude 앱이나 claude.ai에서 설정 → 기능(Capabilities)의 스킬 항목에서 zip을 올리고 켭니다. 메뉴 이름과 위치는 앱 버전에 따라 다를 수 있습니다.',
    'st.g2.s3.h': '말을 걸어 봅니다',
    'st.g2.s3.p': '"이 시놉시스로 나도콘티 얼개 만들어 줘" → Claude가 이야기 푸는 방식(트리 추천 / 한 번에)을 묻고 진행합니다. "1화 #1-2 컷 그림 프롬프트 써 줘"도 됩니다.',
    'st.g2.note': '<b>팀 요금제</b>는 관리자가 스킬 사용을 켜 두어야 할 수 있습니다. <b>Claude Code</b>에서는 전체 묶음의 <code>skills/nadoconti</code> 폴더를 <code>~/.claude/skills/</code>에 복사합니다.',

    'st.g3.h': '3. 커넥터(MCP) 설치', 'st.g3.pill': '선택 · 약 5분 · Node.js 필요',
    'st.g3.p': '커넥터를 연결하면 Claude 데스크톱 앱이나 Claude Code가 내 컴퓨터의 작품 폴더를 직접 읽고 씁니다. "3화 펼쳐 줘"라고 하면 Claude가 얼개를 보여 주고, 확인하면 .ndc 파일로 저장합니다.',
    'st.g3.s1.h': 'Node.js를 설치합니다',
    'st.g3.s1.p': '<a href="https://nodejs.org" target="_blank" rel="noopener">nodejs.org</a>에서 LTS 버전을 설치합니다. 다른 추가 설치는 없습니다.',
    'st.g3.s2.h': '전체 묶음을 풀고 작품 폴더를 정합니다',
    'st.g3.s2.p': '전체 묶음을 예를 들어 <code>문서\\nadoboard</code>에 풉니다. 커넥터가 같은 묶음의 규칙 문서를 읽으므로 <b>폴더 구조를 그대로</b> 둡니다. 작품들을 담을 폴더(예: <code>문서\\나도작품</code>)도 하나 만듭니다.',
    'st.g3.s3.h': 'Claude 데스크톱 앱 설정 파일에 넣습니다',
    'st.g3.s3.p': 'Claude 앱의 설정 → 개발자 → 구성 편집을 눌러 <code>claude_desktop_config.json</code>을 열고 아래를 넣습니다. 경로는 내 컴퓨터에 맞게, 윈도우는 <code>\\\\</code>로 씁니다.',
    'st.g3.s4.h': 'Claude 앱을 완전히 껐다 켭니다',
    'st.g3.s4.p': '작업 표시줄 트레이의 Claude까지 끈 뒤 다시 켭니다. 처음 쓸 때 사용을 허락할지 묻습니다. "나도작품에 어떤 작품이 있어?"라고 물어보세요.',
    'st.g3.s5.h': 'Claude Code에서는 한 줄이면 됩니다',
    'st.g3.s5.p': '터미널에서 아래 명령을 실행합니다.',
    'st.g3.note': '<b>안전:</b> 커넥터는 작품 폴더 밖은 읽지도 쓰지도 않습니다. 덮어쓰기 전에 이전 내용을 작품 폴더의 <code>.nado-backup/</code>에 남깁니다. 스킬과 함께 쓰면 더 정확합니다.',

    'st.faq.h': '자주 묻는 질문',
    'tip.faq': '질문 펼치기\n누르면 답이 펼쳐지고, 한 번 더 누르면 접힙니다.',
    'st.q1': '돈이 드나요?',
    'st.a1': '나도보드와 나도콘티는 무료이고 공개되어 있습니다. Claude 기능은 사용자 자신의 Claude 계정으로 돌기 때문에, 그 계정의 요금제와 사용량을 따릅니다.',
    'st.q2': '내 원고가 어딘가로 올라가나요?',
    'st.a2': '편집기는 내 컴퓨터의 브라우저 안에서 돌고 작품은 내가 고른 폴더에 저장됩니다. Claude에게 보내는 것은 내가 버튼을 누르거나 붙여넣은 내용뿐입니다.',
    'st.q3': '휴대폰에서도 되나요?',
    'st.a3': '지금 편집기는 컴퓨터의 크롬·엣지에 맞춰 만들었습니다. 이 홈페이지는 휴대폰에서도 볼 수 있습니다.',
    'st.q4': '나도콘티 파일을 다른 AI에도 쓸 수 있나요?',
    'st.a4': '네. 순수 마크다운 텍스트라 어떤 AI 채팅에 붙여넣어도 바로 이해합니다. 편집기의 [AI용 복사]가 그 텍스트를 한 번에 복사합니다.',
    'st.q5': '문제가 생기면 어디에 알리나요?',
    'st.a5': '<a href="https://github.com/atr2023korea-creator/nadoboard/issues" target="_blank" rel="noopener">GitHub 이슈</a>에 남겨 주세요.',
  },
  en: {
    'title': 'NadoBoard · Because anyone can be an author',
    'brand': 'NadoBoard',
    'nav.label': 'Main menu',
    'nav.start': 'Where to start', 'nav.why': 'Our promise',
    'btn.prefs': 'Settings',
    'prefs.h': 'Settings',
    'prefs.tips': 'Show usage tooltips',
    'prefs.tips.desc': 'Shows the name and how to use each button and menu when you hover over it. Turn it off once you are used to it.',
    'prefs.lang': 'Screen language',

    'tip.brand': 'NadoBoard\nGo to the top.',
    'tip.nav.start': 'Where to start\nSee how to start from writing or from drawing.',
    'tip.nav.why': 'Our promise\nSee what NadoBoard dreams of.',
    'tip.lang': 'Change language\nSwitches between 한국어 and English. Your choice is remembered.',
    'tip.prefs': 'Settings\nTurn usage tooltips on or off, or change the screen language.',
    'tip.prefs.tips': 'Show usage tooltips\nTurn off to stop these tooltips. You can turn them back on in Settings anytime.',
    'tip.lang.ko': '한국어\nView the page in Korean. Korean is the original.',
    'tip.lang.en': 'English\nView the page in English. The English version is a translation of the Korean.',
    'tip.cta': 'Start with what you do best\nScrolls down to choose whether to start from writing or from drawing.',
    'tip.motion': 'Pause / play droplets\nStops or restarts the moving droplets. If your computer\'s "reduce motion" setting is on, they start paused.',
    'tip.github': 'GitHub repository\nThe editor, format spec, Claude skill and sample work are open. Opens in a new tab.',
    'tip.spec': 'NadoConti format spec\nThe rules for writing .ndc files. Opens in a new tab.',

    'hero.h': 'Because<br>anyone can be<br>an <em>author</em>.',
    'hero.p': 'I am a developer who wants to become a webtoon artist. That wish is where "Nado" ("me too") began. If you have a story you have carried for a long time, I want to make a place for you to bring it out.',
    'hero.cta': 'Start with what you do best&nbsp; ↓',
    'scene.alt': 'Small green droplets gather into a large droplet, merge and scatter again',
    'motion.stop': 'Pause droplets', 'motion.play': 'Play droplets',

    'start.write.h': 'If you start from words',
    'start.write.p': 'Write the situation and the dialogue. We will make it possible to shape the composition and mood of the scene in your head with the help of AI.',
    'start.draw.h': 'If you start from pictures',
    'start.draw.p': 'Gather your sketches and references. We will make it possible to work out how characters speak with AI, and to see what events are needed between cuts.',

    'cut.alt': 'A webtoon cut of a person with a yellow umbrella walking down a rain-soaked alley toward a glowing gate',
    'cut.cap': 'Imaginary work · When the Rain Stops',

    'flow.h': 'Connecting the creator\'s screen with the AI\'s manuscript.',
    'flow.p': 'We are designing an editor that gathers writing, art, dialogue and references in a single <code>.ndc</code> project.',
    'flow.1': 'Write and refine the manuscript in Markdown with Claude.',
    'flow.2': 'Claude suggests an image prompt for every cut.',
    'flow.3': 'The author brings the prompts and references to Higgsfield to generate the cuts.',

    'why.h': 'A dream that starts with one webtoon.',
    'why.p': 'A place where a developer draws a webtoon, an artist writes a story, and that story someday becomes an animation or a film. We are designing NadoBoard so that more people can make "I can do it too" their own story.',

    'foot.note': 'Product concept · built together, in progress',
    'foot.maker': 'The NadoConti (.ndc) format and the NadoBoard editor were created by Jihyun Kim of the Republic of Korea. First published on November 29, 2026.',
    'foot.spec': 'Format spec',

    /* ---------- common menu ---------- */
    'nav.make': 'What we make', 'nav.install': 'Install · Download',
    'tip.nav.make': 'What we make\nA closer look at the NadoConti format, the NadoBoard editor and the Claude connection.',
    'tip.nav.install': 'Install · Download\nHow to download and install the editor, the Claude skill and the connector.',
    'tip.brand.home': 'NadoBoard\nBack to the front page.',
    'home.more': 'See what we make&nbsp; →',
    'home.install': 'Install · Download&nbsp; →',

    /* ---------- what we make ---------- */
    'title.make': 'NadoBoard · What we make',
    'mk.kicker': 'What we make',
    'mk.h': 'From the scene in your head<br>to <em>a script AI can read</em>.',
    'mk.lead': 'People work best on screens; AI works best in text. NadoBoard shows a webtoon script to people as a whiteboard-like table and to AI as text with clearly separated sections, closing the gap between the two.',
    'mk.three.h': 'We are making three things',
    'mk.three.p': 'One file format, one editor for that format, and a connection that links both to your own Claude.',
    'mk.t1.h': 'NadoConti (.ndc)',
    'mk.t1.p': 'An open text format for webtoon scripts and storyboards. Plain Markdown: write it in Notepad, paste it into any AI and it just understands.',
    'mk.t2.h': 'NadoBoard editor',
    'mk.t2.p': 'A single-file web editor that edits NadoConti like a whiteboard table. Open it in Chrome, nothing to install.',
    'mk.t3.h': 'Your own Claude',
    'mk.t3.p': 'Outlines and image prompts are made with your own Claude (subscription), not a developer\'s API token. Three ways: skill, artifact and connector.',

    'mk.fmt.h': 'NadoConti: an open format for webtoon scripts',
    'mk.fmt.p': 'One work folder is one work: one .ndc file per episode, a setting file and a table of contents shared by every episode, and an image folder. The goal is to become the open standard for webtoon scripts, like Fountain for screenplays.',
    'mk.p1.h': 'AI-friendly first',
    'mk.p1.p': 'Everything inside is human-readable Markdown. All you need are the heading levels (## scene, ### cut, #### section).',
    'mk.p2.h': 'Images stay out of the file',
    'mk.p2.p': 'They live as real image files in assets/ and the text holds only the path. The file name alone tells you what the image is.',
    'mk.p3.h': 'Minimal tokens',
    'mk.p3.p': 'Never write the same information twice, and omit empty sections entirely. AI gets no unnecessary text.',
    'mk.p4.h': 'An open spec anyone can use',
    'mk.p4.p': 'The spec is published in <a href="https://github.com/atr2023korea-creator/nadoboard/blob/main/NDC-SPEC.md" target="_blank" rel="noopener">NDC-SPEC.md</a> under CC BY 4.0, free to use and adapt.',
    'mk.cells.h': 'Sections in a single cut',
    'mk.cells.c1': 'Section', 'mk.cells.c2': 'Who', 'mk.cells.c3': 'Contents',
    'cell.conti': 'Conti', 'cell.scene': 'Scene', 'cell.intent': 'Intent', 'cell.dialogue': 'Dialogue',
    'cell.refs': 'References', 'cell.prompt': 'Prompt', 'cell.result': 'Results',
    'who.artist': 'Artist', 'who.writer': 'Writer', 'who.anyone': 'Anyone', 'who.ai': 'AI', 'who.aiman': 'AI · people',
    'cell.conti.p': 'One rough storyboard sketch. If present, AI matches the composition and camera to it.',
    'cell.scene.p': 'What we see. The body of the image prompt.',
    'cell.intent.p': 'What the reader should feel. AI turns it into lighting, colour and composition.',
    'cell.dialogue.p': 'One line each, "Name: line". Thoughts and shouts go in brackets. Never drawn as text inside the image.',
    'cell.refs.p': 'Images or links to refer to, one per line: "purpose: image/address".',
    'cell.prompt.p': 'Keeps the prompt used when sending this cut to an image AI.',
    'cell.result.p': 'The images generated. The one you will use is marked "chosen".',
    'mk.cells.note': '<b>Unused sections are omitted entirely.</b> Splitting a cut this way keeps the picture in your head from coming out as one lump of words, so AI writes precise prompts without guessing.',

    'mk.ed.h': 'The NadoBoard editor',
    'mk.ed.p': 'Table cells map 1:1 to headings in the file, so you can always predict what text your screen will be saved as.',
    'mk.e1.h': 'A whiteboard-like table',
    'mk.e1.p': 'Scenes and cuts are rows, sections are columns. Cut numbers (#scene-cut) are assigned automatically, and cuts and scenes can be moved up and down.',
    'mk.e2.h': 'Add conti and references',
    'mk.e2.p': 'Drag and drop or paste (Ctrl+V) images. Give it an image address and it fetches the image into your work folder.',
    'mk.e3.h': 'Work settings',
    'mk.e3.p': 'Write down the art style, world and characters (look, voice, pictures) once; every episode refers to them and AI keeps each character\'s look.',
    'mk.e4.h': 'View file text · Copy for AI',
    'mk.e4.p': 'Shows exactly the text that will be saved, and copies it in one go to paste into an AI chat like Claude.',
    'mk.e5.h': 'Outline from a synopsis',
    'mk.e5.p': 'Pick a synopsis and genre, and genre and story-structure knowledge gathered from papers and public sources builds the scene and cut skeleton.',
    'mk.e6.h': 'Tree method',
    'mk.e6.p': 'Plan the contents first (part → episode), then expand one episode at a time. Neighbouring summaries and related foreshadowing go along so branches never drift apart.',
    'mk.e7.h': 'Prompt and results folded away',
    'mk.e7.p': 'These are sections AI gives to AI, not ones people write, so they stay folded by default.',
    'mk.e8.h': 'Usage tooltips · 한국어/English',
    'mk.e8.p': 'Hover over any button to see how to use it (turn off in Settings). The screen and the section names in the file follow your language.',

    'mk.cl.h': 'With your own Claude',
    'mk.cl.p': 'NadoBoard does not run on a developer\'s API token. The Claude you already have reads and writes NadoConti. Use as many of these as you need.',
    'mk.cl.c1': 'Way', 'mk.cl.c2': 'Where', 'mk.cl.c3': 'What it does',
    'mk.cl.r1.a': 'Skill', 'mk.cl.r1.b': 'Claude app · web, Claude Code',
    'mk.cl.r1.c': 'Teaches Claude the NadoConti format, genre and structure knowledge, and the tree method. Just say "make an outline from this synopsis".',
    'mk.cl.r2.a': 'Artifact editor', 'mk.cl.r2.b': 'Inside claude.ai',
    'mk.cl.r2.c': 'The editor\'s [Make it with Claude] buttons create outlines and image prompts with the viewer\'s own Claude. The work is saved as one zip.',
    'mk.cl.r3.a': 'Connector (MCP)', 'mk.cl.r3.b': 'Claude desktop app, Claude Code',
    'mk.cl.r3.c': 'Claude reads and writes the work folder on your computer directly. It never touches anything outside the work folder and keeps a backup before overwriting.',

    'mk.fl.h': 'From a cut to a picture',
    'mk.fl.p': 'General AI is already good at synopses and character sheets. NadoBoard starts at the next step: the cut-by-cut script.',
    'mk.f1.h': 'Outline', 'mk.f1.p': 'Build the contents and the scene and cut skeleton from a synopsis.',
    'mk.f2.h': 'Script', 'mk.f2.p': 'Fill in scene, intent, dialogue and references for each cut. Artists add conti sketches.',
    'mk.f3.h': 'Prompt', 'mk.f3.p': 'Claude reads the script and work settings and suggests an image-AI prompt for every cut.',
    'mk.f4.h': 'Picture', 'mk.f4.p': 'The author brings the prompt and references to an image AI such as Higgsfield, makes the cut, and marks the chosen image in Results.',

    'mk.rd.h': 'The road ahead',
    'mk.rd.p': 'The long-term goal is to start with one webtoon and grow from the same script into animation and film.',
    'mk.rd.now': 'Now', 'mk.rd.tag': 'Released',
    'mk.rd.n1': 'NadoConti format v0.2 and the NadoBoard editor',
    'mk.rd.n2': 'Outline from a synopsis (all at once · tree method)',
    'mk.rd.n3': 'Three Claude connections: skill, artifact, connector',
    'mk.rd.next': 'Next',
    'mk.rd.x1': 'Empty-section questions: if Intent is empty, Claude asks "how should this feel?"',
    'mk.rd.x2': 'Consistency check: does a character\'s look or voice drift between episodes?',
    'mk.rd.x3': 'Image generation: prompt → the image AI you choose → Results',
    'mk.rd.x4': 'Export as vertical-scroll webtoon images',
    'mk.rd.later': 'After that',
    'mk.rd.l1': 'Format v0.3 candidates: notes between authors, panel size, camera',
    'mk.rd.l2': 'One-click connector install',
    'mk.rd.l3': 'Blender add-on: work folder → animatic → animation and video',
    'mk.next.h': 'Try it yourself',
    'mk.next.p': 'The editor is a single file. Download it, open it in Chrome, done.',
    'mk.next.btn': 'Install · Download&nbsp; →',

    /* ---------- install · download ---------- */
    'title.start': 'NadoBoard · Install guide and downloads',
    'tip.dl.editor': 'Download the NadoBoard editor\nDownloads the single file nadoboard.html. Open it in Chrome or Edge and start.',
    'tip.dl.all': 'Download the full package\nA zip with the editor, connector, skill, sample work and format spec. Unzip it to use.',
    'tip.dl.skill': 'Download the NadoConti skill\nThe skill zip to upload to the Claude app or web. Upload it as is, without unzipping.',
    'st.kicker': 'Install guide · Downloads',
    'st.h': 'Start <em>now</em><br>with a single file.',
    'st.lead': 'The editor needs no installation. Download it and open it in Chrome. Add the Claude connections one at a time, when you need them.',
    'st.dl.h': 'Downloads',
    'st.dl.p': 'Version 0.2 · November 29, 2026. If this is your first time, the editor alone is enough.',
    'st.d1.h': 'NadoBoard editor',
    'st.d1.p': 'An editor for writing webtoon scripts and storyboards as a table. One file, no installation.',
    'st.d1.meta': 'HTML file · about 145 KB · Chrome · Edge',
    'st.d2.h': 'Full package',
    'st.d2.p': 'The editor, the connector (MCP), the Claude skill source, the sample work "나도웹툰" and the format spec. Needed for the connector.',
    'st.d2.meta': 'zip · about 120 KB · unzip to use',
    'st.d3.h': 'NadoConti skill',
    'st.d3.p': 'Upload it to the Claude app or web and your Claude reads and writes NadoConti and outlines from a synopsis.',
    'st.d3.meta': 'zip · about 9 KB · upload as is, do not unzip',
    'st.d.btn': 'Download&nbsp; ↓',
    'st.dl.note': 'Source code and change history are on <a href="https://github.com/atr2023korea-creator/nadoboard" target="_blank" rel="noopener">GitHub</a>. Editor and tool code: MIT. Format spec and documents: CC BY 4.0.',

    'st.need.h': 'What you need',
    'st.n1.h': 'Chrome or Edge', 'st.n1.p': 'To open the editor. Saving straight into your work folder works in Chrome and Edge.',
    'st.n2.h': 'A Claude account', 'st.n2.p': 'To work with Claude through the skill or artifact. It uses your own Claude.',
    'st.n3.h': 'Node.js', 'st.n3.p': 'Only for the connector. Install it from nodejs.org.',

    'st.g1.h': '1. Open the editor', 'st.g1.pill': 'About 1 minute · no install',
    'st.g1.s1.h': 'Download the editor',
    'st.g1.s1.p': 'Get <code>nadoboard.html</code> with [Download] above. To see the sample work too, get the full package and unzip it.',
    'st.g1.s2.h': 'Open it in Chrome or Edge',
    'st.g1.s2.p': 'Double-click the file or drag it into a Chrome window. If your default browser is different, right-click the file → Open with → Chrome.',
    'st.g1.s3.h': 'Open a work folder',
    'st.g1.s3.p': 'Press [Open] (<kbd>Ctrl</kbd>+<kbd>O</kbd>) and choose a work folder. The sample is <code>samples/나도웹툰</code> in the full package. For a new work, just start writing cuts.',
    'st.g1.s4.h': 'Allow folder access',
    'st.g1.s4.p': 'When Chrome asks whether to let the site view and edit files, allow it. The editor saves only inside the folder you chose.',
    'st.g1.s5.h': 'Write and save',
    'st.g1.s5.p': 'Hover over a button to see how to use it. Save with <kbd>Ctrl</kbd>+<kbd>S</kbd>: the script (.ndc), work settings and images (assets) are saved in the work folder.',
    'st.g1.note': '<b>In other browsers</b> the editor cannot save straight into a folder, so it saves the whole work as one zip and opens that zip later. Switch the screen language to English in [Settings].',

    'st.g2.h': '2. Install the Claude skill', 'st.g2.pill': 'Optional · about 2 minutes',
    'st.g2.p': 'Upload the skill and your Claude learns the NadoConti format, genre and structure knowledge, and the tree method.',
    'st.g2.s1.h': 'Download the skill zip',
    'st.g2.s1.p': 'Get <code>nadoconti-skill.zip</code> from [NadoConti skill] above. <b>Do not unzip it.</b>',
    'st.g2.s2.h': 'Upload it in Claude settings',
    'st.g2.s2.p': 'In the Claude app or claude.ai, go to Settings → Capabilities, upload the zip under Skills and turn it on. Menu names and places may differ by app version.',
    'st.g2.s3.h': 'Talk to it',
    'st.g2.s3.p': '"Make a NadoConti outline from this synopsis" → Claude asks how to unfold the story (tree recommended / all at once) and goes on. "Write an image prompt for cut #1-2 of episode 1" works too.',
    'st.g2.note': 'On a <b>Team plan</b>, an admin may need to turn skills on. In <b>Claude Code</b>, copy the <code>skills/nadoconti</code> folder from the full package into <code>~/.claude/skills/</code>.',

    'st.g3.h': '3. Install the connector (MCP)', 'st.g3.pill': 'Optional · about 5 minutes · needs Node.js',
    'st.g3.p': 'With the connector, the Claude desktop app or Claude Code reads and writes the work folder on your computer directly. Say "expand episode 3" and Claude shows the outline, then saves it as an .ndc file once you confirm.',
    'st.g3.s1.h': 'Install Node.js',
    'st.g3.s1.p': 'Install the LTS version from <a href="https://nodejs.org" target="_blank" rel="noopener">nodejs.org</a>. Nothing else is needed.',
    'st.g3.s2.h': 'Unzip the full package and pick a works folder',
    'st.g3.s2.p': 'Unzip the full package, for example into <code>Documents\\nadoboard</code>. The connector reads rule documents from the same package, so <b>keep the folder structure as is</b>. Also make one folder to hold your works (e.g. <code>Documents\\MyWorks</code>).',
    'st.g3.s3.h': 'Add it to the Claude desktop app config',
    'st.g3.s3.p': 'In the Claude app, open Settings → Developer → Edit Config to open <code>claude_desktop_config.json</code>, and add the following. Adjust the paths to your computer; on Windows write <code>\\\\</code>.',
    'st.g3.s4.h': 'Quit and restart the Claude app completely',
    'st.g3.s4.p': 'Quit Claude from the system tray too, then start it again. The first time, it asks whether to allow it. Try asking "What works are in MyWorks?"',
    'st.g3.s5.h': 'In Claude Code, one line is enough',
    'st.g3.s5.p': 'Run this in a terminal.',
    'st.g3.note': '<b>Safety:</b> the connector never reads or writes outside the work folder, and keeps the previous content in <code>.nado-backup/</code> inside the work folder before overwriting. It is more accurate together with the skill.',

    'st.faq.h': 'Frequently asked questions',
    'tip.faq': 'Open question\nClick to show the answer, click again to hide it.',
    'st.q1': 'Does it cost anything?',
    'st.a1': 'NadoBoard and NadoConti are free and open. Claude features run on your own Claude account, so they follow that account\'s plan and usage.',
    'st.q2': 'Is my script uploaded anywhere?',
    'st.a2': 'The editor runs in the browser on your computer and saves the work in the folder you chose. Only what you send with a button or paste goes to Claude.',
    'st.q3': 'Does it work on a phone?',
    'st.a3': 'For now the editor is made for Chrome and Edge on a computer. This website can be viewed on a phone.',
    'st.q4': 'Can I use NadoConti files with other AIs?',
    'st.a4': 'Yes. It is plain Markdown text, so any AI chat understands it when pasted. The editor\'s [Copy for AI] copies that text in one go.',
    'st.q5': 'Where do I report a problem?',
    'st.a5': 'Please leave it in <a href="https://github.com/atr2023korea-creator/nadoboard/issues" target="_blank" rel="noopener">GitHub issues</a>.',
  },
};

const $ = s => document.querySelector(s);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const savedLang = store.get('nado.lang');
const prefs = {
  lang: savedLang === 'en' || savedLang === 'ko' ? savedLang : ((navigator.language || 'ko').startsWith('ko') ? 'ko' : 'en'),
  tips: store.get('nado.tips') !== '0',
};
const t = k => I18N[prefs.lang][k] ?? I18N.ko[k] ?? k;

function applyLang() {
  document.documentElement.lang = prefs.lang;
  const page = document.body.dataset.page;
  document.title = t(page ? 'title.' + page : 'title');
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(e => { e.innerHTML = t(e.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-aria]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-alt]').forEach(e => { e.alt = t(e.dataset.i18nAlt); });
  document.querySelectorAll('[data-tip-key]').forEach(e => { e.dataset.tip = t(e.dataset.tipKey); });
  const bl = $('#b-lang');
  bl.textContent = prefs.lang === 'ko' ? 'EN' : '한국어';
  bl.setAttribute('aria-label', t('tip.lang').split('\n')[0]);
  document.querySelectorAll('[data-set-lang]').forEach(b => b.classList.toggle('on', b.dataset.setLang === prefs.lang));
  motionLabel();
}
let motionLabel = () => {};
function setLang(l) { prefs.lang = l; store.set('nado.lang', l); applyLang(); }

/* 설정 */
const panel = $('#prefs'), bPrefs = $('#b-prefs');
function togglePrefs(open = panel.hidden) { panel.hidden = !open; bPrefs.setAttribute('aria-expanded', String(open)); hideTip(); }
bPrefs.onclick = e => { e.stopPropagation(); togglePrefs(); };
document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target)) togglePrefs(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideTip(); if (!panel.hidden) { togglePrefs(false); bPrefs.focus(); } } });
$('#b-lang').onclick = () => setLang(prefs.lang === 'ko' ? 'en' : 'ko');
document.querySelectorAll('[data-set-lang]').forEach(b => { b.onclick = () => setLang(b.dataset.setLang); });
const pTips = $('#p-tips');
pTips.checked = prefs.tips;
pTips.onchange = () => { prefs.tips = pTips.checked; store.set('nado.tips', prefs.tips ? '1' : '0'); if (!prefs.tips) hideTip(); };

/* 말풍선 (철칙 1): 마우스를 올리거나 키보드로 이동하면 이름과 사용법 */
const tipEl = $('#tip');
let tipTarget = null, tipTimer = 0;
function showTip(target) {
  const text = target.dataset.tip;
  if (!prefs.tips || !text) return;
  const [head, ...rest] = text.split('\n');
  const b = document.createElement('b'); b.textContent = head;
  tipEl.replaceChildren(b, rest.join('\n'));
  tipEl.classList.add('show');
  const r = target.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
  let y = r.bottom + 8;
  if (y + th > innerHeight - 8) y = r.top - th - 8;
  tipEl.style.left = x + 'px'; tipEl.style.top = Math.max(8, y) + 'px';
}
function hideTip() { clearTimeout(tipTimer); tipTarget = null; tipEl.classList.remove('show'); }
function queueTip(target) { if (target === tipTarget) return; hideTip(); tipTarget = target; tipTimer = setTimeout(() => showTip(target), 350); }
document.addEventListener('mouseover', e => { const tg = e.target.closest?.('[data-tip]'); tg ? queueTip(tg) : hideTip(); });
document.addEventListener('focusin', e => { const tg = e.target.closest?.('[data-tip]'); tg ? queueTip(tg) : hideTip(); });
document.addEventListener('focusout', e => { if (e.target === tipTarget) hideTip(); });
document.addEventListener('mousedown', hideTip);
document.addEventListener('touchstart', hideTip, { passive: true });
document.addEventListener('scroll', hideTip, true);

/* ================= 물방울 (새벽 이슬 시안의 Canvas 구현) ================= */
const canvas = $('#droplets');
if (canvas) {   // 물방울은 첫 화면에만 있다
const ctx = canvas.getContext('2d');
const motion = $('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;   // 모션 줄이기면 멈춘 장면으로 시작
let visible = true;             // 장면이 화면 안에 있고 페이지가 보일 때만 그린다
let frame = 0, time = 1.4, last = 0;
const pi = Math.PI, tau = 2 * pi;
const style = { back: ['#faffec', '#dfebca', '#aad0a1'], ring: '#4c805b' };

function glow(x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  return g;
}
function drop(x, y, r, tt, satellites = []) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i <= 88; i++) {
    const a = i * tau / 88;
    let radius = r * (1 + .047 * Math.sin(3 * a + tt * 1.4) + .033 * Math.cos(2 * a - tt));
    for (const s of satellites) {   // 작은 방울이 다가오는 쪽 표면이 몽실하게 부푼다
      const distance = Math.hypot(s.x - x, s.y - y);
      const angle = Math.atan2(s.y - y, s.x - x);
      const closeness = Math.max(0, 1 - Math.abs(distance - r) / (r * .62));
      radius += s.r * .84 * closeness * Math.exp((Math.cos(a - angle) - 1) * 19);
    }
    const px = Math.cos(a) * radius, py = Math.sin(a) * radius * .94;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const glass = ctx.createRadialGradient(-r * .30, -r * .41, r * .02, 0, 0, r * 1.08);
  glass.addColorStop(0, '#ffffff60');
  glass.addColorStop(.59, '#f7ffe818');
  glass.addColorStop(.80, '#ccefab19');
  glass.addColorStop(.93, '#4e826b45');
  glass.addColorStop(1, '#ffffff8c');
  ctx.shadowColor = '#305f3b31';
  ctx.shadowBlur = r * .20;
  ctx.shadowOffsetY = r * .11;
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // 얇은 테두리를 따라 천천히 도는 무지갯빛
  let rim = '#9fc9b4';   // 오래된 브라우저는 단색 테두리
  if (ctx.createConicGradient) {
    rim = ctx.createConicGradient(tt * .7, 0, 0);
    const colors = ['#cf69a8', '#e9aa62', '#fff5a2', '#73c69c', '#71bfdc', '#9c88d7', '#cf69a8'];
    for (const [i, color] of colors.entries()) rim.addColorStop(i / (colors.length - 1), color);
  }
  ctx.save();
  ctx.globalAlpha = .49 + .30 * Math.sin(tt * .89) ** 2;
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(.9, r * .019);
  ctx.stroke();
  ctx.restore();

  // 반사광
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = glow(r * .35, r * .48, r * .55, '#f9fff1a1', '#fff0');
  ctx.fillRect(-r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  ctx.save();
  ctx.rotate(-.67);
  ctx.scale(1, .25);
  ctx.fillStyle = glow(-r * .23, -r * 2.38, r * .46, '#ffffffef', '#fff0');
  ctx.fillRect(-r, -r * 3, r * 2, r * 1.35);
  ctx.restore();
  ctx.strokeStyle = '#ffffffae';
  ctx.lineWidth = Math.max(.65, r * .011);
  ctx.beginPath();
  ctx.ellipse(r * .025, r * .02, r * .91, r * .83, -.37, 3.96, 4.87);
  ctx.stroke();
  ctx.restore();
}
function glint(x, y, r, alpha, angle) {   // 접점에서만 짧게 반짝이는 빛
  if (alpha < .035) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = glow(0, 0, r * 2.4, '#ffffffdf', '#fff0');
  ctx.fillRect(-r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
  ctx.fillStyle = '#fffefa';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * pi / 4;
    const length = i % 2 ? r * .17 : (i % 4 ? r * .67 : r);
    const px = Math.cos(a) * length, py = Math.sin(a) * length;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function render(tt) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const px = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px); }
  ctx.setTransform(px, 0, 0, px, 0, 0);
  const unit = Math.min(w, h);
  const x = w * .53 + unit * .024 * Math.sin(tt * .69);
  const y = h * .49 + unit * .022 * Math.sin(tt * 1.13);
  const r = unit * .22;
  ctx.clearRect(0, 0, w, h);
  const field = ctx.createRadialGradient(x, y, unit * .06, x, y, unit * .77);
  field.addColorStop(0, style.back[0]); field.addColorStop(.55, style.back[1]); field.addColorStop(1, style.back[2]);
  ctx.fillStyle = field; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.strokeStyle = style.ring;
  for (let i = 0; i < 5; i++) {
    const f = (i / 5 + tt * .049) % 1;
    ctx.globalAlpha = (1 - f) * .28;
    ctx.beginPath(); ctx.ellipse(x, y + unit * .21, unit * (.13 + f * .49), unit * (.035 + f * .20), -.27, 0, tau); ctx.stroke();
  }
  ctx.restore();
  const beads = Array.from({ length: 6 }, (_, i) => {
    const phase = (tt * .155 + i / 6) % 1;
    const angle = i * 2.399 + tt * .11 + phase * .35;
    const distance = unit * (.13 + .33 * (1 - phase) ** 1.15);
    return { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance * .88, r: unit * (.031 + .027 * (i % 3) / 2) * Math.min(1, phase * 13, (1 - phase) * 9) };
  });
  for (const b of beads) {
    const distance = Math.hypot(b.x - x, b.y - y);
    if (distance > r * .83 && b.r > .1) drop(b.x, b.y, b.r, tt + b.r * .17);
  }
  drop(x, y, r, tt, beads);
  for (const [i, b] of beads.entries()) {
    const dx = b.x - x, dy = b.y - y;
    const distance = Math.hypot(dx, dy);
    const contact = (distance - r - b.r * .45) / (unit * .022);
    const light = Math.exp(-contact * contact * .75) * Math.min(1, b.r / (unit * .02));
    const flash = light * (.70 + .30 * Math.cos(contact * 3 - i));
    const sx = x + dx / distance * r, sy = y + dy / distance * r * .94;
    glint(sx, sy, unit * .036, flash, -.35);
    glint(sx - dy / distance * unit * .028, sy + dx / distance * unit * .028, unit * .014, light * .65, .18);
  }
}
function animate(now) {
  if (last) time += Math.min((now - last) / 1000, .05);
  last = now; render(time); frame = requestAnimationFrame(animate);
}
motionLabel = () => { motion.textContent = t(paused ? 'motion.play' : 'motion.stop'); motion.setAttribute('aria-pressed', String(paused)); };
function updateMotion() {
  cancelAnimationFrame(frame); frame = 0; last = 0;
  motionLabel();
  if (paused || !visible) render(time); else frame = requestAnimationFrame(animate);
}
motion.addEventListener('click', () => { paused = !paused; updateMotion(); });
reduced.addEventListener('change', e => { paused = e.matches; updateMotion(); });
new ResizeObserver(() => render(time)).observe(canvas);
let onScreen = true;
const syncVisible = () => { const v = onScreen && !document.hidden; if (v !== visible) { visible = v; updateMotion(); } };
new IntersectionObserver(es => { onScreen = es[0].isIntersecting; syncVisible(); }).observe(canvas);
document.addEventListener('visibilitychange', syncVisible);
updateMotion();
}

applyLang();
