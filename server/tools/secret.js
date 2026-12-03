// 비밀값(마스터 키·관리자 키) 만들고 보관하기 — 값은 화면·파일 원문·저장소 어디에도 남기지 않는다.
//   node server/tools/secret.js make NADO_CLOUD_KEY     새 키를 만들어 ① 이 컴퓨터의 윈도 계정으로 잠근 예비본(%USERPROFILE%\.nado\<이름>.dpapi)에 두고
//                                                       ② Cloudflare 비밀값으로 넣는다 (npx wrangler secret put, 값은 표준 입력으로만 넘김)
//   node server/tools/secret.js push NADO_CLOUD_KEY     예비본에 있는 키를 Cloudflare에 다시 넣기 (서버를 새로 만들 때)
//   node server/tools/secret.js check NADO_CLOUD_KEY    예비본이 있고 풀리는지만 확인 (값은 보여 주지 않음)
// 예비본은 같은 윈도 계정으로만 풀린다. 컴퓨터를 바꾸기 전에는 cloud/DEPLOY.md의 "키 옮기기"를 따른다.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');

const NAMES = ['NADO_CLOUD_KEY', 'NADO_ADMIN_KEY', 'NADO_PAY_KEY', 'ANTHROPIC_API_KEY', 'WAVESPEED_API_KEY', 'FAL_KEY', 'FAL_BILLING_KEY', 'PORTONE_API_SECRET', 'PORTONE_WEBHOOK_SECRET'];
// 공급사에서 받은 키(사람이 붙여 넣음). 화면에 보이지 않게 받아 잠근 예비본에만 둔다 → 그다음 push로 서버에
const PASTED = ['ANTHROPIC_API_KEY', 'WAVESPEED_API_KEY', 'FAL_KEY', 'FAL_BILLING_KEY', 'PORTONE_API_SECRET', 'PORTONE_WEBHOOK_SECRET']; // 포트원 값은 콘솔에서 복사 → ask (server/PAYMENT.md 6장)
const dir = () => process.env.NADO_SECRET_DIR || path.join(os.homedir(), '.nado');
const fileOf = name => path.join(dir(), name + '.dpapi');

// 윈도 DPAPI (현재 사용자). 값과 경로는 명령줄이 아니라 표준 입력·환경 변수로 넘긴다
function ps(script, input, file) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.Security; ' + script],
    { input: input || '', env: { ...process.env, NADO_SECRET_PATH: file }, stdio: ['pipe', 'pipe', 'inherit'] }).toString('utf8').trim();
}
const protect = (file, value) => ps("$b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd().Trim()); [IO.File]::WriteAllBytes($env:NADO_SECRET_PATH, [Security.Cryptography.ProtectedData]::Protect($b, $null, 'CurrentUser'))", value, file);
const unprotect = file => ps("[Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:NADO_SECRET_PATH), $null, 'CurrentUser')))", '', file);

// 다른 도구(pass.js)가 쓰는 읽기: 환경 변수가 먼저, 없으면 예비본
function read(name) {
  if (process.env[name]) return process.env[name];
  const f = fileOf(name);
  if (!fs.existsSync(f)) return '';
  if (process.platform !== 'win32') throw new Error('예비본은 윈도에서만 풀 수 있습니다. 환경 변수 ' + name + '로 넘겨 주세요.');
  return unprotect(f);
}
function wranglerPut(name, value) {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(npx, ['wrangler', 'secret', 'put', name], { cwd: path.join(__dirname, '..'), input: value, stdio: ['pipe', 'inherit', 'inherit'], shell: process.platform === 'win32' });
}

if (require.main === module) {
  const [cmd, name, flag] = process.argv.slice(2);
  if (!NAMES.includes(name)) { console.error('쓰는 법: node server/tools/secret.js make|push|check ' + NAMES.join('|')); process.exit(2); }
  const f = fileOf(name);
  if (cmd === 'ask') {
    // node server/tools/secret.js ask ANTHROPIC_API_KEY : 붙여 넣은 값을 화면에 보이지 않게 받아 잠근 예비본에 저장 (값은 출력하지 않음)
    if (!PASTED.includes(name)) { console.error('ask는 공급사 키에만 씁니다: ' + PASTED.join(', ')); process.exit(2); }
    fs.mkdirSync(dir(), { recursive: true });
    process.stdout.write(name + ' 값을 붙여 넣고 Enter (글자는 보이지 않습니다): ');
    const stdin = process.stdin; let v = '';
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume(); stdin.setEncoding('utf8');
    stdin.on('data', ch => {
      for (const c of ch) {
        if (c === '\u0003') { process.stdout.write('\n취소했습니다.\n'); process.exit(1); }
        if (c === '\r' || c === '\n') {
          if (stdin.isTTY) stdin.setRawMode(false);
          stdin.pause(); process.stdout.write('\n');
          v = v.trim();
          if (v.length < 20) { console.error('값이 너무 짧습니다. 다시 해 주세요.'); process.exit(1); }
          protect(f, v);
          console.log(name + ': 받았습니다 (' + v.length + '글자). 이 컴퓨터의 잠근 예비본에 넣었습니다. Claude에게 "넣었어"라고 알려 주세요.');
          process.exit(0);
        }
        if (c === '\u007f' || c === '\b') v = v.slice(0, -1); else v += c;
      }
    });
    return;
  }
  if (cmd === 'make') {
    if (PASTED.includes(name)) { console.error(name + '은(는) 받은 값을 붙여 넣는 키입니다. make 대신 ask를 쓰세요.'); process.exit(2); }
    if (fs.existsSync(f)) { console.error(`이미 ${name} 예비본이 있습니다(${f}). 덮어쓰면 클라우드 작품을 못 읽게 될 수 있어 멈춥니다. Cloudflare에 다시 넣으려면 push를 쓰세요.`); process.exit(1); }
    fs.mkdirSync(dir(), { recursive: true });
    const value = crypto.randomBytes(32).toString('base64');
    protect(f, value);
    if (unprotect(f) !== value) { fs.unlinkSync(f); console.error('예비본 확인 실패. 아무것도 바꾸지 않았습니다.'); process.exit(1); }
    console.log(`${name}: 새 키를 만들어 예비본에 잠가 두었습니다 → ${f}`);
    if (flag !== '--local') { wranglerPut(name, value); console.log(`${name}: Cloudflare 비밀값으로 넣었습니다.`); }
  } else if (cmd === 'push') {
    const value = read(name);
    if (!value) { console.error(name + ' 예비본이 없습니다.'); process.exit(1); }
    wranglerPut(name, value);
    console.log(`${name}: 예비본의 키를 Cloudflare 비밀값으로 넣었습니다.`);
  } else if (cmd === 'check') {
    const value = fs.existsSync(f) && unprotect(f);
    // 붙여 넣은 공급사 키(ask)는 길이만, 만든 키(make)는 32바이트인지 본다
    const okLen = value && (PASTED.includes(name) ? value.trim().length >= 20 : Buffer.from(value, 'base64').length === 32);
    console.log(okLen ? `${name}: 예비본이 있고 이 윈도 계정으로 풀립니다 (${PASTED.includes(name) ? value.trim().length + '글자' : '32바이트'}).` : `${name}: 예비본이 없거나 풀리지 않습니다.`);
    process.exit(okLen ? 0 : 1);
  } else { console.error('make | push | check 중 하나를 써 주세요.'); process.exit(2); }
}

module.exports = { read, fileOf, NAMES };
