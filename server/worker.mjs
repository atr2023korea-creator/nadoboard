// Cloudflare Workers 입구: 모든 요청을 Durable Object 하나(NadoServer)에 넘긴다.
// Durable Object는 요청을 한 줄로 처리하고 SQLite(동기 API)를 가지고 있어, core.js·cloud/server.js를 그대로 쓴다.
// 비밀값(wrangler secret put): NADO_CLOUD_KEY(필수), NADO_ADMIN_KEY(이용권 발행·명령줄 관리 도구), NADO_ADMINS(관리자 화면 명단), NADO_GOOGLE_DESKTOP_SECRET(데스크톱 구글 로그인), ANTHROPIC_API_KEY(글 AI), WAVESPEED_API_KEY(영상 AI), FAL_KEY(그림 AI), FAL_BILLING_KEY(fal 잔액 읽기 전용 키, 없으면 FAL_KEY), NADO_DOWNLOADS(내려받기 제품→파일 주소 JSON, 선택),
//   PORTONE_API_SECRET·PORTONE_WEBHOOK_SECRET(결제, server/PAYMENT.md — 없으면 결제 주소가 꺼짐), NADO_PAY_KEY(빌링키 잠금, 없으면 NADO_CLOUD_KEY에서 따로 뽑음)
// 공개 값([vars]): NADO_GOOGLE_WEB_ID·NADO_GOOGLE_DESKTOP_ID·NADO_GOOGLE_ANDROID_ID (구글 OAuth 클라이언트 ID), PORTONE_STORE_ID·PORTONE_CHANNEL_KEY·PORTONE_BILLING_CHANNEL_KEY(결제창, 일반결제·정기결제 채널)
// 값은 코드·저장소 어디에도 넣지 않는다.
import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import core from './core.js';
import storeKv from './store-kv.js';
import cloudServer from '../cloud/server.js';
import cloudStoreKv from '../cloud/store-kv.js';
import cloudCrypto from '../cloud/crypto.js';
import claude from './providers/claude.js';
import googleMod from './google.js';
import wavespeed from './providers/wavespeed.js';
import falMod from './providers/fal.js';
import portoneMod from './payments/portone.js';
import sealMod from './payments/seal.js';
import balancesMod from './balances.js';
import pubServer from '../pub/server.js';
import pubStoreKv from '../pub/store-kv.js';
import limitsMod from './limits.js';
const { createApp } = core, { createKvStore, sqlKv } = storeKv, { createCloud } = cloudServer, { createKvCloudStore, r2Blobs } = cloudStoreKv, { createVault } = cloudCrypto, { createGoogle } = googleMod;

const DEFAULT_ORIGINS = 'https://nadotool.com,https://www.nadotool.com,https://nadocut.com,https://admin.nadotool.com,https://localhost,capacitor://localhost,nado://app';

// 컷 그림 크기 맞추기: Cloudflare Images 바인딩(wrangler.toml [images])으로 비율이 다르면 가운데를 잘라(cover) 정확히 width×height로.
// 결과는 JPEG(품질 90) — 실측 800x3400 약 600KB. 바인딩이 없으면 core가 받은 그대로 준다
const imagesResize = images => async (img, { width, height }) => {
  const bytes = Buffer.from(img.data, 'base64');
  const out = await images.input(new Blob([bytes]).stream()).transform({ width, height, fit: 'cover' }).output({ format: 'image/jpeg', quality: 90 });
  const res = out.response();
  return { type: 'image/jpeg', data: Buffer.from(await res.arrayBuffer()).toString('base64') };
};

// AI 공급자가 연결되기 전에는 AI 요청을 "준비 중"으로 돌려준다 (예약한 크레딧은 core가 돌려줌)
const notReady = { text: async () => { const e = new Error('not_ready'); e.code = 'ai_failed'; throw e; } };

