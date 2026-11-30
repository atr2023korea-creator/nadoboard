// 레퍼런스 분류기 명령 (보관함 위치: NADO_REFS_DIR, 없으면 저장소의 refs/)
//   node tools/ref-sort/sort.js propose        예전 낱말을 기준 값으로 모아 제안을 만든다 (토큰 0)
//   node tools/ref-sort/sort.js suggest [n]    확신 낮은 것 n개를 Claude가 그림을 보고 다시 제안 (내 Claude 구독)
//   node tools/ref-sort/sort.js review         확인 화면 열기 (http://localhost:4318)
//   node tools/ref-sort/sort.js export         결과를 <보관함>/sort/library.sorted.json 으로 (원본 그대로)
//   node tools/ref-sort/sort.js export --apply 원본을 백업하고 library.json 을 바꾼다
//   node tools/ref-sort/sort.js db             아티팩트 db refs 문서 → <보관함>/sort/refs-db.json
//   node tools/ref-sort/sort.js stats | doc    지금 상태 숫자 / REF-TAXONOMY.md 값 표·aliases.json 다시 만들기
'use strict';
const fs = require('fs');
const path = require('path');
const lib = require('./lib');

async function main([cmd = 'stats', ...args]) {
  const dir = lib.refsDir(), P = lib.paths(dir);
  if (cmd === 'doc') {
    const f = path.join(__dirname, '..', '..', 'REF-TAXONOMY.md');
    fs.writeFileSync(f, lib.updateDoc(fs.readFileSync(f, 'utf8')));
    fs.writeFileSync(path.join(__dirname, 'aliases.json'), JSON.stringify(lib.aliasTable()) + '\n');
    return console.log('REF-TAXONOMY.md 값 표와 aliases.json(편집기 추천용 같은 뜻 낱말)을 다시 만들었어요');
  }
  const { raw, items } = lib.readLibrary(dir);
  if (cmd === 'stats') {
    const s = lib.stats(items);
    console.log(`항목 ${s.items}, 분야 없음 ${s.noFacets}, 미리보기 없음 ${s.noThumb}, 독자층 없음 ${s.noAudience}`);
    for (const [f, w] of Object.entries(s.words)) console.log(`  ${f}: 낱말 ${w.n}번, ${w.kinds}종`);
    return console.log(`예전 낱말 중 기준에 들어맞은 것: ${s.mapped}/${s.total}`);
  }
  if (cmd === 'propose') {
    const old = lib.readJson(P.proposals, {}), fresh = lib.proposeAll(items);
    // Claude가 그림을 보고 낸 제안은 남긴다
    for (const [id, p] of Object.entries(old)) if (p.from === 'claude' && fresh[id]) fresh[id] = p;
    lib.writeJson(P.proposals, fresh);
    const low = Object.values(fresh).filter(p => p.conf < 0.7).length;
    return console.log(`제안 ${Object.keys(fresh).length}개 → ${P.proposals} (확신 낮음 ${low}개)`);
  }
  if (cmd === 'suggest') {
    const { suggestLow } = require('./suggest');
    return suggestLow(dir, { limit: Number(args[0]) || 10, log: console.log });
  }
  if (cmd === 'review') {
    const { createServer } = require('./server');
    const port = Number(process.env.PORT) || 4318;
    createServer(dir).listen(port, '127.0.0.1', () => console.log(`확인 화면: http://localhost:${port}  (끄려면 Ctrl+C)`));
    return;
  }
  const props = lib.readJson(P.proposals, null) || lib.proposeAll(items), review = lib.readJson(P.review, {});
  if (cmd === 'export') {
    const out = lib.exportLibrary(raw, items, props, review);
    if (args.includes('--apply')) {
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
      const bak = path.join(dir, `library.backup-${stamp.slice(0, 8)}-${stamp.slice(8)}.json`);
      fs.copyFileSync(P.lib, bak);
      lib.writeJson(P.lib, out);
      return console.log(`백업 ${bak}\n보관함을 바꿨어요: ${P.lib}`);
    }
    const f = path.join(P.work, 'library.sorted.json');
    lib.writeJson(f, out);
    return console.log(`내보냄: ${f} (확인 ${Object.values(review).filter(r => r.ok).length}/${items.length})`);
  }
  if (cmd === 'db') {
    const out = lib.exportLibrary(raw, items, props, review), f = path.join(P.work, 'refs-db.json');
    lib.writeJson(f, lib.dbDocs(Array.isArray(out) ? out : out.items));
    return console.log(`아티팩트 db refs 문서: ${f}`);
  }
  throw new Error('모르는 명령: ' + cmd);
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { main };
