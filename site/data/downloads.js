/* 다운로드 쪽 공개 스위치 (download.html만 읽음, main.js보다 먼저).
   설치 파일 주소를 나도 서버 비밀값 NADO_DOWNLOADS({"pc":"https://…","tablet":"https://…","memo":"https://…"})에 넣어 /v1/dl/<제품>이 열린 뒤에 true로 바꾸고 홈페이지를 다시 배포한다.
   true인 제품은 '곧 나와요'에서 '지금 받기'로 옮겨지고 버튼이 서버 내려받기 주소(나라만 셈)로 바뀐다. 모두 true면 '곧 나와요' 칸은 숨는다. */
const NADO_DL_READY = { pc: false, tablet: false, memo: false };

(function () {
  const API = 'https://nado-api.atr2023korea.workers.dev';
  const NAME = { pc: 'pc', tablet: 'tab', memo: 'memo' };   // 번역 키 이름 (dl.pc.* · dl.tab.* · dl.memo.*)
  const now = document.querySelector('#dl-now'), soon = document.querySelector('#dl-soon');
  if (!now || !soon) return;
  for (const [k, on] of Object.entries(NADO_DL_READY)) {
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
})();