export class NadoServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    if (!env.NADO_CLOUD_KEY) throw new Error('NADO_CLOUD_KEY 비밀값이 없습니다.');
    const kv = sqlKv(ctx.storage.sql);
    let text = notReady;
    if (env.ANTHROPIC_API_KEY) text = claude.createClaude({ apiKey: env.ANTHROPIC_API_KEY });
    const video = {}, balances = {};
    if (env.FAL_BILLING_KEY || env.FAL_KEY) balances.fal = balancesMod.falBalance({ apiKey: env.FAL_BILLING_KEY || env.FAL_KEY }); // 관리자 화면 잔액 게이지
    if (env.WAVESPEED_API_KEY) { video['magi-2'] = wavespeed.createWaveSpeed({ apiKey: env.WAVESPEED_API_KEY }); balances.wavespeed = () => video['magi-2'].balance(); }
    // 나도컷 게시(/v1/pub/*): 작품·화·조회수는 이 DO의 SQLite kv, 그림 바이트는 같은 R2 버킷의 pub/ 칸 (pub/store-kv.js)
    const pub = pubServer.createPub({ store: pubStoreKv.createKvPubStore(kv, pubStoreKv.r2PubBlobs(env.NADO_BLOBS)) });
    const cloud = createCloud({ store: createKvCloudStore(kv, r2Blobs(env.NADO_BLOBS)), vault: createVault(Buffer.from(env.NADO_CLOUD_KEY, 'base64')) });
    this.pub = pub;
    this.app = createApp({ balances, pub,
      store: createKvStore(kv, r2Blobs(env.NADO_BLOBS)), providers: { text, image: env.FAL_KEY ? falMod.createFal({ apiKey: env.FAL_KEY }) : {}, video }, cloud,
      // 로그인은 구글로만. NADO_LOCAL_TEST=1 은 내 컴퓨터의 wrangler dev 시험 전용(이메일 확인 코드 로그인을 열고 코드를 응답에 보여 줌). 실제 서버에서는 켜지 않고, 켜져 있어도 localhost가 아닌 요청은 막는다
      version: (env.CF_VERSION && env.CF_VERSION.id) || '',
      resizeImage: env.IMAGES ? imagesResize(env.IMAGES) : null, // 컷 그림 크기로 줄이기·가운데 자르기 (Cloudflare Images 바인딩) // 배포 버전 ID → GET /v1/health
      dev: env.NADO_LOCAL_TEST === '1', httpsOnly: true, adminKey: env.NADO_ADMIN_KEY || '', admins: env.NADO_ADMINS || '', downloads: env.NADO_DOWNLOADS || '', // 관리자 화면 명단(이메일|역할|OTP비밀;…, server/tools/admin-otp.js)
      // 결제: 포트원 비밀값이 있을 때만. PORTONE_LIVE=1 이 아니면 시험 채널로 본다(대표님 허락 전에는 시험 채널만)
      payProvider: env.PORTONE_API_SECRET ? portoneMod.createPortOne({ apiSecret: env.PORTONE_API_SECRET, webhookSecret: env.PORTONE_WEBHOOK_SECRET || '', storeId: env.PORTONE_STORE_ID || '', channelKey: env.PORTONE_CHANNEL_KEY || '', billingChannelKey: env.PORTONE_BILLING_CHANNEL_KEY || '', test: env.PORTONE_LIVE !== '1' }) : null,
      paySealer: sealMod.createSealer(sealMod.keyFrom({ payKey: env.NADO_PAY_KEY || '', cloudKey: env.NADO_CLOUD_KEY })), // 빌링키는 잠가서 저장
      google: createGoogle({ clientIds: { web: env.NADO_GOOGLE_WEB_ID, desktop: env.NADO_GOOGLE_DESKTOP_ID, android: env.NADO_GOOGLE_ANDROID_ID }, desktopSecret: env.NADO_GOOGLE_DESKTOP_SECRET || '' }),
      origins: (env.NADO_ORIGINS || DEFAULT_ORIGINS).split(',').map(s => s.trim()).filter(Boolean),
    });
    // 다시 켜졌을 때(배포·메모리 초과): 앞 서버가 확정도 돌려줌도 못 한 크레딧 예약·진행 중 작업을 돌려준다
    try { this.app.recover(); } catch (e) { console.warn('[남은 예약 돌려주기 실패]', e && e.message); }
  }
  // 정기결제 갱신 (예약 실행이 부른다)
  renew() { return this.app.renew(); }
  // 1시간마다 공급사 잔액 확인 (바닥나기 전에 관리자 알림, funds.js)
  async alarm() {
    try { if (this.app.funds) await this.app.funds.check(); } catch (e) { console.warn('[잔액 확인 실패]', e && e.message); }
    try { this.app.recover(); } catch (e) { console.warn('[남은 예약 돌려주기 실패]', e && e.message); } // 2시간 넘게 남은 예약
    // 나도컷: 하루 한 번 오래 내린 작품·아무도 안 쓰는 그림 지우기 (R2 비용)
    try { const t = Date.now(), last = (await this.ctx.storage.get('pubTidyAt')) || 0; if (t - last > 86400000) { this.pub.tidy(); await this.ctx.storage.put('pubTidyAt', t); } } catch (e) { console.warn('[나도컷 정리 실패]', e && e.message); }
    await this.ctx.storage.setAlarm(Date.now() + 3600000);
  }
  async fetch(req) {
    if (!this.alarmOn) { this.alarmOn = true; if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 60000); }
    if (this.env.NADO_LOCAL_TEST === '1' && !/^(localhost|127\.0\.0\.1)$/.test(new URL(req.url).hostname)) return new Response('local test only', { status: 403 });
    return this.app(req);
  }
}

