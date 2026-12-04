// 나도컷 게시 저장소 — 시험판(메모리). 실제는 D1(작품·화 표) + R2 공개 버킷(그림), 같은 함수 모양으로 바꾼다.
'use strict';

function createPubStore() {
  const works = new Map(), eps = new Map(), blobs = new Map(), views = new Map(), seenSet = new Set(), uploads = new Map();
  const key = (id, n) => id + '/' + n;
  return {
    getWork: id => works.get(id) || null,
    putWork: (id, w) => { works.set(id, { ...w, id }); },
    delWork: id => { works.delete(id); for (const k of [...eps.keys()]) if (k.startsWith(id + '/')) eps.delete(k); },
    allWorks: () => [...works.values()],
    getEp: (id, n) => eps.get(key(id, n)) || null,
    putEp: (id, n, e) => { eps.set(key(id, n), { ...e, n }); },
    delEp: (id, n) => { eps.delete(key(id, n)); },
    epsOf: id => [...eps.entries()].filter(([k]) => k.startsWith(id + '/')).map(([, e]) => e).sort((a, b) => a.n - b.n),
    hasBlob: h => blobs.has(h),
    getBlob: h => blobs.get(h) || null,
    putBlob: (h, b) => { blobs.set(h, b); },
    delBlob: h => { blobs.delete(h); },
    // 조회수: 작품/화/날짜 → { v, p } (실제는 D1 표 views(work, n, d, v, p))
    addView: (id, n, d, paid) => { const k = id + '/' + n + '/' + d, r = views.get(k) || { v: 0, p: 0 }; r.v++; if (paid) r.p++; views.set(k, r); },
    viewsOf: id => [...views.entries()].filter(([k]) => k.startsWith(id + '/')).map(([k, r]) => { const [, n, d] = k.split('/'); return { n: +n, d, views: r.v, paidViews: r.p }; }),
    // 오늘 이미 센 사람 (해시만, 날이 바뀌면 비움)
    seen: (d, k) => { const x = d + ':' + k; if (seenSet.has(x)) return true; seenSet.add(x); return false; },
    clearSeen: () => seenSet.clear(),
    // 계정별 하루 올린 그림 (개수·바이트): 날짜:이메일 → { n, bytes }. add 없이 부르면 읽기만
    uploadsOf: (d, email, add) => { const k = d + ':' + email, r = uploads.get(k) || { n: 0, bytes: 0 }; if (add) { r.n++; r.bytes += add; uploads.set(k, r); } return { ...r }; },
    clearUploads: d => { for (const k of [...uploads.keys()]) if (!k.startsWith(d + ':')) uploads.delete(k); },
    allBlobs: () => [...blobs.entries()].map(([h, b]) => ({ h, ...b })),
  };
}

module.exports = { createPubStore };
