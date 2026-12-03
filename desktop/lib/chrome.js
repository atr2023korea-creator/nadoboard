// 크롬으로 열기 (결제는 무조건 크롬: 2026-12-02 대표님 "요금제 결제는 무조건 크롬 브라우저로 연결해")
// 윈도우: 흔한 설치 자리에서 chrome.exe 를 찾아 그 주소로 띄운다. 맥: open -a "Google Chrome". 없으면 null (부르는 쪽이 기본 브라우저로 열고 안내)
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function chromePaths(env = process.env, platform = process.platform) {
  if (platform === 'win32') {
    return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]
      .filter(Boolean).map(b => path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }
  if (platform === 'darwin') return ['/Applications/Google Chrome.app'];
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'];
}
function findChrome(exists = p => fs.existsSync(p), env = process.env, platform = process.platform) {
  return chromePaths(env, platform).find(p => { try { return exists(p); } catch { return false; } }) || null;
}
// https 주소만. 크롬을 띄웠으면 true, 크롬이 없으면 false
function openInChrome(url, { run = spawn, find = findChrome, platform = process.platform } = {}) {
  if (!/^https:\/\//i.test(String(url || ''))) throw new Error('https 주소만 열 수 있어요');
  const exe = find();
  if (!exe) return false;
  const [cmd, args] = platform === 'darwin' ? ['open', ['-a', exe, url]] : [exe, [url]];
  const c = run(cmd, args, { detached: true, stdio: 'ignore' });
  c.unref?.();
  return true;
}
module.exports = { chromePaths, findChrome, openInChrome };
