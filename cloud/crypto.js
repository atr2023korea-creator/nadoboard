// 나도 클라우드 저장 암호화 (봉투 암호화, DESIGN.md 6장)
// - 사용자마다 데이터 키(32바이트)를 만들고, 그 키는 서버 마스터 키로 감싸(AES-256-GCM) 저장한다.
// - 파일은 데이터 키로 AES-256-GCM 암호화. 덧붙임 데이터(AAD)에 "계정 + 해시"를 넣어 남의 칸으로 옮겨도 풀리지 않게 한다.
// - 탈퇴하면 감싼 데이터 키를 먼저 지운다 → 남은 덩어리는 바로 못 읽는다.
'use strict';
const crypto = require('crypto');

const IV = 12, TAG = 16;
function seal(key, plain, aad) {
  const iv = crypto.randomBytes(IV), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
function open(key, box, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, box.subarray(0, IV));
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(box.subarray(IV, IV + TAG));
  return Buffer.concat([d.update(box.subarray(IV + TAG)), d.final()]);
}

// masterKey: 32바이트 Buffer (실제 서버는 비밀값 NADO_CLOUD_KEY, base64)
function createVault(masterKey) {
  if (!Buffer.isBuffer(masterKey) || masterKey.length !== 32) throw new Error('클라우드 마스터 키는 32바이트여야 합니다.');
  return {
    newWrappedKey: email => seal(masterKey, crypto.randomBytes(32), 'key:' + email).toString('base64'),
    unwrap: (email, wrapped) => open(masterKey, Buffer.from(wrapped, 'base64'), 'key:' + email),
    encrypt: (dataKey, email, hash, bytes) => seal(dataKey, bytes, email + ':' + hash),
    decrypt: (dataKey, email, hash, box) => open(dataKey, box, email + ':' + hash),
  };
}

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

module.exports = { createVault, sha256 };
