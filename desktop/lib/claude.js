// 내 Claude 연결 (데스크톱판): 이 컴퓨터의 Claude Code(claude.exe)에 사용자 자신의 Claude 구독으로 로그인해 편집기의 Claude 버튼을 돌린다.
// - 개발자 API 키를 쓰지 않는다(무료 = 내 AI 연결). 레퍼런스 수집기(tools/ref-collector/claude-code.js)와 같은 방식.
// - 안전: 도구 없음(--tools ''), MCP 없음(--strict-mcp-config), 대화 기록 안 남김. 질문 글과 그림만 보내고 글 답만 받는다.
// - 토큰 최소(철칙 3): 편집기가 만든 요청을 그대로 한 번에 보낸다.
// Electron 없이 시험할 수 있게 spawn 등을 바꿔 끼울 수 있다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const MAX_INPUT = 400 * 1024, MAX_IMAGES = 4, MAX_IMG = 5 * 1024 * 1024;
const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
class ClaudeError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// claude 실행 파일: NADO_CLAUDE_PATH → PATH → Claude 데스크톱 앱 안의 것(가장 새 버전)
function findClaude({ env = process.env, exists = fs.existsSync, readdir = safeReaddir, which = whichClaude } = {}) {
  if (env.NADO_CLAUDE_PATH && exists(env.NADO_CLAUDE_PATH)) return env.NADO_CLAUDE_PATH;
  const onPath = which();
  if (onPath) return onPath;
  const base = path.join(env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Claude-Data');
  const found = [];
  for (const d of readdir(base)) {
    const cc = path.join(base, d, 'claude-code');
    for (const ver of readdir(cc)) for (const h of readdir(path.join(cc, ver))) {
      const exe = path.join(cc, ver, h, process.platform === 'win32' ? 'claude.exe' : 'claude');
      if (exists(exe)) found.push({ exe, ver });
    }
  }
  const num = v => v.split('.').map(n => parseInt(n, 10) || 0);
  found.sort((a, b) => { const x = num(a.ver), y = num(b.ver); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; });
  return found.length ? found[0].exe : null;
}
function safeReaddir(d) { try { return fs.readdirSync(d); } catch { return []; } }
function whichClaude() {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    return out.split(/\r?\n/).find(l => l && !/\.cmd$|\.ps1$/i.test(l)) || null;
  } catch { return null; }
}
// 다른 Claude 세션의 연결 설정을 물려받지 않게: Claude Code가 자기 로그인(사용자 구독)만 쓰도록
function cleanEnv(env = process.env) {
  const out = {};
  for (const [k, v] of Object.entries(env)) if (!/^(ANTHROPIC_|CLAUDE_CODE_|CLAUDECODE$|CLAUDE_AGENT_SDK|CLAUDE_PID$|CLAUDE_EFFORT$|ELECTRON_)/.test(k)) out[k] = v;
  return out;
}

