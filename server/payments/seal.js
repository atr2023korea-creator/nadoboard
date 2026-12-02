// 빌링키 암호화 저장 (server/PAYMENT.md 4장). 빌링키 = 대행사가 준 '등록된 카드로 결제할 열쇠'. 새면 남이 결제할 수 있으므로
// 계정 칸에는 AES-256-GCM으로 잠근 값만 둔다. 덧붙임 데이터(AAD)에 계정을 넣어 다른 계정 칸으로 옮기면 풀리지 않게 한다.
// 키: 비밀값 NADO_PAY_KEY(32바이트 base64, node tools/secret.js make NADO_PAY_KEY). 없으면 클라우드 마스터 키(NADO_CLOUD_KEY)에서
//     HKDF로 '결제 전용' 키를 따로 뽑는다 (같은 키를 두 곳에 그대로 쓰지 않음).
'use strict';
const crypto = require('crypto');

const PREFIX = 'enc1:';
function keyFrom({ payKey = '', cloudKey = '' } = {}) {
  if (payKey) { const k = Buffer.from(payKey, 'base64'); if (k.length !== 32) throw new Error('NADO_PAY_KEY는 32바이트(base64)여야 합니다.'); return k; }
  if (cloudKey) { const m = Buffer.from(cloudKey, 'base64'); if (m.length !== 32) throw new Error('NADO_CLOUD_KEY는 32바이트(base64)여야 합니다.'); return Buffer.from(crypto.hkdfSync('sha256', m, Buffer.alloc(0), 'nado-pay-billing-key', 32)); }
  return null;
}

function createSealer(key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('결제 암호화 키는 32바이트여야 합니다.');
  return {
    seal(email, plain) {
      const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
      c.setAAD(Buffer.from('billing:' + email));
      const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
      return PREFIX + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
    },
    // 예전(암호화 전) 값은 그대로 돌려준다 → 다음 저장 때 잠긴다
    open(email, box) {
      if (!box || !String(box).startsWith(PREFIX)) return box || '';
      const b = Buffer.from(String(box).slice(PREFIX.length), 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAAD(Buffer.from('billing:' + email)); d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    },
  };
}
// 키가 없을 때(개발·시험판): 그대로 둔다. 실제 대행사(portone)는 키 없이는 결제를 켜지 않는다 (core.js)
const plainSealer = { seal: (e, k) => k, open: (e, k) => k || '', plain: true };

module.exports = { createSealer, keyFrom, plainSealer, PREFIX };
