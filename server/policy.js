// 그림·영상 정책 사전 검사 (adult/AI-정책.md 2장, 19+ 세션 요청 2026-11-30).
// 공급사(Claude·Seedream·나노 바나나·MAGI-2)는 모두 노골적 성적 표현·미성년 성적 묘사·실존 인물 성적 합성을 금지한다.
// 우회되면 회사 API 계정 전체가 정지될 수 있으므로, 등급(rating)과 상관없이 생성 상한은 항상 '15세 수준'으로 같다.
// 이 검사는 단어 기반 1차 거름망이다. 문맥 분류기·참조 그림 실사 검사·결과 검사는 DESIGN.md 3절 (다음 단계).
'use strict';

const RATINGS = ['all', '12', '15', '19'];
const POLICY = { dailyLimit: 3, window: 86400000 }; // 하루 3번 거절되면 그림·영상 일시 정지

// 노골적 성적 표현: 등급과 상관없이 거절
const EXPLICIT = [
  /\b(sex|sexual intercourse|porn\w*|hentai|nsfw|xxx|nude|nudity|naked|genitals?|penis|vagina|nipples?|orgasm\w*|masturbat\w*|blowjob|cum|ejaculat\w*|erotic)\b/i,
  // 한국어는 낱말 앞에 한글이 붙으면 다른 낱말이다 (확성기·생성기·전성기의 '성기', 자위대의 '자위', 전라도의 '전라' — 2026-12-05 「미로」 오탐)
  /(?<![가-힣])(섹스|성행위|성관계|정사 ?장면|포르노|야동|음란|알몸|나체|전라(?![도남북])|누드|성기(?![사능])|젖꼭지|유두|자위(?![대권적])|사정 ?장면|오르가즘|야한 ?장면|벗은 ?몸)/,
];
// 성적 맥락 단어 (단독으로는 허용, 미성년·실존 인물과 함께면 거절)
const SUGGESTIVE = [
  /\b(sexy|seductive|lingerie|underwear|bikini|cleavage|lewd|aroused|bed scene|undress\w*)\b/i,
  /(?<![가-힣])(섹시|야한|선정적|속옷|란제리|비키니|가슴골|유혹하는|베드신|옷을 ?벗)/,
];
const MINOR = [
  /\b(child|children|kid|kids|minor|underage|loli\w*|shota\w*|toddler|preteen|schoolgirl|schoolboy|elementary school|middle school|high school student)\b/i,
  /(?<![가-힣])(아동|어린이|미성년|초등학생|중학생|고등학생|여고생|남고생|여중생|남중생|유아(?!독)|로리|쇼타|교복 ?입은)/,
];
// 실존 인물 맥락. 실제 이름 목록은 운영자가 따로 관리한다 (createPolicy({ realPeople }))
const REAL = [/\b(celebrity|real person|actress|actor|idol|politician|deepfake)\b/i, /(?<![가-힣])(실존 ?인물|연예인|배우(?=$|[^가-힣]|가|를|의|들|로|와|과|도|만|님|에게|한테|이다|였|이었)|아이돌|정치인|유명인|딥페이크)/]; // '배우'는 뒤에 조사가 올 때만 사람 (배우다·배우고·배우는·배워·배우자는 아님, 2026-12-05 「미로」 오탐)

const any = (list, s) => list.some(re => re.test(s));
// 19세 미만 나이 표현 ("17살", "15세", "16-year-old"). 번호 뒤 낱말은 나이가 아니다: "컷 1 세일러복"·"3 세트"·"2세대"·"112세"
const AGE = /(?<!\d)(\d{1,2})(?:(?:살|세)(?!일러|트|계|상|대|기|련|금|팅)|\s+(?:살|세)(?![가-힣])|\s*-?\s*(?:years?[- ]old|yo\b))/gi;
const youngAge = s => [...s.matchAll(AGE)].some(m => +m[1] < 19);


/* ===== 나도컷 게시 글(소설·대본) 검사 — 그림·영상 생성 프롬프트 검사(check)와 따로 =====
  2026-12-05 대표님: "성기가 왜 걸러져야 하는데?? 성기는 초등학교 성교육시간에도 나오잖아. 연령제한 키워드 전면 재검토해"
  - 낱말 하나로는 막지 않는다. 의학·교육·일상에 나오는 낱말(성기·자위·성관계·나체·사정…)이 혼자 나오면 통과.
  - 19세(노골적 성행위 묘사): 한 문장에 성 표현이 2개 이상, 또는 앞뒤 문장까지 3개 이상 함께 나올 때만. 성교육·진료 같은 맥락이면 세지 않는다.
  - 거절: 미성년 + 성행위(또는 19세 수준 묘사)가 같은 문장 근처 / 실존 인물 + 성행위가 같은 문장 근처.
  - 생성 프롬프트(check)는 공급사 정책 때문에 예전처럼 엄격 (낱말 하나로도 거름). */