function createClaude({ spawnFn = spawn, find = findClaude, timeout = 300000, now = () => Date.now() } = {}) {
  let exe, child = null, cache = null;
  const getExe = () => (exe === undefined ? (exe = find()) : exe);

  function run(args, { input = '', ms = timeout, track = false, env = null } = {}) {
    return new Promise((ok, no) => {
      const p = spawnFn(getExe(), args, { cwd: os.tmpdir(), env: { ...cleanEnv(), ...(env || {}) }, windowsHide: true });
      if (track) child = p;
      let out = '', err = '', cancelled = false;
      p.cancel = () => { cancelled = true; try { p.kill(); } catch { } };
      const timer = setTimeout(() => { try { p.kill(); } catch { } no(new ClaudeError('failed', 'Claude 답이 너무 늦어요.')); }, ms);
      p.stdout.on('data', d => { out += d; });
      p.stderr.on('data', d => { err += d; });
      p.on('error', e => { clearTimeout(timer); if (track) child = null; no(new ClaudeError('noclaude', `Claude Code를 실행하지 못했어요: ${e.message}`)); });
      p.on('close', code => { clearTimeout(timer); if (track) child = null; if (cancelled) no(new ClaudeError('cancelled', '멈췄어요.')); else ok({ code, out, err }); });
      p.stdin.on('error', () => { });
      p.stdin.end(input);
    });
  }

  // 연결 상태 { connected, how }. 자주 부르므로 잠깐(30초) 기억한다
  async function status({ fresh = false } = {}) {
    if (!fresh && cache && now() - cache.at < 30000) return cache.v;
    let v;
    if (!getExe()) v = { connected: false, how: '', reason: 'noclaude' };
    else {
      try {
        const { out } = await run(['auth', 'status'], { ms: 30000 });
        const s = JSON.parse(out);
        const who = s.orgName || s.organizationName || s.email || '';
        v = { connected: !!s.loggedIn, how: 'Claude Code' + (who ? ' · ' + who : ''), reason: s.loggedIn ? '' : 'login' };
      } catch { v = { connected: false, how: '', reason: 'login' }; }
    }
    cache = { at: now(), v };
    return v;
  }

  // 로그인: 브라우저 로그인 창을 열고, 로그인될 때까지 기다린다(최대 waitMs)
  async function connect({ waitMs = 180000, every = 3000, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    if (!getExe()) throw new ClaudeError('noclaude', '이 컴퓨터에서 Claude Code를 찾지 못했어요.');
    const p = spawnFn(getExe(), ['auth', 'login', '--claudeai'], { cwd: os.tmpdir(), env: cleanEnv(), windowsHide: false, detached: true, stdio: 'ignore' });
    if (p && p.unref) p.unref();
    const end = now() + waitMs;
    while (now() < end) {
      await sleep(every);
      const s = await status({ fresh: true });
      if (s.connected) return s;
    }
    return status({ fresh: true });
  }

  // 편집기의 요청 하나 → Claude 답 글
  async function sample(req) {
    if (child) throw new ClaudeError('busy', '앞의 요청을 처리하고 있어요.');
    const input = String(req && req.input || '');
    if (!input.trim()) throw new ClaudeError('failed', '보낼 내용이 없어요.');
    if (input.length > MAX_INPUT) throw new ClaudeError('failed', '요청이 너무 길어요.');
    const images = (Array.isArray(req.images) ? req.images : []).slice(0, MAX_IMAGES)
      .filter(i => i && IMG_TYPES.includes(i.type) && typeof i.data === 'string' && i.data.length * 0.75 <= MAX_IMG && /^[A-Za-z0-9+/=]+$/.test(i.data));
    if (!getExe()) throw new ClaudeError('noclaude', '이 컴퓨터에서 Claude Code를 찾지 못했어요.');
    const content = [...images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } })), { type: 'text', text: input }];
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--no-session-persistence', '--strict-mcp-config'];
    // 긴 글(목차 몇십 화 등)은 5분을 넘긴다 (대표님 신고 12-04 'failed'): 출력 한도에 맞춰 기다리는 시간과 Claude Code 출력 한도를 늘린다
    const maxTokens = Math.min(64000, Math.max(0, Math.floor(+(req && req.maxTokens) || 0)));
    const { code, out, err } = await run(args, { input: JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n', track: true, ms: Math.max(timeout, maxTokens * 20), env: maxTokens ? { CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(maxTokens) } : null });
    const res = out.split(/\r?\n/).filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch { return null; } }).reverse().find(o => o && o.type === 'result');
    const needLogin = t => /log ?in|not logged|authenticat|\/login|oauth|invalid api key/i.test(t);
    // 사용량 한도(구독 한도·잠시 과부하)는 편집기가 아는 rate_limited로
    const limited = t => /usage limit|rate limit|limit reached|429|overloaded/i.test(t);
    const codeOf = t => (needLogin(t) ? 'login' : limited(t) ? 'rate_limited' : 'failed');
    if (!res) { cache = null; throw new ClaudeError(codeOf(out + err), `Claude Code 오류 (${code}): ${(err || out).trim().slice(0, 300)}`); }
    if (res.is_error) { cache = null; throw new ClaudeError(codeOf(String(res.result)), String(res.result || '').slice(0, 300)); }
    return { text: String(res.result || ''), truncated: res.stop_reason === 'max_tokens' };
  }
  function cancel() { if (child && child.cancel) child.cancel(); }
  return { status, connect, sample, cancel, findExe: getExe };
}

module.exports = { createClaude, findClaude, cleanEnv, ClaudeError };
