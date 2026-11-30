#!/usr/bin/env node
// 나도콘티 커넥터 (MCP 서버)
// - Claude 데스크톱 앱·Claude Code가 사용자 컴퓨터의 작품 폴더를 직접 읽고 쓰게 한다. 사용자 자신의 Claude로 돈다.
// - 추가 설치 없이 Node.js 하나로 돈다 (MCP stdio: 한 줄에 JSON-RPC 메시지 하나).
// - 안전: 작품 폴더(루트) 밖은 읽지도 쓰지도 않는다. 덮어쓰기 전에 .nado-backup/ 에 이전 내용을 남긴다.
// - 토큰 최소(철칙 3): 결과는 짧은 텍스트. 작품 하나의 맥락은 nado_read_work 한 번으로.
// 실행: node nado-mcp.js <작품들이 들어 있는 폴더>   (생략하면 NADO_WORKS 환경 변수, 그것도 없으면 현재 폴더)
// 만든 사람: 나도콘티 개발자 (Atrnova) · MIT License
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = '0.2.0';
const ROOT = path.resolve(process.argv[2] || process.env.NADO_WORKS || process.cwd());
const SKILL_DIR = path.join(__dirname, '..', 'skills', 'nadoconti');
const SETTING_FILES = ['작품설정.md', 'setting.md'];
const OUTLINE_FILES = ['구성.md', 'outline.md'];
const TEXT_EXT = /\.(ndc|md)$/i;
const IMG_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const MAX_IMG = 5 * 1024 * 1024;

/* ---------- 경로 안전 ---------- */
class UserError extends Error {}
// 작품 이름 → 루트 안의 폴더. 폴더 이름 하나만 받는다 (../ 나 경로 금지)
function workDir(work) {
  if (typeof work !== 'string' || !work.trim()) throw new UserError('work(작품 폴더 이름)가 필요해요. nado_list_works 로 이름을 확인하세요.');
  if (/[\\/]|^\.\.?$/.test(work)) throw new UserError('work 에는 폴더 이름 하나만 쓸 수 있어요 (경로 금지).');
  return path.join(ROOT, work);
}
// 작품 폴더 안의 파일. 작품 폴더 밖으로 나가는 경로는 거절
function inWork(work, rel) {
  const base = workDir(work);
  if (typeof rel !== 'string' || !rel.trim()) throw new UserError('file 이 필요해요.');
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new UserError('작품 폴더 밖의 파일은 쓸 수 없어요.');
  return full;
}
const exists = p => { try { fs.accessSync(p); return true; } catch { return false; } };
const readText = p => fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
const firstFile = (dir, names) => names.find(n => exists(path.join(dir, n))) || '';
const byName = (a, b) => a.localeCompare(b, 'ko', { numeric: true });

