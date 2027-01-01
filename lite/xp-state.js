// 자료 탐색기 목록 상태 (이음 module/xp-state.js 12-30 xp3 판을 그대로 옮김. 고칠 때는 이음 원본과 함께, 앱 전역에 기대지 않음)
// 검토용. 브라우저에서는 XPState, Node에서는 require('./xp-state.js').
(function (root) {
  'use strict';

  function part(value, name, optional = false) {
    if (optional && value == null) return '';
    if (Number.isSafeInteger(value)) return String(value);
    if (typeof value === 'string' && (optional || value.trim())) return value;
    throw new TypeError(name);
  }

  const origins = ['board', 'lite', 'memo', 'tablet'];
  const media = ['webtoon', 'novel', 'video'];
  const currentApps = apps => Array.isArray(apps) ? origins.filter(app => apps.includes(app)) : [];
  // 서버와 앱의 기존 권한·등급·보관함 검사를 통과한 목록으로 화면 표시만 구분합니다.
  // 출처가 없으면 기기 이름, 작품 제목, 만든 앱이나 파일명으로 추정하지 않습니다.
  function liteWorks(works) {
    if (!Array.isArray(works)) throw new TypeError('works');
    return works.filter(w => w && !w.deleted && !w.deletedAt && !w.trash && currentApps(w.apps).includes('lite'));
  }
  function liteFiles(files) {
    if (files == null) return {};
    if (typeof files !== 'object' || Array.isArray(files)) throw new TypeError('files');
    return Object.fromEntries(Object.entries(files).filter(([, f]) =>
      f && f.a === 'lite' && !f.trash && !f.deleted && !f.deletedAt));
  }

  // accountId는 비공개 인증값이 아닌 서비스 내부 식별자만 사용합니다.
  // 객체 전체를 직렬화하지 않으므로 헤더, 토큰, 쿠키 등은 포함되지 않습니다.
  function cacheKey({ accountId, tier, source, scope, folderId, query, workId, version, rating, category, commercial, apps, a, medium }) {
    if (!['archive', 'cloud'].includes(source)) throw new TypeError('source');
    if (!['전체', '내 것'].includes(scope)) throw new TypeError('scope');
    return JSON.stringify([
      'xp3', part(accountId, 'accountId'), part(tier, 'tier'), source, scope,
      part(folderId, 'folderId', true), part(query, 'query', true),
      part(workId, 'workId', true), part(version, 'version', true),
      part(rating, 'rating', true), part(category, 'category', true),
      typeof commercial === 'boolean' ? commercial : part(commercial,'commercial',true),
      currentApps(apps), origins.includes(a) ? a : '', media.includes(medium) ? medium : ''
    ]);
  }

  function itemKey({ kind, id, version }) {
    return JSON.stringify([part(kind, 'kind', true), part(id, 'id'), part(version, 'version', true)]);
  }

  // 첫 쪽은 새 세대입니다. 같은 조건의 새로고침 중에는 마지막 성공 목록을 유지합니다.
  // 다른 조건으로 이동하면 이전 목록을 비워 계정과 폴더 간 노출을 방지합니다.
  function begin(state, context, page = 1) {
    const key = cacheKey(context);
    const same = state && state.key === key;
    if (!Number.isSafeInteger(page) || page < 1) throw new RangeError('page');
    if (page > 1 && (!same || state.pending || !state.hasMore || page !== state.page + 1)) {
      throw new RangeError('next page');
    }
    const pending = Object.freeze({ key, page });
    return {
      key, pending,
      items: same ? state.items : [],
      page: page === 1 ? 0 : state.page,
      hasMore: page > 1
    };
  }

  // 원본 pending 참조를 요청마다 보관하고 응답 시 최신 state와 대조합니다.
  // 같은 폴더·쪽 재요청과 이탈 후 재진입도 새 객체이므로 구분됩니다.
  function isCurrent(state, ticket) {
    return !!ticket && state?.pending === ticket;
  }

  function accept(state, ticket, items, hasMore = false) {
    if (!isCurrent(state, ticket)) return state;
    if (!Array.isArray(items) || typeof hasMore !== 'boolean') throw new TypeError('page result');
    const byId = new Map();
    if (ticket.page > 1) {
      for (const item of state.items) byId.set(itemKey(item), item);
    }
    // 중복은 최초 위치를 유지하며 최신 항목으로 갱신합니다.
    for (const item of items) byId.set(itemKey(item), item);
    return { key: state.key, items: [...byId.values()], page: ticket.page, hasMore, pending: null };
  }

  function reject(state, ticket) {
    return isCurrent(state, ticket) ? { ...state, pending: null } : state;
  }

  // 첫 줄과 끝 줄은 모두 포함합니다. 같은 거리의 항목은 입력 순서대로 둡니다.
  function rankPreviews(items, first, last) {
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first > last) {
      throw new RangeError('visible rows');
    }
    const distance = ({ row }) => Math.max(0, first - row, row - last);
    if (!items.every(item => Number.isSafeInteger(item.row))) throw new TypeError('row');
    return [...items].sort((a, b) => distance(a) - distance(b));
  }

  const api = Object.freeze({ cacheKey, begin, isCurrent, accept, reject, rankPreviews, liteWorks, liteFiles });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XPState = api;
})(globalThis);
