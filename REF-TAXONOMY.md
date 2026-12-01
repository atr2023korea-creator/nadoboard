# 레퍼런스 분류 기준 (REF-TAXONOMY)

모아 둔 레퍼런스를 **분야별로 따로** 나눠, 컷 상황에 맞게 "이 자세만", "이 배경만" 꺼내 쓰기 위한 기준.
값 목록의 원본은 `tools/ref-sort/taxonomy.js` 하나뿐이고, 아래 값 표는 거기서 만든다 (`node tools/ref-sort/sort.js doc`).

## 원칙
- **정해 둔 값만**: 분야마다 값 목록이 있고, 그림을 나눌 때는 그 값만 쓴다. 의상·소품·배경은 끝이 없어 목록 밖 낱말을 짧게 남길 수 있다.
- **한국어가 먼저**: 값 이름은 한국어 원문 + 영어 번역 + 키. 보관함에는 한국어 이름을 넣는다 (편집기 [🔎 추천]이 컷 글에서 그 낱말을 찾음).
- **같은 뜻 낱말**: 값마다 같은 뜻 낱말을 모아 둔다. 예전 자유 낱말("약한 로우 앵글", "살짝 로우 앵글")을 한 값("로우 앵글")으로 모으고, 편집기가 컷 글과 맞춰 볼 때도 쓸 수 있다.
- **분야에 맞는 자리**: 다른 분야에 잘못 들어간 낱말은 맞는 분야로 옮긴다 (예: 표정의 "올려다봄" → 자세, 소품의 "귀걸이" → 의상, 조명의 "흰 바탕" → 배경).
- **토큰 최소** (철칙 3): 분야마다 최대 개수를 두고, 빈 분야는 적지 않는다. Claude에게 물을 때는 값 목록(키=이름)을 시스템 글에 고정 순서로 한 번 두고, 답은 키만 받는다.
- **보이는 것만**: 그림에 실제로 보이는 것만. 단색 배경이면 시간·날씨는 비운다.

## 분야
| 분야 | 키 | 원본 | 비고 |
|---|---|---|---|
| 매체 | `facets.medium` | 편집기 `MEDIA` (webtoon·comic·anime·live·short) | 2개까지, 키로 적음 |
| 장르 | `genres` | 편집기 `GENRES` (36개) | 3개까지, 키로 적음 |
| 독자층 | `audience` | 편집기 `AUDIENCES` (kids·shonen·shojo·seinen·josei) | 하나 또는 빈 글자 |
| 등급 | `rating` | 편집기 `RATINGS` (all·12·15·19) | **새로 넣음** |
| 그림체 | `facets.style` | 아래 표 | |
| 선 | `facets.line` | 아래 표 | **새로 넣음**. 굵기·강약·도구 질감·선 성격·선 색은 하나씩, 명암 선. 그림이 있을 때만. 선 확대 자리 `lineZoom` |
| 자세 | `facets.pose` | 아래 표 | 시선·고개 방향 포함 |
| 표정 | `facets.expression` | 아래 표 | |
| 구도·카메라 | `facets.camera` | 아래 표 | 샷 크기·앵글·방향·구도 묶음 |
| 배경·장소 | `facets.place` | 아래 표 | 목록 밖 낱말 허용 |
| 시간·날씨 | `facets.time` | 아래 표 | **새로 넣음** |
| 의상 | `facets.costume` | 아래 표 | 장신구·머리 모양 포함, 목록 밖 낱말 허용 |
| 소품 | `facets.props` | 아래 표 | 만화 효과 포함, 목록 밖 낱말 허용 |
| 조명·색감 | `facets.lighting` | 아래 표 | 빛 하나 + 색 1~2개 |

매체·장르·독자층·등급의 값 목록은 편집기(`nadoboard.html`)가 원본이라 여기에 다시 쓰지 않는다.