// 로그인 없이 부를 수 있는 주소는 IP마다 1분 한도 (wrangler.toml [[ratelimits]] AUTH_LIMIT·OPEN_LIMIT, 없으면 건너뜀). IP는 Cloudflare가 세기만 하고 저장하지 않는다
// 입구에서 바로 답할 때도 허락한 화면이면 CORS 머리를 붙인다 (안 붙이면 화면에는 '네트워크 오류'로만 보임)
const corsOf = (req, env) => { const o = req.headers.get('origin'); return o && (env.NADO_ORIGINS || DEFAULT_ORIGINS).split(',').map(s => s.trim()).includes(o) ? { 'access-control-allow-origin': o, vary: 'origin' } : {}; };
const limited = h => new Response(JSON.stringify({ error: 'rate_limited', message: '요청이 너무 잦습니다. 잠시 뒤 다시 해 주세요.' }), { status: 429, headers: { 'content-type': 'application/json; charset=utf-8', 'retry-after': '60', ...h } });
async function overLimit(req, env, path) {
  const ip = req.headers.get('cf-connecting-ip') || '';
  if (!ip || path === '/v1/pay/webhook') return false; // 결제 대행사 웹훅은 세지 않음
  if (env.AUTH_LIMIT && /^\/v1\/auth\//.test(path)) { const r = await env.AUTH_LIMIT.limit({ key: 'a:' + ip }); if (!r.success) return true; }
  if (env.OPEN_LIMIT && !req.headers.get('authorization') && req.method !== 'OPTIONS') { const r = await env.OPEN_LIMIT.limit({ key: 'o:' + ip }); if (!r.success) return true; }
  return false;
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    // 본문 크기 한도: DO(서버 하나)에 넘기기 전에 자른다 (limits.js)
    const lim = limitsMod.limitRequest(req, corsOf(req, env));
    if (lim.res) return lim.res;
    req = lim.req;
    if (await overLimit(req, env, path)) return limited(corsOf(req, env));
    const id = env.NADO_SERVER.idFromName('main');
    // 나라 코드만 넘긴다 (내려받기 나라별 수, IP는 넘기지·저장하지 않음). 밖에서 보낸 같은 이름 머리는 덮어쓴다
    const r = new Request(req); r.headers.set('x-nado-country', (req.cf && req.cf.country) || 'ZZ');
    return env.NADO_SERVER.get(id).fetch(r);
  },
  // 예약 실행(wrangler.toml [triggers] crons): 정기결제 갱신
  async scheduled(ev, env) {
    await env.NADO_SERVER.get(env.NADO_SERVER.idFromName('main')).renew();
  },
};
