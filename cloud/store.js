// 나도 클라우드 시험판 저장소 (메모리). 실제 서버는 같은 함수 모양으로 D1(작품·매니페스트·기록) + R2(암호화된 덩어리)를 쓴다.
// 덩어리는 계정마다 따로 둔다 (계정 사이 중복 제거는 하지 않음 — "누가 이 파일을 갖고 있나"가 새어 나가지 않게).
'use strict';

function createCloudStore() {
  const keys = {}, blobs = {}, works = {};
  return {
    // 사용자 데이터 키 (마스터 키로 감싼 것만)
    getKey: email => keys[email] || null,
    setKey(email, wrapped) { keys[email] = wrapped; },
    delKey(email) { delete keys[email]; },
    // 암호화된 덩어리: blobs[email][hash] = { size(원본 크기), box(암호문) }
    hasBlob: (email, h) => !!(blobs[email] && blobs[email][h]),
    putBlob(email, h, rec) { (blobs[email] = blobs[email] || {})[h] = rec; },
    getBlob: (email, h) => (blobs[email] && blobs[email][h]) || null,
    blobSize: (email, h) => (blobs[email] && blobs[email][h] ? blobs[email][h].size : 0),
    delBlob(email, h) { if (blobs[email]) delete blobs[email][h]; },
    blobsOf: email => Object.entries(blobs[email] || {}).map(([h, b]) => ({ h, size: b.size })),
    // 작품: { email, name, rating, rev, files, history:[{ rev, at, device, changed, files }], deleted }
    putWork(id, w) { works[id] = w; },
    getWork: id => works[id] || null,
    delWork(id) { delete works[id]; },
    worksOf: email => Object.entries(works).filter(([, w]) => w.email === email).map(([id, w]) => ({ id, ...w })),
    // 탈퇴: 키부터 지워 즉시 못 읽게 한 뒤 나머지를 지운다
    purgeUser(email) {
      delete keys[email]; delete blobs[email];
      for (const [id, w] of Object.entries(works)) if (w.email === email) delete works[id];
    },
  };
}

module.exports = { createCloudStore };
