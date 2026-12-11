/* 나도툴 모든 쪽이 함께 쓰는 머리줄·전체 메뉴(☰)·로그인·꼬리말.
   main.js보다 먼저 읽어 자리(#mast·#foot)를 채우고, 문구는 NADO_MORE_I18N으로 main.js의 I18N에 합친다 (한국어 먼저, 영어는 번역).
   동작(전체 메뉴 열기·로그인)은 main.js의 t·prefs·hideTip을 누를 때 쓴다. */
window.NADO_MORE_I18N = window.NADO_MORE_I18N || { ko: {}, en: {} };
Object.assign(window.NADO_MORE_I18N.ko, {
  'nav.products': '제품', 'nav.pricing2': '요금', 'nav.download': '다운로드', 'nav.help': '도움말', 'nav.nadocut': '나도컷',
  'tip.cta.free': '무료로 시작하기\n나도보드를 내려받는 쪽으로 가요. 내 AI를 연결하면 무료로 써요.',
  'title.notfound': '나도툴 · 없는 쪽', 'nf.h': '찾는 쪽이 없어요', 'nf.lead': '주소가 바뀌었거나 잘못 적혔어요. 아래에서 가려던 곳을 골라 주세요.', 'nf.home': '첫 화면으로', 'nf.download': '다운로드', 'nf.help': '도움말',
  'tip.nf.home': '첫 화면으로\n나도툴 첫 화면으로 가요.', 'tip.nf.download': '다운로드\n나도보드와 나도 프로그램을 내려받는 쪽으로 가요.', 'tip.nf.help': '도움말\n자주 묻는 질문과 사용법을 찾아봐요.',
  'legal.koOnly': '이 문서는 한국어판이 공식 문서예요.', 'menu.h': '전체 메뉴', 'btn.close': '닫기', 'btn.login': '로그인', 'btn.logout': '로그아웃',
  'acct.me': '내 정보', 'acct.plan': '요금제', 'acct.who': '{email} 계정으로 로그인했어요.',
  'm.products': '제품', 'm.start': '시작하기', 'm.price': '요금', 'm.help': '도움말', 'm.nado': '나도',
  'm.all': '전체 제품 보기', 'm.download': '다운로드', 'm.install': '설치하고 시작하기', 'm.guide': '사용법 가이드',
  'm.plans': '요금제', 'm.refund': '환불 규정', 'm.credits': '추가 크레딧',
  'm.faq': '자주 묻는 질문', 'm.news': '업데이트 소식', 'm.support': '고객센터·문의',
  'm.nadori': '대표 캐릭터 나도리', 'm.make': '만드는 것과 앞으로의 길', 'm.terms': '이용약관', 'm.privacy': '개인정보 처리방침', 'm.nadocut': '나도컷 (독자 서비스)',
  'prod.board': '나도보드', 'prod.board.sub': 'PC · 태블릿', 'prod.board.one': '시놉시스 한 줄에서 컷과 그림 프롬프트까지 만드는 작업 도구',
  'prod.viewer': '웹툰뷰어', 'prod.viewer.sub': '올리기 전 마무리', 'prod.viewer.one': '말풍선·컷 간격을 다듬고 게시용 세로 그림으로 굽는 곳',
  'prod.video': '영상편집기', 'prod.video.sub': '컷·씬 영상 잇기', 'prod.video.one': '컷과 씬마다 만든 영상을 순서대로 이어 붙이는 도구',
  'prod.memo': '나도메모', 'prod.memo.sub': '핸드폰 앱', 'prod.memo.one': '떠오른 생각을 작품·화·씬·컷에 바로 적어 PC로 보내는 앱',
  'prod.cloud': '나도 클라우드', 'prod.cloud.sub': '작품 동기화', 'prod.cloud.one': 'PC·태블릿·핸드폰의 작품 폴더를 같은 상태로 맞추는 저장 공간',
  'prod.ai': '나도 AI · 크레딧', 'prod.ai.sub': '유료 AI', 'prod.ai.one': '내 AI 연결 없이 바로 쓰는 유료 AI, 크레딧으로 계산',
  'prod.novel': '소설 쓰기', 'prod.novel.sub': '웹소설', 'prod.novel.one': '같은 작품을 소설로 쓰고 웹툰·영상 판과 오가는 기능',
  'prod.publish': '나도컷 게시', 'prod.publish.sub': '독자에게 올리기', 'prod.publish.one': '완성한 화를 nadocut.com 웹툰관·소설관에 올리는 기능',
  'foot.tag': '누구나 작가가 될 수 있으니까.',
  'foot.adultHall': '나도컷 성인관 (19세)', 'tip.adultHall': '나도컷 성인관 (19세, 새 탭)\n19세 웹툰·영상만 모은 닫힌 곳이에요. 로그인하고 성인 확인(한국은 휴대폰 본인 인증)을 해야 들어가요. 청소년은 들어갈 수 없어요.',
  'prob.login': '로그인하지 못했어요',
  'err.network': '인터넷 연결이나 나도 서버에 닿지 못했어요. 잠시 뒤 다시 해 주세요.',
  'err.bad_google': '구글 로그인 정보를 받지 못했어요. 다시 로그인해 주세요.',
  'err.origin': '이 주소에서는 아직 구글 로그인을 쓸 수 없어요. 곧 열려요.',
  'err.other': '알 수 없는 문제로 로그인하지 못했어요. 다시 해 보고, 계속되면 고객센터로 알려 주세요.',
  'tip.menu': '전체 메뉴\n모든 제품·다운로드·요금·도움말 쪽을 한눈에 봐요. Esc로 닫아요.',
  'tip.close.menu': '닫기 (Esc)\n전체 메뉴를 닫아요.',
  'tip.nav.products': '제품\n나도보드·웹툰뷰어·영상편집기·나도메모 등 모든 제품을 봐요.',
  'tip.nav.download': '다운로드\nPC·태블릿·핸드폰용 나도 프로그램을 받아요.',
  'tip.nav.help': '도움말\n자주 묻는 질문에서 답을 찾아요.',
  'tip.login': '로그인\n구글 계정으로 로그인해요. 나도보드·나도컷과 같은 계정이에요.',
  'tip.acct': '내 계정\n누르면 내 정보·요금제·로그아웃 메뉴가 열려요.',
  'tip.acct.me': '내 정보\n남은 크레딧·포인트와 결제 내역을 봐요 (나도컷 내 정보 쪽에서 열려요).',
  'tip.acct.plan': '요금제\n이용 중인 요금제와 다른 요금제를 비교해요.',
  'tip.logout': '로그아웃\n이 브라우저에서 로그아웃해요. 작품은 지워지지 않아요.',
  'tip.close.prob': '닫기\n이 알림 창을 닫아요.',
  'tip.m.all': '전체 제품 보기\n나도 제품 여덟 가지를 한 쪽에서 봐요.',
  'tip.m.download': '다운로드\n나도보드 설치판, 나도메모, Claude 스킬을 받아요.',
  'tip.m.install': '설치하고 시작하기\n받은 나도보드를 열고 내 AI를 연결하는 순서예요.',
  'tip.m.guide': '사용법 가이드\n시놉시스부터 나도컷 게시까지 단계별로 따라 해요.',
  'tip.m.plans': '요금제\n무료·기본·헤비 업로더 요금제와 클라우드 용량을 봐요.',
  'tip.m.refund': '환불 규정\n7일 안 환불, 쓴 크레딧 값만 빼고 돌려드리는 규칙이에요.',
  'tip.m.credits': '추가 크레딧\n크레딧이 모자랄 때 사는 묶음이에요.',
  'tip.m.faq': '자주 묻는 질문\n설치·로그인·클라우드·크레딧·정책 질문의 답이에요.',
  'tip.m.news': '업데이트 소식\n나도 제품이 언제 무엇이 바뀌었는지 봐요.',
  'tip.m.support': '고객센터·문의\n메일이나 GitHub로 문의하는 방법이에요.',
  'tip.m.nadori': '대표 캐릭터 나도리\n나도를 대표하는 캐릭터와 그 이야기를 봐요.',
  'tip.m.make': '만드는 것과 앞으로의 길\n나도가 만드는 것과 다음 계획을 봐요.',
  'tip.m.terms': '이용약관\n나도 서비스 이용 규칙이에요.',
  'tip.m.privacy': '개인정보 처리방침\n어떤 정보를 왜 받고 어떻게 지키는지 적었어요.',
  'tip.m.nadocut': '나도컷 (새 탭)\n독자가 웹툰·소설·영상을 보는 nadocut.com을 열어요.',
  'tip.prod': '{name}\n{one}',
  'tip.link': '누르면 이 쪽으로 가요.', 'tip.link.ext': '새 탭에서 열려요.', 'tip.link.mail': '메일 프로그램을 열어 이 주소로 보내요.',
});
Object.assign(window.NADO_MORE_I18N.en, {
  'nav.products': 'Products', 'nav.pricing2': 'Pricing', 'nav.download': 'Download', 'nav.help': 'Help', 'nav.nadocut': 'NadoCut',
  'tip.cta.free': 'Start for free\nGo to the NadoBoard download page. Free when you connect your own AI.',
  'title.notfound': 'NadoTool · Page not found', 'nf.h': 'We can’t find that page', 'nf.lead': 'The address has changed or was mistyped. Pick where you wanted to go below.', 'nf.home': 'Go to home', 'nf.download': 'Download', 'nf.help': 'Help',
  'tip.nf.home': 'Go to home\nGo to the NadoTool home page.', 'tip.nf.download': 'Download\nGo to the page to download NadoBoard and the other Nado apps.', 'tip.nf.help': 'Help\nFind answers in the FAQ and guides.',
  'legal.koOnly': 'This document is available in Korean only. The Korean version is the official one.', 'menu.h': 'All menus', 'btn.close': 'Close', 'btn.login': 'Sign in', 'btn.logout': 'Sign out',
  'acct.me': 'My account', 'acct.plan': 'Plans', 'acct.who': 'Signed in as {email}.',
  'm.products': 'Products', 'm.start': 'Get started', 'm.price': 'Pricing', 'm.help': 'Help', 'm.nado': 'Nado',
  'm.all': 'All products', 'm.download': 'Download', 'm.install': 'Install and start', 'm.guide': 'How-to guide',
  'm.plans': 'Plans', 'm.refund': 'Refund policy', 'm.credits': 'Extra credits',
  'm.faq': 'FAQ', 'm.news': 'What’s new', 'm.support': 'Support & contact',
  'm.nadori': 'Our character Nadori', 'm.make': 'What we make & roadmap', 'm.terms': 'Terms of service', 'm.privacy': 'Privacy policy', 'm.nadocut': 'NadoCut (for readers)',
  'prod.board': 'NadoBoard', 'prod.board.sub': 'PC · Tablet', 'prod.board.one': 'From a one-line synopsis to cuts and image prompts',
  'prod.viewer': 'Webtoon Viewer', 'prod.viewer.sub': 'Finish before posting', 'prod.viewer.one': 'Polish balloons and spacing, then bake tall images for posting',
  'prod.video': 'Video Editor', 'prod.video.sub': 'Join cut & scene clips', 'prod.video.one': 'Join the clips made for each cut and scene in order',
  'prod.memo': 'NadoMemo', 'prod.memo.sub': 'Phone app', 'prod.memo.one': 'Jot ideas on a work, episode, scene or cut and send them to your PC',
  'prod.cloud': 'Nado Cloud', 'prod.cloud.sub': 'Sync your works', 'prod.cloud.one': 'Keeps your work folders the same on PC, tablet and phone',
  'prod.ai': 'Nado AI · Credits', 'prod.ai.sub': 'Paid AI', 'prod.ai.one': 'Paid AI you can use without connecting your own, billed in credits',
  'prod.novel': 'Novel writing', 'prod.novel.sub': 'Web novels', 'prod.novel.one': 'Write the same work as a novel and switch with its webtoon and video editions',
  'prod.publish': 'Publish to NadoCut', 'prod.publish.sub': 'Reach readers', 'prod.publish.one': 'Post finished episodes to the NadoCut webtoon and novel halls',
  'foot.tag': 'Because anyone can be a creator.',
  'foot.adultHall': 'NadoCut Adult Hall (19+)', 'tip.adultHall': 'NadoCut Adult Hall (19+, new tab)\nA closed space with 19+ webtoons and videos only. Sign in and confirm your age (in Korea, mobile identity verification) to enter. Minors cannot enter.',
  'prob.login': 'Couldn’t sign in',
  'err.network': 'Couldn’t reach the internet or the Nado server. Please try again shortly.',
  'err.bad_google': 'Didn’t get your Google sign-in. Please sign in again.',
  'err.origin': 'Google sign-in isn’t available on this address yet. Coming soon.',
  'err.other': 'Couldn’t sign in for an unknown reason. Try again, and contact support if it keeps happening.',
  'tip.menu': 'All menus\nSee every product, download, pricing and help page at once. Esc closes it.',
  'tip.close.menu': 'Close (Esc)\nClose the menu.',
  'tip.nav.products': 'Products\nSee every product: NadoBoard, Webtoon Viewer, Video Editor, NadoMemo and more.',
  'tip.nav.download': 'Download\nGet Nado apps for PC, tablet and phone.',
  'tip.nav.help': 'Help\nFind answers in the FAQ.',
  'tip.login': 'Sign in\nSign in with Google. Same account as NadoBoard and NadoCut.',
  'tip.acct': 'My account\nOpens My account, Plans and Sign out.',
  'tip.acct.me': 'My account\nSee credits, points and payments (opens on NadoCut).',
  'tip.acct.plan': 'Plans\nCompare your plan with the others.',
  'tip.logout': 'Sign out\nSign out of this browser. Your works stay.',
  'tip.close.prob': 'Close\nClose this notice.',
  'tip.m.all': 'All products\nSee all eight Nado products on one page.',
  'tip.m.download': 'Download\nGet the NadoBoard installers, NadoMemo and the Claude skill.',
  'tip.m.install': 'Install and start\nOpen NadoBoard and connect your own AI, step by step.',
  'tip.m.guide': 'How-to guide\nFollow along from synopsis to posting on NadoCut.',
  'tip.m.plans': 'Plans\nFree, Basic and heavy uploader plans plus cloud storage.',
  'tip.m.refund': 'Refund policy\nRefunds within 7 days, minus credits used.',
  'tip.m.credits': 'Extra credits\nPacks to buy when you run low.',
  'tip.m.faq': 'FAQ\nAnswers about install, sign-in, cloud, credits and policy.',
  'tip.m.news': 'What’s new\nSee what changed in Nado products and when.',
  'tip.m.support': 'Support & contact\nHow to reach us by email or GitHub.',
  'tip.m.nadori': 'Our character Nadori\nMeet the character who stands for Nado.',
  'tip.m.make': 'What we make & roadmap\nWhat Nado makes and what comes next.',
  'tip.m.terms': 'Terms of service\nThe rules for using Nado services.',
  'tip.m.privacy': 'Privacy policy\nWhat we collect, why, and how we protect it.',
  'tip.m.nadocut': 'NadoCut (new tab)\nOpen nadocut.com, where readers enjoy webtoons, novels and videos.',
  'tip.prod': '{name}\n{one}',
  'tip.link': 'Click to go to this page.', 'tip.link.ext': 'Opens in a new tab.', 'tip.link.mail': 'Opens your mail app to write to this address.',
});

