// 출시 키 비밀번호를 이 윈도 계정으로 잠가 두고 푸는 도우미 (server/tools/secret.js 예비본과 같은 방식, 값은 명령줄에 안 남김)
'use strict';
const os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const PASS_FILE = path.join(process.env.NADO_SECRET_DIR || path.join(os.homedir(), '.nado'), 'TABLET_KEYSTORE_PASS.dpapi');
function ps(script, input, file) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.Security; ' + script],
    { input: input || '', env: { ...process.env, NADO_SECRET_PATH: file }, stdio: ['pipe', 'pipe', 'inherit'] }).toString('utf8');
}
// 한글 비밀번호도 깨지지 않게 PowerShell과는 base64로만 주고받는다
const protect = (file, value) => ps("$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); [IO.File]::WriteAllBytes($env:NADO_SECRET_PATH, [Security.Cryptography.ProtectedData]::Protect($b, $null, 'CurrentUser'))", Buffer.from(String(value), 'utf8').toString('base64'), file);
const unprotect = file => Buffer.from(ps("[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:NADO_SECRET_PATH), $null, 'CurrentUser')))", '', file).trim(), 'base64').toString('utf8');
module.exports = { protect, unprotect, PASS_FILE };