## 처음 상태 (2026-11-30, 보관함 92개)
| 문제 | 숫자·예 | 이렇게 고침 |
|---|---|---|
| 자유 낱말이라 값이 흩어짐 | 자세 176번에 114종, 표정 89종, 의상 132종, 조명 91종. 대부분 한 번만 쓰임 | 정해 둔 값으로 모음 (예전 낱말 1242번 중 1222번이 기준 값에 들어맞음) |
| 같은 뜻 다른 이름 | 로우 앵글·약한 로우 앵글·살짝 로우 앵글·약간 로우 앵글, 플랫 조명·플랫·평면광·평면 조명·플랫 라이트, 바스트샷·바스트 샷, 무심함·시큰둥·심드렁함 | 같은 뜻 낱말로 한 값에 |
| 분야 섞임 | 표정에 "올려다봄"(시선), 소품에 "분노 마크"(만화 효과)·"귀걸이"(장신구), 조명에 "흰 바탕"(배경)·"종이 질감", 의상에 "장발"(머리 모양), 소품과 의상에 같은 "안경·왕관·리본" | 맞는 분야로 옮김, 묶음(장신구·머리·만화 효과)을 둠 |
| 구도·카메라에 여러 종류가 섞임 | "전신"(샷 크기) 36, "정면"(방향) 29, "로우 앵글"(앵글) 14가 한 칸에 | 샷 크기·앵글·방향·구도 묶음으로 나눔 |
| 쓸모가 적은 값 | 배경 "흰 배경" 43개 | "단색 배경" 하나로 모음 (추천 때 구별 쉬움) |
| 빠진 분야 | 시간·날씨, 등급 없음 | `facets.time`, `rating` 새로 |
| 분야가 아예 없음 | 내 그림 파일 20개: facets·미리보기 없음 (원본 그림을 저장하지 않음) | 제목·태그·연출로 추정, 확신 낮게 표시해 사람이 먼저 확인 |
| 독자층 빈 것 | 29개 | Claude 제안 + 확인 화면에서 고름 |

## 다시 분류하는 순서 (`tools/ref-sort/`)
보관함 위치는 `NADO_REFS_DIR`(없으면 저장소의 `refs/`). 보관함 원본은 읽기만 하고, 작업 파일은 `<보관함>/sort/`에 둔다.
1. `node tools/ref-sort/sort.js propose` — 예전 낱말을 기준 값으로 모은 제안 (토큰 0). 확신(0~1)도 함께.
2. `node tools/ref-sort/sort.js suggest 92` — Claude가 미리보기 그림을 보고 기준 값으로 다시 제안 (내 Claude 구독, 이 컴퓨터의 Claude Code. 확신 낮은 것부터).
3. `node tools/ref-sort/sort.js review` → http://localhost:4318 — 확인 화면. 확신 낮은 것부터, 그림 카드 + 분야별 칩, 키보드(Enter 확인·다음, ←/→, 숫자 키로 분야 줄), 말풍선·한/영.
4. `node tools/ref-sort/sort.js export` — `<보관함>/sort/library.sorted.json` 으로 내보내 보기. `export --apply` 는 `library.backup-<시각>.json` 으로 백업한 뒤 `library.json` 을 바꾼다.
5. `node tools/ref-sort/sort.js db` — 아티팩트 db `refs` 문서(`<보관함>/sort/refs-db.json`, `{id, data}` 목록). 출처 주소는 남기고 내 파일 이름·그림 주소는 뺀다. 미리보기는 아티팩트 세션이 assets 로 넣는다.