const NADO_PRODUCT_IDS = ['board', 'viewer', 'video', 'memo', 'cloud', 'ai', 'novel', 'publish'];
// 전체 메뉴 (사이트 지도와 같음). [문구 키, 주소, 말풍선 키]
const NADO_MENU = [
  { h: 'm.products', items: [['m.all', 'products.html', 'tip.m.all'], ...NADO_PRODUCT_IDS.map(id => ['prod.' + id, 'product.html?p=' + id, 'prod:' + id])] },
  { h: 'm.start', items: [['m.download', 'download.html', 'tip.m.download'], ['m.install', 'start.html', 'tip.m.install'], ['m.guide', 'guide.html', 'tip.m.guide']] },
  { h: 'm.price', items: [['m.plans', 'pricing.html', 'tip.m.plans'], ['m.credits', 'pricing.html#credits', 'tip.m.credits'], ['m.refund', 'pricing.html#refund', 'tip.m.refund']] },
  { h: 'm.help', items: [['m.faq', 'faq.html', 'tip.m.faq'], ['m.guide', 'guide.html', 'tip.m.guide'], ['m.news', 'news.html', 'tip.m.news'], ['m.support', 'support.html', 'tip.m.support']] },
  { h: 'm.nado', items: [['m.nadori', 'nadori.html', 'tip.m.nadori'], ['m.make', 'make.html', 'tip.m.make'], ['m.terms', 'terms.html', 'tip.m.terms'], ['m.privacy', 'privacy.html', 'tip.m.privacy'], ['m.nadocut', 'https://nadocut.com', 'tip.m.nadocut']] },
];
// 단색 선 아이콘 (이모지 쓰지 않음)
const NADO_ICON = {
  menu: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  person: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c1.2-3.7 4-5.6 7.2-5.6s6 1.9 7.2 5.6"/></svg>',
  out: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 5h10v10M19 5L8 16"/></svg>',
};
// 제품 표 아이콘: 색 사각형 + 한 글자 (어도비식)
const NADO_TILE = { board: ['보', '#86cdb3'], viewer: ['뷰', '#e3cf9f'], video: ['영', '#e59a8c'], memo: ['메', '#a9c3ef'], cloud: ['클', '#9fd7e6'], ai: ['AI', '#c6b3ec'], novel: ['소', '#f0b8cf'], publish: ['컷', '#c6f490'] };
const nadoTile = (id, cls = '') => `<span class="tile ${cls}" style="--tile:${NADO_TILE[id][1]}" aria-hidden="true">${NADO_TILE[id][0]}</span>`;
const nadoExt = href => /^https?:/.test(href);

