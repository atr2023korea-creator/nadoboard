// 데스크톱판 메뉴와 대화상자 문구. 한국어를 먼저 쓰고 영어는 그 번역 (철칙 2).
// 메뉴의 tip은 말풍선(철칙 1): 맥에서는 메뉴 말풍선으로 보이고, 윈도우는 메뉴 말풍선을 지원하지 않아 편집기 버튼 말풍선이 대신한다.
// Electron 없이 시험할 수 있게 순수 함수로 둔다. 실제 메뉴는 main.js가 이 틀에 동작을 붙여 만든다.
'use strict';

const I18N = {
  ko: {
    'm.file': '파일', 'm.edit': '편집', 'm.view': '보기', 'm.help': '도움말',
    'new': '새 화', 'new.tip': '새 화를 만들어요.\n지금 작품 폴더에 다음 화로 이어서 써요.',
    'open': '작품 폴더 열기…', 'open.tip': '작품 폴더를 골라 열어요.\n폴더 안의 화(.ndc)·작품설정·구성·그림을 함께 읽어요.',
    'save': '저장', 'save.tip': '지금 작품 폴더에 저장해요.\n덮어쓰기 전 이전 내용은 .nado-backup 폴더에 남아요.',
    'saveas': '다른 이름으로 저장…', 'saveas.tip': '화 파일 이름을 바꿔 저장해요.',
    'recent': '최근 작품', 'recent.tip': '최근에 연 작품 폴더를 바로 열어요.', 'recent.none': '(없음)',
    'recent.clear': '목록 지우기', 'recent.clear.tip': '최근 작품 목록만 지워요. 파일은 그대로예요.',
    'refs': '레퍼런스 보관함 폴더…', 'refs.tip': '그림체 고르기(📚)에 보일 레퍼런스 보관함 폴더를 골라요.\nlibrary.json 이 있는 폴더예요. 읽기만 하고 바꾸지 않아요.',
    'dlg.notRefs': '레퍼런스 보관함 폴더가 아니에요 (library.json 없음).', 'dlg.refsSet': '레퍼런스 {n}개를 그림체 고르기에서 볼 수 있어요.',
    'reveal': '작품 폴더 보기', 'reveal.tip': '지금 작품 폴더를 탐색기(파인더)로 열어요.',
    'quit': '끝내기', 'quit.tip': '나도보드를 닫아요. 저장 안 한 내용이 있으면 먼저 물어요.',
    'undo': '되돌리기', 'redo': '다시 하기', 'cut': '잘라내기', 'copy': '복사', 'paste': '붙여넣기', 'selectAll': '모두 선택',
    'reload': '새로 고침', 'reload.tip': '편집기를 다시 불러와요. 저장 안 한 내용이 있으면 먼저 물어요.',
    'zoomIn': '크게', 'zoomOut': '작게', 'zoomReset': '원래 크기', 'fullscreen': '전체 화면',
    'devtools': '개발자 도구', 'devtools.tip': '문제를 찾을 때 쓰는 도구예요.',
    'about': '나도보드 정보', 'about.tip': '버전과 만든 사람을 보여 줘요.',
    'site': '나도컷 홈페이지', 'site.tip': '나도컷(nadocut.com)을 웹 브라우저로 열어요.',
    'update': '업데이트 확인', 'update.tip': '새 버전이 있는지 지금 확인해요.\n새 버전은 저절로 받아 두고, 다 받으면 다시 시작할지 물어요. 켤 때와 몇 시간마다 저절로도 확인해요.',
    // 대화상자
    'dlg.pick': '작품 폴더 고르기', 'dlg.pickBtn': '이 폴더 쓰기',
    'dlg.unsaved': '저장하지 않은 내용이 있어요.', 'dlg.unsaved.detail': '저장하지 않고 닫으면 고친 내용이 사라져요.',
    'dlg.saveClose': '저장하고 닫기', 'dlg.discard': '저장 안 하고 닫기', 'dlg.cancel': '취소',
    'dlg.missing': '작품 폴더를 찾을 수 없어요:', 'dlg.ok': '확인',
    'dlg.about': '나도보드 {v}\nAtrnova · MIT License\nAI 웹툰 대본·콘티 편집기',
    'dlg.noClaude': '이 컴퓨터에서 Claude를 찾지 못했어요.', 'dlg.noClaude.detail': 'Claude 데스크톱 앱을 설치하고 내 계정으로 로그인한 뒤 다시 눌러 주세요. 나도보드는 그 안의 Claude Code로 내 구독을 써요.',
    'dlg.getClaude': 'Claude 받으러 가기',
    'dlg.login': '브라우저에서 내 Claude 계정으로 로그인해요.', 'dlg.login.detail': '로그인 창이 열려요. 팀 요금제를 쓰면 승인 화면의 "Switch organization(조직 전환)"으로 팀을 고르세요. 로그인이 끝나면 나도보드가 저절로 알아채요(최대 3분).',
    'dlg.loginGo': '로그인 창 열기',
  },
  en: {
    'm.file': 'File', 'm.edit': 'Edit', 'm.view': 'View', 'm.help': 'Help',
    'new': 'New episode', 'new.tip': 'Start a new episode.\nIt continues as the next episode in the current work folder.',
    'open': 'Open work folder…', 'open.tip': 'Pick a work folder to open.\nEpisodes (.ndc), settings, outline and images in it are read together.',
    'save': 'Save', 'save.tip': 'Save to the current work folder.\nThe previous version is kept in the .nado-backup folder before overwriting.',
    'saveas': 'Save as…', 'saveas.tip': 'Save the episode file under a new name.',
    'recent': 'Recent works', 'recent.tip': 'Open a recently used work folder.', 'recent.none': '(none)',
    'recent.clear': 'Clear list', 'recent.clear.tip': 'Clears only the recent list. Files stay as they are.',
    'refs': 'Reference library folder…', 'refs.tip': 'Pick the reference library folder shown in the style picker (📚).\nThe folder that has library.json. It is only read, never changed.',
    'dlg.notRefs': 'Not a reference library folder (no library.json).', 'dlg.refsSet': '{n} references are available in the style picker.',
    'reveal': 'Show work folder', 'reveal.tip': 'Open the current work folder in Explorer (Finder).',
    'quit': 'Quit', 'quit.tip': 'Close NadoBoard. You are asked first if there are unsaved changes.',
    'undo': 'Undo', 'redo': 'Redo', 'cut': 'Cut', 'copy': 'Copy', 'paste': 'Paste', 'selectAll': 'Select all',
    'reload': 'Reload', 'reload.tip': 'Reload the editor. You are asked first if there are unsaved changes.',
    'zoomIn': 'Zoom in', 'zoomOut': 'Zoom out', 'zoomReset': 'Actual size', 'fullscreen': 'Full screen',
    'devtools': 'Developer tools', 'devtools.tip': 'Tools for finding problems.',
    'about': 'About NadoBoard', 'about.tip': 'Shows the version and the author.',
    'site': 'NadoCut website', 'site.tip': 'Open NadoCut (nadocut.com) in your web browser.',
    'update': 'Check for updates', 'update.tip': 'Check now whether a new version is out.\nA new version is downloaded in the background, and you are asked whether to restart when it is ready. It is also checked at start and every few hours.',
    'dlg.pick': 'Pick a work folder', 'dlg.pickBtn': 'Use this folder',
    'dlg.unsaved': 'You have unsaved changes.', 'dlg.unsaved.detail': 'If you close without saving, your changes will be lost.',
    'dlg.saveClose': 'Save and close', 'dlg.discard': 'Close without saving', 'dlg.cancel': 'Cancel',
    'dlg.missing': 'Cannot find the work folder:', 'dlg.ok': 'OK',
    'dlg.about': 'NadoBoard {v}\nAtrnova · MIT License\nAI webtoon script & storyboard editor',
    'dlg.noClaude': 'Claude was not found on this computer.', 'dlg.noClaude.detail': 'Install the Claude desktop app, sign in with your account, then press again. NadoBoard uses your subscription through its Claude Code.',
    'dlg.getClaude': 'Get Claude',
    'dlg.login': 'Sign in with your Claude account in the browser.', 'dlg.login.detail': 'A sign-in window opens. If you use a Team plan, choose your team with "Switch organization" on the approval screen. NadoBoard notices when you are signed in (up to 3 minutes).',
    'dlg.loginGo': 'Open sign-in',
  },
};

