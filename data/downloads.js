/* 다운로드 쪽 공개 스위치 (download.html만 읽음, main.js보다 먼저).
   윈도우 PC 설치판(pc)은 2026-12-04부터 공개: GitHub 릴리스 → 나도 서버 비밀값 NADO_DOWNLOADS의 pc → /v1/dl/pc(나라만 셈).
   카드는 download.html의 '지금 받기' 칸에 바로 적혀 있다(false로 돌리면 '개발 중' 칸으로 옮겨진다).
   태블릿(tablet)도 '지금 받기'에 바로 적혀 있고 서버 내려받기 주소를 쓴다. 나도메모(memo)는 2026-12-17부터 공개: 받을 파일이 없고 카드 단추가 https://nadotool.com/memo/ 를 바로 연다.
   '개발 중' 칸에 적힌 카드는 true로 바꾸면 '지금 받기'로 옮겨지고 버튼이 서버 내려받기 주소로 바뀐다. 아이패드 카드는 스위치 없이 '개발 중'에 남는다.
   맥 시험판(2026-12-17)은 download.html의 '맥 시험판' 칸에 GitHub 시험판 릴리스(mac-test-<판>) 주소와 SHA-256을 바로 적는다. */
const NADO_DL_READY = { pc: true, tablet: true, memo: true };
/* PC와 태블릿 설치 파일의 버전 및 SHA-256 (파일이 바뀌지 않았는지 확인하는 값). 릴리스 때 여기만 바꾼다: PowerShell에서
   Get-FileHash NadoBoard-Setup.exe -Algorithm SHA256 → Hash 값(64글자)을 그대로 붙여 넣기. 비어 있으면 화면에 줄을 띄우지 않는다. */
const NADO_DL_RELEASE = {
  "pc": {
    "version": "0.1.81",
    "sha256": "e78eca1b4ba0307f20b2323e40100e784cc1d0e42ac2a44ada71c2f4fa64b817"
  },
  "tablet": {
    "version": "1.0.44",
    "sha256": "9dc1e893169b2919480c47bfa246c89eccdeba23345261505f71b31523f1c3e1"
  }
};

(function () {
  const API = 'https://nado-api.atr2023korea.workers.dev';
  const NAME = { pc: 'pc', tablet: 'tab', memo: 'memo' };   // 번역 키 이름 (dl.pc.* · dl.tab.* · dl.memo.*)
  const now = document.querySelector('#dl-now'), soon = document.querySelector('#dl-soon');
  if (!now || !soon) return;
  for (const [k, on] of Object.entries(NADO_DL_READY)) {
    if (!on && now.querySelector('#' + k)) {   // 공개를 거둘 때: 버튼을 소식 링크로 바꿔 '개발 중'으로
      const c = now.querySelector('#' + k), b = c.querySelector('a');
      c.classList.add('soon'); c.querySelector('.warn')?.remove(); c.querySelector('.wininst')?.remove(); c.querySelector('.sha')?.remove(); c.querySelector('.meta').dataset.i18n = 'dl.dev.meta';
      b.href = 'news.html'; b.removeAttribute('download'); b.classList.add('ghost'); b.dataset.i18n = 'dl.btn.news'; b.dataset.tipKey = 'tip.dl.news';
      soon.querySelector('.dl-grid').prepend(c); continue;
    }
    const card = soon.querySelector('#' + k);
    if (!on || !card) continue;
    const n = NAME[k], a = card.querySelector('a');
    card.classList.remove('soon');
    card.querySelector('.meta').dataset.i18n = 'dl.' + n + '.ready';
    a.href = API + '/v1/dl/' + k;
    a.classList.remove('ghost');
    a.dataset.i18n = k === 'memo' ? 'dl.btn.open' : 'dl.btn';
    a.dataset.tipKey = 'tip.dl.' + n;
    if (k === 'memo') { a.target = '_blank'; a.rel = 'noopener'; } else a.setAttribute('download', '');
    now.querySelector('.dl-grid').append(card);
  }
  if (!soon.querySelector('.dlc')) soon.hidden = true;
  // SHA-256: 64글자 16진수일 때만 보인다 (자리표시·잘못 넣은 값은 숨김)
  for (const [k, { version, sha256: v }] of Object.entries(NADO_DL_RELEASE)) {
    const badge = now.querySelector('#' + k + ' .release-version');
    if (badge && version) badge.textContent = 'v' + version + ' · ';
    const box = now.querySelector('#' + k + ' .sha'), h = String(v || '').trim().toLowerCase();
    if (!box || !/^[0-9a-f]{64}$/.test(h)) continue;
    box.querySelector('.hash').textContent = h; box.hidden = false;
  }
})();