## 견본 그림 — 모두 나도 대표 캐릭터 「나도리」 한 명으로 (직접 만든 것, AI 생성)
- 나도리 기준 그림: `design/mascot/시안1_기본전신.png` (git 밖). 캐릭터 시트(앞·옆·뒤, 표정 6, 묶은 머리)는 `node tools/ref-sort/mascot.js sheet` → `design/mascot/sheet/`.
- 견본은 기준 그림을 참조로 넣어 fal Seedream 5 Lite 편집(장당 약 $0.035)으로 만든다: `node tools/ref-sort/make-style-samples.js [키...] [--force] [--set line|camera]`. 키는 홈 폴더 `.fal-key`(저장소 밖). 원본 1024px 는 `<보관함>/<묶음>/`, 화면용 256px webp 는 `tools/ref-sort/<묶음>/`.
- 그림체(`style-samples`): 비 그친 골목의 상반신. 참조를 넣으면 애니풍으로 끌려가는 12개(병맛·카툰·반실사·실사·두껍게 칠한·플랫·포스터·미국 만화·레트로·미니멀·픽셀·3D)는 참조 없이 생김새를 글로 써서 만든다(`TEXT_KEYS`).
- 선(`line-samples`): 얼굴·손 바스트샷, 확대 그림 `<키>.zoom.webp` 와 그림 AI 낱말 `words`.
- 카메라(`camera-samples`): 학교 옥상에서 카메라만 바꿈. 샷 크기·앵글·방향 전부 + 구도 5개(나란히 배치·캐릭터 시트 제외). `tip` = 연출 뜻 한·영 (올려다보기=강함, 내려다보기=약함, 눈높이=믿음). 치마 입은 인물이라 로우 앵글은 허리 위로.
- 기록: `tools/ref-sort/style-samples/samples.json` (그림체 값·출처 "직접 만든 것(AI 생성)"·도구·모델·seed·프롬프트, 고른 결과 `pick`: use·redo).
- 고르기 화면: `sort.js review` 를 켜고 http://localhost:4318/styles

## 선 견본과 선 확대
- 선은 작은 그림으로는 안 보여서 **확대**해 보여 준다.
- 선 견본: 선 값마다 같은 얼굴·손 확대 한 장 (`tools/ref-sort/line-samples.js`, `make-style-samples.js --set line`). 기록 `tools/ref-sort/line-samples/samples.json`의 `words`는 그림 AI 프롬프트에 붙일 영어 낱말.
- 선 확대: 수집기가 분류할 때 Claude가 선이 잘 보이는 자리 `lineZoom`(0~1 비율 x·y·w·h)을 함께 고르고, 화면이 그 자리를 잘라 `refs/lines/<id>.jpg`(긴 변 512px)로 저장한다(`lineImage`). 보관함 카드에 [선 확대]로 보인다.
- 그림 없이 글만으로 분류한 것은 선·확대 자리를 적지 않는다.

## 내보내는 형식 (편집기·데스크톱판·아티팩트 db 그대로)
지금 형식을 바꾸지 않는다. `facets` 의 각 분야는 **한국어 이름 배열**, `medium` 만 키 배열.
```json
{ "id": "331v1l", "title": "…", "url": "출처", "genres": ["action"], "audience": "seinen", "rating": "15",
  "facets": { "medium": ["anime"], "style": ["셀화·애니풍"], "pose": ["앉음", "정면 응시"], "camera": ["전신", "로우 앵글", "원근 과장"],
              "place": ["무늬·추상 배경"], "costume": ["군복·제복"], "lighting": ["강한 명암", "광택", "빨강·검정 대비"] } }
```
- 새로 생긴 `facets.time`, `rating` 은 편집기가 아직 쓰지 않아도 읽기에 문제 없다 (모르는 칸은 무시).
- 저작권: 남의 그림(핀터레스트 등)은 팀 안에서만, 출처(`url`) 필수. 미리보기는 작은 그림(`thumbs/`)만.

## 값 표
<!-- 값 표: tools/ref-sort/taxonomy.js 에서 만듦 (node tools/ref-sort/sort.js doc) -->
### 그림체 `style` — Art style
최대 2개. 선·채색 방식

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
|  | `sd` | SD·치비 | SD / chibi |
|  | `gag` | 병맛·개그체 | Gag style |
|  | `cartoon` | 카툰 | Cartoon |
|  | `doodle` | 낙서체 | Doodle |
|  | `crayon` | 색연필·크레용 | Pencil / crayon |
|  | `anime` | 셀화·애니풍 | Cel / anime |
|  | `bishoujo` | 미형 그림체 | Pretty-face style |
|  | `semireal` | 반실사 | Semi-realistic |
|  | `real` | 실사체 | Realistic |
|  | `gekiga` | 극화체 | Gekiga (dramatic realism) |
|  | `pen` | 펜화·잉크 | Pen & ink |
|  | `ink` | 수묵·붓 | Ink wash / brush |
|  | `watercolor` | 수채화풍 | Watercolor |
|  | `painterly` | 두껍게 칠한 그림 | Painterly |
|  | `flat` | 플랫 일러스트 | Flat illustration |
|  | `poster` | 포스터·팝아트 | Poster / pop art |
|  | `comicbook` | 미국 만화·그래픽 노블 | Comic book / graphic novel |
|  | `retro` | 레트로 | Retro |
|  | `minimal` | 미니멀 | Minimal |
|  | `pixel` | 픽셀아트 | Pixel art |
|  | `3d` | 3D 렌더 | 3D render |

