// 태블릿 출시 서명 키를 한 번만 만든다 (대표님이 직접 실행). 비밀번호는 이 창에서 직접 입력하고 채팅·저장소에 남기지 않는다.
//   node tools/release-key.js
// 만드는 것 (저장소 밖): ~/.nado/nadoboard-tablet.jks (키), ~/.nado/tablet-release.properties (키 위치·별칭만),
//   ~/.nado/TABLET_KEYSTORE_PASS.dpapi (비밀번호, 이 윈도 계정으로 잠금 — server/tools/secret.js 예비본과 같은 방식)
// 이 키를 잃어버리면 이미 깔린 앱을 새 판으로 바꿀 수 없다 → 키 파일과 비밀번호를 USB·클라우드 등 다른 곳에도 꼭 보관.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');

const win = process.platform === 'win32';
const DIR = path.join(os.homedir(), '.nado');
const KS = path.join(DIR, 'nadoboard-tablet.jks');
const PROPS = process.env.NADO_TABLET_SIGNING || path.join(DIR, 'tablet-release.properties');
const ALIAS = 'nado';
const { protect, PASS_FILE } = require('./dpapi');
const jdk = [process.env.JAVA_HOME, win && 'C:/Program Files/Android/Android Studio/jbr', !win && '/Applications/Android Studio.app/Contents/jbr/Contents/Home'].filter(Boolean)
  .find(p => fs.existsSync(path.join(p, 'bin', win ? 'keytool.exe' : 'keytool')));

// 입력한 글자가 화면에 안 보이게 묻는다
function askHidden(q) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.startsWith(q)) rl.output.write(q); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); res(a); });
  });
}

(async () => {
  if (!jdk) { console.error('keytool을 못 찾았어요. 안드로이드 스튜디오를 설치해 주세요.'); process.exit(1); }
  if (fs.existsSync(KS) || fs.existsSync(PROPS)) { console.error(`출시 키가 이미 있어요: ${KS}\n새로 만들면 깔린 앱을 업데이트할 수 없게 되니 지우지 마세요.`); process.exit(1); }
  console.log('나도보드 태블릿 출시 서명 키를 만들어요. 비밀번호는 6자 이상, 잊지 않게 따로 적어 두세요.');
  const pw = await askHidden('비밀번호: ');
  const pw2 = await askHidden('한 번 더: ');
  if (pw.length < 6) { console.error('6자 이상이어야 해요.'); process.exit(1); }
  if (pw !== pw2) { console.error('두 번 입력한 비밀번호가 달라요.'); process.exit(1); }
  fs.mkdirSync(DIR, { recursive: true });
  const r = spawnSync(path.join(jdk, 'bin', win ? 'keytool.exe' : 'keytool'), ['-J-Duser.language=en', '-genkeypair', '-keystore', KS, '-storetype', 'PKCS12', '-alias', ALIAS,
    '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=NadoBoard, O=Atrnova, C=KR', '-storepass:env', 'NADO_KS_PASS', '-keypass:env', 'NADO_KS_PASS'],
  { stdio: 'inherit', env: { ...process.env, NADO_KS_PASS: pw } });
  if (r.status !== 0) { console.error('키를 만들지 못했어요.'); process.exit(1); }
  if (win) protect(PASS_FILE, pw); // 비밀번호는 잠근 예비본에만 (원문 파일 없음)
  fs.writeFileSync(PROPS, `# 나도보드 태블릿 출시 서명 (저장소에 넣지 말 것). 비밀번호는 ${win ? PASS_FILE : '환경 변수 NADO_KS_PASS'}
storeFile=${KS.split(path.sep).join('/')}
keyAlias=${ALIAS}
`);
  console.log(`
만들었어요.
- 키: ${KS}
- 설정: ${PROPS}
- 비밀번호(이 윈도 계정으로 잠금): ${PASS_FILE}
키 파일과 비밀번호는 다른 곳(USB·종이 등)에도 꼭 보관하세요. 잃어버리면 앱 업데이트를 못 해요.
다음: npm run apk-release`);
})();
