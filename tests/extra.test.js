// 편집기가 모르는 #### 칸(예: 웹툰 뷰어의 '#### 칸' 컷 크기·말풍선 자리)은 열었다 저장해도 그대로 남는다
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.URL.createObjectURL = () => 'blob:x';

setTimeout(() => {
  const src = ['---', 'format: ndc', 'version: 0.2', 'title: 시험', 'episode: 1', '---', '', '## 씬 1 · 옥상', '',
    '### #1-1', '#### 장면', '민수가 하늘을 본다', '#### 대사', '민수: 비가 오네', '민수(속마음): 우산이 없는데', '#### 칸', '- 크기: 80 140', '- 여백: 120', '- 말풍선 1: 30 20 구름 ↙', '- 말풍선 2: 내 구름', '#### 레퍼런스', '- 분위기: <https://example.com/a> 비',
    '', '### #1-2', '#### 장면', '빗방울', '#### Panel', '- Size: 60', '#### 미래의 칸', '아직 없는 칸', '', '그 안의 빈 줄도 그대로'].join('\n');
  w.__src = src;
  run('doc = parseNdc(__src)');
  ok(run('doc.scenes[0].cuts[0].extra.length') === 1 && run('doc.scenes[0].cuts[0].extra[0].head') === '칸' && run('doc.scenes[0].cuts[0].extra[0].lines.length') === 4, "뷰어의 '#### 칸'을 버리지 않고 읽음");
  ok(run('doc.scenes[0].cuts[0].dialogue') === '민수: 비가 오네\n민수(속마음): 우산이 없는데' && run('doc.scenes[0].cuts[0].refs.length') === 1, '아는 칸(대사·레퍼런스)은 그대로');
  const out = run('serialize()');
  ok(out.includes('#### 대사\n민수: 비가 오네\n민수(속마음): 우산이 없는데\n#### 칸\n- 크기: 80 140\n- 여백: 120\n- 말풍선 1: 30 20 구름 ↙\n- 말풍선 2: 내 구름\n#### 레퍼런스'), "저장하면 '#### 칸'이 대사 다음, 레퍼런스 앞에 그대로");
  ok(out.includes('#### Panel\n- Size: 60\n#### 미래의 칸\n아직 없는 칸\n\n그 안의 빈 줄도 그대로'), '영어 Panel, 앞으로 생길 모르는 칸도 글자 그대로');
  w.__out = out;
  ok(run('serialize(doc = parseNdc(__out))') === out, '열고 저장하고 다시 열어도 같음');
  run(`prefs.lang = 'en'`);
  ok(run('serialize()').includes('#### Dialogue\n') && run('serialize()').includes('#### 칸\n- 크기: 80 140'), '영어로 저장해도 모르는 칸 이름은 쓴 그대로');
}, 200);
