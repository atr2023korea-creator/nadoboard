// 2026-12-04 대표님: "장면에 클로즈업이라는 단어가 들어가면 무조건 인물이 화면을 응시하는 그림을 그린다"
// → 대본에 정면 응시 말이 없으면 카메라를 보지 않게, 있을 때만 카메라를 보게
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; },
});
const w = dom.window, run = s => w.eval(s);
setTimeout(async () => {
  const guard = (scene, p, intent = '') => { w.__c = { scene, intent, dialogue: '' }; w.__p = p; return run('promptGuard(__c, __p)'); };
  // 1) 클로즈업, 시선 말 없음 → 카메라 보지 않기
  let p = guard('나도리 얼굴 클로즈업. 눈물이 맺힌다.', 'close-up of a young woman, tears in her eyes, looking at the camera, soft light.');
  ok(!/(?<!not )looking at the camera/i.test(p) && /not looking at the camera, looking off-camera\.$/.test(p), '클로즈업이어도 카메라 응시 낱말을 빼고 "not looking at the camera"');
  ok(!/,\s*,|\s,/.test(p) && p.startsWith('close-up of a young woman, tears in her eyes, soft light'), '뺀 자리가 깔끔함 (쉼표 겹침 없음)');
  p = guard('서진 얼굴 클로즈업', 'extreme close-up, eyes on the letter in her hand, eye contact with the viewer.');
  ok(/eyes on the letter/.test(p) && !/eye contact/i.test(p) && /, not looking at the camera\.$/.test(p), '시선 대상이 이미 있으면 막음말만 (토큰 최소)');
  ok(guard('클로즈업', 'close-up, not looking at the camera.').match(/not looking at the camera/g).length === 1, '막음말을 두 번 쓰지 않음');
  ok(/facing the camera/.test(guard('클로즈업', 'close-up, body facing the camera, looking toward frame-left.')), 'facing the camera(몸 방향)는 그대로 둠');
  // 2) 대본이 정면 응시를 말할 때만 카메라
  for (const sc of ['나도리가 정면을 본다', '독자를 보며 웃는다', '카메라를 응시한다', '화면을 똑바로 보며 말한다']) {
    const q = guard(sc + ' (클로즈업)', 'close-up of a young woman, smiling.');
    ok(/looking directly at the camera\.$/.test(q) && !/not looking/.test(q), `"${sc}" → 카메라를 봄`);
  }
  ok(/looking directly at the camera/.test(guard('클로즈업', 'close-up.', '제4의 벽을 깬다')), '연출 의도의 "제4의 벽"도 정면 응시');
  ok(/not looking at the camera/.test(guard('화면 밖을 보며 클로즈업', 'close-up.')) && /not looking at the camera/.test(guard('둘이 눈을 맞추는 클로즈업', 'close-up.')), '"화면 밖을 본다"·인물끼리 눈 맞춤은 정면 응시가 아님');
  ok(guard('혼자 창밖을 보는 클로즈업', 'close-up, looking off-camera, frame-left.') === 'close-up, looking off-camera, frame-left, no blood, no injury, not looking at the camera.', 'Claude가 쓴 looking off-camera는 그대로 (스킬 구절)');
  { const once = guard('클로즈업', 'close-up, looking at the camera.'); ok(guard('클로즈업', once) === once, '여러 번 걸러도 같음'); }
  // 3) Claude에게 주는 규칙·연출 규칙에도 (스킬 image-prompt.md 구절과 같게)
  ok(html.includes("'- 시선: 클로즈업은 숏 크기일 뿐, 카메라(독자)를 보지 않는다.") && html.includes('looking at the man on frame-right, eyes on the phone in her hand, 혼자면 looking off-camera, frame-left') && html.includes('"not looking at the camera"를 넣는다'), 'Claude 그림 프롬프트 규칙에 시선 줄');
  ok(run(`DIRECTING.cut.some(x => x.startsWith('클로즈업이어도 카메라를 보지 않는다') && x.includes('eye contact with the viewer'))`) && run(`directingText('cut')`).includes('클로즈업이어도 카메라를 보지 않는다'), '연출 규칙(그림 프롬프트) 줄에도 시선 규칙 → 스킬 directing.md');
  ok(run(`promptGuard({ scene: '피를 흘린다', intent: '', dialogue: '' }, 'close-up.')`) === 'close-up, not looking at the camera, looking off-camera.', '피 막음말과 함께 써도 바름');
  process.exit();
}, 100);
