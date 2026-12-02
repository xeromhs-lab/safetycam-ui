/* =========================================================
   core/store.js — 화면 상태 한 곳 보관
   규칙
   1) 화면은 store.get()으로 읽기만 합니다.
   2) 데이터 바꾸기는 api.js 함수(서버 데이터) 또는 store.ui()(화면 상태)로만 합니다.
   3) 바뀌면 subscribe한 함수(app.render)가 다시 그립니다.
   ========================================================= */
SC.store = (function () {
  var U = SC.util;
  var state = null;
  var subs = [];

  function init(mock) {
    var m = U.clone(mock);
    state = {
      now: m.now, today: m.today, site: m.site,
      /* 지금 이 화면을 쓰는 사람 (로그인 없음 — 헤더 [사용자 ▾]에서 고름, 브라우저가 기억). setMe() 로만 바꿈 */
      me: null,
      eventTypes: m.eventTypes, alarmTypes: m.alarmTypes, grouping: m.grouping,
      popupRules: m.popupRules, newMin: m.newMin, flashSec: m.flashSec,   // 경보 팝업 조건 · 새 위험 강조 시간 (ui/alarm.js)
      zones: m.zones, cameras: m.cameras, events: m.events, reports: m.reports,
      /* 사용자 — 화면은 SC.directory 로만 읽음 */
      companies: m.companies, members: m.members,
      approvalDefaults: m.approvalDefaults, externalApproverId: m.externalApproverId,
      rules: m.rules, defaultRule: m.defaultRule, defaultRuleByType: m.defaultRuleByType,
      recipients: m.recipients, recipientPool: m.recipientPool,
      statsDays: m.statsDays,
      modelVersions: m.modelVersions || [],   // v101 학습 반영 기록 (위험 분석 · 오탐 자료 카드)   // 지난 기록 일별 집계 (core/stats.js — GET /api/stats)
      trainingSamples: m.trainingSamples,   // 오탐 학습 자료 (백오피스 › AI 학습 데이터)
      escalation: m.escalation, siteMap: m.siteMap, topActions: m.topActions,   // v76: 윗사람 연락 · 현장 도면 · 자주 한 처리
      ptzPresets: m.ptzPresets, webhooks: m.webhooks,   // v82: PTZ 프리셋 · 웹훅

      /* 화면 상태 (서버에 저장 안 함) */
      ui: {
        route: { screen: 'live', sub: '', param: '' }, // router.js가 채움
        /* 관제 (영상 벽) */
        layout: U.storage.get('sc.layout', 4),   // 1 · 4 · 9 · 16분할 (브라우저 기억)
        page: 0, zone: 'all', patrol: false,
        ctrl: U.storage.get('sc.ctrl', false),   // 관제실 모드 (어두운 고대비, 관제 화면만) — 브라우저(모니터)마다 기억 (v76)
        prevLayout: null,                        // 1칸으로 보기 전 분할 (두 번 눌러 돌아가기)
        /* 처리 도킹 (ui/dock.js) — 열려 있을 때만 객체
           { ids[] 처리할 감지(같은 카메라·같은 유형 묶음), cam, type, mode:'moment'|'clip'|'live',
             result:null|'done'|'false', falseOpen, needAt(한 일 빔 → 흔들림 시각), falseAt, src(돌아갈 자리 선택자) } */
        dock: null,
        seen: {},          // 화면에 처음 보인 감지 시각 (새 감지 번쩍임을 처음 몇 초만)
        alarmEventId: null,
        /* 위험기록 */
        histFilter: { status: '', type: '', period: '7', cam: '', q: '' }, histSelected: [],
        period: { unit: 'day', anchor: m.today },   // 위험 분석 · 기간별 통계가 같이 씀 (core/stats.js)
        /* 보고서 */
        reportId: 1,
        /* 카메라 */
        camId: 1,
        admin: { q: '', editId: null, draft: null, errs: [], delAsk: null },
        wizard: null       // 보고서 작성 중일 때만 객체 (report/wizard.js 참고)
      }
    };
  }

  /** 지금 쓰는 사람 정하기: 고른 적 있으면 그 사람, 없거나 삭제됐으면 명단 첫 사람 */
  function setMe(id) {
    var list = state.members.filter(function (x) { return !x.deleted; });
    var m = list.filter(function (x) { return x.id === id; })[0] || list[0];
    state.me = { id: m.id, name: m.name, role: m.position || '' };
    U.storage.set('sc.me', m.id);
  }

  function get() { return state; }
  function notify() { subs.forEach(function (fn) { fn(state); }); }
  function subscribe(fn) { subs.push(fn); return function () { var i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; }

  /** 화면 상태만 바꾸고 다시 그리기 */
  function ui(patch, silent) {
    Object.keys(patch).forEach(function (k) { state.ui[k] = patch[k]; });
    if (!silent) notify();
  }

  /* ---------- 자주 쓰는 조회 (selector) ---------- */
  var sel = {
    /** "새 위험": 큰 위험 + 확인 필요 + 감지 후 newMin분 안 → 브라우저 탭 제목 깜빡임 (ui/alarm.js) */
    isNew: function (e) {
      return !!e && e.status === 'open' && state.alarmTypes.indexOf(e.type) >= 0 &&
        U.minutesBetween(e.time, state.now) < state.newMin;
    },
    /** 이 카메라에서 아직 안 끝난 오늘 감지 */
    liveOfCamera: function (camId) {
      return state.events.filter(function (e) { return e.cameraId === camId && e.date === state.today && (e.status === 'open' || e.status === 'doing'); });
    },
    camera: function (id) { return state.cameras.filter(function (c) { return c.id === id; })[0]; },
    event: function (id) { return state.events.filter(function (e) { return e.id === id; })[0]; },
    /** 사용자 한 명 (직책 role, 업체명 org 가 붙은 모양) — SC.directory.member 와 같음 */
    user: function (id) { return SC.directory.member(id); },
    report: function (id) { return state.reports.filter(function (r) { return r.id === id; })[0]; },
    /** 구역 이름 (구역 id → "A구역" 또는 바꾼 이름) */
    zoneName: function (id) { var z = state.zones.filter(function (x) { return x.id === id; })[0]; return z ? z.name : id + '구역'; },
    typeName: function (code) { return state.eventTypes[code] || code; },
    isToday: function (e) { return e.date === state.today; },
    /** 그 카메라에서 아직 안 끝난 오늘 이벤트 (영상 칸 색에 사용) */
    activeOfCamera: function (camId) {
      return state.events.filter(function (e) { return e.cameraId === camId && e.date === state.today && (e.status === 'open' || e.status === 'doing'); })
        .sort(function (a, b) { return a.status === 'open' ? -1 : 1; })[0];
    },
    openCount: function () { return state.events.filter(function (e) { return e.status === 'open'; }).length; },
    today: function () { return state.events.filter(function (e) { return e.date === state.today; }); },
    offlineCameras: function () { return state.cameras.filter(function (c) { return !c.online; }); },
    /** 카메라의 감지 설정 8개 (유형 순서 = eventTypes 순서). 저장된 값이 없으면 기본값 */
    rulesOf: function (camId) {
      var saved = state.rules[camId] || (state.rules[camId] = {});
      return Object.keys(state.eventTypes).map(function (t) {
        if (!saved[t]) saved[t] = Object.assign({}, state.defaultRule, (state.defaultRuleByType || {})[t] || {});
        return Object.assign({ type: t }, saved[t]);
      });
    }
  };

  return { init: function (m) { init(m); setMe(U.storage.get('sc.me', null)); }, setMe: setMe, get: get, ui: ui, subscribe: subscribe, notify: notify, sel: sel };
})();
