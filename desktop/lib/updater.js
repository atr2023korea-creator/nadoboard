// 자동 업데이트 자리. 지금은 꺼 둔다 (서명 인증서·배포 주소가 정해지면 켠다).
// 켤 때 계획: electron-updater(버전 고정) + electron-builder "publish": { provider: "generic", url: "https://nadocut.com/desktop/" }
//  - 서명된 설치 파일만 받는다(윈도우 코드 서명 인증서 필요). 받기 전에 사용자에게 묻는다.
'use strict';
const ENABLED = false;
function setupUpdater(/* app, win */) {
  if (!ENABLED) return { enabled: false };
  return { enabled: true };
}
module.exports = { setupUpdater, ENABLED };