(function buildShell() {
  const page = document.body.dataset.page || '';
  const cur = { products: 'products.html', product: 'products.html', pricing: 'pricing.html', download: 'download.html', faq: 'faq.html' }[page];
  const navA = (key, href, tip) => `<a href="${href}"${href === cur ? ' aria-current="page"' : ''}${nadoExt(href) ? ' target="_blank" rel="noopener"' : ''} data-i18n="${key}" data-tip-key="${tip}"></a>`;
  const mast = document.getElementById('mast');
  if (mast) mast.innerHTML = `<div class="wrap">
    <button id="b-menu" class="ib" type="button" aria-expanded="false" aria-controls="drawer" data-i18n-aria="menu.h" data-tip-key="tip.menu">${NADO_ICON.menu}</button>
    <a class="brand" href="./" data-tip-key="tip.brand.home"><span class="moon" aria-hidden="true"></span><span>나도<b>툴</b></span></a>
    <nav data-i18n-aria="nav.label">
      ${navA('nav.products', 'products.html', 'tip.nav.products')}${navA('nav.pricing2', 'pricing.html', 'tip.nav.pricing')}${navA('nav.download', 'download.html', 'tip.nav.download')}${navA('nav.help', 'faq.html', 'tip.nav.help')}<a href="https://nadocut.com" target="_blank" rel="noopener" data-tip-key="tip.nav.nadocut"><span data-i18n="nav.nadocut"></span>${NADO_ICON.out}</a>
    </nav>
    <div class="ctrl">
      <button id="b-lang" class="mini hide-sm" type="button" data-tip-key="tip.lang"></button>
      <button id="b-prefs" class="mini hide-sm" type="button" aria-haspopup="true" aria-expanded="false" data-i18n="btn.prefs" data-tip-key="tip.prefs"></button>
      <a class="pill sm hide-sm" href="download.html" data-i18n="cta.free" data-tip-key="tip.cta.free"></a>
      <button id="b-login" class="login" type="button" data-i18n="btn.login" data-tip-key="tip.login"></button>
      <div class="acct-wrap" id="acct-wrap" hidden>
        <button id="b-acct" class="acct" type="button" aria-haspopup="true" aria-expanded="false" data-tip-key="tip.acct"><span class="face">${NADO_ICON.person}</span><span class="mail" id="acct-mail"></span></button>
        <div class="acct-menu" id="acct-menu" hidden>
          <div class="who" id="acct-who"></div>
          <a href="https://nadocut.com/points.html" target="_blank" rel="noopener" data-i18n="acct.me" data-tip-key="tip.acct.me"></a>
          <a href="pricing.html" data-i18n="acct.plan" data-tip-key="tip.acct.plan"></a>
          <button id="b-logout" type="button" data-i18n="btn.logout" data-tip-key="tip.logout"></button>
        </div>
      </div>
      <div id="gsi-box" hidden></div>
      <div id="prefs" class="prefs" hidden>
        <b data-i18n="prefs.h"></b>
        <label class="row" data-tip-key="tip.prefs.tips"><input type="checkbox" id="p-tips"><span><span data-i18n="prefs.tips"></span><small data-i18n="prefs.tips.desc"></small></span></label>
        <div class="row lang-row"><span data-i18n="prefs.lang"></span><span class="seg"><button type="button" data-set-lang="ko" data-tip-key="tip.lang.ko">한국어</button><button type="button" data-set-lang="en" data-tip-key="tip.lang.en">English</button></span></div>
      </div>
    </div>
  </div>`;

  const item = ([key, href, tip]) => {
    const prod = tip.startsWith('prod:') ? tip.slice(5) : '';
    return `<a href="${href}"${nadoExt(href) ? ' target="_blank" rel="noopener"' : ''} ${prod ? `data-prod-tip="${prod}"` : `data-tip-key="${tip}"`}>${prod ? nadoTile(prod, 'xs') : ''}<span data-i18n="${key}"></span>${prod ? `<small data-i18n="prod.${prod}.sub"></small>` : ''}${nadoExt(href) ? NADO_ICON.out : ''}</a>`;
  };
  const drawer = document.createElement('div');
  drawer.id = 'drawer'; drawer.className = 'drawer'; drawer.hidden = true;
  drawer.innerHTML = `<div class="drawer-in" role="dialog" aria-modal="true" aria-labelledby="drawer-h">
    <div class="drawer-head"><b id="drawer-h" data-i18n="menu.h"></b><button id="b-menu-close" class="ib" type="button" data-i18n-aria="btn.close" data-tip-key="tip.close.menu">${NADO_ICON.close}</button></div>
    <div class="drawer-tools"><button type="button" class="mini" id="d-lang" data-tip-key="tip.lang"></button><a class="pill sm" href="download.html" data-i18n="cta.free" data-tip-key="tip.cta.free"></a></div>
    ${NADO_MENU.map(g => `<section><h3 data-i18n="${g.h}"></h3>${g.items.map(item).join('')}</section>`).join('')}
  </div>`;
  document.body.append(drawer);

  const foot = document.getElementById('foot');
  if (foot) foot.innerHTML = `<div class="wrap">
    <div class="foot-grid">
      <div class="foot-brand"><strong data-i18n="brand"></strong><span data-i18n="foot.tag"></span></div>
      ${NADO_MENU.map(g => `<nav data-i18n-aria="${g.h}"><h3 data-i18n="${g.h}"></h3>${g.items.filter(i => i[0] !== 'm.guide' || g.h === 'm.start').map(([key, href, tip]) => `<a href="${href}"${nadoExt(href) ? ' target="_blank" rel="noopener"' : ''} ${tip.startsWith('prod:') ? `data-prod-tip="${tip.slice(5)}"` : `data-tip-key="${tip}"`} data-i18n="${key}"></a>`).join('')}</nav>`).join('')}
    </div>
    <p class="links"><a href="https://github.com/atr2023korea-creator/nadoboard" target="_blank" rel="noopener" data-tip-key="tip.github">GitHub</a><a href="https://github.com/atr2023korea-creator/nadoboard/blob/main/NDC-SPEC.md" target="_blank" rel="noopener" data-tip-key="tip.spec" data-i18n="foot.spec"></a><a href="https://nadocut.com/adult/" target="_blank" rel="nofollow noopener noreferrer" data-tip-key="tip.adultHall" data-i18n="foot.adultHall"></a></p>
    <p class="biz" data-biz hidden></p>
    <p class="copy">© Atrnova</p>
  </div>`;

  if (!document.getElementById('tip')) { const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip); }
  const dlg = document.createElement('dialog');
  dlg.id = 'prob-dlg'; dlg.setAttribute('aria-labelledby', 'prob-h');
  dlg.innerHTML = '<h2 id="prob-h"></h2><p id="prob-why"></p><button type="button" class="pill sm" id="prob-close" data-i18n="btn.close" data-tip-key="tip.close.prob"></button>';
  document.body.append(dlg);
})();

