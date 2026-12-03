#!/usr/bin/env node
// 감정 읽어 주기 시험 낭독: 같은 시험 글(시험글.md, 문단마다 번호|화자|감정|세기|글)을 업체마다 읽혀 들어 보고 고른다.
// 실행: node tools/tts-trial/tts-trial.js            (키가 있는 업체만 만든다)
// 키: 이 폴더의 keys.env 에 대표님이 직접 넣는다 (저장소에 올리지 않음, .gitignore). 이름은 keys.example.env 참고
// 결과: tools/tts-trial/out/<업체>.wav|mp3 — 문단을 이어 붙인 한 파일
'use strict';
const fs = require('fs'), path = require('path');
const HERE = __dirname, OUT = path.join(HERE, 'out');

// 키 읽기 (화면에 찍지 않는다)
const keys = {};
for (const f of ['keys.env']) {
  const p = path.join(HERE, f); if (!fs.existsSync(p)) continue;
  for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/.exec(l); if (m && !m[2].startsWith('#')) keys[m[1]] = m[2]; }
}
for (const k of ['GEMINI_API_KEY', 'ELEVENLABS_API_KEY', 'TYPECAST_API_KEY']) if (process.env[k]) keys[k] = process.env[k];

// 시험 글
const lines = fs.readFileSync(path.join(HERE, '시험글.md'), 'utf8').split(/\r?\n/)
  .map(l => /^(\d+)\|([^|]+)\|([^|]+)\|(\d)\|(.+)$/.exec(l)).filter(Boolean)
  .map(m => ({ no: +m[1], who: m[2], emo: m[3], level: +m[4], text: m[5] }));

// 감정 8가지 → 업체별 지시
const EMO = {
  담담: { style: 'calm, even, quietly narrating', tag: '', tc: 'normal' },
  기쁨: { style: 'warm and pleased, a smile in the voice', tag: '[happy]', tc: 'happy' },
  슬픔: { style: 'sad, hesitant, voice slightly breaking', tag: '[sad]', tc: 'sad' },
  분노: { style: 'angry, sharp and loud', tag: '[angry]', tc: 'angry' },
  두려움: { style: 'scared, trembling', tag: '[nervous]', tc: 'sad' },
  놀람: { style: 'startled, stammering in surprise', tag: '[surprised]', tc: 'happy' },
  속삭임: { style: 'whispering softly to oneself', tag: '[whispers]', tc: 'normal' },
  긴장: { style: 'tense and suspenseful, slower, lower voice', tag: '[tense]', tc: 'normal' },
};
const LEVEL = ['', 'slightly', 'clearly', 'very'];
// 화자 → 목소리 (서술자 1 + 인물 2)
const CAST = {
  gemini: { 서술: 'Kore', 나도리: 'Leda', 선생님: 'Charon' },
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  return r;
}
// PCM 16비트 모노 → WAV
function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const gap = (sec, rate = 24000) => Buffer.alloc(Math.round(sec * rate) * 2);

// 1. 구글 Gemini TTS: 문단마다 말로 감정 지시, 화자별 목소리
async function gemini(key) {
  const parts = [];
  for (const l of lines) {
    const e = EMO[l.emo] || EMO.담담;
    const prompt = `Read this Korean line ${LEVEL[l.level]} ${e.style}${l.who === '서술' ? ', as an audiobook narrator' : `, as the character ${l.who}`}:\n${l.text}`;
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(key)}`, {}, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: CAST.gemini[l.who] || 'Kore' } } } },
    });
    const j = await r.json(), b64 = j.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData?.data;
    if (!b64) throw new Error('음성이 없어요: ' + JSON.stringify(j).slice(0, 200));
    parts.push(Buffer.from(b64, 'base64'), gap(0.35));
    console.log(`  gemini ${l.no}/${lines.length}`);
    await sleep(400);
  }
  fs.writeFileSync(path.join(OUT, 'gemini.wav'), wav(Buffer.concat(parts)));
}

// 2. ElevenLabs v3: 글 앞에 [감정] 태그, 목소리는 계정의 목소리 목록에서 앞의 셋
async function eleven(key) {
  const vs = await (await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } })).json();
  const ids = (vs.voices || []).map(v => v.voice_id);
  if (ids.length < 1) throw new Error('목소리 목록이 비었어요');
  const cast = { 서술: ids[0], 나도리: ids[1] || ids[0], 선생님: ids[2] || ids[0] };
  const parts = [];
  for (const l of lines) {
    const e = EMO[l.emo] || EMO.담담;
    const r = await post(`https://api.elevenlabs.io/v1/text-to-speech/${cast[l.who] || ids[0]}?output_format=mp3_44100_128`, { 'xi-api-key': key }, { text: `${e.tag} ${l.text}`.trim(), model_id: 'eleven_v3' });
    parts.push(Buffer.from(await r.arrayBuffer()));
    console.log(`  elevenlabs ${l.no}/${lines.length}`);
  }
  fs.writeFileSync(path.join(OUT, 'elevenlabs.mp3'), Buffer.concat(parts));   // mp3 는 이어 붙여도 재생된다
}

// 3. 타입캐스트: 감정 프리셋 + 세기, 목소리는 한국어 목소리 목록에서 앞의 셋
async function typecast(key) {
  const vl = await (await fetch('https://api.typecast.ai/v1/voices?model=ssfm-v21', { headers: { 'X-API-KEY': key } })).json();
  const list = Array.isArray(vl) ? vl : vl.voices || vl.result || [];
  const ids = list.map(v => v.voice_id || v.id).filter(Boolean);
  if (!ids.length) throw new Error('목소리 목록이 비었어요: ' + JSON.stringify(vl).slice(0, 200));
  const cast = { 서술: ids[0], 나도리: ids[1] || ids[0], 선생님: ids[2] || ids[0] };
  const parts = [];
  for (const l of lines) {
    const e = EMO[l.emo] || EMO.담담;
    const r = await post('https://api.typecast.ai/v1/text-to-speech', { 'X-API-KEY': key }, {
      voice_id: cast[l.who] || ids[0], text: l.text, model: 'ssfm-v21', language: 'kor',
      prompt: { emotion_preset: e.tc, emotion_intensity: [1, 0.8, 1.2, 1.6][l.level] || 1 }, output: { audio_format: 'mp3' },
    });
    parts.push(Buffer.from(await r.arrayBuffer()));
    console.log(`  typecast ${l.no}/${lines.length}`);
  }
  fs.writeFileSync(path.join(OUT, 'typecast.mp3'), Buffer.concat(parts));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = [['GEMINI_API_KEY', 'Gemini', gemini], ['ELEVENLABS_API_KEY', 'ElevenLabs', eleven], ['TYPECAST_API_KEY', '타입캐스트', typecast]];
  let any = false;
  for (const [k, name, fn] of jobs) {
    if (!keys[k]) { console.log(`- ${name}: 키 없음 (keys.env 의 ${k}) → 건너뜀`); continue; }
    any = true;
    try { console.log(`- ${name}: 만드는 중…`); await fn(keys[k]); console.log(`  ✓ ${name} 완료`); }
    catch (e) { console.log(`  ✗ ${name} 실패: ${e.message}`); }
  }
  if (!any) console.log('키가 하나도 없어요. keys.example.env 를 keys.env 로 복사해 키를 넣어 주세요.');
  console.log('결과 폴더: ' + OUT);
})();