### 선 `line` — Linework
최대 5개. 확대해서 보이는 선만. 묶음마다 하나

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 굵기·강약 | `thin` | 가는 선 | Thin lines |
| 굵기·강약 | `thick` | 굵은 선 | Bold lines |
| 굵기·강약 | `taper` | 강약 있는 선 | Tapered lines |
| 굵기·강약 | `uniform` | 고른 굵기 선 | Uniform lines |
| 굵기·강약 | `outer` | 바깥만 굵은 선 | Heavy outline |
| 도구 질감 | `digital` | 매끈한 디지털 선 | Clean digital lines |
| 도구 질감 | `gpen` | G펜 잉크 선 | G-pen ink lines |
| 도구 질감 | `pencil` | 연필 선 | Pencil lines |
| 도구 질감 | `charcoal` | 목탄·콩테 선 | Charcoal lines |
| 도구 질감 | `brush` | 붓 선 | Brush lines |
| 도구 질감 | `marker` | 마커 선 | Marker lines |
| 도구 질감 | `ballpoint` | 볼펜 선 | Ballpoint lines |
| 도구 질감 | `crayonline` | 크레용 선 | Crayon lines |
| 선 성격 | `clean` | 깔끔한 한 번 선 | Clean single strokes |
| 선 성격 | `sketchy` | 겹친 스케치 선 | Sketchy layered lines |
| 선 성격 | `broken` | 끊긴 열린 선 | Broken open lines |
| 선 성격 | `wobbly` | 떨리는 손맛 선 | Wobbly hand-drawn lines |
| 선 성격 | `quick` | 빠르고 거친 선 | Quick rough strokes |
| 선 색 | `black` | 검은 선 | Black lines |
| 선 색 | `colored` | 색 선 | Colored lines |
| 선 색 | `lineless` | 선 없음 | Lineless |
| 명암 선 | `hatch` | 빗금 명암 | Hatching |
| 명암 선 | `crosshatch` | 크로스해칭 | Cross-hatching |
| 명암 선 | `tone` | 스크린톤 | Screentone |
| 명암 선 | `stipple` | 점 찍기 명암 | Stippling |

