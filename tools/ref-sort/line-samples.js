// 선 견본 그림: 분류 기준(taxonomy.js)의 선 값마다 같은 얼굴·손 확대 한 장씩 (선만 달라서 비교가 쉽게)
// - 우리가 직접 만든 그림(AI 생성). 살아 있는 작가 이름으로 흉내 내지 않고 선을 말로 묘사한다
// - 장면: 나도 대표 캐릭터 「나도리」(참조 그림)의 얼굴·머리카락 끝·턱 가까이 든 손. 선이 잘 보이게 흰 종이 위 선화
// - words: 그림 AI 프롬프트에 붙일 짧은 영어 낱말 (편집기·수집기가 그대로 쓸 수 있게)
// - 결과: tools/ref-sort/line-samples/<키>.webp + samples.json
'use strict';
const T = require('./taxonomy');

const SCENE = 'Bust-shot portrait of the young woman from the reference image (an adult woman in her mid-twenties (a rookie drama writer just out of college)), keeping her design exactly (short bob with loose strands, black ink dip pen behind her right ear, sailor-style cosplay collar and scarf): face in three-quarter view, one hand raised near her chin. Drawn on plain white paper, the linework fills the frame and is clearly visible. Calm everyday illustration, all-ages content, no text, no watermark, no signature.';
const REDRAW = 'Redraw this character with exactly this kind of linework, replacing the drawing style of the reference image:';
const PLAIN = 'Black-and-white line drawing, no color, no shading.';

// 선 값 키 → [그림 AI 낱말(짧게), 견본용 묘사]
const LINE_EN = {
  thin: ['thin delicate lines', 'Very thin, delicate, fine lines everywhere.'],
  thick: ['bold thick lines', 'Bold thick lines everywhere, heavy and confident.'],
  taper: ['tapered lines with strong thick-thin variation', 'Expressive line weight: every stroke swells in the middle and tapers to sharp points at both ends.'],
  uniform: ['uniform monoline lines', 'Perfectly uniform monoline strokes, the same width everywhere, no thick-thin variation.'],
  outer: ['heavy outer contour, thin inner lines', 'A heavy thick outer silhouette contour, with thin lines for inner details.'],
  digital: ['clean smooth digital lineart', 'Clean smooth digital lineart, vector-like crisp edges, no paper texture.'],
  gpen: ['G-pen ink lines', 'Traditional manga G-pen nib ink lines on paper, glossy black ink, sharp tapered ends, slight ink pooling.'],
  pencil: ['graphite pencil lines', 'Graphite pencil drawing: gray grainy strokes with paper tooth texture, soft smudged edges.'],
  charcoal: ['charcoal lines', 'Charcoal and conte drawing: thick dusty dark strokes, rough broken edges, smudges.'],
  brush: ['ink brush lines', 'Ink brush strokes: wet flowing lines with dry-brush splits and strong thick-thin swells.'],
  marker: ['felt marker lines', 'Felt-tip marker lines: even dark strokes with rounded ends and slight ink bleed.'],
  ballpoint: ['ballpoint pen lines', 'Blue-black ballpoint pen lines: thin scratchy strokes, slightly uneven pressure, sketchbook paper.'],
  crayonline: ['waxy crayon lines', 'Waxy crayon lines: thick soft strokes with broken grainy texture from the paper.'],
  clean: ['clean confident single strokes', 'Every contour is one clean confident stroke, tidy finished inking, no stray lines.'],
  sketchy: ['sketchy layered lines', 'Loose sketchy lines: many overlapping searching strokes for each contour, visible construction lines.'],
  broken: ['broken open lines', 'Broken open contours: lines stop and leave small gaps, suggesting shapes rather than closing them.'],
  wobbly: ['wobbly hand-drawn lines', 'Slightly wobbly, shaky hand-drawn lines with a charming imperfect feel.'],
  quick: ['quick rough gestural strokes', 'Fast rough gestural strokes, energetic scribbled marks, speed visible in every line.'],
  black: ['solid black lines', 'Solid pure black lines over soft flat pastel colors.'],
  colored: ['colored lineart', 'Colored lineart: the lines are dark brown and warm red tones matching the colors, never black, over soft flat colors.'],
  lineless: ['lineless art', 'Lineless painting: no outlines at all, shapes defined only by flat color areas and soft shading.'],
  hatch: ['parallel hatching shading', 'Black ink lines with shadows made only of parallel hatching strokes.'],
  crosshatch: ['cross-hatching shading', 'Black ink lines with shadows made of dense cross-hatching.'],
  tone: ['manga screentone shading', 'Black ink manga lines with gray dot screentone shading in the shadows.'],
  stipple: ['stippling shading', 'Black ink lines with shadows made only of many small dots (stippling).'],
};
// 선 색·명암 값은 묘사가 색·명암을 정하므로 PLAIN 을 붙이지 않는다
const OWN_COLOR = new Set(['black', 'colored', 'lineless', 'hatch', 'crosshatch', 'tone', 'stipple']);

function prompts() {
  const f = T.facetOf('line');
  return T.values(f).map(([key, ko, en]) => ({ key, ko, en, words: LINE_EN[key][0], prompt: `${REDRAW} ${LINE_EN[key][1]} ${OWN_COLOR.has(key) ? '' : PLAIN + ' '}${SCENE}` }));
}

module.exports = { REDRAW, SCENE, LINE_EN, prompts };
