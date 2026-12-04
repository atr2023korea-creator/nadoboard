// 나도 AI 로그인 토큰 같은 비밀은 운영체제 암호화(윈도우 DPAPI·맥 키체인)로 감싸 파일에 둔다 (2026-12-04 보안 점검 10).
// 예전엔 편집기 localStorage 에 평문으로 있었다. 암호화를 못 쓰는 컴퓨터면 저장하지 않고 false (편집기가 예전처럼 둔다).
// Electron 없이 시험할 수 있게 safeStorage 를 받아 쓴다.
'use strict';
const fs = require('fs');
const path = require('path');
const KEYS = new Set(['nado-token']); // 편집기가 쓸 수 있는 이름만

function createSecrets(file, safeStorage) {
  const can = () => { try { return !!safeStorage?.isEncryptionAvailable(); } catch { return false; } };
  const load = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { return {}; } };
  return {
    available: can,
    get(key) {
      if (!KEYS.has(key) || !can()) return '';
      const v = load()[key];
      try { return v ? safeStorage.decryptString(Buffer.from(v, 'base64')) : ''; } catch { return ''; }
    },
    set(key, value) {
      if (!KEYS.has(key) || !can()) return false;
      const all = load(), s = String(value ?? '');
      if (s) all[key] = safeStorage.encryptString(s).toString('base64'); else delete all[key];
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(all));
      return true;
    },
  };
}
module.exports = { createSecrets, KEYS };
