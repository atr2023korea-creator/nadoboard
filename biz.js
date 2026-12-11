/* 사업자 정보 칸 (전자상거래법 표기, 모든 나도툴 쪽의 꼬리말). 대표자 이름은 법에 필요한 이 칸에만 쓴다(CLAUDE.md 철칙 5 예외).
   사업자등록증 값(2026-12-02 대표님이 줌). 통신판매업 신고번호·고객센터는 아직 — 자리표시({…})가 하나라도 남아 있으면 칸을 보여 주지 않는다. 나도보드 NADO_BIZ·나도컷 points.html과 같은 값. */
const NADO_BIZ = { name: '에이티알노바(ATR NOVA)', ceo: '김지현', reg: '710-08-03643', mail: '2026-부산금정-0546', addr: '부산광역시 금정구 금강로578번길 20-6, 402호(구서동, 홍원주택)', cs: '1866-3826 · help@nadotool.com', email: 'help@nadotool.com' };
const NADO_BIZ_TEXT = {
  ko: '상호 {name} · 대표자 {ceo} · 사업자등록번호 {reg} · 통신판매업 신고 {mail} · 주소 {addr} · 고객센터 {cs}',
  en: 'Company {name} · CEO {ceo} · Business reg. no. {reg} · Mail-order reg. {mail} · Address {addr} · Support {cs}',
};
function fillBiz(lang) {
  const ready = Object.values(NADO_BIZ).every(v => v && !/^\{.*\}$/.test(v));
  const text = (NADO_BIZ_TEXT[lang] || NADO_BIZ_TEXT.ko).replace(/\{(\w+)\}/g, (_, k) => NADO_BIZ[k]);
  document.querySelectorAll('[data-biz]').forEach(e => { e.hidden = !ready; e.textContent = ready ? text : ''; });
}
fillBiz(document.documentElement.lang === 'en' ? 'en' : 'ko');
