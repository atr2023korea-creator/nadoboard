// PC판 화면(편집기·뷰어·그림 도구·영상편집기)의 콘텐츠 보안 정책 (2026-12-04 보안 점검 4).
// 목표: 작품 파일에 섞여 들어온 <script>·javascript: 가 돌지 못하게. 화면에 원래 있는 인라인 스크립트는 그때그때 해시로 허락한다.
// 그림·연결은 지금 기능(나도 서버·Claude·그림 주소·data:/blob:)이 그대로 되게 넓게 둔다.
'use strict';
const crypto = require('crypto');

// <script> (src 없는 것) 안의 글 → 'sha256-…'
function scriptHashes(html) {
  const out = new Set();
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (let m; (m = re.exec(String(html))); ) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    // HTML 파서는 줄바꿈 CRLF·CR 을 LF 로 바꾼 뒤 해시를 잰다
    out.add(`'sha256-${crypto.createHash('sha256').update(m[2].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  }
  return [...out];
}
function cspFor(html, origin) {
  const self = `'self' ${origin}`;
  return [
    `default-src ${self}`,
    `script-src ${self} 'wasm-unsafe-eval' ${scriptHashes(html).join(' ')}`.trim(),
    `style-src ${self} 'unsafe-inline'`,
    `img-src ${self} data: blob: https: http://localhost:* http://127.0.0.1:*`,
    `media-src ${self} data: blob:`,
    `font-src ${self} data:`,
    `connect-src ${self} https: wss: data: blob: http://localhost:* http://127.0.0.1:*`,
    `worker-src ${self} blob:`,
    `frame-src ${self} blob: data: about:`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
}
module.exports = { cspFor, scriptHashes };