/* ---------- 형식 검사 (가볍게: 자세한 규칙은 nado_guide) ---------- */
function formatOf(text) { const m = /^---\r?\n[\s\S]*?^format:\s*(\S+)/m.exec(text); return m ? m[1] : ''; }
function checkText(file, text) {
  const name = path.basename(file);
  const fmt = formatOf(text);
  if (/\.ndc$/i.test(name)) {
    if (!text.startsWith('---')) return '나도콘티는 머리말(---)로 시작해야 해요.';
    if (fmt !== 'ndc') return '머리말에 "format: ndc" 가 있어야 해요.';
    if (!/^###[ \t]+#?\S/m.test(text)) return '컷(### #씬-컷)이 하나도 없어요.';
  } else if (SETTING_FILES.includes(name) && fmt && fmt !== 'ndc-setting') return '작품 설정 파일의 format 은 ndc-setting 이에요.';
  else if (OUTLINE_FILES.includes(name) && fmt && fmt !== 'ndc-outline') return '구성 파일의 format 은 ndc-outline 이에요.';
  return '';
}
function stats(text) {
  const scenes = (text.match(/^##[ \t]/gm) || []).length, cuts = (text.match(/^###[ \t]/gm) || []).length;
  return `씬 ${scenes}, 컷 ${cuts}`;
}

/* ---------- 도구 ---------- */
const TOOLS = {
  nado_list_works: {
    description: '작품 폴더 목록과 각 작품의 화 수, 작품설정·구성 유무를 본다. / List works with episode counts.',
    inputSchema: { type: 'object', properties: {} },
    run() {
      if (!exists(ROOT)) return `작품 루트 폴더가 없어요: ${ROOT}`;
      const rows = fs.readdirSync(ROOT, { withFileTypes: true })
        .filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name).sort(byName)
        .map(n => {
          const dir = path.join(ROOT, n);
          const eps = fs.readdirSync(dir).filter(f => /\.ndc$/i.test(f)).length;
          const s = firstFile(dir, SETTING_FILES), o = firstFile(dir, OUTLINE_FILES);
          return `- ${n}: 화 ${eps}개${s ? ', ' + s : ''}${o ? ', ' + o : ''}`;
        });
      return rows.length ? `작품 루트: ${ROOT}\n${rows.join('\n')}` : `작품 루트(${ROOT})에 작품 폴더가 없어요. nado_write_file 로 새 작품을 만들 수 있어요.`;
    },
  },
  nado_read_work: {
    description: '작품 하나의 맥락을 한 번에 읽는다: 작품설정·구성 전문과 화 파일 목록(씬·컷 수). 화 본문은 nado_read_file 로. / Read a work\'s settings, outline and episode list.',
    inputSchema: { type: 'object', properties: { work: { type: 'string', description: '작품 폴더 이름' } }, required: ['work'] },
    run({ work }) {
      const dir = workDir(work);
      if (!exists(dir)) throw new UserError(`작품 폴더가 없어요: ${work}`);
      const s = firstFile(dir, SETTING_FILES), o = firstFile(dir, OUTLINE_FILES);
      const eps = fs.readdirSync(dir).filter(f => /\.ndc$/i.test(f)).sort(byName)
        .map(f => `- ${f} (${stats(readText(path.join(dir, f)))})`);
      const assets = exists(path.join(dir, 'assets')) ? fs.readdirSync(path.join(dir, 'assets')).length : 0;
      return [
        `# 작품: ${work}`,
        `## 화 파일\n${eps.join('\n') || '(없음)'}`,
        `그림: assets/ ${assets}개 (목록은 nado_list_assets)`,
        s ? `## ${s}\n${readText(path.join(dir, s))}` : '## 작품 설정 없음',
        o ? `## ${o}\n${readText(path.join(dir, o))}` : '## 구성(목차) 없음',
      ].join('\n\n');
    },
  },
  nado_read_file: {
    description: '작품 폴더 안의 .ndc 또는 .md 파일 하나를 읽는다. / Read one .ndc or .md file in a work.',
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, file: { type: 'string', description: '예: 나도웹툰_2화.ndc' } }, required: ['work', 'file'] },
    run({ work, file }) {
      const full = inWork(work, file);
      if (!TEXT_EXT.test(full)) throw new UserError('.ndc 와 .md 파일만 읽을 수 있어요. 그림은 nado_view_image.');
      if (!exists(full)) throw new UserError(`파일이 없어요: ${file}`);
      return readText(full);
    },
  },
  nado_write_file: {
    description: '작품 폴더에 .ndc 또는 .md 파일을 쓴다 (작품 폴더가 없으면 만든다). 덮어쓰기 전 이전 내용은 .nado-backup/ 에 남는다. 쓰기 전에 사용자 확인을 받을 것. / Write a .ndc or .md file (previous version backed up).',
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, file: { type: 'string', description: '작품 폴더 바로 아래 파일 이름. 예: 나도웹툰_3화.ndc, 구성.md' }, text: { type: 'string', description: '파일 전체 내용 (나도콘티 형식)' } }, required: ['work', 'file', 'text'] },
    run({ work, file, text }) {
      const full = inWork(work, file);
      if (path.dirname(full) !== workDir(work)) throw new UserError('파일은 작품 폴더 바로 아래에만 쓸 수 있어요 (assets 는 편집기에서).');
      if (!TEXT_EXT.test(full)) throw new UserError('.ndc 와 .md 파일만 쓸 수 있어요.');
      if (typeof text !== 'string' || !text.trim()) throw new UserError('text 가 비어 있어요.');
      text = text.replace(/\r\n?/g, '\n').replace(/^```[\w-]*\n|\n```\s*$/g, '');
      const bad = checkText(full, text);
      if (bad) throw new UserError(`저장하지 않았어요: ${bad} (형식은 nado_guide topic=format)`);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      let backup = '';
      if (exists(full)) {
        const old = readText(full);
        if (old === text) return `바뀐 내용이 없어요: ${work}/${file}`;
        const bdir = path.join(workDir(work), '.nado-backup');
        fs.mkdirSync(bdir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        backup = path.join('.nado-backup', `${stamp}_${path.basename(full)}`);
        fs.writeFileSync(path.join(workDir(work), backup), old);
      }
      fs.writeFileSync(full, text.endsWith('\n') ? text : text + '\n');
      return `저장했어요: ${work}/${file}${/\.ndc$/i.test(full) ? ` (${stats(text)})` : ''}${backup ? `. 이전 내용: ${backup}` : ''}. 나도보드 편집기에서 열면 표로 보여요.`;
    },
  },
  nado_list_assets: {
    description: '작품의 assets/ 그림 파일 목록. / List image files in a work\'s assets folder.',
    inputSchema: { type: 'object', properties: { work: { type: 'string' } }, required: ['work'] },
    run({ work }) {
      const dir = path.join(workDir(work), 'assets');
      if (!exists(dir)) return '(assets 폴더가 없어요)';
      const files = fs.readdirSync(dir).sort(byName);
      return files.length ? files.map(f => `- assets/${f}`).join('\n') : '(그림 없음)';
    },
  },
  nado_view_image: {
    description: 'assets/ 의 그림 하나를 본다 (콘티·레퍼런스를 보고 그림 프롬프트를 쓸 때). png·jpg·webp·gif, 5MB 이하. / View one image from assets.',
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, path: { type: 'string', description: '예: assets/1화_1-1_콘티.webp' } }, required: ['work', 'path'] },
    run({ work, path: rel }) {
      const full = inWork(work, rel);
      const mime = IMG_EXT[path.extname(full).toLowerCase()];
      if (!mime) throw new UserError('png·jpg·webp·gif 그림만 볼 수 있어요.');
      if (!exists(full)) throw new UserError(`그림이 없어요: ${rel}`);
      const size = fs.statSync(full).size;
      if (size > MAX_IMG) throw new UserError('그림이 5MB보다 커요.');
      return { content: [{ type: 'image', data: fs.readFileSync(full).toString('base64'), mimeType: mime }, { type: 'text', text: rel }] };
    },
  },
  nado_guide: {
    description: '나도콘티 규칙을 필요한 만큼만 읽는다. topic: format(형식), tree(트리 방식), review(빈 칸 질문·일관성 검사), genres(장르·구조, 고를 이름을 names 에). / Read the NadoConti rules on demand.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['format', 'tree', 'review', 'genres'] }, names: { type: 'array', items: { type: 'string' }, description: 'genres 일 때 읽을 장르·구조 이름 (예: 공포, 웹툰 한 화). 비우면 목차만' } }, required: ['topic'] },
    run({ topic, names }) {
      const file = { format: 'format.md', tree: 'tree-method.md', review: 'review.md', genres: 'genres.md' }[topic];
      if (!file) throw new UserError('topic 은 format, tree, review, genres 중 하나예요.');
      const text = readText(path.join(SKILL_DIR, 'references', file));
      if (topic !== 'genres') return text;
      // 장르 문서는 고른 절만 (토큰 최소)
      const parts = text.split(/^(?=### )/m);
      const heads = parts.slice(1).map(p => p.split(/\r?\n/)[0].replace(/^### /, '')); // 윈도우 CRLF 줄바꿈도
      const want = (names || []).map(n => String(n).trim()).filter(Boolean);
      // 목차는 이름만 한 줄로 (토큰 최소). 영어 키는 절 제목에 남아 있어 키로 불러도 찾는다
      if (!want.length) return `읽을 장르·구조·독자층을 names 에 넣어 다시 부르세요:\n${heads.map(h => h.replace(/\s*\([\w-]+\)$/, '')).join(', ')}`;
      const picked = parts.slice(1).filter(p => want.some(w => p.split('\n')[0].includes(w)));
      const common = (/## 세로 스크롤 공통[\s\S]*$/m.exec(text) || [''])[0];
      return (picked.length ? picked.join('') : `맞는 이름이 없어요. 가능한 이름:\n${heads.join(', ')}\n`) + '\n' + common;
    },
  },
};

const INSTRUCTIONS = `나도콘티(.ndc) 웹툰 작품 폴더를 읽고 쓰는 커넥터. 작품 루트: ${ROOT}
- 시작: nado_list_works → nado_read_work(작품) 한 번으로 작품설정·구성·화 목록을 본다.
- 형식을 모르면 nado_guide(topic=format). 시놉시스로 얼개를 만들 때는 이야기 푸는 방식(트리 방식 추천 / 한 번에)을 사용자에게 고르게 하고, 트리면 nado_guide(topic=tree).
- 빈 칸을 물어 채우거나 외모·말투가 어긋나는지 볼 때는 nado_guide(topic=review).
- 파일을 쓰기 전(nado_write_file)에는 무엇을 쓸지 사용자에게 보여 주고 확인받는다. 한 번에 한 화씩.
- 토큰 최소: 필요한 파일만 읽고, 장르는 고른 것(작품설정의 ## 스타일)만 읽는다.`;

/* ---------- MCP (JSON-RPC 2.0, stdio) ---------- */
const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    const v = SUPPORTED.includes(params?.protocolVersion) ? params.protocolVersion : SUPPORTED[0];
    return reply(id, { protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: 'nadoconti', title: '나도콘티 (NadoConti)', version: VERSION }, instructions: INSTRUCTIONS });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) });
  if (method === 'tools/call') {
    const tool = TOOLS[params?.name];
    if (!tool) return fail(id, -32602, `모르는 도구: ${params?.name}`);
    try {
      const out = tool.run(params.arguments || {});
      return reply(id, typeof out === 'string' ? { content: [{ type: 'text', text: out }] } : out);
    } catch (e) {
      // 사용자가 고칠 수 있는 문제는 도구 결과로 알려서 Claude가 바로잡게 한다
      return reply(id, { content: [{ type: 'text', text: e instanceof UserError ? e.message : `오류: ${e.message}` }], isError: true });
    }
  }
  if (id === undefined || id === null) return; // 알림(notifications/*)에는 답하지 않는다
  return fail(id, -32601, `지원하지 않는 요청: ${method}`);
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON 이 아니에요' } }); continue; }
    try { handle(msg); } catch (e) { if (msg.id != null) fail(msg.id, -32603, e.message); }
  }
});
process.stdin.on('end', () => process.exit(0));
console.error(`[나도콘티 커넥터 ${VERSION}] 작품 루트: ${ROOT}`); // 로그는 stderr 로만 (stdout 은 MCP 전용)
