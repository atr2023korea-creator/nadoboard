/* 나도 제품 여덟 가지의 소개 (제품 쪽·전체 제품 쪽이 함께 씀). 한국어가 원본, 영어는 그 번역.
   이름·한 줄 소개는 shell.js의 prod.* 문구. 상태: live(지금 쓸 수 있음) · beta(시험 중) · soon(만드는 중) */
window.NADO_PRODUCTS = {
  board: {
    state: 'live', img: 'assets/nadori/dream.jpg',
    links: [['download.html', 'pd.btn.download', 'tip.pd.download'], ['guide.html', 'pd.btn.guide', 'tip.pd.guide']],
    ko: {
      lead: '나도보드는 시놉시스 한 줄에서 출발해 목차·씬·컷을 나누고, 컷마다 그림 AI에 넣을 프롬프트까지 만드는 작업 도구입니다. 작가가 운전대를 잡고, AI는 옆자리에서 돕습니다.',
      feats: [
        ['시놉시스가 첫 단계', '새 작품은 시놉시스 창에서 시작합니다. 대충 써도 장르·매체를 고르면 목차와 캐릭터 시트까지 뽑아 줍니다.'],
        ['한눈에 보는 컷 표', '콘티·장면·연출 의도·대사·레퍼런스·그림 프롬프트·결과가 한 줄에. 표 칸과 파일 제목이 1:1이라 저장될 내용이 예측됩니다.'],
        ['탐색기식 화면', '맨 위 글자 메뉴, 왼쪽 목차 나무, 가운데 컷 표, 오른쪽 미리보기·AI·작품 설정 탭. 익숙한 프로그램처럼 씁니다.'],
        ['여러 매체', '웹툰·출판 만화·애니메이션·실사·숏폼, 그리고 소설. 매체에 맞게 칸 이름과 AI 요청이 바뀝니다.'],
        ['AI 일관성 검사', '외모·말투·복선이 어긋난 컷을 찾아 목록 안에서 바로 고칩니다.'],
        ['인쇄·PDF', '드라마 대본·영화 시나리오·콘티 표(A4 가로, 그림 포함)로 인쇄하거나 PDF로 저장합니다.'],
      ],
      where: 'PC(윈도우) 설치판 · 브라우저에서 여는 웹판 · 안드로이드 태블릿 앱',
    },
    en: {
      lead: 'NadoBoard starts from a one-line synopsis, splits it into contents, scenes and cuts, and writes the prompt for your image AI for every cut. You drive; the AI rides along.',
      feats: [
        ['Synopsis first', 'Every new work starts in the synopsis window. Even a rough one becomes contents and character sheets once you pick a genre and medium.'],
        ['The cut table', 'Storyboard, scene, intent, dialogue, references, image prompt and result in one row. Table cells map 1:1 to file headings, so what gets saved is predictable.'],
        ['Explorer-style layout', 'Text menus on top, a contents tree on the left, the cut table in the middle, Preview, AI and Work settings tabs on the right.'],
        ['Many media', 'Webtoon, print comics, animation, live action, short-form, and novels. Cell names and AI requests follow the medium.'],
        ['AI consistency check', 'Finds cuts where looks, voice or foreshadowing drift, and lets you fix them right in the list.'],
        ['Print and PDF', 'Print or save as a drama script, screenplay or storyboard table (A4 landscape, with images).'],
      ],
      where: 'Windows installer · web version in your browser · Android tablet app',
    },
  },
  viewer: {
    state: 'live', img: 'assets/rain-cut.jpg',
    links: [['guide.html#viewer', 'pd.btn.guide', 'tip.pd.guide']],
    ko: {
      lead: '웹툰뷰어는 나도보드에서 만든 재료를, 독자가 볼 웹툰으로 마무리하는 곳입니다. 공개 전에 내 웹툰을 독자처럼 읽어 보며 고칩니다.',
      feats: [
        ['세로 스크롤로 읽기', '작품 폴더·zip·.ndc를 열어 독자 화면 그대로 읽습니다. 자동 스크롤은 10단계 속도.'],
        ['말풍선 연출', '말풍선 모양 22가지와 꼬리 10가지, 끌어서 자리 잡기. 글자 크기에 맞춰 넉넉하게 그려집니다.'],
        ['컷 크기·간격·순서', '손잡이를 끌어 폭과 높이, 아래 여백을 바꾸고 컷을 위아래로 옮깁니다.'],
        ['대사·장면 글 손보기', '고친 칸의 줄만 바꿔 저장하고, 덮어쓰기 전에 백업합니다. 되돌리기(Ctrl+Z) 지원.'],
        ['게시용 그림 굽기', '다듬은 화면을 가로 800px 세로 그림으로 구워 나도컷에 바로 올립니다.'],
      ],
      where: '나도보드 안에서 열기 · PC·태블릿',
    },
    en: {
      lead: 'Webtoon Viewer is where the materials from NadoBoard become the webtoon readers will see. Read your episode like a reader and fix it before it goes public.',
      feats: [
        ['Read top to bottom', 'Open a work folder, zip or .ndc and read it as readers will. Auto-scroll has 10 speeds.'],
        ['Balloon direction', '22 balloon shapes and 10 tails; drag to place. Balloons size themselves to the text.'],
        ['Cut size, spacing, order', 'Drag handles to change width, height and gap, and move cuts up or down.'],
        ['Touch up dialogue', 'Only the changed lines are saved, with a backup before overwriting. Undo with Ctrl+Z.'],
        ['Bake for posting', 'Bake the finished screen into 800px-wide tall images ready for NadoCut.'],
      ],
      where: 'Opens inside NadoBoard · PC and tablet',
    },
  },
  video: {
    state: 'soon', img: '',
    links: [['news.html', 'pd.btn.news', 'tip.pd.news']],
    ko: {
      lead: '영상편집기는 컷과 씬마다 만든 영상을 순서대로 이어 붙이는 도구입니다. 같은 작품의 웹툰 콘티에서 바로 영상 판으로 넘어갑니다.',
      feats: [
        ['컷·씬 순서 그대로', '콘티의 컷 순서대로 영상 조각이 놓입니다. 빠진 컷이 한눈에 보입니다.'],
        ['숏폼 길이 맞추기', '인스타그램 숏폼 기준 30초 한 편을 기본으로 맞춥니다.'],
        ['영상 판 파일', '같은 화의 영상 판은 작품_1화_영상.ndc처럼 옆에 따로 저장되어 웹툰 판과 섞이지 않습니다.'],
      ],
      where: '만드는 중 — 업데이트 소식에서 알려 드려요',
    },
    en: {
      lead: 'Video Editor joins the clips you made for each cut and scene, in order. Move straight from a webtoon storyboard to its video edition.',
      feats: [
        ['Follows the storyboard', 'Clips line up in storyboard order, so missing cuts stand out.'],
        ['Short-form length', 'Fits a 30-second short-form episode by default.'],
        ['Separate video file', 'The video edition is saved next to the episode, like Work_ep1_video.ndc, so it never mixes with the webtoon edition.'],
      ],
      where: 'In the works — watch What’s new',
    },
  },
  memo: {
    state: 'live', img: '',
    links: [['/memo/', 'pd.btn.memo', 'tip.pd.memo']],
    ko: {
      lead: '나도메모는 걷다가, 버스에서, 자기 전에 떠오른 생각을 바로 적는 핸드폰 앱입니다. 적은 메모는 나도 클라우드를 거쳐 PC의 나도보드에 도착합니다.',
      feats: [
        ['사진과 영상', '사진으로 캐릭터 시트를 만들고 세로 릴스와 숏드라마를 제작합니다.'],
        ['어디에나 메모', '작품 전체·부·화·씬·컷 어디에든 메모를 붙입니다. 목차 나무에서 골라 바로 씁니다.'],
        ['PC에서 바로 쓰기', '나도보드의 메모 탭에 도착한 메모를 칸에 넣고, 다 쓴 메모는 [다 씀]으로 정리합니다.'],
        ['설치 없이 앱처럼', '홈 화면에 추가하면 앱처럼 열립니다(설치형 웹앱). 안드로이드·아이폰 모두.'],
      ],
      where: '핸드폰(안드로이드·아이폰)',
    },
    en: {
      lead: 'NadoMemo is a phone app for ideas that come on a walk, on the bus or before bed. Notes travel through Nado Cloud to NadoBoard on your PC.',
      feats: [
        ['Photos and video', 'Make character sheets from photos, vertical reels and short dramas.'],
        ['Notes anywhere', 'Attach a note to the whole work, a part, episode, scene or cut. Pick it from the contents tree and write.'],
        ['Use them on PC', 'Notes arrive in NadoBoard’s Memo tab; drop them into a cell and mark them Done.'],
        ['An app without installing', 'Add it to your home screen and it opens like an app (installable web app). Android and iPhone.'],
      ],
      where: 'Phone (Android, iPhone)',
    },
  },
  cloud: {
    state: 'beta', img: '',
    links: [['pricing.html', 'pd.btn.pricing', 'tip.pd.pricing'], ['faq.html#cloud', 'pd.btn.faq', 'tip.pd.faq']],
    ko: {
      lead: '나도 클라우드는 PC·태블릿·핸드폰의 작품 폴더를 같은 상태로 맞춰 주는 저장 공간입니다. 글뿐 아니라 그림·영상도 함께 맞춥니다.',
      feats: [
        ['흔히 쓰는 클라우드처럼', '작품 폴더를 펼치면 파일마다 맞춰짐·받을 차례·아직 안 올림이 보입니다.'],
        ['지난 판 보관', '요금제에 따라 지난 판 10~100개를 7~90일 보관해, 실수해도 되돌릴 수 있습니다.'],
        ['내 기기의 작품은 지키기', '클라우드는 기기의 작품을 지우지 않고 맞춥니다. 한꺼번에 많이 지워지려 하면 멈추고 묻습니다.'],
        ['한글 파일 이름', '맥·윈도우·안드로이드에서 한글 이름이 달라 보이는 문제를 맞춰 줍니다.'],
      ],
      where: '용량: 무료 1GB · 기본 20GB · 100GB · 500GB',
    },
    en: {
      lead: 'Nado Cloud keeps your work folders the same on PC, tablet and phone. Not just text: images and video too.',
      feats: [
        ['Like the cloud you know', 'Open a work folder to see each file as synced, to download, or not uploaded yet.'],
        ['Version history', 'Keeps 10 to 100 past versions for 7 to 90 days depending on plan, so mistakes can be undone.'],
        ['Your device comes first', 'The cloud never deletes works on your device to sync. A large deletion stops and asks first.'],
        ['Korean file names', 'Fixes Korean names that look different on Mac, Windows and Android.'],
      ],
      where: 'Storage: Free 1GB · Basic 20GB · 100GB · 500GB',
    },
  },
  ai: {
    state: 'beta', img: '',
    links: [['pricing.html', 'pd.btn.pricing', 'tip.pd.pricing'], ['faq.html#credits', 'pd.btn.faq', 'tip.pd.faq']],
    ko: {
      lead: '나도보드는 내 AI(내 Claude 구독)를 연결하면 무료입니다. 연결 없이 바로 쓰고 싶다면 유료 나도 AI를 씁니다. 나도 AI는 크레딧으로 계산합니다.',
      feats: [
        ['무료: 내 AI 연결', 'Claude 스킬·아티팩트·커넥터로 내 구독을 그대로 씁니다. 나도에 돈을 내지 않습니다.'],
        ['유료: 나도 AI', '나도 서버를 거쳐 얼개·컷 프롬프트·일관성 검사·그림까지. 기본 요금제 월 9,900원.'],
        ['크레딧이 드는 버튼엔 AI', '크레딧이 드는 버튼과 메뉴에는 이름에 "AI"가 붙어 있어 미리 알 수 있습니다.'],
        ['거절되면 이유를', '그림 AI 공급사·나도 정책·Claude 중 누가 왜 거절했는지, 어떻게 고치면 되는지 알려 줍니다.'],
      ],
      where: '나도보드 PC·태블릿 · 설정의 나도 AI 로그인',
    },
    en: {
      lead: 'NadoBoard is free when you connect your own AI (your Claude subscription). To start right away without connecting, use paid Nado AI, billed in credits.',
      feats: [
        ['Free: your own AI', 'Use your own subscription through the Claude skill, artifact or connector. You pay Nado nothing.'],
        ['Paid: Nado AI', 'Outlines, cut prompts, consistency checks and images through the Nado server. Basic plan ₩9,900 a month.'],
        ['“AI” marks credit use', 'Every button and menu that uses credits has “AI” in its name, so you always know.'],
        ['Clear refusals', 'Tells you who refused (image AI provider, Nado policy or Claude), why, and how to fix it.'],
      ],
      where: 'NadoBoard on PC and tablet · Nado AI sign-in in Settings',
    },
  },
  novel: {
    state: 'live', img: '',
    links: [['guide.html#novel', 'pd.btn.guide', 'tip.pd.guide']],
    ko: {
      lead: '나도보드에서 같은 작품을 소설로 씁니다. 구조(목차·줄거리·복선)는 마스터 콘티에서 끝내고, 화 파일에는 그 화의 글만 씁니다.',
      feats: [
        ['문체 고르기', '시점·시제·말투를 작품 설정의 문체 탭에서 고르면 AI가 그대로 따릅니다.'],
        ['AI 이 화 전체 쓰기', '줄거리대로 한 화를 쓰거나, 쓰던 곳에서 이어 씁니다.'],
        ['웹툰·소설·영상 오가기', '가운데 [웹툰][소설][영상] 판으로 같은 화의 세 판을 자유롭게 오갑니다.'],
        ['나도컷 소설관', '완성한 화는 나도컷 소설관에 올립니다.'],
      ],
      where: '나도보드 안의 매체 "소설"',
    },
    en: {
      lead: 'Write the same work as a novel in NadoBoard. Structure (contents, plot, foreshadowing) lives in the master storyboard; each episode file holds only its prose.',
      feats: [
        ['Pick a style', 'Choose point of view, tense and voice in the Style tab of Work settings, and the AI follows it.'],
        ['AI: write this episode', 'Write a whole episode from its plot, or continue from where you stopped.'],
        ['Webtoon, novel, video', 'Switch between the three editions of the same episode with the [Webtoon][Novel][Video] tabs.'],
        ['NadoCut novel hall', 'Post finished episodes to the NadoCut novel hall.'],
      ],
      where: 'The “Novel” medium inside NadoBoard',
    },
  },
  publish: {
    state: 'beta', img: '',
    links: [['https://nadocut.com', 'pd.btn.nadocut', 'tip.m.nadocut']],
    ko: {
      lead: '완성한 화를 독자 서비스 나도컷(nadocut.com)의 웹툰관·소설관에 올립니다. 독자는 무료로 읽고, 유료 화는 포인트로 봅니다.',
      feats: [
        ['말풍선까지 구운 그림', '웹툰뷰어에서 구운 세로 그림을 그대로 올립니다. 어떤 기기에서도 똑같이 보입니다.'],
        ['자동 검사', '올리기 전에 정책 검사를 자동으로 합니다. 19세 작품은 성인 인증한 독자에게만 보입니다.'],
        ['작가 페이지', '내 작품의 조회수와 유료 조회수를 작가만 볼 수 있는 페이지에서 확인합니다(준비 중).'],
        ['작가 정산', '유료 화 매출을 작가와 나눕니다. 정산 규칙은 유료를 열 때 공개합니다.'],
      ],
      where: '나도보드 → 나도컷 · 시험 중',
    },
    en: {
      lead: 'Post finished episodes to the webtoon and novel halls of NadoCut (nadocut.com). Readers read for free, and paid episodes use points.',
      feats: [
        ['Baked images', 'Post the tall images baked in Webtoon Viewer as they are; they look the same on every device.'],
        ['Automatic checks', 'Policy checks run before posting. 19+ works are shown only to age-verified readers.'],
        ['Creator page', 'See views and paid views of your works on a page only creators can open (coming soon).'],
        ['Revenue share', 'Paid episode sales are shared with creators. Terms go public when paid features open.'],
      ],
      where: 'NadoBoard → NadoCut · in testing',
    },
  },
};
Object.assign(window.NADO_MORE_I18N.ko, {
  'pd.state.live': '지금 쓸 수 있어요', 'pd.state.beta': '시험 중', 'pd.state.soon': '만드는 중',
  'pd.feats': '할 수 있는 것', 'pd.where': '어디서 쓰나요', 'pd.others': '다른 나도 제품',
  'pd.btn.memo': '나도메모 열기', 'tip.pd.memo': '나도메모 열기\n모바일 웹앱을 바로 엽니다.',
  'pd.btn.download': '다운로드', 'pd.btn.guide': '사용법 보기', 'pd.btn.news': '업데이트 소식', 'pd.btn.pricing': '요금 보기', 'pd.btn.faq': '자주 묻는 질문', 'pd.btn.nadocut': '나도컷 열기',
  'tip.pd.download': '다운로드\n이 제품을 받는 쪽으로 가요.', 'tip.pd.guide': '사용법 보기\n단계별 사용법 가이드로 가요.', 'tip.pd.news': '업데이트 소식\n언제 나오는지 소식 쪽에서 알려 드려요.',
  'tip.pd.pricing': '요금 보기\n요금제와 용량·크레딧을 비교해요.', 'tip.pd.faq': '자주 묻는 질문\n이 제품에 대한 질문의 답을 봐요.',
  'pd.missing': '찾는 제품이 없어요. 전체 제품에서 골라 주세요.',
  'title.products': '나도툴 · 전체 제품', 'title.product': '나도툴 · {name}',
  'ps.kicker': '나도 제품', 'ps.h': '이야기를 만드는 모든 단계에', 'ps.lead': '시놉시스 한 줄에서 독자에게 닿기까지. 필요한 것만 골라 쓰고, 모두 같은 작품 폴더와 같은 계정으로 이어집니다.',
  'ps.make': '만들기', 'ps.connect': '잇기', 'ps.reach': '독자에게',
});
Object.assign(window.NADO_MORE_I18N.en, {
  'pd.state.live': 'Available now', 'pd.state.beta': 'In testing', 'pd.state.soon': 'In the works',
  'pd.feats': 'What it does', 'pd.where': 'Where to use it', 'pd.others': 'Other Nado products',
  'pd.btn.memo': 'Open NadoMemo', 'tip.pd.memo': 'Open NadoMemo\nLaunch the mobile web app.',
  'pd.btn.download': 'Download', 'pd.btn.guide': 'How to use', 'pd.btn.news': 'What’s new', 'pd.btn.pricing': 'See pricing', 'pd.btn.faq': 'FAQ', 'pd.btn.nadocut': 'Open NadoCut',
  'tip.pd.download': 'Download\nGo to the download page for this product.', 'tip.pd.guide': 'How to use\nGo to the step-by-step guide.', 'tip.pd.news': 'What’s new\nWe’ll announce it on the news page.',
  'tip.pd.pricing': 'See pricing\nCompare plans, storage and credits.', 'tip.pd.faq': 'FAQ\nAnswers to questions about this product.',
  'pd.missing': 'We couldn’t find that product. Pick one from All products.',
  'title.products': 'NadoTool · All products', 'title.product': 'NadoTool · {name}',
  'ps.kicker': 'Nado products', 'ps.h': 'For every step of telling a story', 'ps.lead': 'From a one-line synopsis to your readers. Use only what you need; everything shares the same work folder and account.',
  'ps.make': 'Make', 'ps.connect': 'Connect', 'ps.reach': 'Reach readers',
});
