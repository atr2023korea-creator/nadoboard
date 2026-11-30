// 확신 낮은 레퍼런스를 Claude가 그림(미리보기)을 보고 분류 기준 값으로 다시 제안한다
// - 내 Claude 구독(이 컴퓨터의 Claude Code)으로 묻는다: 수집기의 claude-code.js 를 그대로 빌려 쓴다 (고치지 않음)
// - 토큰 최소 (철칙 3): 기준 목록(키:이름)은 시스템 글에 고정 순서로 한 번, 답은 키만. 그림은 320px 미리보기
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('./taxonomy');
const lib = require('./lib');

const MODEL = 'claude-sonnet-5-5';
const GENRE_KEYS = () => { try { return require('../ref-collector/lib').loadGenres().map(g => g.key); } catch { return []; } };
const AUD_KEYS = ['kids', 'shonen', 'shojo', 'seinen', 'josei'];

function systemPrompt() {
  const lines = ['웹툰 레퍼런스 그림을 분야별로 나눈다. 그림에 실제로 보이는 것만, 아래 키로만 답한다. 분야마다 최대 개수를 넘기지 않는다. 안 보이면 빈 배열.',
    `medium(최대 2): ${lib.MEDIA.join(' ')}`];
  for (const f of T.FACETS) lines.push(`${f.key}(최대 ${f.max}, ${f.hint}): ${T.values(f).map(v => `${v[0]}=${v[1]}`).join(' ')}`);
  lines.push('free: place·costume·props 에서 목록에 꼭 없는 것만 짧은 한국어 낱말', `rating: ${T.RATINGS.map(r => r[0]).join(' ')} (노출·폭력·공포 정도)`,
    `audience: ${AUD_KEYS.join(' ')} 또는 빈 글자`, 'conf: 이 답을 얼마나 확신하는지 0~1');
  return lines.join('\n');
}
function schema(genres) {
  const arr = keys => ({ type: 'array', items: { type: 'string', enum: keys } });
  const free = { type: 'array', items: { type: 'string' } };
  return {
    type: 'object', additionalProperties: false,
    required: ['medium', 'facets', 'free', 'rating', 'audience', 'conf'],
    properties: {
      medium: arr(lib.MEDIA),
      facets: { type: 'object', additionalProperties: false, required: lib.KEYS, properties: Object.fromEntries(T.FACETS.map(f => [f.key, arr(T.values(f).map(v => v[0]))])) },
      free: { type: 'object', additionalProperties: false, required: ['place', 'costume', 'props'], properties: { place: free, costume: free, props: free } },
      rating: { type: 'string', enum: T.RATINGS.map(r => r[0]) },
      audience: { type: 'string', enum: ['', ...AUD_KEYS] },
      ...(genres.length ? { genres: arr(genres) } : {}),
      conf: { type: 'number' },
    },
  };
}
// 그림이 있으면 그림 + 제목만, 없으면(내 그림 파일) 글 설명으로
function userContent(item, thumbB64) {
  const text = [`제목: ${item.title || ''}`];
  if (!thumbB64) {
    text.push('(그림 없음: 아래 글로만 추정, conf 는 0.5 이하)', `그림체: ${(item.style && item.style.summary) || ''}`, `태그: ${(item.tags || []).join(', ')}`,
      `연출: ${(item.directing || []).map(d => d && d.name).filter(Boolean).join(', ')}`);
  }
  const c = [{ type: 'text', text: text.join('\n') }];
  if (thumbB64) c.unshift({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: thumbB64 } });
  return c;
}
// Claude 답 → 제안 모양 (모르는 키는 버리고 최대 개수로 자르기)
function toProposal(item, raw) {
  const facets = {};
  for (const f of T.FACETS) {
    const ok = new Set(T.values(f).map(v => v[0]));
    facets[f.key] = T.limitGroups(f, [...new Set((raw.facets && raw.facets[f.key]) || [])].filter(k => ok.has(k))).slice(0, f.max);
  }
  const free = {};
  for (const k of ['place', 'costume', 'props']) {
    const room = T.facetOf(k).max - facets[k].length;
    const w = ((raw.free && raw.free[k]) || []).map(s => String(s).trim().slice(0, 20)).filter(Boolean).filter(s => !lib.lookup(s));
    if (room > 0 && w.length) free[k] = w.slice(0, room);
  }
  const conf = Math.max(0, Math.min(1, Number(raw.conf) || 0));
  return {
    id: item.id, medium: [...new Set(raw.medium || [])].filter(m => lib.MEDIA.includes(m)).slice(0, 2), facets, free,
    rating: T.RATINGS.some(r => r[0] === raw.rating) ? raw.rating : 'all', audience: AUD_KEYS.includes(raw.audience) ? raw.audience : '',
    ...(Array.isArray(raw.genres) && raw.genres.length ? { genres: raw.genres.slice(0, 3) } : {}),
    conf: item.thumb ? conf : Math.min(conf, 0.5), from: 'claude', notes: item.thumb ? [] : ['미리보기 없음: Claude가 글로만 추정'],
  };
}
async function suggestOne(item, { client, dir, genres = GENRE_KEYS(), model = MODEL }) {
  let b64 = '';
  if (item.thumb) { try { b64 = fs.readFileSync(path.join(dir, item.thumb)).toString('base64'); } catch { b64 = ''; } }
  const res = await client.beta.messages.create({
    model, max_tokens: 1500,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: schema(genres) } },
    system: [{ type: 'text', text: systemPrompt(), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userContent(item, b64) }],
  });
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return toProposal(item, JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')));
}
function defaultClient() {
  const cc = require('../ref-collector/claude-code');
  const exe = cc.findClaude();
  if (!exe) throw new Error('Claude Code 를 찾지 못했어요 (수집기의 "Claude 연결하기"를 먼저 해 주세요)');
  return cc.subscriptionClient(exe);
}
// 확신 낮은 것부터 limit 개. Claude 답은 proposals.json 에 from:'claude' 로 남는다 (propose 를 다시 돌려도 지워지지 않음)
async function suggestLow(dir, { limit = 10, client, log = () => {}, ids } = {}) {
  const P = lib.paths(dir), { items } = lib.readLibrary(dir);
  const props = lib.readJson(P.proposals, null) || lib.proposeAll(items), review = lib.readJson(P.review, {});
  const byId = Object.fromEntries(items.map(x => [x.id, x]));
  const todo = (ids || Object.values(props).filter(p => p.from !== 'claude' && !(review[p.id] && review[p.id].ok)).sort((a, b) => a.conf - b.conf).map(p => p.id)).filter(id => byId[id]).slice(0, limit);
  client = client || defaultClient();
  let done = 0;
  for (const id of todo) {
    try { props[id] = await suggestOne(byId[id], { client, dir }); done++; lib.writeJson(P.proposals, props); log(`✓ ${id} ${byId[id].title} (확신 ${props[id].conf})`); }
    catch (e) { log(`✗ ${id}: ${e.message}`); }
  }
  log(`Claude 제안 ${done}/${todo.length}개`);
  return { done, todo };
}

module.exports = { systemPrompt, schema, userContent, toProposal, suggestOne, suggestLow, MODEL };
