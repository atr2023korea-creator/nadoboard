// 구글 로그인 확인 (나도 계정은 구글 계정으로만 만든다)
// - 웹(Google Identity Services 버튼)·안드로이드(공식 플러그인)는 ID 토큰을 보내고, 서버가 구글 공개 키로 서명을 확인한다.
// - 데스크톱(Electron)은 시스템 브라우저 + PKCE + 루프백(127.0.0.1)으로 받은 code를 보내고, 서버가 구글과 바꿔 ID 토큰을 받는다
//   (데스크톱 클라이언트 비밀값은 서버 비밀값 NADO_GOOGLE_DESKTOP_SECRET에만. 앱에 넣지 않는다).
// - 확인하는 것: 서명(RS256, 구글 공개 키), 발급자, aud = 우리 클라이언트 ID, 만료, 이메일 확인 여부.
// - 계정 키는 구글 sub(바뀌지 않는 고유 번호). 이메일은 화면에 보여 주는 용도로만 둔다.
// WebCrypto(crypto.subtle)만 써서 Node와 Cloudflare Workers 양쪽에서 돈다.
'use strict';

const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const TOKEN = 'https://oauth2.googleapis.com/token';
const SKEW = 60; // 시계 차이 허용(초)

const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const jsonOf = s => JSON.parse(new TextDecoder().decode(b64u(s)));
const loopback = u => typeof u === 'string' && /^http:\/\/(127\.0\.0\.1|\[::1\]):\d{1,5}(\/[\w\-./]*)?$/.test(u);

// clientIds: { web, desktop, android } (공개 값). desktopSecret: 데스크톱 code 교환용 (비밀값)
function createGoogle({ clientIds = {}, desktopSecret = '', fetch = globalThis.fetch, now = () => Date.now() } = {}) {
  // 비밀값을 붙여 넣을 때 줄바꿈·BOM이 함께 들어가면 구글이 invalid_client로 거절한다 → 앞뒤 공백·BOM 제거
  desktopSecret = String(desktopSecret || '').replace(/[^\x21-\x7e]/g, ''); // 비밀값은 눈에 보이는 영문·숫자·기호뿐
  clientIds = Object.fromEntries(Object.entries(clientIds).map(([k, v]) => [k, String(v || '').trim()]));
  const auds = Object.values(clientIds).filter(Boolean);
  let keys = null, keysUntil = 0, fetchedAt = -Infinity;
  // 실패 이유는 서버 기록에만 남긴다 (토큰·코드·비밀값은 남기지 않음, 이유 낱말과 구글 오류 코드만)
  const bad = (why, extra) => { console.warn('[구글 로그인 실패]', why, extra || ''); const e = new Error('google: ' + why); e.code = 'bad_google'; throw e; };

  async function publicKey(kid) {
    // 모르는 kid(구글이 키를 바꿈)로 다시 받는 것은 1분에 한 번만 — 아무 kid나 보내 구글 인증서를 계속 받게 하는 것을 막는다 (보안 점검 12-04)
    if (!keys || now() > keysUntil || (!keys[kid] && now() - fetchedAt >= 60000)) {
      fetchedAt = now();
      const r = await fetch(CERTS);
      if (!r.ok) bad('certs');
      const age = +((/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [])[1] || 3600);
      keys = {};
      for (const k of (await r.json()).keys || []) keys[k.kid] = k;
      keysUntil = now() + Math.min(age, 86400) * 1000;
    }
    const jwk = keys[kid];
    if (!jwk) bad('kid');
    return crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }

  // ID 토큰 → { sub, email }
  async function verifyIdToken(token) {
    if (!auds.length) bad('not_configured');
    if (typeof token !== 'string' || token.length > 4096) bad('format');
    const parts = token.split('.');
    if (parts.length !== 3) bad('format');
    let head, claims;
    try { head = jsonOf(parts[0]); claims = jsonOf(parts[1]); } catch { bad('format'); }
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') bad('alg');
    const okSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await publicKey(head.kid), b64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    if (!okSig) bad('signature');
    const t = now() / 1000;
    if (!ISSUERS.includes(claims.iss)) bad('iss');
    if (!auds.includes(claims.aud)) bad('aud');
    if (!(claims.exp > t - SKEW) || (claims.iat && claims.iat > t + SKEW)) bad('exp');
    if (typeof claims.sub !== 'string' || !/^\d{1,255}$/.test(claims.sub)) bad('sub');
    if (claims.email_verified !== true && claims.email_verified !== 'true') bad('email_verified');
    return { sub: claims.sub, email: typeof claims.email === 'string' ? claims.email.toLowerCase().slice(0, 254) : '' };
  }

  // 데스크톱: 루프백으로 받은 code + PKCE verifier → 구글과 바꿔 ID 토큰 → 확인
  async function exchangeDesktop({ code, verifier, redirectUri }) {
    if (!clientIds.desktop || !desktopSecret) bad('not_configured');
    if (typeof code !== 'string' || !code || code.length > 2048) bad('format');
    if (typeof verifier !== 'string' || !/^[\w\-.~]{43,128}$/.test(verifier)) bad('verifier');
    if (!loopback(redirectUri)) bad('redirect');
    const r = await fetch(TOKEN, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, code_verifier: verifier, redirect_uri: redirectUri, client_id: clientIds.desktop, client_secret: desktopSecret, grant_type: 'authorization_code' }).toString(),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id_token) bad('exchange', r.status + ' ' + (j.error || '') + ' ' + String(j.error_description || '').slice(0, 120));
    return verifyIdToken(j.id_token); // 구글 토큰(access/refresh)은 쓰지도 저장하지도 않는다
  }

  return { verifyIdToken, exchangeDesktop, configured: () => auds.length > 0 };
}

module.exports = { createGoogle, loopback };