### 자세 `pose` — Pose
최대 3개. 몸의 자세·동작·시선 방향

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 몸 | `stand` | 서 있음 | Standing |
| 몸 | `walk` | 걷기 | Walking |
| 몸 | `run` | 달리기 | Running |
| 몸 | `jump` | 점프·도약 | Jumping |
| 몸 | `sit` | 앉음 | Sitting |
| 몸 | `crouch` | 웅크림·쪼그려 앉음 | Crouching |
| 몸 | `kneel` | 무릎 꿇음 | Kneeling |
| 몸 | `lie` | 엎드림·누움 | Lying down |
| 몸 | `twist` | 몸 비틂 | Twisting |
| 몸 | `ride` | 올라탐 | Riding / mounting |
| 몸 | `fight` | 싸움 자세 | Fighting stance |
| 몸 | `kick` | 발차기 | Kick |
| 시선·고개 | `front` | 정면 응시 | Facing viewer |
| 시선·고개 | `profile` | 옆모습 | Profile |
| 시선·고개 | `lookback` | 뒤돌아봄 | Looking back |
| 시선·고개 | `headdown` | 고개 숙임 | Head down |
| 시선·고개 | `headup` | 고개 듦 | Head up |
| 시선·고개 | `tilt` | 고개 기울임 | Head tilt |
| 시선·고개 | `lookup` | 올려다봄 | Looking up |
| 시선·고개 | `lookdown` | 내려다봄 | Looking down |
| 손·팔 | `pocket` | 주머니에 손 | Hands in pockets |
| 손·팔 | `armscross` | 팔짱 | Arms crossed |
| 손·팔 | `handhip` | 허리에 손 | Hand on hip |
| 손·팔 | `reach` | 손 뻗음 | Reaching out |
| 손·팔 | `armsopen` | 팔 벌림 | Arms open |
| 손·팔 | `fist` | 주먹 쥠 | Clenched fist |
| 손·팔 | `gesture` | 손짓·인사 | Hand gesture |
| 손·팔 | `clasp` | 두 손 모음 | Hands together |
| 손·팔 | `cover` | 얼굴·입 가림 | Covering face |
| 손·팔 | `hug` | 안음 | Hugging |
| 손·팔 | `hold` | 물건을 듦 | Holding an object |
| 손·팔 | `smoke` | 담배 묾 | Smoking |
| 무기 | `sword` | 검을 듦 | Holding a sword |
| 무기 | `slash` | 검을 휘두름 | Swinging a sword |
| 무기 | `swordrest` | 검을 짚음·멤 | Resting with a sword |
| 무기 | `aim` | 총 겨눔 | Aiming a gun |
| 둘이서 | `couple` | 둘이 가까이 | Two close together |

### 표정 `expression` — Expression
최대 2개. 얼굴 표정·감정

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
|  | `blank` | 무표정 | Blank |
|  | `bored` | 시큰둥 | Bored / listless |
|  | `cold` | 냉정함 | Cold |
|  | `glare` | 노려봄 | Glaring |
|  | `angry` | 분노 | Angry |
|  | `resolute` | 결연함 | Determined |
|  | `smile` | 미소 | Smile |
|  | `laugh` | 크게 웃음 | Laughing |
|  | `smirk` | 거만·도발 | Smug / provoking |
|  | `mad` | 광기 어린 미소 | Crazed grin |
|  | `surprised` | 놀람 | Surprised |
|  | `panic` | 당황·불안 | Flustered / anxious |
|  | `sad` | 슬픔·울음 | Sad / crying |
|  | `shy` | 부끄러움 | Shy / blushing |
|  | `pout` | 뾰로통 | Pouting |
|  | `playful` | 장난스러움 | Playful |
|  | `closed` | 눈 감음 | Eyes closed |
|  | `sparkle` | 빛나는 눈 | Sparkling eyes |
|  | `hidden` | 얼굴 안 보임 | Face hidden |

### 구도·카메라 `camera` — Shot & camera
최대 4개. 샷 크기 하나, 앵글 하나, 방향, 구도

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 샷 크기 | `ecu` | 익스트림 클로즈업 | Extreme close-up |
| 샷 크기 | `cu` | 클로즈업 | Close-up |
| 샷 크기 | `bust` | 바스트샷 | Bust shot |
| 샷 크기 | `ms` | 미디엄샷 | Medium shot |
| 샷 크기 | `full` | 전신 | Full shot |
| 샷 크기 | `long` | 롱샷·원경 | Long shot |
| 앵글 | `eye` | 눈높이 | Eye level |
| 앵글 | `low` | 로우 앵글 | Low angle |
| 앵글 | `high` | 하이 앵글 | High angle |
| 앵글 | `dutch` | 기울어진 앵글 | Dutch angle |
| 방향 | `frontal` | 정면 | Front view |
| 방향 | `side` | 측면 | Side view |
| 방향 | `quarter` | 3/4 측면 | Three-quarter view |
| 방향 | `back` | 뒷모습 | Back view |
| 구도 | `center` | 중앙 구도 | Centered |
| 구도 | `diagonal` | 대각선 구도 | Diagonal |
| 구도 | `vertical` | 세로 구도 | Vertical |
| 구도 | `split` | 분할 구도 | Split frame |
| 구도 | `space` | 여백 많은 구도 | Negative space |
| 구도 | `fg` | 전경 걸침 | Foreground framing |
| 구도 | `persp` | 원근 과장 | Forced perspective |
| 구도 | `crop` | 얼굴 잘라 보기 | Tight crop |
| 구도 | `pair` | 나란히 배치 | Side by side |
| 구도 | `sheet` | 캐릭터 시트 | Character sheet |

