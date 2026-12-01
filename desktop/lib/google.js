// 데스크톱판 Google 로그인 (구글 정책: 앱 안 창에서 구글 로그인을 열지 않는다)
// 기본 브라우저 + 127.0.0.1 루프백 + PKCE(S256). code 를 구글과 바꾸는 일은 나도 서버가 한다 (클라이언트 비밀값은 앱에 없음).
// 결과 { code, verifier, redirectUri } → 편집기가 POST /v1/auth/google 로 보낸다.
'use strict';
const http = require('http');
const crypto = require('crypto');

// 공개 값 (데스크톱용 OAuth 클라이언트 ID). 시험·개발 때는 환경 변수 NADO_GOOGLE_DESKTOP_ID 로 바꿀 수 있다
const NADO_GOOGLE_DESKTOP_ID = '1041882452629-4jvbrurgaoi6h9bp9hu4idvk1gun8m62.apps.googleusercontent.com';
const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function makePkce() {
  const verifier = b64url(crypto.randomBytes(48)); // 64자
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(18));
  return { verifier, challenge, state };
}

const PAGE = (title, msg) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;padding:40px;text-align:center"><h2>${title}</h2><p>${msg}</p></body>`;

// openExternal(url): 기본 브라우저로 열기. timeoutMs 안에 안 돌아오면 서버를 닫고 { code: 'timeout' } 로 거절
function googleLogin({ clientId = process.env.NADO_GOOGLE_DESKTOP_ID || NADO_GOOGLE_DESKTOP_ID, openExternal, timeoutMs = 120000 } = {}) {
  if (!clientId) return Promise.reject({ code: 'not_ready', message: 'Google 로그인 설정이 아직 없어요.' });
  const { verifier, challenge, state } = makePkce();
  return new Promise((resolve, reject) => {
    let done = false, timer = null, redirectUri = '';
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
      res.writeHead(ok ? 200 : 400, { 'content-type': 'text/html; charset=utf-8' });
      res.end(ok ? PAGE('로그인 완료 · Signed in', '이 창을 닫아도 됩니다. You can close this window.')
        : PAGE('로그인 실패 · Sign-in failed', '나도보드에서 다시 해 주세요. Please try again in Nadoboard.'));
      if (u.searchParams.get('state') !== state) return; // 다른 요청은 무시하고 계속 기다림
      finish(ok ? null : { code: u.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'bad_google', message: u.searchParams.get('error') || '' },
        ok ? { code: u.searchParams.get('code'), verifier, redirectUri } : null);
    });
    function finish(err, val) {
      if (done) return; done = true; clearTimeout(timer);
      server.close(); if (server.closeAllConnections) server.closeAllConnections();
      err ? reject(err) : resolve(val);
    }
    server.on('error', e => finish({ code: 'network', message: e.message }));
    server.listen(0, '127.0.0.1', () => {
      redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
      const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email', code_challenge: challenge, code_challenge_method: 'S256', state, prompt: 'select_account' });
      timer = setTimeout(() => finish({ code: 'timeout', message: '' }), timeoutMs);
      Promise.resolve(openExternal('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString().replace(/\+/g, '%20'))).catch(e => finish({ code: 'network', message: String(e?.message || e) }));
    });
  });
}

module.exports = { googleLogin, makePkce, NADO_GOOGLE_DESKTOP_ID };
