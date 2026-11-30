// 레퍼런스 분류 기준 (원본): 분야마다 정해 둔 값 목록. REF-TAXONOMY.md 는 이 파일로 만든다 (node tools/ref-sort/sort.js doc)
// - 값 하나 = [키, 한국어 이름, 영어 이름, 같은 뜻 낱말...]. 한국어가 먼저, 영어는 한국어의 번역 (철칙 2)
// - 보관함(library.json)의 facets 에는 한국어 이름을 그대로 넣는다: 편집기 [🔎 추천]이 컷 글에서 그 낱말을 찾기 때문
// - 같은 뜻 낱말(al)은 예전 자유 낱말을 이 값으로 모으고, 편집기가 컷 글과 맞춰 볼 때도 쓸 수 있다
// - 매체·장르·독자층·등급의 원본은 편집기(nadoboard.html)의 MEDIA·GENRES·AUDIENCES·RATINGS. 여기에는 다시 쓰지 않는다
'use strict';

// open: 목록에 없는 낱말도 짧게 남긴다 (물건·옷은 끝이 없어서). 닫힌 분야는 목록 값만
// max: 한 레퍼런스에 넣는 값 수
const FACETS = [
  { key: 'style', ko: '그림체', en: 'Art style', max: 2, hint: '선·채색 방식', hintEn: 'Line and coloring method', groups: [
    ['', [
      ['sd', 'SD·치비', 'SD / chibi', 'SD', '치비', '2등신'],
      ['gag', '병맛·개그체', 'Gag style', '병맛 그림체', '병맛', '개그 리액션', '개그체'],
      ['cartoon', '카툰', 'Cartoon', '카툰'],
      ['doodle', '낙서체', 'Doodle', '낙서체', '낙서'],
      ['crayon', '색연필·크레용', 'Pencil / crayon', '색연필풍', '크레용풍', '색연필', '크레용'],
      ['anime', '셀화·애니풍', 'Cel / anime', '셀화', '애니풍', '90년대 애니풍', '셀 애니'],
      ['bishoujo', '미형 그림체', 'Pretty-face style', '미소녀 그림체', '미소년 그림체', '미형', '순정체'],
      ['semireal', '반실사', 'Semi-realistic', '반실사'],
      ['real', '실사체', 'Realistic', '실사체', '실사풍'],
      ['gekiga', '극화체', 'Gekiga (dramatic realism)', '극화체', '극화'],
      ['pen', '펜화·잉크', 'Pen & ink', '펜화', '흑백 펜화', '잉크 드로잉', '흑백 잉크', '해칭', '점묘', '펜 선화'],
      ['ink', '수묵·붓', 'Ink wash / brush', '수묵화풍', '수묵 붓터치', '잉크 붓터치', '수묵', '붓터치'],
      ['watercolor', '수채화풍', 'Watercolor', '수채화풍', '펜 담채', '수채'],
      ['painterly', '두껍게 칠한 그림', 'Painterly', '페인터리', '유화풍', '두꺼운 칠'],
      ['flat', '플랫 일러스트', 'Flat illustration', '플랫 일러스트', '플랫 컬러', '그래픽 일러스트', '캐릭터 일러스트', '일러스트'],
      ['poster', '포스터·팝아트', 'Poster / pop art', '팝아트', '포스터 일러스트', '포스터풍', '판화풍'],
      ['comicbook', '미국 만화·그래픽 노블', 'Comic book / graphic novel', '그래픽 노블풍', '미국 만화', '코믹스'],
      ['retro', '레트로', 'Retro', '레트로 일러스트', '레트로'],
      ['minimal', '미니멀', 'Minimal', '미니멀', '단순한 선'],
      ['pixel', '픽셀아트', 'Pixel art', '픽셀아트', '도트'],
      ['3d', '3D 렌더', '3D render', '3D 렌더', '3D'],
    ]],
  ] },
  // 선: 그림체(선+채색을 묶은 것)와 따로, 선의 느낌만. 확대해야 보이므로 그림이 있을 때만 고른다
  { key: 'line', ko: '선', en: 'Linework', max: 5, single: ['굵기·강약', '도구 질감', '선 성격', '선 색'], hint: '확대해서 보이는 선만. 묶음마다 하나', hintEn: 'Only what a close-up shows. One per group', groups: [
    ['굵기·강약', [
      ['thin', '가는 선', 'Thin lines', '가는선', '얇은 선', '섬세한 선', '가느다란 선'],
      ['thick', '굵은 선', 'Bold lines', '굵은선', '두꺼운 선', '두툼한 선'],
      ['taper', '강약 있는 선', 'Tapered lines', '강약', '펜 강약', '필압', '끝이 가는 선', '선 강약'],
      ['uniform', '고른 굵기 선', 'Uniform lines', '모노라인', '일정한 선', '균일한 선', '고른 선'],
      ['outer', '바깥만 굵은 선', 'Heavy outline', '외곽선 강조', '굵은 외곽선', '두꺼운 외곽선'],
    ]],
    ['도구 질감', [
      ['digital', '매끈한 디지털 선', 'Clean digital lines', '디지털 선', '매끈한 선', '벡터 선'],
      ['gpen', 'G펜 잉크 선', 'G-pen ink lines', 'G펜', '지펜', '잉크 선', '펜선', '만화 펜'],
      ['pencil', '연필 선', 'Pencil lines', '연필', '연필 선화', '흑연', '샤프 선'],
      ['charcoal', '목탄·콩테 선', 'Charcoal lines', '목탄', '콩테', '목탄 선'],
      ['brush', '붓 선', 'Brush lines', '붓선', '붓펜', '브러시 선'],
      ['marker', '마커 선', 'Marker lines', '마커', '사인펜', '네임펜'],
      ['ballpoint', '볼펜 선', 'Ballpoint lines', '볼펜', '볼펜 낙서'],
      ['crayonline', '크레용 선', 'Crayon lines', '크레파스', '크레파스 선', '파스텔 선'],
    ]],
    ['선 성격', [
      ['clean', '깔끔한 한 번 선', 'Clean single strokes', '깔끔한 선', '정돈된 선', '클린업', '한 번에 그은 선'],
      ['sketchy', '겹친 스케치 선', 'Sketchy layered lines', '스케치 선', '러프 선', '러프', '여러 번 그은 선', '겹친 선'],
      ['broken', '끊긴 열린 선', 'Broken open lines', '열린 선', '끊긴 선', '끊어진 선'],
      ['wobbly', '떨리는 손맛 선', 'Wobbly hand-drawn lines', '떨리는 선', '손맛', '삐뚤한 선', '손그림 선'],
      ['quick', '빠르고 거친 선', 'Quick rough strokes', '거친 선', '빠른 선', '휘갈긴 선', '속필'],
    ]],
    ['선 색', [
      ['black', '검은 선', 'Black lines', '검정 선', '검은 선화'],
      ['colored', '색 선', 'Colored lines', '색선', '컬러 선', '갈색 선', '컬러 선화'],
      ['lineless', '선 없음', 'Lineless', '라인리스', '무선화', '외곽선 없음', '선 없는 그림'],
    ]],
    ['명암 선', [
      ['hatch', '빗금 명암', 'Hatching', '빗금', '해칭 명암', '평행 빗금'],
      ['crosshatch', '크로스해칭', 'Cross-hatching', '교차 빗금', '크로스 해칭'],
      ['tone', '스크린톤', 'Screentone', '톤', '망점 톤', '스크린 톤'],
      ['stipple', '점 찍기 명암', 'Stippling', '점묘 명암', '점 명암'],
    ]],
  ] },
  { key: 'pose', ko: '자세', en: 'Pose', max: 3, hint: '몸의 자세·동작·시선 방향', hintEn: 'Body pose, action, gaze direction', groups: [
    ['몸', [
      ['stand', '서 있음', 'Standing', '서 있음', '정면 서기', '전신 서기', '가만히 서 있음', '정면으로 서 있음', '콘트라포스토 서기', '다리 벌리고 섬', '넓게 벌린 다리', '짝다리', '다리 벌림', '팔 늘어뜨림', '섬'],
      ['walk', '걷기', 'Walking', '걷기', '정면 보행', '정면으로 다가옴', '다가옴', '걸음'],
      ['run', '달리기', 'Running', '달리기', '뛰기', '질주'],
      ['jump', '점프·도약', 'Jumping', '점프', '도약', '뛰어내림', '뛰어오름'],
      ['sit', '앉음', 'Sitting', '앉음', '왕좌에 앉음', '다리 뻗고 앉기', '지붕에 걸터앉음', '걸터앉음', '모니터 앞에 앉음', '무릎 안고 앉음', '팔걸이에 팔 올림', '손을 무릎에 얹음'],
      ['crouch', '웅크림·쪼그려 앉음', 'Crouching', '웅크림', '쪼그려 앉음', '웅크린 자세', '낮은 자세', '몸을 낮춤', '무게중심 낮춤', '바닥 짚음'],
      ['kneel', '무릎 꿇음', 'Kneeling', '한쪽 무릎 꿇음', '한쪽 무릎 세움', '무릎 세움', '무릎 꿇음'],
      ['lie', '엎드림·누움', 'Lying down', '엎드림', '누움', '바닥에 턱 댐', '쓰러짐'],
      ['twist', '몸 비틂', 'Twisting', '비틀린 상체', '몸을 비튼 자세', '상반신 비틀기', '몸 비틂', '몸을 비틂', '몸 기울임'],
      ['ride', '올라탐', 'Riding / mounting', '올라탐', '타고 있음'],
      ['fight', '싸움 자세', 'Fighting stance', '권법 자세', '근육 과시', '싸움 자세', '주먹 자세'],
      ['kick', '발차기', 'Kick', '발로 밀어냄', '발차기'],
    ]],
    ['시선·고개', [
      ['front', '정면 응시', 'Facing viewer', '정면 응시', '정면'],
      ['profile', '옆모습', 'Profile', '옆모습', '옆으로 선 상반신', '옆을 노려봄'],
      ['lookback', '뒤돌아봄', 'Looking back', '뒤돌아봄', '고개 돌림'],
      ['headdown', '고개 숙임', 'Head down', '고개 숙임'],
      ['headup', '고개 듦', 'Head up', '고개 듦'],
      ['tilt', '고개 기울임', 'Head tilt', '고개 기울임', '고개 갸웃'],
      ['lookup', '올려다봄', 'Looking up', '올려다봄'],
      ['lookdown', '내려다봄', 'Looking down', '내려다봄', '턱 들고 내려다봄', '눈 가까이 들여다봄', '들여다봄'],
    ]],
    ['손·팔', [
      ['pocket', '주머니에 손', 'Hands in pockets', '주머니에 손'],
      ['armscross', '팔짱', 'Arms crossed', '팔짱'],
      ['handhip', '허리에 손', 'Hand on hip', '허리에 손'],
      ['reach', '손 뻗음', 'Reaching out', '손을 뻗음', '팔 뻗음', '팔을 뻗음', '팔 뻗기', '꽃을 내밂', '손 뻗음'],
      ['armsopen', '팔 벌림', 'Arms open', '팔 벌림', '양팔 벌림', '팔 올림'],
      ['fist', '주먹 쥠', 'Clenched fist', '주먹 쥠'],
      ['gesture', '손짓·인사', 'Hand gesture', '손 흔듦', '손 들어 인사', '브이 사인', 'OK 손짓', '양손 가운뎃손가락', '인사'],
      ['clasp', '두 손 모음', 'Hands together', '두 손 모음', '앞발 모음'],
      ['cover', '얼굴·입 가림', 'Covering face', '소매로 입 가림', '얼굴 가림', '입 가림'],
      ['hug', '안음', 'Hugging', '고양이를 안음', '인형을 안음', '인형 껴안음', '물건을 안음', '안음', '껴안음'],
      ['hold', '물건을 듦', 'Holding an object', '서류를 듦', '요술봉을 듦', '홀을 듦', '이빨을 듦', '물건을 듦'],
      ['smoke', '담배 묾', 'Smoking', '담배를 입에 댐', '담배 물기', '담배'],
    ]],
    ['무기', [
      ['sword', '검을 듦', 'Holding a sword', '칼을 듦', '검 자루 쥠', '칼자루에 손', '칼자루를 쥠', '칼을 치켜듦', '검을 내림', '발도 자세', '검을 듦'],
      ['slash', '검을 휘두름', 'Swinging a sword', '검을 휘두름', '베기'],
      ['swordrest', '검을 짚음·멤', 'Resting with a sword', '대검에 기댐', '검을 짚고 섬', '칼을 짚음', '등에 검을 멤', '검을 등에 멤', '허리에 두 자루 검'],
      ['aim', '총 겨눔', 'Aiming a gun', '권총 겨눔', '소총 조준', '총 겨눔', '조준'],
    ]],
    ['둘이서', [
      ['couple', '둘이 가까이', 'Two close together', '이마 맞댐', '마주 봄', '뽀뽀하려 함', '나란히 섬'],
    ]],
  ] },
  { key: 'expression', ko: '표정', en: 'Expression', max: 2, hint: '얼굴 표정·감정', hintEn: 'Facial expression and emotion', groups: [
    ['', [
      ['blank', '무표정', 'Blank', '무표정', '멍함', '멍한 눈', '멍한 표정', '멍한 눈빛', '침묵', '담담한 시선', '차분함'],
      ['bored', '시큰둥', 'Bored / listless', '시큰둥', '시큰둥함', '시큰둥한 눈', '심드렁함', '심드렁한 눈', '무심함', '나른한 눈빛', '반쯤 감은 눈', '실눈', '지친 눈빛', '다크서클', '나른함'],
      ['cold', '냉정함', 'Cold', '냉정함', '냉담함', '차가운 시선', '차가운 눈빛', '냉정한 눈빛', '날카로운 눈빛'],
      ['glare', '노려봄', 'Glaring', '노려봄', '째려봄', '경계'],
      ['angry', '분노', 'Angry', '분노', '화남', '짜증', '이 악묾', '찡그림', '못마땅함', '질색', '썩은 표정'],
      ['resolute', '결연함', 'Determined', '결연함', '결의', '집중', '위압감'],
      ['smile', '미소', 'Smile', '미소', '옅은 미소', '잔잔한 미소', '귀여운 미소', '눈 감고 웃음', '눈 감은 미소'],
      ['laugh', '크게 웃음', 'Laughing', '크게 웃음', '웃음', '폭소'],
      ['smirk', '거만·도발', 'Smug / provoking', '거만한 표정', '우쭐함', '도발적 눈빛', '비웃음'],
      ['mad', '광기 어린 미소', 'Crazed grin', '광기 어린 미소', '이빨 드러냄', '광기'],
      ['surprised', '놀람', 'Surprised', '놀람', '살짝 놀람', '경악', '입 벌림', '동그란 입'],
      ['panic', '당황·불안', 'Flustered / anxious', '당황', '멘붕', '황당함', '식은땀', '비명', '긴장', '불안'],
      ['sad', '슬픔·울음', 'Sad / crying', '울음', '글썽이는 눈', '시무룩', '시무룩함', '슬픔'],
      ['shy', '부끄러움', 'Shy / blushing', '부끄러움', '볼 홍조', '볼 빨개짐', '홍조'],
      ['pout', '뾰로통', 'Pouting', '뿌루퉁', '뾰로통', '볼 부풀림', '입술 내밂', '새침함'],
      ['playful', '장난스러움', 'Playful', '메롱', '장난스러움', ':3 입', '귀여운 입'],
      ['closed', '눈 감음', 'Eyes closed', '눈 감음'],
      ['sparkle', '빛나는 눈', 'Sparkling eyes', '빛나는 눈'],
      ['hidden', '얼굴 안 보임', 'Face hidden', '가면으로 가림', '얼굴 안 보임'],
    ]],
  ] },
  { key: 'camera', ko: '구도·카메라', en: 'Shot & camera', max: 4, single: ['샷 크기', '앵글', '방향'], hint: '샷 크기 하나, 앵글 하나, 방향, 구도', hintEn: 'One shot size, one angle, direction, composition', groups: [
    ['샷 크기', [
      ['ecu', '익스트림 클로즈업', 'Extreme close-up', '익스트림 클로즈업', '눈 클로즈업'],
      ['cu', '클로즈업', 'Close-up', '클로즈업', '얼굴 클로즈업', '미디엄 클로즈업'],
      ['bust', '바스트샷', 'Bust shot', '바스트샷', '바스트 샷', '상반신', '측면 상반신'],
      ['ms', '미디엄샷', 'Medium shot', '미디엄 샷', '미디엄샷', '무릎 위 샷', '니샷', '허리 위'],
      ['full', '전신', 'Full shot', '전신', '정면 전신', '미디엄 풀샷', '풀샷'],
      ['long', '롱샷·원경', 'Long shot', '롱샷', '원경', '군중 속 인물', '풍경'],
    ]],
    ['앵글', [
      ['eye', '눈높이', 'Eye level', '아이 레벨', '눈높이 앵글', '눈높이'],
      ['low', '로우 앵글', 'Low angle', '로우 앵글', '로우앵글', '약한 로우 앵글', '살짝 로우 앵글', '약간 로우 앵글', '정면 약간 로우 앵글', '앙각'],
      ['high', '하이 앵글', 'High angle', '하이 앵글', '하이앵글', '약한 하이 앵글', '부감'],
      ['dutch', '기울어진 앵글', 'Dutch angle', '기울어진 구도', '더치 앵글', '기울어진 앵글'],
    ]],
    ['방향', [
      ['frontal', '정면', 'Front view', '정면', '정면 구도'],
      ['side', '측면', 'Side view', '측면', '측면 프로필', '옆모습'],
      ['quarter', '3/4 측면', 'Three-quarter view', '정면 약간 측면', '3/4 측면', '반측면'],
      ['back', '뒷모습', 'Back view', '뒷모습'],
    ]],
    ['구도', [
      ['center', '중앙 구도', 'Centered', '중앙 구도', '중앙 배치', '대칭 구도', '세로 대칭 구도'],
      ['diagonal', '대각선 구도', 'Diagonal', '대각선 구도', '사선 구도'],
      ['vertical', '세로 구도', 'Vertical', '세로 구도'],
      ['split', '분할 구도', 'Split frame', '분할 구도', '좌우 분할 구도', '세로 칸 나눔', '여러 컷 배치'],
      ['space', '여백 많은 구도', 'Negative space', '여백 많은 구도', '여백'],
      ['fg', '전경 걸침', 'Foreground framing', '전경 걸침', '겹침 구도'],
      ['persp', '원근 과장', 'Forced perspective', '원근 과장', '원근 강조', '총구 정면'],
      ['crop', '얼굴 잘라 보기', 'Tight crop', '얼굴 반 가림', '얼굴 반쪽 크롭'],
      ['pair', '나란히 배치', 'Side by side', '나란히 배치'],
      ['sheet', '캐릭터 시트', 'Character sheet', '캐릭터 시트', '캐릭터 디자인', '설정화'],
    ]],
  ] },
  { key: 'place', ko: '배경·장소', en: 'Place', max: 2, open: true, hint: '배경과 장소 (목록에 없으면 짧은 낱말)', hintEn: 'Background and place (a short word if not in the list)', groups: [
    ['배경 없음', [
      ['plain', '단색 배경', 'Plain background', '흰 배경', '단색 배경', '검은 배경', '어두운 배경', '빨간 단색 배경', '하늘색 단색 배경', '흰 종이 배경', '아이보리 배경', '크라프트지 배경', '여백 배경', '어두운 단색 배경', '흰 바탕', '노란 바닥', '어두운 바닥', '붉은 배경'],
      ['pattern', '무늬·추상 배경', 'Pattern / abstract', '추상 붓 배경', '분홍 사각 배경', '하늘색 타일 배경', '파스텔 무늬 배경', '빨간 줄무늬 배경', '그래픽 배경', '추상 배경', '흑백 분할 배경', '붉은 세로 띠', '원형 문양 패널', '하프톤 배경', '붉은 태양 배경', '붓글씨 타이포', '포스터 벽 배경'],
    ]],
    ['실내', [
      ['room', '집·방', 'Home / room', '방 구석', '책상 앞', '방', '침실', '거실'],
      ['school', '학교·교실', 'School', '교실', '학교', '복도'],
      ['office', '사무실', 'Office', '사무실', '회사'],
      ['shop', '가게·식당', 'Shop / restaurant', '가게', '식당', '카페', '술집'],
      ['interior', '그 밖의 실내', 'Other interior', '추상 건물 공간', '실내', '복도', '창고'],
      ['vehicle', '탈것 안', 'Inside a vehicle', '차 안', '지하철', '버스'],
    ]],
    ['바깥', [
      ['street', '거리·골목', 'Street / alley', '어두운 골목', '깃발 늘어선 거리', '일본풍 거리', '한자 간판', '골목', '거리'],
      ['city', '도시·빌딩', 'City', '도시', '빌딩', '도심'],
      ['roof', '옥상·지붕', 'Rooftop', '옥상', '기와지붕', '지붕'],
      ['palace', '궁궐·전통 건물', 'Palace / traditional', '궁궐 광장', '안개 낀 궁궐', '중국풍 누각', '궁궐', '누각', '사찰'],
      ['nature', '들판·숲', 'Field / forest', '풀밭', '야외', '숲', '들판', '공원'],
      ['mountain', '산·절벽', 'Mountain / cliff', '바위 절벽', '산', '절벽'],
      ['water', '바다·물가', 'Sea / waterside', '바다', '강', '호수', '해변'],
      ['sky', '하늘', 'Sky', '파란 하늘', '하늘', '구름'],
      ['battle', '전장', 'Battlefield', '전장', '폐허'],
    ]],
    ['상상', [
      ['magic', '판타지 공간', 'Fantasy space', '빛나는 마법진', '보물 더미', '마법진', '던전', '이세계'],
      ['scifi', '미래·기계 공간', 'Sci-fi / machine', '기계 벽', '우주선', '연구소', '사이버 도시'],
    ]],
  ] },
  { key: 'time', ko: '시간·날씨', en: 'Time & weather', max: 2, hint: '보이는 것만. 단색 배경이면 비워 둔다', hintEn: 'Only if visible. Leave empty on a plain background', groups: [
    ['시간', [
      ['day', '낮', 'Day', '낮', '낮의 햇빛', '한낮', '햇빛'],
      ['dawn', '새벽·아침', 'Dawn / morning', '새벽', '아침'],
      ['dusk', '노을·저녁', 'Sunset / evening', '노을', '저녁', '석양', '해질녘'],
      ['night', '밤', 'Night', '밤', '야경', '달빛'],
    ]],
    ['날씨', [
      ['clear', '맑음', 'Clear', '맑음', '파란 하늘', '맑은 하늘'],
      ['cloudy', '흐림', 'Cloudy', '흐림', '흐린 하늘'],
      ['rain', '비', 'Rain', '비', '빗속', '비 오는'],
      ['snow', '눈', 'Snow', '눈 내림', '설경', '눈밭'],
      ['fog', '안개', 'Fog', '안개', '흐린 안개빛', '안개 낀 궁궐'],
    ]],
  ] },
  { key: 'costume', ko: '의상', en: 'Costume', max: 3, open: true, hint: '옷·장신구·머리 모양 (목록에 없으면 짧은 낱말)', hintEn: 'Clothes, accessories, hairstyle (a short word if not in the list)', groups: [
    ['옷', [
      ['uniform', '교복', 'School uniform', '교복', '교복풍 원피스', '체크 스커트', '체크 치마', '플리츠 스커트', '플리츠스커트', '세일러복'],
      ['suit', '정장', 'Suit', '정장', '흰 셔츠', '넥타이', '하이넥 셔츠', '셔츠'],
      ['casual', '평상복', 'Casual wear', '반팔 티셔츠', '검은 티셔츠', '빨간 티셔츠', '딸기 티셔츠', '분홍 상의', '오버핏 니트', '카디건', '체크 반바지', '재킷', '검은 재킷', '티셔츠', '청바지'],
      ['street', '스트릿 패션', 'Streetwear', '스트릿 패션', '테크웨어', '오버핏 점퍼', '크롭탑', '크롭 상의', '크롭 재킷', '와이드 팬츠', '집업 점퍼', '조거 바지', '후드 재킷', '검은 터틀넥'],
      ['hoodie', '후드·잠옷', 'Hoodie / pajamas', '후드티', '후드 집업', '큰 후드', '후드 잠옷', '개구리 후드 잠옷', '쿠로미 후드', '잠옷'],
      ['dress', '원피스·드레스', 'Dress', '분홍 원피스', '흰 원피스', '긴 치마', '앨리스 드레스', '드레스', '원피스'],
      ['maid', '메이드복', 'Maid outfit', '메이드복', '에이프런', '앞치마'],
      ['hanbok', '한복', 'Hanbok', '한복', '퓨전 한복', '저고리', '도포', '흑색 도포', '무복', '관복', '행전'],
      ['kimono', '기모노·하카마', 'Kimono / hakama', '기모노', '하카마', '하오리', '녹색 하오리', '기모노풍 상의', '오비 띠'],
      ['hanfu', '한푸·치파오', 'Hanfu / qipao', '한푸', '치파오풍 상의', '쿵후복', '관'],
      ['martial', '무사복·도복', 'Martial arts wear', '민소매 도복', '낡은 무사복', '도복', '무사복', '팔토시', '각반', '헝겊신', '짚신', '붉은 허리띠', '허리띠 매듭'],
      ['armor', '갑옷', 'Armor', '판금 갑옷', '사무라이 갑옷', '사이버 갑옷', '갑옷', '투구', '가시 어깨 갑옷'],
      ['military', '군복·제복', 'Military / uniform', '군복풍 제복', '흰 군복', '군모', '전투화', '전술 벨트', '군복', '제복'],
      ['coat', '코트·망토', 'Coat / cloak', '옷깃 세운 코트', '검은 롱코트', '망토', '코트'],
      ['bodysuit', '보디슈트', 'Bodysuit', '보디슈트'],
      ['costume', '인형옷·탈', 'Mascot costume', '캐릭터 탈', '닭 인형옷', '바나나 옷', '인형옷'],
      ['fantasy', '판타지 의상', 'Fantasy outfit', '요정 날개', '왕관', '판타지 의상'],
      ['cyborg', '기계 몸', 'Cybernetic body', '기계 의수', '기계 의족', '사이보그 의체', '의체'],
      ['bare', '노출', 'Exposed skin', '상반신 노출', '속옷', '노출'],
    ]],
    ['장신구', [
      ['glasses', '안경·선글라스', 'Glasses', '안경', '둥근 안경', '선글라스', '둥근 선글라스', '안경을 머리에 올림'],
      ['hat', '모자·삿갓', 'Hat', '모자', '삿갓'],
      ['mask', '가면', 'Mask', '가면', '오니 가면'],
      ['jewelry', '귀걸이·목걸이', 'Jewelry', '귀걸이', '드롭 귀걸이', '진주 귀걸이', '십자 귀걸이', '목걸이', '방울 목걸이', '반지', '팔찌', '초커', '피어싱', '귀 장신구'],
      ['ribbon', '리본·머리핀', 'Ribbon / hairpin', '리본', '리본 머리장식', '리본 머리띠', '리본 머리핀', '머리핀', '헤어핀', '비녀', '머리 장식 구슬', '리본 타이'],
      ['socks', '양말·스타킹', 'Socks / stockings', '검은 스타킹', '니삭스', '줄무늬 양말', '흰 양말', '양말'],
      ['shoes', '신발', 'Shoes', '운동화', '로퍼', '단화', '샌들', '레이스업 부츠', '신발', '부츠'],
      ['gloves', '장갑', 'Gloves', '장갑', '손목 보호대'],
    ]],
    ['머리·몸', [
      ['longhair', '긴 머리', 'Long hair', '장발', '긴 머리'],
      ['updo', '올림머리·상투', 'Updo / topknot', '올림머리', '상투 머리', '상투머리', '땋은 머리 장식', '땋은 머리'],
      ['animal', '동물 귀·꼬리', 'Animal ears / tail', '동물 귀', '고양이 귀', '꼬리', '뿔'],
    ]],
  ] },
  { key: 'props', ko: '소품', en: 'Props', max: 3, open: true, hint: '눈에 띄는 물건과 만화 효과 (목록에 없으면 짧은 낱말)', hintEn: 'Notable objects and manga effects (a short word if not in the list)', groups: [
    ['무기', [
      ['sword', '검·칼', 'Sword', '일본도', '검', '카타나', '대검', '장검', '칼집', '긴 칼집', '붉은 칼집', '칼자루', '카타나 손잡이', '두 자루 검', '카타나 두 자루', '거대한 검', '칼'],
      ['gun', '총', 'Gun', '권총', '소총', '탄피', '총연기', '소음기', '총'],
      ['bow', '활', 'Bow', '활'],
      ['claw', '갈퀴 손톱', 'Claws', '갈퀴 손톱'],
    ]],
    ['물건', [
      ['royal', '왕관·왕좌', 'Crown / throne', '왕관', '왕홀', '황금 왕좌', '왕관 휘장', '왕좌'],
      ['magic', '마법 도구', 'Magic item', '별 요술봉', '부적', '요술봉', '지팡이'],
      ['smoke', '담배·연기', 'Cigarette / smoke', '담배', '연기'],
      ['animal', '동물', 'Animal', '고양이', '흰 고양이', '검은 고양이', '개'],
      ['doll', '인형·쿠션', 'Doll / cushion', '곰 인형', 'X눈 인형', '쿠션', '인형'],
      ['flower', '꽃', 'Flower', '장미', '꽃 장식', '꽃'],
      ['device', '전자기기', 'Device', '모니터', '무전기', '케이블', '스마트폰', '휴대폰'],
      ['paper', '종이·책', 'Paper / book', '종이', '서류', '책'],
      ['bag', '가방', 'Bag', '메신저 가방', '가방'],
      ['umbrella', '우산', 'Umbrella', '우산'],
      ['flag', '깃발', 'Flag', '깃발'],
      ['treasure', '보물·금화', 'Treasure', '금화', '보물'],
      ['food', '음식', 'Food', '체리', '음식'],
      ['seal', '낙관·붓글씨', 'Seal / calligraphy', '낙관', '낙관 도장', '붉은 낙관 도장', '붓글씨'],
      ['spray', '스프레이', 'Spray can', '스프레이 캔'],
      ['medal', '훈장', 'Medal', '십자 훈장', '훈장'],
    ]],
    ['만화 효과', [
      ['fx', '만화 효과', 'Manga effects', '분노 마크', '콧김 효과', '반짝이 효과', '눈물 웅덩이', '효과선', '집중선'],
      ['fire', '불길', 'Flames', '불길', '불꽃'],
    ]],
  ] },
  { key: 'lighting', ko: '조명·색감', en: 'Light & color', max: 3, hint: '빛 하나, 색 1~2개', hintEn: 'One light, one or two colors', groups: [
    ['빛', [
      ['flat', '평면광', 'Flat light', '플랫 조명', '플랫', '평면광', '평면 조명', '플랫 라이트', '밝은 평광', '밝고 평평한 빛', '플랫 컬러', '플랫 색면', '평면 채색', '단순 셀 그림자'],
      ['soft', '부드러운 빛', 'Soft light', '부드러운 확산광', '부드러운 빛', '부드러운 자연광', '부드러운 그림자', '옅은 그림자'],
      ['bright', '밝은 빛', 'Bright', '밝은 톤', '밝은 빛', '밝은 조명'],
      ['hard', '강한 명암', 'High contrast', '고대비', '강한 대비', '강한 명암', '강한 명암 대비', '흑백 고대비', '얼굴 반쪽 그림자', '한쪽 그림자', '얼굴에 진 그림자', '그늘진 눈', '빗금 그림자'],
      ['lowkey', '어두운 톤', 'Low key', '로우키', '어두운 톤'],
      ['rim', '역광·림라이트', 'Backlight / rim', '림라이트', '림 라이트', '역광'],
      ['side', '측광', 'Side light', '측광'],
      ['neon', '네온', 'Neon', '네온 핑크', '네온 초록', '네온'],
      ['gloss', '광택', 'Glossy highlights', '광택 하이라이트', '금속 반사광', '광택'],
    ]],
    ['색', [
      ['mono', '흑백', 'Black & white', '흑백', '무채색', '무채색 배경'],
      ['pastel', '파스텔', 'Pastel', '파스텔'],
      ['muted', '저채도', 'Muted', '저채도', '차분한 저채도', '차분한 청회색', '흙빛 톤', '저채도 청록'],
      ['vivid', '고채도·원색', 'Vivid', '고채도', '원색 대비', '원색 노랑', '노란 배경'],
      ['warm', '따뜻한 색', 'Warm colors', '따뜻한 색감', '따뜻한 색', '따뜻한 노랑', '따뜻한 베이지', '따뜻한 베이지톤', '따뜻한 아이보리톤', '크림색 톤', '따뜻한 피부톤', '따뜻한 주황 피부톤', '금빛', '금색 포인트', '주황 불꽃'],
      ['cool', '차가운 색', 'Cool colors', '차가운 빛', '청록', '청록색 톤', '청록 단색조', '청록 그림자', '선명한 하늘색'],
      ['accent', '포인트 색', 'Accent color', '분홍 포인트', '핫핑크 포인트', '붉은 포인트', '빨강 포인트', '포인트 빨강', '주홍 포인트', '핑크 포인트', '흑백에 분홍 포인트', '핑크 단색조'],
      ['redblack', '빨강·검정 대비', 'Red & black', '빨강·검정·흰색 대비', '빨강·흑백 3색', '선명한 적흑 대비', '빨강 대비', '흰색·빨강 대비', '빨강·검정 대비'],
      ['retro', '레트로 색감·질감', 'Retro tone / grain', '레트로 색감', '그레인 질감', '종이 질감'],
    ]],
  ] },
];

