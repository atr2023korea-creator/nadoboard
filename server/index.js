// 로컬 실행: node server/index.js   →  http://localhost:8787
// 비밀 값은 server/.env 에서 읽는다 (저장소에 올리지 않음). ANTHROPIC_API_KEY가 없으면 모의 AI로 돈다.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createApp } = require('./core');
const { createStore } = require('./store');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

// Node http ↔ 웹 표준 Request/Response
function toNodeHandler(handle, base) {
  return async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const r = await handle(new Request(base + req.url, { method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  };
}

function start({ port = 8787, dev = true, store = createStore(), providers, cloud } = {}) {
  if (!providers) {
    const mock = require('./providers/mock');
    let text = mock;
    if (process.env.ANTHROPIC_API_KEY) text = require('./providers/claude').createClaude({ apiKey: process.env.ANTHROPIC_API_KEY });
    const video = {};
    if (process.env.WAVESPEED_API_KEY) video['magi-2'] = require('./providers/wavespeed').createWaveSpeed({ apiKey: process.env.WAVESPEED_API_KEY });
    // 그림: FAL_KEY가 있으면 fal(Seedream 5 Lite·Nano Banana 2), 없으면 모의 그림만
    const image = process.env.FAL_KEY ? require('./providers/fal').createFal({ apiKey: process.env.FAL_KEY }) : { mock };
    providers = { text, image, video };
  }
  const origins = (process.env.NADO_ORIGINS || 'https://nadotool.com,https://localhost,capacitor://localhost,http://localhost:8080,http://127.0.0.1:8080').split(',');
  // 나도 클라우드: 마스터 키(비밀값 NADO_CLOUD_KEY, base64 32바이트). 시험판에서 없으면 켤 때마다 새 키(껐다 켜면 못 읽음)
  if (cloud === undefined) {
    const { createCloud } = require('../cloud/server'), { createCloudStore } = require('../cloud/store'), { createVault } = require('../cloud/crypto');
    const key = process.env.NADO_CLOUD_KEY ? Buffer.from(process.env.NADO_CLOUD_KEY, 'base64') : dev ? require('crypto').randomBytes(32) : null;
    cloud = key ? createCloud({ store: createCloudStore(), vault: createVault(key) }) : null;
  }
  // 결제: 포트원 비밀값이 있으면 포트원(시험 채널), 없으면 시험판은 모의 결제 (돈이 오가지 않음)
  const payProvider = process.env.PORTONE_API_SECRET ? require('./payments/portone').createPortOne({ apiSecret: process.env.PORTONE_API_SECRET, webhookSecret: process.env.PORTONE_WEBHOOK_SECRET || '', storeId: process.env.PORTONE_STORE_ID || '', channelKey: process.env.PORTONE_CHANNEL_KEY || '', billingChannelKey: process.env.PORTONE_BILLING_CHANNEL_KEY || '', test: process.env.PORTONE_LIVE !== '1' })
    : dev ? require('./payments/mock').createMockPay() : null;
  // 빌링키 잠금 키: NADO_PAY_KEY → 없으면 NADO_CLOUD_KEY에서 뽑음 → 둘 다 없으면 시험판만 잠그지 않음 (실제 대행사는 core가 결제를 끔)
  const seal = require('./payments/seal'), payKey = seal.keyFrom({ payKey: process.env.NADO_PAY_KEY || '', cloudKey: process.env.NADO_CLOUD_KEY || '' });
  // 나도컷 게시 (pub/): 시험판은 메모리 저장소. 실제 서버는 DO SQLite kv + R2 (pub/store-kv.js, worker.mjs)
  const pub = require('../pub/server').createPub({ store: require('../pub/store').createPubStore() });
  const handle = createApp({ store, providers, dev, origins, cloud, pub, payProvider, paySealer: payKey ? seal.createSealer(payKey) : null, httpsOnly: process.env.NADO_HTTPS_ONLY === '1', adminKey: process.env.NADO_ADMIN_KEY || '', admins: process.env.NADO_ADMINS || '', downloads: process.env.NADO_DOWNLOADS || '',
    google: require('./google').createGoogle({ clientIds: { web: process.env.NADO_GOOGLE_WEB_ID, desktop: process.env.NADO_GOOGLE_DESKTOP_ID, android: process.env.NADO_GOOGLE_ANDROID_ID }, desktopSecret: process.env.NADO_GOOGLE_DESKTOP_SECRET || '' }) });
  try { handle.recover(); } catch (e) { console.warn('[남은 예약 돌려주기 실패]', e && e.message); } // 앞 서버가 남긴 크레딧 예약 돌려주기
  const server = http.createServer(toNodeHandler(handle, 'http://localhost'));
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (require.main === module) {
  loadEnv(path.join(__dirname, '.env'));
  const port = +process.env.PORT || 8787;
  const store = createStore({ file: process.env.NADO_STORE_FILE || undefined });
  start({ port, store, dev: process.env.NADO_DEV !== '0' }).then(() =>
    console.log(`나도 AI 서버(시험판) http://localhost:${port}  AI: ${process.env.ANTHROPIC_API_KEY ? 'Claude' : '모의'}, 영상: ${process.env.WAVESPEED_API_KEY ? 'MAGI-2(WaveSpeed)' : '준비 중'}`));
}

module.exports = { start, loadEnv };
