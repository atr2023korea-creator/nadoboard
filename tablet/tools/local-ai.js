// 태블릿 시험용: 이 PC에서 나도 AI 시험 서버(server/index.js, 시험판)를 켜고, USB로 연결한 태블릿의 localhost:8787 을 이 PC로 잇는다.
//   npm run local-ai   (tablet 폴더에서)
// - 비밀값은 server/.env (저장소에 안 올라감). ANTHROPIC_API_KEY가 있으면 진짜 Claude, 없으면 모의 AI.
// - 태블릿 USB를 다시 꽂으면 잇기가 풀린다 → 이 명령을 다시.
// - 정식 서버(api.nadotool.com)가 올라가면 필요 없다.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const { start, loadEnv } = require(path.join(ROOT, 'server', 'index.js'));
const { createStore } = require(path.join(ROOT, 'server', 'store.js'));
loadEnv(path.join(ROOT, 'server', '.env'));
const port = +process.env.PORT || 8787;
const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const adb = path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
if (fs.existsSync(adb)) {
  const r = spawnSync(adb, ['reverse', `tcp:${port}`, `tcp:${port}`], { encoding: 'utf8' });
  console.log(r.status === 0 ? `태블릿 localhost:${port} → 이 PC 이음` : '태블릿을 못 찾았어요 (USB 디버깅 연결을 확인하세요). 서버는 켭니다.');
}
start({ port, store: createStore({ file: process.env.NADO_STORE_FILE || undefined }), dev: process.env.NADO_DEV !== '0' })
  .then(() => console.log(`나도 AI 시험 서버 http://localhost:${port}  AI: ${process.env.ANTHROPIC_API_KEY ? 'Claude' : '모의'} (끄려면 Ctrl+C)`));
