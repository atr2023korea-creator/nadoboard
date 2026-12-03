// 그림체 견본 그림: 분류 기준(taxonomy.js)의 그림체 값마다 같은 장면 한 장씩 (비교가 쉽게)
// - 우리가 직접 만든 그림(AI 생성)이라 저작권 걱정이 없다. 살아 있는 작가 이름으로 화풍을 흉내 내지 않고 그림체를 말로 묘사한다
// - 장면: 나도 대표 캐릭터 「나도리」(design/mascot/시안1_기본전신.png 를 참조 그림으로 넣음)가 비 그친 골목에 선 상반신. 모든 연령용
// - 결과: tools/ref-sort/style-samples/<키>.webp (256px) + samples.json(그림체 값·만든 도구·프롬프트)
'use strict';
const T = require('./taxonomy');

const SCENE = 'Upper-body portrait of the young woman from the reference image (an adult woman in her mid-twenties (a rookie drama writer just out of college)), keeping her design exactly (light-brown short bob, green eyes, black ink dip pen behind her right ear, white short-sleeved sailor-style cosplay top with navy collar and red scarf), holding a sketchbook. She stands in a narrow Korean back alley just after the rain, wet pavement, small puddles, early evening light, gentle hopeful smile, all-ages content, no text, no watermark, no signature.';
// 참조 그림을 넣으면 그림체가 참조(애니풍)로 끌려가는 것들: 참조 없이 글로 생김새를 그려서 만든다
const TEXT_KEYS = new Set(['gag', 'cartoon', 'semireal', 'real', 'painterly', 'flat', 'poster', 'comicbook', 'retro', 'minimal', 'pixel', '3d']);
const TEXT_SCENE = 'Upper-body portrait of a cheerful character, an adult woman in her mid-twenties (a rookie drama writer just out of college): light-brown short bob just above the shoulders, bright green eyes, a black ink dip pen tucked behind her right ear, a white short-sleeved sailor-style cosplay top with a navy collar with white stripes and a red scarf, holding a black sketchbook. She stands in a narrow Korean back alley just after the rain, wet pavement, small puddles, early evening light, gentle hopeful smile, all-ages content, no text, no watermark, no signature.';
// 참조 그림의 그림체를 따라가지 않도록 앞에 붙인다
const REDRAW = 'Redraw this character completely in the following art style, replacing the art style of the reference image:';

// 그림체 값 키 → 영어 그림체 묘사 (작가 이름 없이)
const STYLE_EN = {
  sd: 'Super-deformed chibi style: 2-head-tall proportions, huge head, tiny body, simple rounded shapes, cute flat colors.',
  gag: 'Gag comic style: exaggerated goofy proportions, wobbly rough lines, comically simplified face, bright flat colors.',
  cartoon: 'Western cartoon style: clean thick outlines, simple geometric shapes, bold flat colors, expressive simplified features.',
  doodle: 'Doodle style: loose scribbly ballpoint-like lines on white paper, minimal coloring, playful sketchbook feel.',
  crayon: 'Colored pencil and crayon style: visible waxy strokes and paper grain, soft hand-drawn texture, warm childlike feel.',
  anime: 'Cel-shaded animation style: crisp clean lineart, flat base colors with hard-edged two-tone shadows, glossy hair highlights.',
  bishoujo: 'Pretty-face manga style: large sparkling eyes, delicate thin lines, slender idealized features, soft pastel shading.',
  semireal: 'Semi-realistic digital painting: realistic anatomy and lighting with slightly stylized clean features, soft rendered skin, webtoon polish.',
  real: 'Realistic digital painting: photographic proportions, natural skin texture, realistic lighting and reflections, cinematic depth of field.',
  gekiga: 'Dramatic realist manga (gekiga) style: heavy black ink, gritty cross-hatching, serious realistic faces, strong chiaroscuro.',
  pen: 'Black-and-white pen and ink style: fine pen lines, hatching and stippling for shading, no color, illustrated-novel look.',
  ink: 'East Asian ink wash style: expressive brush strokes, diluted gray ink gradients, lots of empty paper space, minimal color.',
  watercolor: 'Watercolor style: soft transparent washes, blooming edges, light pencil underdrawing, gentle muted colors.',
  painterly: 'Gouache and acrylic painting on textured paper: bold confident brush strokes and palette-knife marks, visible paint ridges, simplified color blocks for the face and clothes, painted not drawn, no outlines, warm-cool color contrast, art book concept painting.',
  flat: 'Flat vector illustration style: no outlines or thin uniform outlines, solid color shapes, minimal gradients, modern graphic look.',
  poster: 'Pop-art poster style: bold black outlines, halftone dots, limited high-contrast palette, screen-print texture.',
  comicbook: 'American comic book style: bold inks, strong muscular shading with solid blacks, dynamic rendering, vivid printed colors.',
  retro: 'Retro 1980s Japanese TV anime cel frame: thick outlines, flat cel colors, big glossy eyes, VHS grain and slight color bleeding, faded warm palette, old-broadcast look.',
  minimal: 'Minimalist style: very few lines, simple shapes, large empty space, two or three muted colors.',
  pixel: 'Pixel art: an 8-bit retro video game scene, very chunky large square pixels clearly visible, about 96x96 resolution upscaled with nearest-neighbor, limited 16-color palette, no smooth gradients, no anti-aliasing.',
  '3d': 'Stylized 3D animated feature film character: clearly computer-generated, smooth rounded cartoon proportions, big expressive eyes, soft plastic-like skin shading, simplified hair clumps, not photorealistic.',
};

function prompts() {
  const f = T.facetOf('style');
  return T.values(f).map(([key, ko, en]) => ({ key, ko, en, ...(TEXT_KEYS.has(key) ? { mode: 'text', prompt: `${STYLE_EN[key]} ${TEXT_SCENE}` } : { prompt: `${REDRAW} ${STYLE_EN[key]} ${SCENE}` }) }));
}

module.exports = { TEXT_KEYS, TEXT_SCENE, REDRAW, SCENE, STYLE_EN, prompts };
