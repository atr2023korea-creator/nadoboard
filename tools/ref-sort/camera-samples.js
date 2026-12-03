// 카메라 견본 그림: 분류 기준(taxonomy.js)의 구도·카메라 값마다 같은 장면 한 장씩 (나도리 한 명으로, 카메라만 바꿔서)
// - 장면: 나도 대표 캐릭터 「나도리」(참조 그림)가 학교 옥상에서 스케치북을 든 오후. 모든 연령용
// - tip: 그 앵글·샷이 주는 느낌(연출 뜻). 한국어가 원문, 영어는 번역 (철칙 2). 앵글 뜻은 연출법 연구(올려다보기=강함, 내려다보기=약함, 눈높이=믿음)를 따른다
// - 둘이 나와야 하는 값(나란히 배치)·캐릭터 시트는 견본을 두지 않는다
'use strict';
const T = require('./taxonomy');

const SCENE = 'The young woman from the reference image (an adult woman in her mid-twenties (a rookie drama writer just out of college)), keeping her design exactly (light-brown short bob, green eyes, black ink dip pen behind her right ear, white short-sleeved sailor-style cosplay top with navy collar and red scarf, navy pleated skirt, white knee socks), holding a sketchbook, on a building rooftop with a fence and a clear afternoon sky. Clean anime webtoon illustration like the reference, all-ages content, no text, no watermark, no signature.';
const LEAD = 'Same character and outfit as the reference, but change the camera:';

// 키 → [카메라 묘사(영어), 한국어 뜻, 영어 뜻]
const CAMERA = {
  ecu: ['Extreme close-up macro shot: the frame shows only a horizontal strip with her two green eyes and eyebrows, cropped above the forehead and below the nose, eyes fill the whole frame.', '눈·입처럼 한 부분만 아주 크게. 감정이 터지는 순간이나 긴장을 짚을 때.', 'One feature fills the frame. For a burst of emotion or tension.'],
  cu: ['Close-up: her face fills the frame from the chin to the top of the head.', '얼굴이 칸을 가득 채움. 표정과 감정을 똑바로 보여 줄 때.', 'The face fills the frame. Shows expression and emotion directly.'],
  bust: ['Bust shot: framed from the chest up.', '가슴 위까지. 대화 장면의 기본 샷.', 'Chest up. The basic shot for dialogue.'],
  ms: ['Medium shot: framed from the waist up, hands and sketchbook visible.', '허리 위까지. 몸짓과 표정을 함께 보여 줄 때.', 'Waist up. Shows gesture and expression together.'],
  full: ['Full shot: her whole body from head to shoes fills the frame.', '온몸이 다 보임. 자세·옷·동작을 보여 줄 때.', 'The whole body. Shows pose, outfit and action.'],
  long: ['Long shot: she is small in the frame, the wide rooftop and big sky dominate.', '인물은 작고 배경이 큼. 장소를 소개하거나 외로움을 보여 줄 때.', 'Small figure, big background. Introduces a place or shows loneliness.'],
  eye: ['Eye-level shot: the camera is exactly at her eye height, looking straight at her, medium shot.', '눈높이: 독자와 같은 자리. 믿음·공감을 줄 때.', 'Eye level: the reader stands with her. Gives trust and empathy.'],
  low: ['Strong low-angle shot from below her chest: the camera points steeply upward, framed from the waist up, her face and shoulders loom large against the huge sky, the fence top runs steeply in perspective, she looks down at the viewer with a confident smile.', '올려다보기: 인물이 크고 강해 보임. 당당함·위압감.', 'Looking up: she looks big and strong. Confidence or menace.'],
  high: ['High-angle shot: the camera looks down at her from above, she looks small on the rooftop floor, full shot.', '내려다보기: 인물이 작고 약해 보임. 외로움·불안.', 'Looking down: she looks small and weak. Loneliness or unease.'],
  dutch: ['Dutch angle: the whole frame is tilted about 25 degrees, medium shot.', '기울어진 앵글: 칸 전체가 기울어 불안·혼란·긴장.', 'Tilted frame: unease, confusion, tension.'],
  frontal: ['Front view: she faces the camera directly, looking into the lens, medium shot.', '정면: 독자를 똑바로 봄. 고백·결심의 순간.', 'Front: she looks straight at the reader. Confession or resolve.'],
  side: ['Side view: exact profile facing left, looking at the sky, medium shot.', '측면: 옆모습. 마주 선 대립, 이동, 거리감.', 'Side: profile. Confrontation, movement, distance.'],
  quarter: ['Three-quarter view: her body and face turned 45 degrees from the camera, medium shot.', '3/4 측면: 가장 자연스럽고 입체적인 기본 방향.', 'Three-quarter: the most natural, three-dimensional view.'],
  back: ['Back view: seen from behind, she looks out over the fence at the sky, medium shot.', '뒷모습: 무엇을 바라보는지 궁금하게. 여운·떠남.', 'Back view: makes us wonder what she sees. Lingering, leaving.'],
  diagonal: ['Diagonal composition: she leans forward running across the frame along a strong diagonal line, the fence also diagonal.', '대각선 구도: 움직임과 역동이 생김.', 'Diagonal composition: adds motion and energy.'],
  space: ['Composition with a lot of empty space: she is small at the lower right, most of the frame is empty sky.', '여백 많은 구도: 고요함·쓸쓸함·생각에 잠김.', 'Lots of empty space: quiet, lonely, lost in thought.'],
  fg: ['Foreground framing: the rooftop fence wires are out of focus in the near foreground, she is seen through them, medium shot.', '전경 걸침: 앞에 물건이 걸려 엿보는 느낌과 깊이감.', 'Foreground framing: something in front gives a peeking feel and depth.'],
  persp: ['Exaggerated perspective: she reaches her hand holding a pen toward the camera, the hand is huge in the foreground, wide-angle lens.', '원근 과장: 손이나 물건이 앞으로 튀어나와 박력이 생김.', 'Forced perspective: a hand or object leaps forward for impact.'],
  crop: ['Tight crop: the frame cuts her face, showing only from her nose down to her chin and scarf.', '얼굴 잘라 보기: 얼굴 일부만 보여 긴장·비밀·답답함.', 'Cropped face: only part of the face shows. Tension, secrets.'],
};

function prompts() {
  const f = T.facetOf('camera');
  return T.values(f).filter(([key]) => CAMERA[key]).map(([key, ko, en]) => ({ key, ko, en, tip: { ko: CAMERA[key][1], en: CAMERA[key][2] }, prompt: `${LEAD} ${CAMERA[key][0]} ${SCENE}` }));
}

module.exports = { SCENE, LEAD, CAMERA, prompts };
