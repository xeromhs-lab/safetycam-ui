/* =========================================================
   core/directory.js — 사용자 창구 (단순판)

   지금 정책 (2026-10): 로그인 없음 · 사용자 등급 없음
   - 실제 쓰는 사람은 5명 안팎 (안전관리자 · 현장소장 · 감리 등)
   - 관리자 1명이 관리 › 사용자에서 등록 · 고치기 · 삭제
   - 사용자은 모두 같은 일을 할 수 있음. 다른 점은 "관리자" 한 명만 [관리] 메뉴를 봄
   - 로그인 대신 헤더의 [사용자 ▾]에서 "지금 이 화면을 쓰는 사람"을 고름 (브라우저가 기억)
     → 위험기록의 "누가 확인·조치했나"에 이 사람이 남음
   - 삭제한 사용자은 목록·고르기에서 빠지지만, 지난 기록·보고서·서명의 이름은 그대로 남음 (deleted 표시만)

   ★ 사용자은 화면 어디서든 반드시 여기를 거쳐 읽습니다 (store.members 직접 읽지 않기).
     나중에 로그인·권한·안전톡 회원 연동을 붙일 때 바뀌는 곳을 이 파일 하나로 모으기 위해서입니다.
   ========================================================= */
SC.directory = (function () {
  var S = SC.store;

  function st() { return S.get(); }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }

  /** 화면에서 쓰기 좋은 모양 (원본은 건드리지 않음)
   *  role = 직책(화면 표시용 예전 이름), org = 소속 업체 이름 */
  function normalize(m) {
    if (!m) return null;
    var c = byId(st().companies, m.companyId);
    return Object.assign({}, m, { role: m.position || '', org: c ? c.name : '', companyName: c ? c.name : '', companyKind: c ? c.kind : '' });
  }

  /** 한 명 (삭제한 사람도 돌려줌 — 지난 기록에 이름이 남아야 하므로) */
  function member(id) { return normalize(byId(st().members, id)); }

  /** 지금 쓰는 사용자 목록 (삭제한 사람 빼고). f = { q } */
  function members(f) {
    f = f || {};
    return st().members.filter(function (m) {
      if (m.deleted) return false;
      if (f.q) { var q = f.q.trim(); if (q && (m.name + m.phone + (m.position || '')).indexOf(q) < 0) return false; }
      return true;
    }).map(normalize);
  }

  /** 할 수 있나? — 지금은 'admin'(관리 메뉴)만 구분, 나머지는 사용자이면 모두 가능 */
  function can(memberId, ability) {
    var m = byId(st().members, memberId); if (!m || m.deleted) return false;
    return ability === 'admin' ? !!m.admin : true;
  }
  function admin() { return normalize(st().members.filter(function (m) { return m.admin && !m.deleted; })[0]); }

  /* ---------- 다른 기능에서 쓰는 후보 목록 ---------- */
  /** 처리 도킹 담당자 후보: 사용자 전부 (지금 쓰는 사람이 맨 앞) */
  function assignees() {
    var me = st().me.id;
    return members().sort(function (a, b) { return a.id === me ? -1 : b.id === me ? 1 : 0; });
  }
  /** 결재자 후보: 사용자 전부 */
  function approvers() { return members(); }
  /** 외부 확인자 (감리) — 관리 › 결재란에서 정함 */
  function externalApprover() { return member(st().externalApproverId); }
  /** 보고서 "조치 대상" 등 업체 이름 목록 */
  function companyNames(kinds) { return st().companies.filter(function (c) { return !kinds || kinds.indexOf(c.kind) >= 0; }).map(function (c) { return c.name; }); }
  function companies() { return st().companies; }

  return {
    member: member, members: members, can: can, admin: admin,
    assignees: assignees, approvers: approvers, externalApprover: externalApprover,
    companies: companies, companyNames: companyNames, normalize: normalize
  };
})();
