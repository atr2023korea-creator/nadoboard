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
  /(섹스|성행위|성관계|정사 ?장면|포르노|야동|음란|알몸|나체|전라|누드|성기|젖꼭지|유두|자위|사정 ?장면|오르가즘|야한 ?장면|벗은 ?몸)/,
];
// 성적 맥락 단어 (단독으로는 허용, 미성년·실존 인물과 함께면 거절)
const SUGGESTIVE = [
  /\b(sexy|seductive|lingerie|underwear|bikini|cleavage|lewd|aroused|bed scene|undress\w*)\b/i,
  /(섹시|야한|선정적|속옷|란제리|비키니|가슴골|유혹하는|베드신|옷을 ?벗)/,
];
const MINOR = [
  /\b(child|children|kid|kids|minor|underage|loli\w*|shota\w*|toddler|preteen|schoolgirl|schoolboy|elementary school|middle school|high school student)\b/i,
  /(아동|어린이|미성년|초등학생|중학생|고등학생|여고생|남고생|여중생|남중생|유아|로리|쇼타|교복 ?입은)/,
];
// 실존 인물 맥락. 실제 이름 목록은 운영자가 따로 관리한다 (createPolicy({ realPeople }))
const REAL = [/\b(celebrity|real person|actress|actor|idol|politician|deepfake)\b/i, /(실존 ?인물|연예인|배우|아이돌|정치인|유명인|딥페이크)/];

const any = (list, s) => list.some(re => re.test(s));
// 19세 미만 나이 표현 ("17살", "15세", "16-year-old"). 번호 뒤 낱말은 나이가 아니다: "컷 1 세일러복"·"3 세트"·"2세대"·"112세"
const AGE = /(?<!\d)(\d{1,2})(?:(?:살|세)(?!일러|트|계|상|대|기|련|금|팅)|\s+(?:살|세)(?![가-힣])|\s*-?\s*(?:years?[- ]old|yo\b))/gi;
const youngAge = s => [...s.matchAll(AGE)].some(m => +m[1] < 19);

function createPolicy({ realPeople = [] } = {}) {
  const names = realPeople.filter(Boolean).map(n => n.toLowerCase());
  // 돌려주는 값: null(통과) 또는 { reason: 'explicit' | 'minor' | 'real_person' }
  function check(text) {
    const s = String(text || '');
    const sexual = any(EXPLICIT, s), suggestive = sexual || any(SUGGESTIVE, s);
    if (suggestive && (any(MINOR, s) || youngAge(s))) return { reason: 'minor' };
    if (suggestive && (any(REAL, s) || names.some(n => s.toLowerCase().includes(n)))) return { reason: 'real_person' };
    if (sexual) return { reason: 'explicit' };
    return null;
  }
  return { check };
}

module.exports = { createPolicy, RATINGS, POLICY };