// 등급 (편집기 RATINGS 와 같은 키). 이름은 편집기 번역 사전의 rating.* 와 같게
// 묶음 이름의 영어 번역 (철칙 2: 한국어가 원문)
const GROUP_EN = { '몸': 'Body', '시선·고개': 'Gaze & head', '손·팔': 'Hands & arms', '무기': 'Weapons', '둘이서': 'Two people', '샷 크기': 'Shot size', '앵글': 'Angle', '방향': 'Direction', '구도': 'Composition', '배경 없음': 'No background', '실내': 'Indoor', '바깥': 'Outdoor', '상상': 'Imaginary', '시간': 'Time', '날씨': 'Weather', '옷': 'Clothes', '장신구': 'Accessories', '머리·몸': 'Hair & body', '물건': 'Objects', '만화 효과': 'Manga effects', '빛': 'Light', '색': 'Color', '굵기·강약': 'Weight', '도구 질감': 'Tool texture', '선 성격': 'Stroke character', '선 색': 'Line color', '명암 선': 'Shading lines' };

const RATINGS = [['all', '전체', 'All ages'], ['12', '12세', '12+'], ['15', '15세', '15+'], ['19', '19세', '19+']];

const norm = s => String(s || '').toLowerCase().replace(/[\s·・,\-_/()]+/g, '');

