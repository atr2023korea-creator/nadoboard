// 모든 시험을 차례로 돌리고 결과를 모아 보여 준다. 실행: npm test
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort();
let ok = 0, fail = 0;
for (const f of files) {
  let out = '';
  try { out = execFileSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
  const o = (out.match(/^OK /gm) || []).length, x = (out.match(/^FAIL/gm) || []).length;
  const crashed = /Error:|TypeError|SyntaxError/.test(out) && !o;
  ok += o; fail += x + (crashed ? 1 : 0);
  console.log(`${x || crashed ? '✗' : '✓'} ${f}: 통과 ${o}${x ? `, 실패 ${x}` : ''}${crashed ? ', 실행 오류' : ''}`);
  if (x || crashed) console.log(out.split('\n').filter(l => /^FAIL|Error/.test(l)).map(l => '    ' + l).join('\n'));
}
console.log(`\n합계: 통과 ${ok}, 실패 ${fail}`);
process.exitCode = fail ? 1 : 0;
