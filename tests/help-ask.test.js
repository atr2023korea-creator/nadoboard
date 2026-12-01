// Claude 대화창 사용법 자료: 말풍선(data-tip)에서 저절로 + 메뉴 경로, 사용법 질문일 때만. 변신 문답. 빈 모습은 저장 안 함
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window, run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  // 1. 테마 질문: 정확한 경로
  const p = run(`askcPrompt('테마를 어두운 색으로 바꾸려면 어떻게 해?')`);
  ok(p.includes('오른쪽 위 [⚙️ 설정] > [화면 테마]') && p.includes('지어내지 않고') && p.includes('고객센터로 넘기지 않는다'), '테마 질문: 설정 경로를 근거로, 없는 메뉴를 지어내지 않게');
  ok(/- 오른쪽 위 \[⚙️ 설정\] > \[화면 테마\]: /.test(p), '말풍선에서 만든 자료에 "오른쪽 위 [⚙️ 설정] > [화면 테마]: 설명" 줄');
  ok(p.includes('## 나도보드 화면 (메뉴: 항목)') && /\n보기: [^\n]*웹툰뷰어로 보기/.test(p) && /\n파일: /.test(p), '메뉴 지도 (메뉴: 항목, 새 메뉴도 저절로)');
  // 2. 메뉴 안 항목의 경로
  const p2 = run(`askcPrompt('웹툰뷰어는 어디서 열어?')`);
  ok(p2.includes('- 보기 메뉴 > [웹툰뷰어로 보기]'), '메뉴 항목은 "보기 메뉴 > [이름]"');
  // 3. 변신 문답
  const p3 = run(`askcPrompt('화가 지나며 캐릭터의 옷이 바뀌면?')`);
  ok(p3.includes('## 자주 묻는 것') && p3.includes('민수(교복)') && p3.includes('민수(기본)') && p3.includes('크레딧이 들지 않는다') && p3.includes('[의상 추가] 버튼은 없다'), '옷이 바뀌면: 변신 문답 (시트 없이 글로, 크레딧 안 듦)');
  // 4. 사용법이 아닌 질문엔 자료를 안 보냄 (토큰 최소)
  const p4 = run(`askcPrompt('이 장면 대사를 더 긴장감 있게 써 줘')`);
  ok(!p4.includes('## 나도보드 화면') && !p4.includes('## 관련 기능') && p4.length < 400, `사용법이 아닌 질문은 화면 자료 없이 짧게 (${p4.length}자)`);
  ok(p.length < 4000, `사용법 질문도 짧게 (${p.length}자)`);
  // 5. 빈 모습은 저장하지 않고, 읽을 때도 버림
  run(`setting.characters = [{ ...newChar('민수'), look: '검은 머리', forms: [newForm(), { ...newForm('교복'), when: '3~5화', look: '교복' }] }]`);
  const st = run('serializeSetting()');
  ok(!st.includes('이름없음') && /#### 변신: 교복/.test(st), "빈 모습은 저장 안 함 ('#### 변신: 이름없음' 없음)");
  const back = run(`parseSetting(${JSON.stringify(st + '#### 변신: 이름없음\n')}).setting.characters[0].forms.map(f => f.name).join()`);
  ok(back === '교복', '예전 파일의 빈 "변신: 이름없음"은 읽을 때 버림');
  // 6. 영어
  run(`prefs.lang = 'en'; applyStatic()`);
  const pe = run(`askcPrompt('how do I change the theme?')`);
  ok(pe.includes('top right [⚙️ Settings] > [Screen theme]') && pe.includes('Answer in English.'), '영어판');
  const ko = Object.keys(run('I18N.ko')).filter(k => k.startsWith('help.')), en = Object.keys(run('I18N.en')).filter(k => k.startsWith('help.'));
  ok(ko.length === 9 && ko.join() === en.join(), '번역 짝 (help.* 9개)');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
