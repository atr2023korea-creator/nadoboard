// 관리자 화면 2단계 확인(OTP 앱) 준비 도구 — 관리자 한 사람마다 한 번.
//   node server/tools/admin-otp.js make <구글 이메일> [owner|staff]
//     → OTP 비밀을 새로 만들어 이 화면에 한 번만 보여 준다. 휴대폰 OTP 앱(구글 OTP 등)에 [키 직접 입력]으로 넣는다.
//     → 나온 '명단 한 줄'을 비밀값 NADO_ADMINS에 넣는다 (여러 명이면 ; 로 잇기): npx wrangler secret put NADO_ADMINS (값은 붙여 넣기, 저장소·파일에 쓰지 않음)
//   node server/tools/admin-otp.js check     → 환경 변수 NADO_ADMINS를 읽어 명단이 올바른지만 본다 (비밀은 보여 주지 않음)
// 휴대폰을 잃어버리면: make로 새 비밀을 만들고 NADO_ADMINS를 바꿔 넣는다 (예전 비밀은 바로 못 씀).
'use strict';
const { newOtpSecret, parseAdmins, maskEmail } = require('../admin');

function main(argv, log = console.log) {
  const [cmd, email, role = 'owner'] = argv;
  if (cmd === 'make') {
    if (!/^[^\s@|;]+@[^\s@|;]+$/.test(email || '') || !['owner', 'staff'].includes(role)) throw new Error('쓰는 법: node server/tools/admin-otp.js make <구글 이메일> [owner|staff]');
    const secret = newOtpSecret(), e = email.toLowerCase();
    log('OTP 앱에 넣을 키 (한 번만 보입니다):');
    log('  ' + secret.match(/.{1,4}/g).join(' '));
    log('  계정 이름: 나도 관리자 · 종류: 시간 기준');
    log('');
    log('NADO_ADMINS에 넣을 명단 한 줄:');
    log('  ' + e + '|' + role + '|' + secret);
    return { email: e, role, secret };
  }
  if (cmd === 'check') {
    const list = parseAdmins(process.env.NADO_ADMINS || '');
    if (!list.length) { log('관리자 명단이 비었거나 형식이 틀렸습니다 (이메일|역할|비밀;…)'); return []; }
    for (const a of list) log('  ' + maskEmail(a.email) + '  ' + (a.role === 'owner' ? '대표(owner)' : '직원(staff)'));
    return list;
  }
  throw new Error('쓰는 법: node server/tools/admin-otp.js make <구글 이메일> [owner|staff] | check');
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
module.exports = { main };