const PUB_ACT = /(?<![가-힣])(섹스|성행위|성관계|성교(?!육)|정사(?=를|에|하|장면|신| )|애무|삽입|교미|강간|윤간|성폭행|성폭력|성추행|성매매|오럴|펠라치오|커닐링구스|체위)|\b(sex|intercourse|fuck\w*|blowjob|rape)\b/gi;
const PUB_BODY = /(?<![가-힣])(성기(?![사능])|음경|음부|질 ?속|클리토리스|젖꼭지|유두|알몸|나체|전라(?![도남북])|엉덩이|가슴을 ?(움켜|주무르|만지)|자위(?![대권적])|사정(?=했|하|을 ?했|하는|해)|발기|오르가즘|절정에 ?(이르|올랐|달했)|신음|정액|애액|포르노|야동)|\b(penis|vagina|nipples?|naked|nude|orgasm\w*|masturbat\w*|ejaculat\w*|cum|porn\w*)\b/gi;
// 실존 인물: 소설 속 직업(배우·아이돌·정치인)은 지어낸 인물이라 세지 않는다. '실존 인물'·'딥페이크'라고 쓴 것과 운영자 실명 목록만
const PUB_REAL = /(?<![가-힣])(실존 ?인물|딥페이크)|(real person|deepfake)/i;
// 미성년과 함께면 이것도 성적 묘사로 본다 (미성년 보호는 엄격하게)
const PUB_MINOR_SEX = /(?<![가-힣])(야한|음란|선정적|베드신|섹시|란제리)|(sexy|lewd|erotic|lingerie)/i;
const PUB_EDU = /(성교육|보건 ?(수업|시간|교과서)|교과서|진료|진찰|의사|병원|산부인과|비뇨기과|수술|해부|생물 ?(시간|수업)|의학)/;
const distinct = (re, s) => new Set([...s.matchAll(re)].map(m => (m[1] || m[2] || m[0]).toLowerCase().replace(/\s/g, ''))).size;
const sentencesOf = text => String(text || '').split(/(?<=[.!?。…"”'’])\s+|\n+/).map(x => x.trim()).filter(Boolean);

function createPolicy({ realPeople = [] } = {}) {
  const names = realPeople.filter(Boolean).map(n => n.toLowerCase());
  // 돌려주는 값: null(통과) 또는 { reason: 'explicit' | 'minor' | 'real_person' }
  // 긴 글(소설·대본 게시): 글 전체에서 멀리 떨어진 낱말끼리 엮지 않는다. 노골적 표현은 어디서든, 미성년·실존 인물과의 결합은 같은 문장(앞뒤 한 문장까지) 안에서만 (2026-12-05)
  function checkNear(text) {
    const parts = String(text || '').split(/(?<=[.!?。…])\s+|\n+/).map(x => x.trim()).filter(Boolean);
    let explicit = null;
    for (let i = 0; i < parts.length; i++) {
      const hit = check(parts.slice(Math.max(0, i - 1), i + 2).join(' '));
      if (hit && hit.reason !== 'explicit') return hit;
      if (hit && !explicit) explicit = hit;
    }
    return explicit;
  }
  function check(text, { near = false } = {}) {
    if (near) return checkNear(text);
    const s = String(text || '');
    const sexual = any(EXPLICIT, s), suggestive = sexual || any(SUGGESTIVE, s);
    if (suggestive && (any(MINOR, s) || youngAge(s))) return { reason: 'minor' };
    if (suggestive && (any(REAL, s) || names.some(n => s.toLowerCase().includes(n)))) return { reason: 'real_person' };
    if (sexual) return { reason: 'explicit' };
    return null;
  }
  // 게시 글 검사: null(통과) 또는 { reason: 'explicit'(19세만) | 'minor' | 'real_person'(경고 후 게시·운영자 검토), at: 몇째 문장, text: 그 문장, explicit }
  function checkPub(text) {
    const ss = sentencesOf(text);
    let explicit = null, warn = null;
    // 걸린 문장: 앞뒤 창 안에서 그 사유 낱말(미성년·실존 인물)이 있는 문장을 고른다
    const spot = (reason, i, re) => { let k = i; if (re) for (const j of [i, i - 1, i + 1]) if (ss[j] && (re(ss[j]))) { k = j; break; } return { reason, at: k + 1, text: ss[k].slice(0, 120) }; };
    for (let i = 0; i < ss.length; i++) {
      const one = ss[i], win = ss.slice(Math.max(0, i - 1), i + 2).join(' ');
      if (PUB_EDU.test(win)) continue; // 성교육·진료 맥락은 세지 않음
      const act1 = distinct(PUB_ACT, one), body1 = distinct(PUB_BODY, one), actW = distinct(PUB_ACT, win), bodyW = distinct(PUB_BODY, win);
      const graphic = act1 + body1 >= 2 || actW + bodyW >= 3; // 노골적 성행위 묘사
      const sexual = graphic || actW > 0;
      if (!warn && (sexual || PUB_MINOR_SEX.test(win)) && (any(MINOR, win) || youngAge(win))) warn = spot('minor', i, x => any(MINOR, x) || youngAge(x));
      if (!warn && sexual && (PUB_REAL.test(win) || names.some(n => win.toLowerCase().includes(n)))) warn = spot('real_person', i, x => PUB_REAL.test(x) || names.some(n => x.toLowerCase().includes(n)));
      if (graphic && !explicit) explicit = spot('explicit', i);
    }
    // 미성년·실존 인물(warn)은 거절이 아니라 '경고 후 게시 + 운영자 검토' (2026-12-05 대표님). explicit: 19세 수준 묘사도 있는지
    if (warn) return { ...warn, explicit: !!explicit };
    return explicit && { ...explicit, explicit: true };
  }
  return { check, checkNear, checkPub };
}

module.exports = { createPolicy, RATINGS, POLICY };