### 배경·장소 `place` — Place
최대 2개. 배경과 장소 (목록에 없으면 짧은 낱말). 목록에 없는 낱말도 짧게 남길 수 있음

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 배경 없음 | `plain` | 단색 배경 | Plain background |
| 배경 없음 | `pattern` | 무늬·추상 배경 | Pattern / abstract |
| 실내 | `room` | 집·방 | Home / room |
| 실내 | `school` | 학교·교실 | School |
| 실내 | `office` | 사무실 | Office |
| 실내 | `shop` | 가게·식당 | Shop / restaurant |
| 실내 | `interior` | 그 밖의 실내 | Other interior |
| 실내 | `vehicle` | 탈것 안 | Inside a vehicle |
| 바깥 | `street` | 거리·골목 | Street / alley |
| 바깥 | `city` | 도시·빌딩 | City |
| 바깥 | `roof` | 옥상·지붕 | Rooftop |
| 바깥 | `palace` | 궁궐·전통 건물 | Palace / traditional |
| 바깥 | `nature` | 들판·숲 | Field / forest |
| 바깥 | `mountain` | 산·절벽 | Mountain / cliff |
| 바깥 | `water` | 바다·물가 | Sea / waterside |
| 바깥 | `sky` | 하늘 | Sky |
| 바깥 | `battle` | 전장 | Battlefield |
| 상상 | `magic` | 판타지 공간 | Fantasy space |
| 상상 | `scifi` | 미래·기계 공간 | Sci-fi / machine |

### 시간·날씨 `time` — Time & weather
최대 2개. 보이는 것만. 단색 배경이면 비워 둔다

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 시간 | `day` | 낮 | Day |
| 시간 | `dawn` | 새벽·아침 | Dawn / morning |
| 시간 | `dusk` | 노을·저녁 | Sunset / evening |
| 시간 | `night` | 밤 | Night |
| 날씨 | `clear` | 맑음 | Clear |
| 날씨 | `cloudy` | 흐림 | Cloudy |
| 날씨 | `rain` | 비 | Rain |
| 날씨 | `snow` | 눈 | Snow |
| 날씨 | `fog` | 안개 | Fog |

### 의상 `costume` — Costume
최대 3개. 옷·장신구·머리 모양 (목록에 없으면 짧은 낱말). 목록에 없는 낱말도 짧게 남길 수 있음

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 옷 | `uniform` | 교복 | School uniform |
| 옷 | `suit` | 정장 | Suit |
| 옷 | `casual` | 평상복 | Casual wear |
| 옷 | `street` | 스트릿 패션 | Streetwear |
| 옷 | `hoodie` | 후드·잠옷 | Hoodie / pajamas |
| 옷 | `dress` | 원피스·드레스 | Dress |
| 옷 | `maid` | 메이드복 | Maid outfit |
| 옷 | `hanbok` | 한복 | Hanbok |
| 옷 | `kimono` | 기모노·하카마 | Kimono / hakama |
| 옷 | `hanfu` | 한푸·치파오 | Hanfu / qipao |
| 옷 | `martial` | 무사복·도복 | Martial arts wear |
| 옷 | `armor` | 갑옷 | Armor |
| 옷 | `military` | 군복·제복 | Military / uniform |
| 옷 | `coat` | 코트·망토 | Coat / cloak |
| 옷 | `bodysuit` | 보디슈트 | Bodysuit |
| 옷 | `costume` | 인형옷·탈 | Mascot costume |
| 옷 | `fantasy` | 판타지 의상 | Fantasy outfit |
| 옷 | `cyborg` | 기계 몸 | Cybernetic body |
| 옷 | `bare` | 노출 | Exposed skin |
| 장신구 | `glasses` | 안경·선글라스 | Glasses |
| 장신구 | `hat` | 모자·삿갓 | Hat |
| 장신구 | `mask` | 가면 | Mask |
| 장신구 | `jewelry` | 귀걸이·목걸이 | Jewelry |
| 장신구 | `ribbon` | 리본·머리핀 | Ribbon / hairpin |
| 장신구 | `socks` | 양말·스타킹 | Socks / stockings |
| 장신구 | `shoes` | 신발 | Shoes |
| 장신구 | `gloves` | 장갑 | Gloves |
| 머리·몸 | `longhair` | 긴 머리 | Long hair |
| 머리·몸 | `updo` | 올림머리·상투 | Updo / topknot |
| 머리·몸 | `animal` | 동물 귀·꼬리 | Animal ears / tail |