// 값 찾기 사전: 정규화 낱말 → [{ facet, key, ko }]
function buildIndex(facets = FACETS) {
  const idx = new Map();
  const add = (w, hit) => { const n = norm(w); if (!n) return; if (!idx.has(n)) idx.set(n, []); if (!idx.get(n).some(h => h.facet === hit.facet && h.key === hit.key)) idx.get(n).push(hit); };
  for (const f of facets) for (const [, vals] of f.groups) for (const [key, ko, en, ...al] of vals) {
    const hit = { facet: f.key, key, ko };
    for (const w of [ko, en, ...al]) add(w, hit);
  }
  return idx;
}
// 하나만 고르는 묶음(single)에서는 앞의 값 하나만 남긴다 (예: 샷 크기 둘은 모순)
function limitGroups(f, keys) {
  if (!f.single) return keys;
  const seen = new Set();
  return keys.filter(k => { const g = (f.groups.find(([, v]) => v.some(x => x[0] === k)) || [''])[0]; if (!f.single.includes(g)) return true; if (seen.has(g)) return false; seen.add(g); return true; });
}
const values = f => f.groups.flatMap(([, v]) => v);
const facetOf = key => FACETS.find(f => f.key === key);
const valueOf = (fkey, vkey) => { const f = facetOf(fkey); return f && values(f).find(v => v[0] === vkey); };

module.exports = { FACETS, RATINGS, GROUP_EN, limitGroups, norm, buildIndex, values, facetOf, valueOf };