/* ---------- 동작 (main.js가 읽힌 뒤 누를 때 쓰임: t·prefs·hideTip은 main.js 것) ---------- */
const NADO_API = 'https://nado-api.atr2023korea.workers.dev'; // 나도 서버 (나도컷과 같은 곳)
const NADO_GOOGLE_WEB_ID = '1041882452629-r4kpfshkd73p7ggqmsu2u0f36e2ia9j5.apps.googleusercontent.com'; // 공개 값 (나도컷과 같음)
const nadoShell = (() => {
  const g = id => document.getElementById(id);
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  // 계정: 이 브라우저에만 (나도컷과 같은 서버·같은 구글 계정)
  const me = (() => { try { return JSON.parse(localStorage.getItem('nadotool-account')) || {}; } catch { return {}; } })();
  const saveMe = () => { try { localStorage.setItem('nadotool-account', JSON.stringify({ token: me.token || '', email: me.email || '' })); } catch { } };
  async function call(p, body) {
    let r;
    try { r = await fetch(NADO_API + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(me.token ? { authorization: 'Bearer ' + me.token } : {}) }, body: JSON.stringify(body || {}) }); }
    catch { throw { code: 'network' }; }
    let j = {}; try { j = await r.json(); } catch { }
    if (!r.ok) throw { code: j.error || 'other' };
    return j;
  }
  // 안 되는 일은 화면 가운데 창으로 (작은 글씨로 넘기지 않음)
  function problem(e) {
    if (e?.code === 'cancelled') return;
    g('prob-h').textContent = t('prob.login');
    const k = 'err.' + e?.code;
    g('prob-why').textContent = I18N.ko[k] ? t(k) : t('err.other');
    try { g('prob-dlg').showModal(); } catch { g('prob-dlg').open = true; }
  }
  let gsiLoad = null;
  const loadGsi = () => window.google?.accounts?.id ? Promise.resolve() : gsiLoad || (gsiLoad = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = res; sc.onerror = () => { gsiLoad = null; rej({ code: 'network' }); }; document.head.append(sc); }));
  async function login() {
    try {
      await loadGsi();
      const idToken = await new Promise((resolve, reject) => {
        window.google.accounts.id.initialize({ client_id: NADO_GOOGLE_WEB_ID, ux_mode: 'popup', callback: r => r?.credential ? resolve(r.credential) : reject({ code: 'bad_google' }) });
        window.google.accounts.id.prompt(n => { if (n?.isNotDisplayed?.() || n?.isSkippedMoment?.()) { if (n.getNotDisplayedReason?.() === 'invalid_client' || n.getNotDisplayedReason?.() === 'unregistered_origin') return reject({ code: 'origin' }); const b = g('gsi-box'); b.hidden = false; b.replaceChildren(); window.google.accounts.id.renderButton(b, { theme: 'outline', size: 'medium', locale: prefs.lang }); } });
      });
      const r = await call('/v1/auth/google', { idToken, device: '나도툴 웹', scopes: ['points'] });
      me.token = String(r.token || ''); me.email = r.user?.email || '';
      g('gsi-box').hidden = true; saveMe(); render();
    } catch (e) { problem(e); }
  }
  async function logout() { try { await call('/v1/auth/logout', {}); } catch { } me.token = ''; me.email = ''; saveMe(); acct(false); render(); }
  function render() {
    const on = !!(me.token && me.email);
    g('b-login').hidden = on; g('acct-wrap').hidden = !on;
    g('acct-mail').textContent = me.email || '';
    g('acct-who').textContent = on ? fill(t('acct.who'), { email: me.email }) : '';
    g('b-acct').setAttribute('aria-label', me.email || t('btn.login'));
    // 제품 말풍선: 이름 + 한 줄 설명
    document.querySelectorAll('[data-prod-tip]').forEach(e => { const id = e.dataset.prodTip; e.dataset.tip = fill(t('tip.prod'), { name: t('prod.' + id), one: t('prod.' + id + '.one') }); });
    // 글 속 링크에도 말풍선 (철칙 1): 링크 글자 + 어디로 가는지
    document.querySelectorAll('main a:not([data-tip-key]):not([data-tip]), main a[data-auto-tip]').forEach(a => { a.dataset.autoTip = '1'; const k = a.href.startsWith('mailto:') ? 'tip.link.mail' : a.target === '_blank' ? 'tip.link.ext' : 'tip.link'; a.dataset.tip = a.textContent.trim() + '\n' + t(k); });
    const dl = g('d-lang'); if (dl) dl.textContent = prefs.lang === 'ko' ? 'English' : '한국어';
  }
  function acct(open) { g('acct-menu').hidden = !open; g('b-acct').setAttribute('aria-expanded', String(open)); if (open) hideTip(); }
  // 전체 메뉴: 왼쪽에서 열림, Esc·바깥 누르기로 닫힘, 닫으면 ☰로 돌아감
  function drawer(open) {
    const d = g('drawer');
    if (open === !d.hidden) return;
    d.hidden = !open; g('b-menu').setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('drawer-open', open);
    hideTip();
    if (open) g('b-menu-close').focus();
    else g('b-menu').focus();
  }
  function init() {
    g('b-menu').addEventListener('click', () => drawer(true));
    g('b-menu-close').addEventListener('click', () => drawer(false));
    g('drawer').addEventListener('click', e => { if (e.target === g('drawer')) drawer(false); });
    g('drawer').addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); drawer(false); }
      if (e.key === 'Tab') { // 창 안에서만 돌기
        const f = [...g('drawer').querySelectorAll('a,button')]; const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    g('d-lang').addEventListener('click', () => setLang(prefs.lang === 'ko' ? 'en' : 'ko'));
    g('b-login').addEventListener('click', login);
    g('b-logout').addEventListener('click', logout);
    g('b-acct').addEventListener('click', e => { e.stopPropagation(); acct(g('acct-menu').hidden); });
    document.addEventListener('click', e => { if (!g('acct-menu').hidden && !g('acct-wrap').contains(e.target)) acct(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !g('acct-menu').hidden) { acct(false); g('b-acct').focus(); } });
    g('prob-close').addEventListener('click', () => g('prob-dlg').close());
  }
  return { init, render, drawer, me };
})();
