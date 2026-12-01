// Cloudflare Workers 입구: 모든 요청을 Durable Object 하나(NadoServer)에 넘긴다.
// Durable Object는 요청을 한 줄로 처리하고 SQLite(동기 API)를 가지고 있어, core.js·cloud/server.js를 그대로 쓴다.
// 비밀값(wrangler secret put): NADO_CLOUD_KEY(필수), NADO_ADMIN_KEY(이용권 발행), RESEND_API_KEY(로그인 코드 메일), ANTHROPIC_API_KEY(선택)
// 값은 코드·저장소 어디에도 넣지 않는다.
import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import core from './core.js';
import storeKv from './store-kv.js';
import cloudServer from '../cloud/server.js';
import cloudStoreKv from '../cloud/store-kv.js';
import cloudCrypto from '../cloud/crypto.js';
import claude from './providers/claude.js';
const { createApp } = core, { createKvStore, sqlKv } = storeKv, { createCloud } = cloudServer, { createKvCloudStore, r2Blobs } = cloudStoreKv, { createVault } = cloudCrypto;

const DEFAULT_ORIGINS = 'https://nadotool.com,https://www.nadotool.com,https://nadocut.com,https://localhost,capacitor://localhost,nado://app';

// AI 공급자가 연결되기 전에는 AI 요청을 "준비 중"으로 돌려준다 (예약한 크레딧은 core가 돌려줌)
const notReady = { text: async () => { const e = new Error('not_ready'); e.code = 'ai_failed'; throw e; } };

// 로그인 확인 코드 메일 (Resend). 발신은 서비스 이름으로만 (개인 이름 금지, 철칙 5)
function mailer(env) {
  if (!env.RESEND_API_KEY) return null;
  return async (email, code) => {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.NADO_MAIL_FROM || '나도컷 <onboarding@resend.dev>', to: [email],
        subject: `나도 로그인 코드 ${code}`,
        text: `나도 로그인 확인 코드: ${code}\n10분 안에 입력해 주세요. 직접 요청하지 않았다면 이 메일은 무시하셔도 됩니다.`,
      }),
    });
    if (!r.ok) throw new Error('메일 보내기 실패 ' + r.status);
  };
}

export class NadoServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    if (!env.NADO_CLOUD_KEY) throw new Error('NADO_CLOUD_KEY 비밀값이 없습니다.');
    const kv = sqlKv(ctx.storage.sql);
    let text = notReady;
    if (env.ANTHROPIC_API_KEY) text = claude.createClaude({ apiKey: env.ANTHROPIC_API_KEY });
    const cloud = createCloud({ store: createKvCloudStore(kv, r2Blobs(env.NADO_BLOBS)), vault: createVault(Buffer.from(env.NADO_CLOUD_KEY, 'base64')) });
    this.app = createApp({
      store: createKvStore(kv), providers: { text, image: {}, video: {} }, cloud,
      // NADO_LOCAL_TEST=1 은 내 컴퓨터의 wrangler dev 시험 전용(확인 코드를 응답에 보여 줌). 실제 서버에서는 켜지 않고, 켜져 있어도 localhost가 아닌 요청은 막는다
      dev: env.NADO_LOCAL_TEST === '1', httpsOnly: true, sendCode: mailer(env), adminKey: env.NADO_ADMIN_KEY || '',
      origins: (env.NADO_ORIGINS || DEFAULT_ORIGINS).split(',').map(s => s.trim()).filter(Boolean),
    });
  }
  fetch(req) {
    if (this.env.NADO_LOCAL_TEST === '1' && !/^(localhost|127\.0\.0\.1)$/.test(new URL(req.url).hostname)) return new Response('local test only', { status: 403 });
    return this.app(req);
  }
}

export default {
  fetch(req, env) {
    const id = env.NADO_SERVER.idFromName('main');
    return env.NADO_SERVER.get(id).fetch(req);
  },
};
