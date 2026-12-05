#!/usr/bin/env node
// 나도콘티 커넥터 (MCP 서버)
// - Claude 데스크톱 앱·Claude Code가 사용자 컴퓨터의 작품 폴더를 직접 읽고 쓰게 한다. 사용자 자신의 Claude로 돈다.
// - 추가 설치 없이 Node.js 하나로 돈다 (MCP stdio: 한 줄에 JSON-RPC 메시지 하나).
// - 안전: 작품 폴더(루트) 밖은 읽지도 쓰지도 않는다. 덮어쓰기 전에 .nado-backup/ 에 이전 내용을 남긴다(오래된 백업은 솎아 냄).
// - 마스터 파일(_마스터.ndc)을 가장 먼저 읽는다. 예전 구성.md 는 쓸 때 마스터로 바꿔 준다(규격: NDC-SPEC.md 3절).
// - 토큰 최소(철칙 3): 결과는 짧은 텍스트. 작품 하나의 맥락은 nado_read_work 한 번으로.
// 실행: node nado-mcp.js <작품들이 들어 있는 폴더>   (생략하면 NADO_WORKS 환경 변수, 그것도 없으면 현재 폴더)
// 만든 사람: 나도콘티 개발자 (Atrnova) · MIT License
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const VERSION = '0.2.0';
const ROOT = path.resolve(process.argv[2] || process.env.NADO_WORKS || process.cwd());
const SKILL_DIR = path.join(__dirname, '..', 'skills', 'nadoconti');
const SETTING_FILES = ['작품설정.md', 'setting.md'];
// 마스터 엔진: 저장소에서는 ../ndc-master.js, 데스크톱판에 묶일 때는 같은 폴더
const M = (() => { try { return require('../ndc-master.js'); } catch { return require('./ndc-master.js'); } })();
const MASTER_FILES = M.MASTER_FILES, OUTLINE_FILES = M.LEGACY_FILES;
const TEXT_EXT = /\.(ndc|md)$/i;
const IMG_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const MAX_IMG = 5 * 1024 * 1024;
// 나도그림(.ndx, NDX-SPEC.md)은 zip. AI 에게는 그 안의 mergedimage.png(미리보기)만 보인다 (획 데이터는 보내지 않음, 철칙 3)
function ndxPreview(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; // 중앙 목록의 끝
  if (e < 0) return null;
  let p = buf.readUInt32LE(e + 16);
  for (let n = buf.readUInt16LE(e + 10); n > 0 && buf.readUInt32LE(p) === 0x02014b50; n--) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nl) === 'mergedimage.png') {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), data = buf.subarray(start, start + csize);
      return method === 0 ? data : method === 8 ? zlib.inflateRawSync(data) : null;
    }
    p += 46 + nl + xl + cl;
  }
  return null;
}
// 작품설정의 '- 컷 그림 크기: 800x1422' (영어 Cut image size) → '800x1422' | ''
const cutSize = text => ((/^\s*[-*]\s*(?:컷 그림 크기|cut image size)\s*[:：]\s*(\d+)\s*[x×*]\s*(\d+)/im.exec(text || '') || []).slice(1).join('x'));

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
  if (full !== base && !full.startsWith(base + path.sep)) throw new UserError('작품 폴더 밖의 파일은 읽거나 쓸 수 없어요.');
  // 바로가기(심볼릭 링크·정션)로 밖을 가리키는 것도 막는다: 있는 데까지의 실제 경로가 작품 폴더 안인지 (보안 점검 8, 데스크톱 fsguard 와 같게)
  const realIn = (p, root) => p === root || p.startsWith(root + path.sep);
  let probe = full;
  while (!exists(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
  if (exists(base)) {
    const realBase = fs.realpathSync(base), real = fs.realpathSync(probe);
    if (!realIn(real, realBase)) throw new UserError('작품 폴더 밖의 파일은 읽거나 쓸 수 없어요.');
  }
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
  if (MASTER_FILES.includes(name)) {
    if (fmt !== 'ndc-master' && fmt !== 'ndc-outline') return '마스터 파일 머리말에 "format: ndc-master" 가 있어야 해요.';
    if (!/^###[ \t]+\S/m.test(text)) return '화(### 1화 · 제목)가 하나도 없어요.';
  } else if (/\.ndc$/i.test(name)) {
    if (!text.startsWith('---')) return '나도콘티는 머리말(---)로 시작해야 해요.';
    if (fmt !== 'ndc') return '머리말에 "format: ndc" 가 있어야 해요.';
    // 판 가리기(NDC-SPEC 5절): 컷 없이 본문만 있으면 소설 판(통 글). 영상 판·빈 화는 컷이 있어야 한다
    if (!/^###[ \t]+#?\S/m.test(text)) {
      const video = /^medium:\s*video/im.test(text) || tailOf(name) === 'video';
      const body = text.replace(/^---[\s\S]*?\n---[ \t]*\r?\n/, '').replace(/<!--[\s\S]*?-->/g, '').trim();
      if (video || !body) return video ? '영상 판인데 샷(### #씬-컷)이 하나도 없어요.' : '컷(### #씬-컷)이나 소설 본문이 하나도 없어요.';
    }
  } else if (SETTING_FILES.includes(name) && fmt && fmt !== 'ndc-setting') return '작품 설정 파일의 format 은 ndc-setting 이에요.';
  else if (OUTLINE_FILES.includes(name) && fmt && fmt !== 'ndc-outline' && fmt !== 'ndc-master') return '구성 파일의 format 은 ndc-outline 이에요.';
  return '';
}
const isEpisode = f => /\.ndc$/i.test(f) && !MASTER_FILES.includes(f);
// 매체 판 (NDC-SPEC 5절): 같은 화의 소설·영상 판 = 같은 폴더의 꼬리 파일 작품_1화_소설.ndc · _영상.ndc (영어 _novel · _video)
const TAIL_RE = /_(소설|novel|영상|video)\.ndc$/i;
const tailOf = f => { const m = TAIL_RE.exec(f); return !m ? '' : /소설|novel/i.test(m[1]) ? 'novel' : 'video'; };
const baseOf = f => f.replace(TAIL_RE, '.ndc');
const isBaseEp = f => isEpisode(f) && !tailOf(f);   // 화 수는 웹툰(기본) 판만 센다
const TAIL_KO = { novel: '소설 판', video: '영상 판' };
function stats(text) {
  const scenes = (text.match(/^##[ \t]/gm) || []).length, cuts = (text.match(/^###[ \t]+#/gm) || []).length;
  // 소설 화(컷 없이 본문, '## 장면'은 선택): 장면 수와 본문 글자 수 (NDC-SPEC 2-1절)
  const body = text.replace(/^---[\s\S]*?\n---/, '').split(/\r?\n/).filter(l => l.trim() && !/^(#|<!--)/.test(l));
  if (!cuts && (/^medium:\s*novel/im.test(text) || /^##[ \t]+(장면|scene)/im.test(text) || body.length)) {
    return `소설, ${scenes ? `장면 ${scenes}, ` : ''}${body.join('').length}자`;
  }
  return `씬 ${scenes}, 컷 ${cuts}`;
}

/* ---------- 백업 (이름·솎아 내기 규칙은 ndc-master.js) ---------- */
function backupFile(dir, name, old, note) {
  const bdir = path.join(dir, M.BACKUP_DIR);
  fs.mkdirSync(bdir, { recursive: true });
  const b = M.backupName(name, note, new Date(), n => exists(path.join(bdir, n)));
  fs.writeFileSync(path.join(bdir, b), old);
  return `${M.BACKUP_DIR}/${b}`;
}
// 최근 50개는 모두, 30일 안은 하루 1개, 그 뒤는 한 달 1개만 남긴다
function pruneBackups(dir) {
  const bdir = path.join(dir, M.BACKUP_DIR);
  for (const n of M.prune(fs.readdirSync(bdir), new Date())) { try { fs.unlinkSync(path.join(bdir, n)); } catch {} }
}

/* ---------- 도구 ---------- */
const TOOLS = {
  nado_list_works: {
    description: '작품 폴더 목록과 각 작품의 화 수, 작품설정·프로젝트(_마스터.ndc) 유무를 본다. / List works with episode counts.',
    inputSchema: { type: 'object', properties: {} },
    run() {
      if (!exists(ROOT)) return `작품 루트 폴더가 없어요: ${ROOT}`;
      const rows = fs.readdirSync(ROOT, { withFileTypes: true })
        .filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name).sort(byName)
        .map(n => {
          const dir = path.join(ROOT, n);
          const all = fs.readdirSync(dir).filter(isEpisode), eps = all.filter(isBaseEp).length;
          const tails = ['novel', 'video'].map(k => [k, all.filter(f => tailOf(f) === k).length]).filter(([, c]) => c).map(([k, c]) => `${TAIL_KO[k]} ${c}`);
          const s = firstFile(dir, SETTING_FILES), o = firstFile(dir, MASTER_FILES) || firstFile(dir, OUTLINE_FILES);
          return `- ${n}: 화 ${eps}개${tails.length ? ` (${tails.join(', ')})` : ''}${s ? ', ' + s : ''}${o ? ', ' + o : ''}`;
        });
      return rows.length ? `작품 루트: ${ROOT}\n${rows.join('\n')}` : `작품 루트(${ROOT})에 작품 폴더가 없어요. nado_write_file 로 새 작품을 만들 수 있어요.`;
    },
  },
  nado_read_work: {
    description: '작품 하나의 맥락을 한 번에 읽는다: 프로젝트(_마스터.ndc: 화 순서·요약·줄거리·연출·복선)·작품설정 전문과 화 파일 목록(씬·컷 수). 화 본문은 nado_read_file 로. / Read a work\'s settings, outline and episode list.',
    inputSchema: { type: 'object', properties: { work: { type: 'string', description: '작품 폴더 이름' } }, required: ['work'] },
    run({ work }) {
      const dir = workDir(work);
      if (!exists(dir)) throw new UserError(`작품 폴더가 없어요: ${work}`);
      const s = firstFile(dir, SETTING_FILES), mf = firstFile(dir, MASTER_FILES), o = mf || firstFile(dir, OUTLINE_FILES);
      const files = fs.readdirSync(dir);
      // 화마다 웹툰(기본) 판 한 줄 + 같은 화의 소설·영상 판(꼬리 파일)을 이어서. 기본 판 없이 꼬리 판만 있는 화도 보인다
      const all = files.filter(isEpisode), bases = [...new Set(all.map(baseOf))].sort(byName);
      const eps = bases.map(b => {
        const parts = all.filter(f => baseOf(f) === b).sort((x, y) => (tailOf(x) ? 1 : 0) - (tailOf(y) ? 1 : 0)).map(f => `${tailOf(f) ? TAIL_KO[tailOf(f)] + ' ' : ''}${f} (${stats(readText(path.join(dir, f)))})`);
        return `- ${all.includes(b) ? '' : '(웹툰 판 없음) '}${parts.join(' · ')}`;
      });
      const assets = exists(path.join(dir, 'assets')) ? fs.readdirSync(path.join(dir, 'assets')).length : 0;
      // 마스터를 가장 먼저 (화 순서 = 마스터의 차례). 예전 구성.md 는 마스터로 바꿔 보여 준다
      const master = !o ? '' : mf ? readText(path.join(dir, o)) : M.fromLegacy(readText(path.join(dir, o)), files).text;
      return [
        `# 작품: ${work}`,
        o ? `## ${mf || `${o} (다음에 쓸 때 _마스터.ndc 로 바뀜)`}\n${master}` : '## 프로젝트(_마스터.ndc, 목차) 없음',
        s ? `## ${s}\n${readText(path.join(dir, s))}` : '## 작품 설정 없음',
        `## 화 파일 (이름순. 읽는 순서는 프로젝트의 차례)\n${eps.join('\n') || '(없음)'}`,
        `그림: assets/ ${assets}개 (목록은 nado_list_assets)`,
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
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, file: { type: 'string', description: '작품 폴더 바로 아래 파일 이름. 예: 나도웹툰_3화.ndc, _마스터.ndc' }, text: { type: 'string', description: '파일 전체 내용 (나도콘티 형식)' } }, required: ['work', 'file', 'text'] },
    run({ work, file, text }) {
      const full = inWork(work, file);
      if (path.dirname(full) !== workDir(work)) throw new UserError('파일은 작품 폴더 바로 아래에만 쓸 수 있어요 (assets 는 편집기에서).');
      if (!TEXT_EXT.test(full)) throw new UserError('.ndc 와 .md 파일만 쓸 수 있어요.');
      if (typeof text !== 'string' || !text.trim()) throw new UserError('text 가 비어 있어요.');
      text = text.replace(/\r\n?/g, '\n').replace(/^```[\w-]*\n|\n```\s*$/g, '');
      const bad = checkText(full, text);
      if (bad) throw new UserError(`저장하지 않았어요: ${bad} (형식은 nado_guide topic=format)`);
      const dir = workDir(work);
      fs.mkdirSync(dir, { recursive: true });
      const files = fs.readdirSync(dir);
      let name = path.basename(full);
      // 예전 구성.md 로 쓰거나 마스터에 예전 형식(ndc-outline)을 쓰면 마스터 형식으로 바꿔 쓴다 (둘을 함께 두지 않음)
      if (OUTLINE_FILES.includes(name) || (MASTER_FILES.includes(name) && formatOf(text) === 'ndc-outline')) {
        const conv = M.fromLegacy(text, files);
        if (OUTLINE_FILES.includes(name)) name = firstFile(dir, MASTER_FILES) || conv.name;
        text = conv.text;
      }
      text = text.endsWith('\n') ? text : text + '\n';
      const target = path.join(dir, name), isMaster = MASTER_FILES.includes(name);
      const backups = [];
      if (exists(target)) {
        const old = readText(target);
        if (old === text) return `바뀐 내용이 없어요: ${work}/${name}`;
        backups.push(backupFile(dir, name, old, isMaster ? M.describeChange(old, text, M.parse(text).lang || 'ko', files) : ''));
      }
      if (isMaster) for (const l of OUTLINE_FILES.filter(f => exists(path.join(dir, f)))) {
        backups.push(backupFile(dir, l, readText(path.join(dir, l)), '')); // 마스터로 바꾸기 전 예전 구성.md 를 백업하고 치운다
        fs.unlinkSync(path.join(dir, l));
      }
      fs.writeFileSync(target, text);
      if (backups.length) pruneBackups(dir);
      const instead = name !== path.basename(full) ? ` (${path.basename(full)} 대신 프로젝트 파일로)` : '';
      return `저장했어요: ${work}/${name}${instead}${isEpisode(name) ? ` (${stats(text)})` : ''}${backups.length ? `. 이전 내용: ${backups.join(', ')}` : ''}. 나도보드에서 열면 표로 보여요.`;
    },
  },
  nado_cast: {
    description: '컷에 나오는 인물과 그 컷의 모습(변신)을 본다: 모습별 외모·말투·그림체·시트 경로만 (그림 프롬프트를 쓸 때). cut 을 비우면 화의 컷마다 한 줄. / Characters in a cut with their form (look, sheets).',
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, file: { type: 'string', description: '화 파일. 예: 나도웹툰_2화.ndc' }, cut: { type: 'string', description: '컷 번호. 예: 2-3 (비우면 화 전체)' } }, required: ['work', 'file'] },
    run({ work, file, cut }) {
      const dir = workDir(work), full = inWork(work, file);
      if (!isEpisode(path.basename(full)) || !exists(full)) throw new UserError(`화 파일이 없어요: ${file}`);
      const s = firstFile(dir, SETTING_FILES);
      const chars = s ? M.parseCharacters(readText(path.join(dir, s))) : [];
      if (!chars.length) return '작품설정에 캐릭터가 없어요.';
      // 이 화의 차례 번호와 이야기 속 시간: 마스터에서 (없으면 머리말 episode)
      const text = readText(full), files = fs.readdirSync(dir);
      const mf = firstFile(dir, MASTER_FILES) || firstFile(dir, OUTLINE_FILES);
      const ep = mf ? M.episodes(M.resolveFiles(M.parse(readText(path.join(dir, mf))), files)).find(e => e.file === path.basename(full)) : null;
      const order = ep ? ep.order : +(M.frontMatter(text).fm.episode || 0), when = ep ? ep.when : '';
      // 컷마다 장면·연출 의도·대사 글
      const cuts = [];
      for (const block of text.replace(/\r\n?/g, '\n').split(/^(?=###[ \t])/m).slice(1)) {
        const m = /^###[ \t]+#?(\d+)-(\d+)/.exec(block);
        if (!m) continue;
        const body = block.split(/^(?=####[ \t])/m).filter(p => /^####[ \t]+(장면|연출 의도|대사|scene|intent|dialogue)\s*$/im.test(p.split('\n')[0])).join('\n');
        cuts.push({ id: `${m[1]}-${m[2]}`, at: [+m[1], +m[2]], text: body });
      }
      // 컷 그림 크기: 씬 크기(씬 제목 다음 줄 <!-- 그림 크기: 800x5688 -->, NDC-SPEC 2절) > 작품설정 '- 컷 그림 크기:'
      const sceneSize = {}; let sn = 0, inCut = false;
      for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
        if (/^##[ \t]/.test(line)) { sn = +((/(\d+)/.exec(line) || [])[1]) || sn + 1; inCut = false; continue; }
        if (/^###[ \t]/.test(line)) { inCut = true; continue; }
        const z = !inCut && sn && /^\s*<!--\s*(?:그림 크기|image size)\s*[:：]\s*(\d+)\s*[x×*]\s*(\d+)\s*-->\s*$/i.exec(line);
        if (z) sceneSize[sn] = `${z[1]}x${z[2]}`;
      }
      const workSize = s ? cutSize(readText(path.join(dir, s))) : '';
      const want = cut && cuts.find(x => x.id === String(cut).replace(/^#/, ''));
      const size = (want && sceneSize[want.at[0]]) || workSize, own = want && sceneSize[want.at[0]];
      const head = `${path.basename(full)}: ${order ? `${order}화` : '차례 모름'}${when ? `, 때: ${when}` : ''}${size ? `, 컷 그림 ${size}${own ? ' (이 씬 크기)' : ''}` : ''}`;
      const who = c => (c.form ? `${c.name}(${c.form})` : c.name) + (c.near ? '(보일 때만)' : '');
      // 이름이 없는 컷은 같은 씬의 가까운 컷(앞 컷부터) 인물을 '보일 때만'으로 이어받는다. 부르는 이름·성 뺀 이름도 같은 인물
      const castAt = c => {
        const same = cuts.filter(x => x.at[0] === c.at[0]);
        return M.castOf(chars, { ep: order, cut: c.at, when, text: c.text, near: M.nearTexts(same.map(x => x.text), same.indexOf(c)) });
      };
      if (!cut) {
        const rows = cuts.map(c => `#${c.id}${sceneSize[c.at[0]] ? ` [그림 ${sceneSize[c.at[0]]}]` : ''}: ${castAt(c).map(who).join(', ') || '-'}`);
        return `${head}\n${rows.join('\n')}\n(외모·시트는 cut 을 넣어 다시 부르세요)`;
      }
      const c = cuts.find(x => x.id === String(cut).replace(/^#/, ''));
      if (!c) throw new UserError(`컷이 없어요: #${cut}`);
      const cast = castAt(c);
      if (!cast.length) return `${head}\n#${c.id}: 이 컷과 같은 씬에 이름이 나오는 인물이 없어요.`;
      return [`${head}\n#${c.id}`, ...cast.map(x => [`- ${who(x)}`, x.look && `외모: ${x.look}`, x.voice && `말투: ${x.voice}`, x.art && `그림체: ${x.art}`].filter(Boolean).join(' / ')
        + (x.sheets.length ? `\n  시트${x.faceOnly ? '(얼굴만 참고)' : ''}: ${x.sheets.join(', ')}` : ''))].join('\n');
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
    description: 'assets/ 의 그림 하나를 본다 (콘티·레퍼런스를 보고 그림 프롬프트를 쓸 때). png·jpg·webp·gif, 나도그림 .ndx 는 미리보기, 5MB 이하. / View one image from assets.',
    inputSchema: { type: 'object', properties: { work: { type: 'string' }, path: { type: 'string', description: '예: assets/1화_1-1_콘티.webp' } }, required: ['work', 'path'] },
    run({ work, path: rel }) {
      const full = inWork(work, rel);
      const ndx = /\.ndx$/i.test(full), mime = ndx ? 'image/png' : IMG_EXT[path.extname(full).toLowerCase()];
      if (!mime) throw new UserError('png·jpg·webp·gif·ndx 그림만 볼 수 있어요.');
      if (!exists(full)) throw new UserError(`그림이 없어요: ${rel}`);
      if (!ndx && fs.statSync(full).size > MAX_IMG) throw new UserError('그림이 5MB보다 커요.');
      let data = fs.readFileSync(full);
      if (ndx) { try { data = ndxPreview(data); } catch { data = null; } if (!data) throw new UserError(`나도그림 미리보기(mergedimage.png)를 찾지 못했어요: ${rel}`); }
      if (data.length > MAX_IMG) throw new UserError('그림이 5MB보다 커요.');
      return { content: [{ type: 'image', data: data.toString('base64'), mimeType: mime }, { type: 'text', text: ndx ? `${rel} (미리보기)` : rel }] };
    },
  },
  nado_guide: {
    description: '나도콘티 규칙을 필요한 만큼만 읽는다. topic: format(형식), tree(트리 방식), directing(연출법, 얼개·컷·그림 프롬프트 전에. names 에 장르를 주면 그 장르 줄만), prompt(컷 → 그림·영상 프롬프트 순서·길이·참고 그림), review(빈 칸 질문·일관성·복선·시간 검사·관점별 원고 점검), pace(전개 속도·깔끔한 마무리, 얼개 전에), genres(장르·구조, 고를 이름을 names 에), novel(소설 화 쓰기: 작품설정 medium: novel 일 때). / Read the NadoConti rules on demand.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['format', 'tree', 'directing', 'prompt', 'review', 'genres', 'novel', 'pace'] }, names: { type: 'array', items: { type: 'string' }, description: 'genres·directing 일 때 읽을 장르·구조 이름 (예: 공포, 웹툰 한 화). genres 는 비우면 목차만' } }, required: ['topic'] },
    run({ topic, names }) {
      const file = { format: 'format.md', tree: 'tree-method.md', directing: 'directing.md', prompt: 'image-prompt.md', review: 'review.md', genres: 'genres.md', novel: 'novel.md', pace: 'pace.md' }[topic];
      if (!file) throw new UserError('topic 은 format, tree, directing, prompt, review, genres, novel 중 하나예요.');
      const text = readText(path.join(SKILL_DIR, 'references', file));
      if (topic === 'directing') {
        // 장르별 줄은 고른 장르만 (토큰 최소). 장르를 안 주면 장르별 절을 뺀다
        const want = (names || []).map(n => String(n).trim()).filter(Boolean);
        const [head, genre = ''] = text.split(/^(?=## 장르별)/m);
        const lines = genre.split(/\r?\n/).filter(l => l.startsWith('- ') && want.some(w => l.split(':')[0].includes(w)));
        return head.replace(/\s+$/, '\n') + (lines.length ? `\n## 장르별\n${lines.join('\n')}\n` : '');
      }
      if (topic !== 'genres') return text;
      // 장르 문서는 고른 절만 (토큰 최소). 구조·독자층은 genres.md 의 ### 절, 장르는 genres/열쇠.md 파일 하나씩
      const parts = text.split(/^(?=### )/m).slice(1).map(p => p.replace(/\r?\n## [\s\S]*$/, '\n'));
      const glist = (/^## 장르[^\n]*\r?\n(.+)$/m.exec(text) || [, ''])[1].split(', ').map(x => /^(.+)\(([\w-]+)\)$/.exec(x.trim())).filter(Boolean);
      parts.push(...glist.map(([, name, key]) => `### ${name} (${key})\n`)); // 이름 맞추기용 (본문은 고른 것만 읽음)
      const heads = parts.map(p => p.split(/\r?\n/)[0].replace(/^### /, '')); // 윈도우 CRLF 줄바꿈도
      const want = (names || []).map(n => String(n).trim()).filter(Boolean);
      // 목차는 이름만 한 줄로 (토큰 최소). 영어 키는 절 제목에 남아 있어 키로 불러도 찾는다
      if (!want.length) return `읽을 장르·구조·독자층을 names 에 넣어 다시 부르세요:\n${heads.map(h => h.replace(/\s*\([\w-]+\)$/, '')).join(', ')}`;
      const picked = parts.filter(p => want.some(w => p.split('\n')[0].includes(w))).map(p => {
        const key = (/^### .+ \(([\w-]+)\)/.exec(p) || [])[1];
        const g = key && glist.some(x => x[2] === key) ? path.join(SKILL_DIR, 'references', 'genres', key + '.md') : '';
        return g && fs.existsSync(g) ? readText(g).replace(/\s*$/, '\n') : p;
      });
      const common = (/## 세로 스크롤 공통[\s\S]*$/m.exec(text) || [''])[0];
      return (picked.length ? picked.join('') : `맞는 이름이 없어요. 가능한 이름:\n${heads.join(', ')}\n`) + '\n' + common;
    },
  },
};

const INSTRUCTIONS = `나도콘티(.ndc) 웹툰 작품 폴더를 읽고 쓰는 커넥터. 작품 루트: ${ROOT}
- 나도보드 화면은 _마스터.ndc(이 안내의 '마스터')를 '프로젝트(파일)'라 부른다. 사용자에게는 '프로젝트'로 말하고, 사용자가 말하는 프로젝트는 이 파일이다.
- 시작: nado_list_works → nado_read_work(작품) 한 번으로 마스터(_마스터.ndc)·작품설정·화 목록을 본다. 화 순서는 마스터의 차례이고, 화 파일 이름은 순서를 바꿔도 그대로다.
- 형식을 모르면 nado_guide(topic=format). 시놉시스로 얼개를 만들 때는 이야기 푸는 방식(트리 방식 추천 / 한 번에)을 사용자에게 고르게 하고, 트리면 nado_guide(topic=tree).
- 얼개·컷·그림 프롬프트를 만들기 전에 nado_guide(topic=directing, names=[고른 장르])로 연출법을 읽고 따로 말하지 않아도 따른다. 규칙 문서 속 references/*.md 는 nado_guide 의 같은 이름 topic 이다.
- 화 하나를 펼칠 때는 마스터의 그 화 줄거리(- 줄거리:)대로 씬·컷을 나누고, 연출 설정(- 연출:·- 컷 수:·- 훅 방식:·- 연출 메모:)이 있으면 작품 전체 설정보다 먼저 따른다.
- 빈 칸을 물어 채우거나 외모·말투가 어긋나는지 볼 때는 nado_guide(topic=review).
- 한 화의 소설·영상 판은 같은 폴더의 꼬리 파일(작품_1화_소설.ndc · _영상.ndc, 영어 _novel · _video, 머리말 medium: novel|video)이다. 화 순서는 웹툰 판 이름으로 마스터에서 찾는다. 새 판을 쓸 때도 이 이름을 지킨다.
- 소설 판(또는 작품설정 머리말이 medium: novel인 예전 소설 작품)은 구조는 마스터에서 끝나고 화 파일은 그 화의 글 전체(한 줄 = 한 문단, 장면은 원할 때만): nado_guide(topic=novel). 작품설정 ## 문체의 고른 값대로 쓴다.
- 그림·영상 프롬프트를 쓸 때는 nado_guide(topic=prompt)를 따르고(영상 판·영상 매체는 그 안의 영상 절), 인물의 외모·시트와 컷 그림 크기는 nado_cast(그 컷)로 본다. 콘티가 .ndx(나도그림)여도 nado_view_image 가 미리보기를 보여 준다. 변신(다른 모습)이 있으면 그 컷의 모습 하나만 따른다. 성 뺀 이름(한서진 → 서진)·부르는 이름도 같은 인물이고, 이름 없는 컷은 같은 씬 가까운 컷 인물을 (보일 때만) 따른다. 프롬프트에는 이름 대신 나이·성별·머리·옷을 앞쪽에 짧게. 클로즈업이어도 카메라를 보게 하지 않는다(시선은 장면 속 상대·사물, 정면 응시는 대본에 정면·독자를 본다가 있을 때만).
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