### 소품 `props` — Props
최대 3개. 눈에 띄는 물건과 만화 효과 (목록에 없으면 짧은 낱말). 목록에 없는 낱말도 짧게 남길 수 있음

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 무기 | `sword` | 검·칼 | Sword |
| 무기 | `gun` | 총 | Gun |
| 무기 | `bow` | 활 | Bow |
| 무기 | `claw` | 갈퀴 손톱 | Claws |
| 물건 | `royal` | 왕관·왕좌 | Crown / throne |
| 물건 | `magic` | 마법 도구 | Magic item |
| 물건 | `smoke` | 담배·연기 | Cigarette / smoke |
| 물건 | `animal` | 동물 | Animal |
| 물건 | `doll` | 인형·쿠션 | Doll / cushion |
| 물건 | `flower` | 꽃 | Flower |
| 물건 | `device` | 전자기기 | Device |
| 물건 | `paper` | 종이·책 | Paper / book |
| 물건 | `bag` | 가방 | Bag |
| 물건 | `umbrella` | 우산 | Umbrella |
| 물건 | `flag` | 깃발 | Flag |
| 물건 | `treasure` | 보물·금화 | Treasure |
| 물건 | `food` | 음식 | Food |
| 물건 | `seal` | 낙관·붓글씨 | Seal / calligraphy |
| 물건 | `spray` | 스프레이 | Spray can |
| 물건 | `medal` | 훈장 | Medal |
| 만화 효과 | `fx` | 만화 효과 | Manga effects |
| 만화 효과 | `fire` | 불길 | Flames |

### 조명·색감 `lighting` — Light & color
최대 3개. 빛 하나, 색 1~2개

| 묶음 | 키 | 한국어 | English |
|---|---|---|---|
| 빛 | `flat` | 평면광 | Flat light |
| 빛 | `soft` | 부드러운 빛 | Soft light |
| 빛 | `bright` | 밝은 빛 | Bright |
| 빛 | `hard` | 강한 명암 | High contrast |
| 빛 | `lowkey` | 어두운 톤 | Low key |
| 빛 | `rim` | 역광·림라이트 | Backlight / rim |
| 빛 | `side` | 측광 | Side light |
| 빛 | `neon` | 네온 | Neon |
| 빛 | `gloss` | 광택 | Glossy highlights |
| 색 | `mono` | 흑백 | Black & white |
| 색 | `pastel` | 파스텔 | Pastel |
| 색 | `muted` | 저채도 | Muted |
| 색 | `vivid` | 고채도·원색 | Vivid |
| 색 | `warm` | 따뜻한 색 | Warm colors |
| 색 | `cool` | 차가운 색 | Cool colors |
| 색 | `accent` | 포인트 색 | Accent color |
| 색 | `redblack` | 빨강·검정 대비 | Red & black |
| 색 | `retro` | 레트로 색감·질감 | Retro tone / grain |

### 등급 `rating`

| 키 | 한국어 | English |
|---|---|---|
| `all` | 전체 | All ages |
| `12` | 12세 | 12+ |
| `15` | 15세 | 15+ |
| `19` | 19세 | 19+ |
<!-- 값 표 끝 -->
