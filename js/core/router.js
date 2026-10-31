/* =========================================================
   core/router.js — 주소(#/...)와 화면 연결 (메뉴 = 페이지)
     #/live                     관제 (영상 벽) — 홈
     #/history/list             위험기록 › 감지 목록
     #/history/analysis         위험기록 › 위험 분석
     #/history/stats            위험기록 › 기간별 통계 (예전 보고서 › 일일 보고서)
     #/reports/docs             보고서 (써야 할 보고서 + 문서)
     #/cams/detail              카메라 › 카메라별 설정 (화면·감지 규칙)
     #/cams/names               카메라 › 이름·구역 정리
     #/settings/people          설정 › 알림 받을 사람
     #/settings/screen          설정 › 관제 화면
     #/settings/site            설정 › 현장 정보·도면
     #/settings/link            설정 › 안전톡 연동
     #/admin/{members,org,sites,roles,approval,training,alerts,link}   관리 (공용 계정 권한)
   주소가 없는 것: 감지 처리 도킹(store.ui.dock, 어느 페이지 위에서나 열림) · 보고서 작성(store.ui.wizard) · 경보
   옛 주소(#/inbox, #/records/…, #/work/…)는 새 자리로 바꿔 줌
   ========================================================= */
SC.router = (function () {
  var DEFAULT_SUB = { history: 'list', reports: 'docs', cams: 'detail', settings: 'people', admin: 'members' };
  var SCREENS = ['live', 'history', 'reports', 'cams', 'settings', 'admin'];
  /** 옛 주소 → 새 주소 */
  var OLD = { inbox: 'history/list', 'records/events': 'history/list', 'records/analysis': 'history/analysis', 'records/reports': 'reports/docs', 'records/daily': 'history/stats', 'reports/daily': 'history/stats',
    'settings/rules': 'cams/detail', 'settings/cams': 'cams/names', 'settings/health': 'cams/detail', 'cams/health': 'cams/detail' };

  /** 주소 → { screen, sub, param }. path 를 주면 그 문자열을, 안 주면 지금 주소를 읽음 */
  function parse(path) {
    var raw = path != null ? path : (location.hash || '#/live').replace(/^#\/?/, '');
    var two = raw.split('/').slice(0, 2).join('/');
    if (OLD[two]) raw = OLD[two]; else if (OLD[raw.split('/')[0]]) raw = OLD[raw.split('/')[0]]; else if (/^work\//.test(raw)) raw = 'history/list';
    var p = raw.split('/');
    var screen = p[0] || 'live';
    if (SCREENS.indexOf(screen) < 0) screen = 'live';
    return { screen: screen, sub: p[1] || DEFAULT_SUB[screen] || '', param: p[2] || '' };
  }
  /** opts.replace = 브라우저 기록에 새로 쌓지 않고 지금 칸을 바꿔 씀 */
  function go(path, opts) {
    if (location.hash === '#/' + path) { apply(); return; }
    if (opts && opts.replace) {
      /* 기록을 바꿔 씀. 미리보기 창처럼 iframe(about:srcdoc) 안에서는 브라우저가 막을 수 있으므로
         실패하면 보통 이동으로 대신함 */
      try { history.replaceState(null, '', location.href.split('#')[0] + '#/' + path); apply(); return; }
      catch (e) { /* 아래 보통 이동으로 */ }
    }
    location.hash = '#/' + path;
  }
  function patchFor(r) { return { route: r }; }
  function apply() { SC.store.ui(patchFor(parse())); }
  function start() {
    window.addEventListener('hashchange', apply);
    SC.store.ui(patchFor(parse()), true);
  }
  return { go: go, start: start, parse: parse };
})();