const tr = (lang, key, vars = {}) => (I18N[lang]?.[key] ?? I18N.ko[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

// 메뉴 틀: { label, tip, accelerator, action | role | submenu }. action은 main.js가 동작으로 바꾼다.
function menuTemplate(lang, { recent = [], isMac = false, hasFolder = false } = {}) {
  const T = k => tr(lang, k);
  const item = (key, action, accelerator, extra = {}) => ({ label: T(key), tip: I18N.ko[key + '.tip'] !== undefined ? T(key + '.tip') : '', action, accelerator, ...extra });
  const recentItems = recent.length
    ? [...recent.map((r, i) => ({ label: `${i + 1}. ${r.name}${r.file ? ' · ' + r.file : ''}`, tip: r.path, action: 'recent:' + i })), { type: 'separator' }, item('recent.clear', 'recent-clear')]
    : [{ label: T('recent.none'), enabled: false }];
  return [
    {
      label: T('m.file'), submenu: [
        item('new', 'new', 'CmdOrCtrl+N'),
        item('open', 'open', 'CmdOrCtrl+O'),
        { label: T('recent'), tip: T('recent.tip'), submenu: recentItems },
        { type: 'separator' },
        item('save', 'save', 'CmdOrCtrl+S'),
        item('saveas', 'saveas', 'CmdOrCtrl+Shift+S'),
        item('reveal', 'reveal', undefined, { enabled: hasFolder }),
        item('refs', 'refs-dir'),
        ...(isMac ? [] : [{ type: 'separator' }, item('quit', 'quit', 'Alt+F4')]),
      ],
    },
    {
      label: T('m.edit'), submenu: [
        { label: T('undo'), role: 'undo' }, { label: T('redo'), role: 'redo' }, { type: 'separator' },
        { label: T('cut'), role: 'cut' }, { label: T('copy'), role: 'copy' }, { label: T('paste'), role: 'paste' },
        { label: T('selectAll'), role: 'selectAll' },
      ],
    },
    {
      label: T('m.view'), submenu: [
        item('reload', 'reload', 'CmdOrCtrl+R'),
        { type: 'separator' },
        { label: T('zoomIn'), role: 'zoomIn' }, { label: T('zoomOut'), role: 'zoomOut' }, { label: T('zoomReset'), role: 'resetZoom' },
        { label: T('fullscreen'), role: 'togglefullscreen' },
        { type: 'separator' },
        item('devtools', 'devtools', 'CmdOrCtrl+Shift+I'),
      ],
    },
    {
      label: T('m.help'), submenu: [
        item('site', 'site'),
        item('update', 'update'),
        { type: 'separator' },
        item('about', 'about'),
      ],
    },
  ];
}

// 오른쪽 클릭 메뉴 (2026-12-04 대표님 "다른 앱에서 복사한 글을 붙여넣기가 안돼"): Electron은 기본 오른쪽 클릭 메뉴가 없다.
// 글 칸이면 되돌리기·잘라내기·복사·붙여넣기·모두 선택, 글을 고른 곳이면 복사. p = webContents 'context-menu'의 params
function contextTemplate(lang, p = {}) {
  const T = k => tr(lang, k), f = p.editFlags || {};
  if (p.isEditable) return [
    { label: T('undo'), role: 'undo', enabled: f.canUndo !== false }, { label: T('redo'), role: 'redo', enabled: f.canRedo !== false }, { type: 'separator' },
    { label: T('cut'), role: 'cut', enabled: f.canCut !== false }, { label: T('copy'), role: 'copy', enabled: f.canCopy !== false }, { label: T('paste'), role: 'paste' },
    { type: 'separator' }, { label: T('selectAll'), role: 'selectAll' },
  ];
  if (String(p.selectionText || '').trim()) return [{ label: T('copy'), role: 'copy' }];
  return [];
}
module.exports = { I18N, tr, menuTemplate, contextTemplate };
