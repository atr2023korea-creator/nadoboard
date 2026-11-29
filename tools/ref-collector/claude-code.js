// 내 Claude 구독으로 분류하기: 이 컴퓨터의 Claude Code(claude.exe)에 맡긴다 (API 키 필요 없음)
// - 처음 한 번 `claude auth login` 으로 구독 계정(팀이면 팀 조직)에 로그인해야 한다.
// - lib.classify 가 쓰는 client.beta.messages.create 와 같은 모양으로 감싸서, 분류 코드는 하나만 둔다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

// claude 실행 파일 찾기: NADO_CLAUDE_PATH → PATH 의 claude → Claude 데스크톱 앱에 들어 있는 것(가장 새것)
function findClaude({ env = process.env, exists = fs.existsSync, readdir = safeReaddir, which = whichClaude } = {}) {
  if (env.NADO_CLAUDE_PATH && exists(env.NADO_CLAUDE_PATH)) return env.NADO_CLAUDE_PATH;
  const onPath = which();
  if (onPath) return onPath;
  const base = path.join(env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Claude-Data');
  const found = [];
  for (const d of readdir(base)) {
    const cc = path.join(base, d, 'claude-code');
    for (const ver of readdir(cc)) for (const h of readdir(path.join(cc, ver))) {
      const exe = path.join(cc, ver, h, 'claude.exe');
      if (exists(exe)) found.push({ exe, ver });
    }
  }
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  found.sort((a, b) => cmp(b.ver, a.ver));
  return found.length ? found[0].exe : null;
}
function safeReaddir(d) { try { return fs.readdirSync(d); } catch { return []; } }
function whichClaude() {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split(/\r?\n/).find(Boolean) || null;
  } catch { return null; }
}

// 부모(Claude 앱 세션)의 연결 설정을 넘겨받지 않게 한다: Claude Code 가 자기 로그인(구독)만 쓰도록
function cleanEnv(env = process.env) {
  const out = {};
  for (const [k, v] of Object.entries(env)) if (!/^(ANTHROPIC_|CLAUDE_CODE_|CLAUDECODE$|CLAUDE_AGENT_SDK|CLAUDE_PID$|CLAUDE_EFFORT$)/.test(k)) out[k] = v;
  return out;
}

function run(exe, args, { input = '', spawnFn = spawn, timeout = 180000 } = {}) {
  return new Promise((ok, no) => {
    const p = spawnFn(exe, args, { cwd: os.tmpdir(), env: cleanEnv(), windowsHide: true });
    let out = '', err = '';
    const timer = setTimeout(() => { p.kill(); no(new Error('Claude 답이 너무 늦어요 (3분)')); }, timeout);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('error', e => { clearTimeout(timer); no(new Error(`Claude Code 를 실행하지 못했어요: ${e.message}`)); });
    p.on('close', code => { clearTimeout(timer); ok({ code, out, err }); });
    p.stdin.end(input);
  });
}

// 로그인 상태: { loggedIn, method, org }
async function authStatus(exe, opts) {
  if (!exe) return { loggedIn: false };
  try {
    const { out } = await run(exe, ['auth', 'status'], { ...opts, timeout: 20000 });
    const s = JSON.parse(out);
    return { loggedIn: !!s.loggedIn, method: s.authMethod || '', org: s.orgName || s.organizationName || '', email: s.email || '' };
  } catch { return { loggedIn: false }; }
}

// 로그인 창(브라우저)을 연다. 사용자가 브라우저에서 계정과 조직(팀)을 고른다
function login(exe, spawnFn = spawn) {
  const p = spawnFn(exe, ['auth', 'login', '--claudeai'], { cwd: os.tmpdir(), env: cleanEnv(), windowsHide: false, detached: true, stdio: 'ignore' });
  p.unref && p.unref();
}

// Messages API 요청 → claude -p 실행 → 같은 모양의 답
function subscriptionClient(exe, { spawnFn = spawn } = {}) {
  return {
    kind: 'subscription',
    beta: { messages: { create: async req => {
      const fmt = req.output_config && req.output_config.format;
      const system = (req.system || []).map(b => b.text).join('\n');
      const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--no-session-persistence', '--strict-mcp-config',
        '--model', req.model, '--effort', (req.output_config && req.output_config.effort) || 'low', '--system-prompt', system];
      if (fmt && fmt.schema) args.push('--json-schema', JSON.stringify(fmt.schema));
      const input = req.messages.map(m => JSON.stringify({ type: 'user', message: { role: m.role, content: m.content } })).join('\n') + '\n';
      const { code, out, err } = await run(exe, args, { input, spawnFn });
      let res;
      try {
        res = out.split(/\r?\n/).filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch { return null; } }).reverse().find(o => o && o.type === 'result');
        if (!res) throw new Error('결과 없음');
      } catch { throw new Error(loginHint(out + err) || `Claude Code 오류 (${code}): ${(err || out).trim().slice(0, 300)}`); }
      if (res.is_error) throw new Error(loginHint(String(res.result)) || `Claude Code 오류: ${String(res.result).slice(0, 300)}`);
      const data = res.structured_output != null ? JSON.stringify(res.structured_output) : String(res.result || '');
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: data }] };
    } } },
  };
}
function loginHint(text) {
  return /log ?in|not logged|authenticat|\/login|oauth/i.test(text) ? '내 Claude 로그인이 필요해요. 화면의 "내 Claude로 로그인"을 눌러 주세요' : '';
}

module.exports = { findClaude, cleanEnv, authStatus, login, subscriptionClient, run };
