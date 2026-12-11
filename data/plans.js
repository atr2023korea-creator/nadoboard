/* 자동으로 만든 파일: node tools/build-site-plans.js (원본 server/pricing.js). 손으로 고치지 않는다.
   요금 쪽(pricing.html)의 기본·추가 크레딧 숫자와 헤비 업로더 표가 이 값으로 그려진다. */
window.NADO_PLANS = {
 "episode": {
  "webtoon": 780,
  "video": 720
 },
 "image": 7,
 "basic": {
  "credits": 250,
  "krw": 9900,
  "cloudGB": 20
 },
 "packs": [
  {
   "credits": 100,
   "krw": 3900
  },
  {
   "credits": 500,
   "krw": 17900
  }
 ],
 "heavy": [
  {
   "id": "webtoon_w1",
   "kind": "webtoon",
   "period": "week",
   "episodes": 1,
   "allowance": 780,
   "krw": 69000,
   "cloudGB": 100
  },
  {
   "id": "webtoon_d1",
   "kind": "webtoon",
   "period": "day",
   "episodes": 1,
   "allowance": 780,
   "krw": 330000,
   "cloudGB": 500
  },
  {
   "id": "webtoon_d5",
   "kind": "webtoon",
   "period": "day",
   "episodes": 5,
   "allowance": 3900,
   "krw": 1529000,
   "cloudGB": 500
  },
  {
   "id": "webtoon_d10",
   "kind": "webtoon",
   "period": "day",
   "episodes": 10,
   "allowance": 7800,
   "krw": 2849000,
   "cloudGB": 500
  },
  {
   "id": "video_w1",
   "kind": "video",
   "period": "week",
   "episodes": 1,
   "allowance": 720,
   "krw": 49000,
   "cloudGB": 100
  },
  {
   "id": "video_d1",
   "kind": "video",
   "period": "day",
   "episodes": 1,
   "allowance": 720,
   "krw": 290000,
   "cloudGB": 500
  },
  {
   "id": "video_d5",
   "kind": "video",
   "period": "day",
   "episodes": 5,
   "allowance": 3600,
   "krw": 1485000,
   "cloudGB": 500
  },
  {
   "id": "video_d10",
   "kind": "video",
   "period": "day",
   "episodes": 10,
   "allowance": 7200,
   "krw": 2739000,
   "cloudGB": 500
  }
 ]
};
