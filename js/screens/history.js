/* =========================================================
   screens/history.js — 위험기록  (#/history/list · #/history/analysis · #/history/stats)

   시나리오
   ① "아직 안 끝난 일" — 위 상태 칸 [확인 필요 N]을 누르면 그것만. 줄을 누르면 그 자리에서 처리 도킹
   ② "지난 일 찾기"   — 기간·구역·카메라·유형으로 거르기, 엑셀 내려받기
   ③ "보고서로 묶기"  — 줄 앞 칸을 체크 → 표 바로 아래 [N건으로 보고서 작성 →]
   ④ "어디가 위험한가" — 위험 분석 탭 (시간대 × 구역, AI가 찾은 패턴, AI 정확도)
   ⑤ "얼마나 있었나"  — 기간별 통계 탭 (예전 '일일 보고서'. 건수·완료율·확인 시간·흐름·유형·카메라 + 요약 초안 → A4)
   ④⑤는 같은 기간 고르기: 일별 · 월별 · 분기별 · 반기별 · 연간 + ‹ › (끝에서 멈춤). 숫자는 core/stats.js 가 셈
   줄을 누르면 처리 도킹이 표의 장면 칸에서 커져 나오고, 닫으면 그 칸으로 돌아감 (페이지는 그대로)
   ========================================================= */
SC.screens.history = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var TABS = [['list', '감지 목록'], ['analysis', '위험 분석'], ['stats', '기간별 통계']];
  var STATES = [['', '전체'], ['open', '확인 필요'], ['doing', '조치 중'], ['done', '완료'], ['false', '오탐']];

  function inPeriod(e, st, p) {
    if (p === '1') return e.date === st.today;
    var d = (new Date(st.today) - new Date(e.date)) / 864e5;
    return p === '7' ? d < 7 : p === '30' ? d < 30 : true;
  }
  function base(st) {
    var f = st.ui.histFilter;
    return st.events.filter(function (e) { return inPeriod(e, st, f.period) && (!f.cam || String(e.cameraId) === f.cam || S.sel.camera(e.cameraId).zone === f.cam.replace('z:', '')); });
  }

  function listTab(st) {
    /* 검색어(v63): 카메라·구역·설치 위치·유형·한 일·메모·오탐 이유에서 찾음. 위 상태 칩·유형 칩의 숫자도 검색 결과 기준 */
    var f = st.ui.histFilter, q = (f.q || '').trim().toLowerCase(), all = base(st).filter(function (e) {
      if (!q) return true; var c = S.sel.camera(e.cameraId);
      return [c.name, S.sel.zoneName(c.zone), c.location, S.sel.typeName(e.type), (e.actions || []).join(' '), e.memo, e.falseReason].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var list = all.filter(function (e) { return (!f.status || e.status === f.status) && (!f.type || e.type === f.type); })
      .sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? 1 : -1; });
    var cnt = function (s) { return all.filter(function (e) { return !s || e.status === s; }).length; };
    /* 유형 칩: 늘 같은 순서(유형 목록 순) · 늘 같은 개수 — 기간·구역을 바꿔도 칩 자리가 바뀌지 않게 (0건은 흐리게, 그래도 누를 수 있음) */
    var types = {}; Object.keys(st.eventTypes).forEach(function (k) { types[k] = 0; }); all.forEach(function (e) { types[e.type] = (types[e.type] || 0) + 1; });
    var sel = st.ui.histSelected;
    var avg = (function () { var a = all.filter(function (e) { return e.ackAt; }); return a.length ? Math.round(a.reduce(function (k, e) { return k + Math.max(0, U.minutesBetween(e.time, e.ackAt)); }, 0) / a.length) : 0; })();
    if (PH.matches) return phoneList(st, { f: f, q: q, all: all, list: list, cnt: cnt, types: types, sel: sel, avg: avg });
    return '<div class="hstat" role="group" aria-label="상태로 거르기">' + STATES.map(function (s) {
        var n = cnt(s[0]);
        return '<button type="button" class="hstat__b' + (f.status === s[0] ? ' is-on' : '') + (s[0] ? ' hstat__b--' + s[0] : '') + (n ? '' : ' is-zero') + '" data-action="hist.status" data-v="' + s[0] + '" aria-pressed="' + (f.status === s[0]) + '">' +
          (s[0] ? '<i></i>' : '') + '<span>' + s[1] + '</span><b class="num">' + n + '</b></button>';
      }).join('') +
      '<span class="hstat__k">평균 확인까지 <b class="num">' + avg + '</b>분</span></div>' +
      '<div class="filters">' +
        '<div class="field"><label>기간</label><div class="seg">' + [['1', '오늘'], ['7', '7일'], ['30', '30일']].map(function (p) { return '<button type="button" class="' + (f.period === p[0] ? 'is-on' : '') + '" data-action="hist.period" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="field"><label for="h-cam">구역·카메라</label><select id="h-cam" class="inp" style="width:auto" data-change="hist.cam"><option value="">전체</option>' +
          st.zones.map(function (z) { return '<option value="z:' + U.esc(z.id) + '"' + (f.cam === 'z:' + z.id ? ' selected' : '') + '>' + U.esc(z.name) + ' 전체</option>'; }).join('') +
          st.cameras.map(function (c) { return '<option value="' + c.id + '"' + (f.cam === String(c.id) ? ' selected' : '') + '>' + U.esc(c.name) + '</option>'; }).join('') + '</select></div>' +
        /* 검색: 입력 → [검색] 또는 Enter. 검색 중이면 칸 안 [✕]로 지우기. 엑셀은 "지금 보이는 결과"를 받는 것이라 결과(유형 칩) 줄 끝으로 옮김 (v63) */
        '<div class="field hsearch"><label for="h-q">검색</label><div class="hsearch__g"><input id="h-q" class="inp" type="search" enterkeyhint="search" placeholder="카메라 · 구역 · 메모 · 한 일" value="' + U.esc(f.q || '') + '" data-change="hist.q">' +
          (q ? '<button type="button" class="hsearch__x" data-action="hist.qClear" aria-label="검색 지우기">✕</button>' : '') +
          '<button class="btn" type="button" data-action="hist.qGo">검색</button></div></div>' +
      '</div>' +
      '<div class="typesum"><button type="button" class="' + (!f.type ? 'is-on' : '') + '" data-action="hist.type" data-v="">유형 전체 <b>' + all.length + '</b></button>' +
        Object.keys(types).map(function (k) { return '<button type="button" class="' + (f.type === k ? 'is-on' : '') + (types[k] ? '' : ' is-zero') + '" data-action="hist.type" data-v="' + k + '">' + U.esc(S.sel.typeName(k)) + ' <b>' + types[k] + '</b></button>'; }).join('') +
        '<span class="typesum__end">' + (q ? '<span class="muted">"' + U.esc(f.q.trim()) + '" 검색 결과</span>' : '') +
          '<button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="지금 보이는 ' + list.length + '건을 엑셀(.xlsx)로 내려받습니다. (GET /api/sites/{id}/events.xlsx — 기간·구역·상태·유형·검색어 조건 그대로)"' + (list.length ? '' : ' disabled') + '>엑셀 내려받기 · ' + list.length + '건</button></span></div>' +
      '<div class="card tblw"><table class="tbl htbl"><thead><tr><th><span class="muted">선택</span></th><th>장면</th><th>유형</th><th>카메라</th><th>일시</th><th>상태</th><th>한 일 · 오탐 이유</th><th>확인까지</th><th>보고서</th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var c = S.sel.camera(e.cameraId);   // 사람 이름은 두지 않음 — 담당자는 보고서 작성 때만 (docs/03)
        var rep = st.reports.filter(function (r) { return r.eventIds.indexOf(e.id) >= 0; })[0];
        return '<tr class="htbl__r htbl__r--' + e.status + ' flip-fade" data-flip="h' + e.id + '" data-action="dock.open" data-id="' + e.id + '" tabindex="0"><td><input type="checkbox" class="chk" data-change="hist.select" data-id="' + e.id + '"' + (sel.indexOf(e.id) >= 0 ? ' checked' : '') + ' aria-label="선택"></td>' +
          '<td><div class="thumb" data-dock-src="h' + e.id + '">' + UI.shot(c, e) + '</div></td><td><b>' + U.esc(S.sel.typeName(e.type)) + '</b></td><td>' + U.esc(c.name) + ' <span class="muted">' + U.esc(S.sel.zoneName(c.zone)) + '</span></td>' +
          '<td class="num">' + e.date.slice(5) + ' ' + e.time + '</td><td>' + UI.badge(e.status) + (e.status === 'open' ? ' <span class="late num">' + U.since(e.time) + '</span>' : '') + '</td>' +
          '<td class="htbl__acts">' + U.esc(e.falseReason || (e.actions || []).join(' · ') || '-') + '</td><td class="num">' + (e.ackAt ? Math.max(0, U.minutesBetween(e.time, e.ackAt)) + '분' : '-') + '</td>' +
          '<td>' + (rep ? '<a href="#" data-action="rep.open" data-id="' + rep.id + '">' + UI.reportBadge(rep.status) + '</a>' : e.status === 'done' ? '<button class="btn btn--sm" type="button" data-action="report.new" data-event="' + e.id + '">작성</button>' : '<span class="muted">-</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="10" class="htbl__empty">조건에 맞는 감지가 없습니다.</td></tr>') + '</tbody></table></div>' +
      (sel.length ? '<div class="selbar flip-grow" data-flip="selbar"><b>' + sel.length + '건 선택</b><span class="muted">' + sel.map(function (id) { var e = S.sel.event(id); return e ? S.sel.typeName(e.type) + ' ' + e.time : ''; }).slice(0, 4).join(' · ') + (sel.length > 4 ? ' …' : '') + '</span>' +
        '<span class="sp"></span><button class="btn btn--ghost" type="button" data-action="hist.clearSel">선택 해제</button><button class="btn btn--pri btn--lg" type="button" data-action="report.fromSelected">' + sel.length + '건으로 보고서 작성 →</button></div>' : '');
  }

  /* ---------- 휴대폰 감지 목록 (v68 · A안 확정 "조건 판") ----------
     좁은 화면에서 거르기 칸이 화면 한 장을 차지하던 것을 줄여 목록을 최대한 넓게 (목록 시작 약 560px → 280px).
     - 맨 위 붙어 있는 두 줄: 상태 칩 한 줄(옆으로 밀기) + [검색칸][깔때기 조건 N]
     - [조건] → 아래에서 올라오는 "조회 조건" 판: 기간 · 구역·카메라 · 유형 칩 + 평균 확인 시간 · 엑셀 → [N건 보기]로 닫기 (바깥·✕ 도 닫기)
     - 바꾼 조건은 검색줄 아래 작은 태그(✕ 로 바로 빼기, 2개 이상이면 [모두 지우기])
     - 목록 = 카드 줄 (장면 · 유형 · 상태 · 카메라·구역·시각 · 한 일/경과 · 체크). 설명 문장은 PC 에서만
     PC 는 그대로 (위 표 화면) */
  var PH = matchMedia(SC.util.PHONE);
  if (PH.addEventListener) PH.addEventListener('change', function () { if (S.get() && S.get().ui.route.screen === 'history') S.notify(); });
  var PERS = [['1', '오늘'], ['7', '7일'], ['30', '30일']];
  function camLabel(f) { if (!f.cam) return '전체 구역'; if (f.cam.indexOf('z:') === 0) return S.sel.zoneName(f.cam.slice(2)) + ' 전체'; return S.sel.camera(+f.cam).name; }
  function nFilters(f) { return (f.period !== '7' ? 1 : 0) + (f.cam ? 1 : 0) + (f.type ? 1 : 0); }
  function statusChips(f, cnt) {
    return '<div class="hstat hstat--row" role="group" aria-label="상태로 거르기">' + STATES.map(function (s) {
      var n = cnt(s[0]);
      return '<button type="button" class="hstat__b' + (f.status === s[0] ? ' is-on' : '') + (s[0] ? ' hstat__b--' + s[0] : '') + (n ? '' : ' is-zero') + '" data-action="hist.status" data-v="' + s[0] + '" aria-pressed="' + (f.status === s[0]) + '">' +
        (s[0] ? '<i></i>' : '') + '<span>' + s[1] + '</span><b class="num">' + n + '</b></button>';
    }).join('') + '</div>';
  }
  function searchBox(f, q, extra) {
    return '<div class="hq"><span class="hq__ic" aria-hidden="true">⌕</span><input id="h-q" class="inp hq__in" type="search" enterkeyhint="search" placeholder="카메라 · 구역 · 메모 · 한 일" value="' + U.esc(f.q || '') + '" data-change="hist.q" aria-label="검색">' +
      (q ? '<button type="button" class="hq__x" data-action="hist.qClear" aria-label="검색 지우기">✕</button>' : '') + (extra || '') + '</div>';
  }
  function filterBtn(f) { return UI.cond.btn(nFilters(f), 'hist.sheet'); }   // 깔때기 [조건 N] — 공통 모듈 (ui/components.js UI.cond)
  function tags(f) {
    var t = [];
    if (f.period !== '7') t.push(['hist.period', '7', PERS.filter(function (p) { return p[0] === f.period; })[0][1]]);
    if (f.cam) t.push(['hist.camPick', '', camLabel(f)]);
    if (f.type) t.push(['hist.type', '', S.sel.typeName(f.type)]);
    return UI.cond.tags(t, 'hist.reset');
  }
  /* 조회 조건 판 안의 내용 */
  function filterBody(st, c) {
    var f = c.f, st2 = st;
    var camChips = [['', '전체']].concat(st2.zones.map(function (z) { return ['z:' + z.id, z.name + ' 전체']; })).concat(st2.cameras.map(function (cm) { return [String(cm.id), cm.name]; }));
    return '<div class="hfb"><span class="hfb__l">기간</span><div class="pills pills--sm">' + PERS.map(function (p) { return '<button type="button" class="' + (f.period === p[0] ? 'is-on' : '') + '" data-action="hist.period" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="hfb"><span class="hfb__l">구역·카메라</span><div class="pills pills--sm pills--scroll">' + camChips.map(function (x) { return '<button type="button" class="' + (f.cam === x[0] ? 'is-on' : '') + '" data-action="hist.camPick" data-v="' + U.esc(x[0]) + '">' + U.esc(x[1]) + '</button>'; }).join('') + '</div></div>' +
      '<div class="hfb"><span class="hfb__l">유형</span><div class="pills pills--sm">' + [['', '전체']].concat(Object.keys(c.types).map(function (k) { return [k, S.sel.typeName(k)]; })).map(function (x) {
        return '<button type="button" class="' + (f.type === x[0] ? 'is-on' : '') + (x[0] && !c.types[x[0]] ? ' is-zero' : '') + '" data-action="hist.type" data-v="' + x[0] + '">' + U.esc(x[1]) + (x[0] ? ' <b class="num">' + c.types[x[0]] + '</b>' : '') + '</button>'; }).join('') + '</div></div>' +
      '<div class="hfb hfb--end"><span class="muted">평균 확인까지 <b class="num">' + c.avg + '</b>분</span><button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="지금 보이는 ' + c.list.length + '건을 엑셀(.xlsx)로 내려받습니다."' + (c.list.length ? '' : ' disabled') + '>엑셀 내려받기 · ' + c.list.length + '건</button></div>';
  }
  function cards(st, c) {
    if (!c.list.length) return '<div class="hcards"><p class="hcards__empty">조건에 맞는 감지가 없습니다.' + (nFilters(c.f) || c.f.status || c.q ? ' <button type="button" class="btn btn--sm" data-action="hist.reset">조건 모두 지우기</button>' : '') + '</p></div>';
    return '<div class="hcards">' + c.list.map(function (e) {
      var cm = S.sel.camera(e.cameraId), rep = st.reports.filter(function (r) { return r.eventIds.indexOf(e.id) >= 0; })[0];
      var sub = e.status === 'open' ? '<span class="late num">' + U.since(e.time) + '</span>' : U.esc(e.falseReason || (e.actions || []).join(' · ') || '');
      return '<div class="hcard hcard--' + e.status + ' flip-fade" data-flip="h' + e.id + '" data-action="dock.open" data-id="' + e.id + '" role="button" tabindex="0">' +
        '<div class="thumb" data-dock-src="h' + e.id + '">' + UI.shot(cm, e) + '</div>' +
        '<div class="hcard__t"><div class="hcard__r1"><b>' + U.esc(S.sel.typeName(e.type)) + '</b>' + UI.badge(e.status) + '</div>' +
          '<small class="muted">' + U.esc(cm.name) + ' · ' + U.esc(S.sel.zoneName(cm.zone)) + ' · <span class="num">' + e.date.slice(5) + ' ' + e.time + '</span></small>' +
          (sub || rep ? '<small class="hcard__s">' + sub + (rep ? ' ' + UI.reportBadge(rep.status) : '') + '</small>' : '') + '</div>' +
        '<label class="hcard__chk" aria-label="보고서로 묶기 위해 선택"><input type="checkbox" class="chk" data-change="hist.select" data-id="' + e.id + '"' + (c.sel.indexOf(e.id) >= 0 ? ' checked' : '') + '></label></div>';
    }).join('') + '</div>';
  }
  function selBar(c) {
    return c.sel.length ? '<div class="selbar flip-grow" data-flip="selbar"><b>' + c.sel.length + '건 선택</b><span class="sp"></span><button class="btn btn--ghost" type="button" data-action="hist.clearSel">선택 해제</button><button class="btn btn--pri" type="button" data-action="report.fromSelected">' + c.sel.length + '건으로 보고서 →</button></div>' : '';
  }
  /* 조회 조건 판 — 공통 모듈 UI.cond (화면과 따로 한 번만 만들고 안쪽만 바꿈 · docs/04 §3-2) */
  var sheetCtx = null;
  function syncSheet() {
    var st = S.get(), want = !!(st && st.ui.histSheet && st.ui.route.screen === 'history' && (st.ui.route.sub || 'list') === 'list' && PH.matches && sheetCtx);
    UI.cond.sync('hist', want, want ? { body: filterBody(sheetCtx.st, sheetCtx.c), count: sheetCtx.c.list.length, n: nFilters(sheetCtx.c.f), toggle: 'hist.sheet', reset: 'hist.reset' } : null);
  }
  S.subscribe(function () { syncSheet(); });   // 다른 화면으로 가면 닫기 (같은 화면은 render 끝에서)
  function phoneList(st, c) {
    var f = c.f, open = !!st.ui.histSheet;
    var top = '<div class="hlbar" data-flip="hlbar">' + statusChips(f, c.cnt) + searchBox(f, c.q, filterBtn(f)) + tags(f) + '</div>';
    sheetCtx = { st: st, c: c };   // 판은 화면과 따로 — 그린 뒤 syncSheet() 가 안쪽만 바꿈
    return top + '<div data-flip="hlist">' + cards(st, c) + '</div>' + selBar(c);
  }

  /* ---------- 기간 고르기 (위험 분석 · 기간별 통계 공통) ---------- */
  var ARW_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARW_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function periodBar(st, right) {
    var p = st.ui.period, r = SC.stats.range(p.unit, p.anchor), T = SC.stats;
    var isNow = r.from <= st.today && st.today <= r.to;
    return '<div class="pbar"><div class="seg" role="group" aria-label="기간 단위">' + T.UNITS.map(function (u) { return '<button type="button" class="' + (p.unit === u[0] ? 'is-on' : '') + '" data-action="stat.unit" data-v="' + u[0] + '">' + u[1] + '</button>'; }).join('') + '</div>' +
      '<div class="pager pbar__nav"><button type="button" data-action="stat.move" data-d="-1" aria-label="이전 기간"' + (T.canPrev(p.unit, p.anchor) ? '' : ' disabled') + '>' + ARW_L + '</button>' +
        '<b class="pbar__lbl">' + r.label + '</b>' +
        '<button type="button" data-action="stat.move" data-d="1" aria-label="다음 기간"' + (T.canNext(p.unit, p.anchor) ? '' : ' disabled') + '>' + ARW_R + '</button></div>' +
      (isNow ? '<span class="badge badge--draft">진행 중 — 오늘까지</span>' : '<button class="btn btn--sm btn--ghost" type="button" data-action="stat.today">오늘로</button>') +
      '<span class="sp"></span>' + (right || '') + '</div>';
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function bars(r, t, maxV) { return '<div class="hbar"><span>' + U.esc(r) + '</span><span class="hbar__tr"><i style="width:' + (maxV ? t / maxV * 100 : 0) + '%"></i></span><b>' + t + '</b></div>'; }
  var TYPES = function (st) { return Object.keys(st.eventTypes); };

  /* ---------- v101 오탐 자료 → AI 학습 반영 (사실만) ----------
     예전(v76) "AI가 배우는 중 — 달마다 다시 학습해 오탐이 X% 줄었습니다"는 실제 재학습이 없어 사실이 아니었음 → 고침.
     · 반영한 모델 버전이 없으면: "오탐 자료 모으는 중" — 모은 오탐 장면 수 + 오탐률 추이(원인 말하지 않음)
     · 버전이 있으면(store.modelVersions, 백오피스 › 모델 관리에서 이 현장에 반영 기록): "AI 학습 반영"
       최근 버전 반영 전 3개월 vs 반영 뒤 달들(다 지난 달만) 오탐률 비교 + 그래프에 반영 시점 세로선
     오탐률 = 오탐 ÷ 감지, 늘 최근 12개월 · 달별 (기간 고르기와 상관없음). 학습 파이프라인(VLM+YOLO) 연결 뒤 진짜 숫자가 됨 */
  function learnCard(st) {
    var by = {}, all = 0;
    st.statsDays.forEach(function (d) { var k = d.d.slice(0, 7), m = by[k] = by[k] || { n: 0, f: 0 }; m.n += d.n; m.f += d.fls; });
    var cur = st.today.slice(0, 7), months = Object.keys(by).filter(function (k) { return k < cur && by[k].n; }).sort().slice(-12);
    if (months.length < 3) return '';
    months.forEach(function (k) { all += by[k].f; });
    var rate = function (k) { return by[k].f / by[k].n * 100; }, rs = months.map(rate), n = rs.length;
    var lab = function (k) { return k.slice(0, 4) + '년 ' + +k.slice(5) + '월'; }, sh = function (k) { return k.slice(2, 4) + '.' + +k.slice(5); };
    var avg = function (ks) { var a = 0, b = 0; ks.forEach(function (k) { if (by[k]) { a += by[k].f; b += by[k].n; } }); return b ? a / b * 100 : null; };
    var vs = (st.modelVersions || []).filter(function (v) { return v.at <= st.today; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }), mv = vs[vs.length - 1];
    var W = 260, H = 70, mx = Math.max.apply(null, rs) * 1.15 || 1;
    var X = function (i) { return i / (n - 1) * (W - 16) + 8; }, xy = rs.map(function (v, i) { return [X(i).toFixed(1), (H - 14 - v / mx * (H - 24)).toFixed(1)]; });
    var mark = '';
    vs.forEach(function (v) { var i = months.indexOf(v.at.slice(0, 7)); if (i < 0) return; mark += '<line x1="' + X(i).toFixed(1) + '" y1="4" x2="' + X(i).toFixed(1) + '" y2="' + (H - 14) + '" class="learn__mv"/><text x="' + (X(i) + 3).toFixed(1) + '" y="11" class="learn__mvt">' + U.esc(v.ver) + '</text>'; });
    var chart = '<figure class="learn__ch"><figcaption class="muted">오탐률 · 달별 · 최근 12개월' + (vs.length ? ' · 세로선 = 학습 반영' : '') + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="최근 12개월 오탐률">' +
      '<line x1="0" y1="' + (H - 14) + '" x2="' + W + '" y2="' + (H - 14) + '" class="learn__base"/>' + mark +
      '<polyline points="' + xy.map(function (q) { return q.join(','); }).join(' ') + '" class="learn__ln"/><circle cx="' + xy[n - 1][0] + '" cy="' + xy[n - 1][1] + '" r="3.5" class="learn__pt"/>' +
      '<text x="' + xy[0][0] + '" y="' + (H - 2) + '" class="learn__ax">' + sh(months[0]) + '</text><text x="' + xy[n - 1][0] + '" y="' + (H - 2) + '" text-anchor="end" class="learn__ax">' + sh(months[n - 1]) + '</text></svg></figure>';
    var btns = '<div class="learn__btns"><button class="btn btn--sm" type="button" data-action="nav.go" data-path="admin/training">모은 오탐 자료 보기 →</button>';
    var mvAfter = mv ? Object.keys(by).filter(function (k) { return k > mv.at.slice(0, 7) && k < cur; }).sort() : [];
    if (!mv || !mvAfter.length) {   /* 아직 반영 없음 (또는 반영한 달이 아직 안 끝남) — 원인은 말하지 않음 */
      return '<div class="card card--pad learn"><div class="learn__tx"><b class="h3 learn__t">오탐 자료 모으는 중</b>' +
        '<p>여러분이 [오탐]으로 알려 준 장면 <b>' + all.toLocaleString() + '건</b>(최근 12개월)이 다음 AI 학습 자료로 모였습니다. ' + (mv ? U.esc(mv.ver) + ' 학습을 ' + U.esc(mv.at) + '에 반영했고, 그 달이 끝나면 반영 전·후 오탐률을 비교해 보여 드립니다.' : '학습이 반영되면 여기서 반영 전·후 오탐률을 비교해 보여 드립니다.') + '</p>' +
        '<div class="learn__nums"><span>지난달 오탐률 <b class="num">' + rs[n - 1].toFixed(1) + '%</b></span><span>12개월 평균 <b class="num">' + avg(months).toFixed(1) + '%</b></span><small class="muted">오탐률 = 오탐 ÷ 감지</small></div>' +
        btns + '</div></div>' + chart + '</div>';
    }
    var before = Object.keys(by).filter(function (k) { return k < mv.at.slice(0, 7); }).sort().slice(-3), b = avg(before), a = avg(mvAfter), down = b && a < b, dPct = down ? Math.round((b - a) / b * 100) : 0;
    return '<div class="card card--pad learn"><div class="learn__tx"><b class="h3 learn__t">AI 학습 반영</b>' +
      '<p><b>' + U.esc(mv.ver) + '</b> (' + U.esc(mv.at) + ' 반영 · 오탐 장면 <b>' + (mv.samples || 0).toLocaleString() + '건</b> 학습) ' + (down ? '뒤 오탐률이 <b class="learn__good">' + dPct + '% 줄었습니다</b>' : '뒤 오탐률은 아직 줄지 않았습니다') + '. 최근 12개월 오탐 장면 ' + all.toLocaleString() + '건은 다음 학습 자료로 모여 있습니다.</p>' +
      '<div class="learn__nums"><span>반영 전 3개월 <b class="num">' + b.toFixed(1) + '%</b></span><i aria-hidden="true">→</i><span>반영 뒤 ' + mvAfter.length + '개월 <b class="num">' + a.toFixed(1) + '%</b></span><small class="muted">오탐률 = 오탐 ÷ 감지</small></div>' +
      btns + '<button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="학습 반영 전·후 비교(모델 버전·학습 장면 수·오탐률)를 PDF로 만듭니다. 고객 보고·영업 자료용.">학습 효과 PDF</button></div></div>' + chart + '</div>';
  }

  /* ---------- 위험 분석: 언제·어디서 많은가 · 이 기간 특이사항(v100) · AI 정확도 ----------
     오른쪽 "이 기간 특이사항" = core/insights.js (숫자·판정 전부 코드). 체크한 특이사항으로 [분석 보고서 만들기] → 기간 분석 보고서
     범위(현장 전체·구역·카메라)는 이 화면만. 기간은 기간별 통계와 같이 씀 */
  function anScopeSel(st) {
    var sc = st.ui.anScope || 'all';
    return '<select class="inp inp--sm an-scope" aria-label="분석 범위" data-change="an.scope"><option value="all">현장 전체</option>' +
      st.zones.map(function (z) { return '<option value="z:' + z.id + '"' + (sc === 'z:' + z.id ? ' selected' : '') + '>' + U.esc(z.name) + ' 전체</option>'; }).join('') +
      st.cameras.map(function (c) { return '<option value="c:' + c.id + '"' + (sc === 'c:' + c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' (' + U.esc(S.sel.zoneName(c.zone)) + ')</option>'; }).join('') + '</select>';
  }
  var AN = { key: '', A: null };   // 같은 기간·범위면 다시 계산하지 않음
  function anOf(st, peek) {
    var p = st.ui.period, sc = st.ui.anScope || 'all', key = p.unit + '|' + p.anchor + '|' + sc + '|' + st.today + '|' + st.events.length;
    if (p.unit === 'day') return null;
    if (AN.key !== key) { AN.key = key; AN.A = SC.insights.analyze(p.unit, p.anchor, sc); }
    if (!peek) { var pk = st.ui.anPicks; if (!pk || pk.key !== p.unit + '|' + p.anchor + '|' + sc) st.ui.anPicks = { key: p.unit + '|' + p.anchor + '|' + sc, ids: AN.A.list.filter(function (f) { return f.s >= 2; }).map(function (f) { return f.id; }) }; }
    return AN.A;
  }
  function findCard(st) {
    var I = SC.insights, A = anOf(st);
    /* v102 [기간 분석 보고서 만들기]는 머리줄 오른쪽에 — 특이사항이 많아도 늘 보임 (예전: 목록 맨 아래라 스크롤해야 보였음) */
    var head = '<div class="anfind__head"><span><b class="h3">이 기간 특이사항</b>' + (A ? ' <span class="anf-cnt">' + A.list.length + '</span>' : '') + '<small class="muted">일시적 변동이 아닌 것만 · 강한 순 · 체크한 것이 보고서에 들어갑니다</small></span>' +
      (A ? '<button class="btn btn--pri" type="button" data-action="report.analysis" data-from="analysis">기간 분석 보고서 만들기 →</button>' : '') + '</div>';
    if (!A) return '<div class="card card--pad anfind">' + head + '<div class="empty" style="margin-top:10px"><b>하루 단위는 비교할 기준이 부족해 특이사항을 찾지 않습니다</b><p class="muted" style="margin:6px 0 10px">주 이상으로 보면 평소와 다른 점을 찾아 드립니다. 하루 정리는 일일 보고서를 쓰세요.</p><button class="btn btn--sm btn--pri" type="button" data-action="stat.unit" data-v="week">주별로 보기</button></div></div>';
    var ids = st.ui.anPicks.ids;
    var body = !A.K ? '<div class="empty" style="margin-top:10px">비교할 지난 기간 기록이 없어 증가·감소는 찾지 않았습니다.</div>' : '';
    body += A.list.length ? A.list.map(function (f) {
      var on = ids.indexOf(f.id) >= 0;
      return '<label class="anc' + (on ? ' is-on' : '') + '"><input type="checkbox" class="chk" data-change="an.pick" data-id="' + U.esc(f.id) + '"' + (on ? ' checked' : '') + ' aria-label="보고서에 넣기">' +
        '<span class="anc__b"><span class="anc__tag"><span class="ank ank--' + f.kind + '">' + I.KIND[f.kind] + '</span><span class="anstr" title="판정 세기"><i>' + [1, 2, 3].map(function (i) { return '<b class="' + (i <= f.s ? 'on' : '') + '"></b>'; }).join('') + '</i>' + I.STR[f.s] + '</span></span>' +
        '<span class="anc__t">' + I.title(f, A) + '</span><span class="anc__n">' + I.nums(f, A).map(function (x) { return '<span>' + U.esc(x[0]) + ' <b>' + U.esc(x[1]) + '</b></span>'; }).join('') + '</span>' +
        '<details class="anc__why"><summary>어떻게 찾았나</summary><p>' + U.esc(I.why(f, A)) + '</p></details></span>' + (I.spark(f, 120, 56) || '<span></span>') + '</label>';
    }).join('') : (A.K ? '<div class="empty" style="margin-top:10px">이 기간·범위에서는 평소와 크게 다른 점이 없습니다.<br><span class="muted">보고서는 기간 개요만으로도 만들 수 있습니다.</span></div>' : '');
    return '<div class="card card--pad anfind">' + head + body +
      '<div class="anfind__foot"><span class="muted">고른 특이사항 <b>' + ids.length + '</b>건</span><span class="sp"></span>' +
        (A.list.length ? '<button class="btn btn--sm btn--ghost" type="button" data-action="an.all">모두 선택</button>' : '') +
        '<button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="고른 특이사항으로 안전톡 TBM 주제를 만듭니다. (안전톡 연동)">TBM 주제로</button></div></div>';
  }
  function analysisTab(st) {
    var p = st.ui.period, r = SC.stats.range(p.unit, p.anchor), t = SC.stats.sum(r.from, r.to), sc = st.ui.anScope || 'all';
    var HRS = []; for (var h = 6; h <= 18; h++) HRS.push(h);
    var zsel = sc === 'all' ? null : sc[0] === 'z' ? sc.slice(2) : (S.sel.camera(+sc.slice(2)) || {}).zone;
    var zones = st.zones.filter(function (z) { return t.zh[z.id] && (!zsel || z.id === zsel); });
    var mx = 0; zones.forEach(function (z) { HRS.forEach(function (h) { mx = Math.max(mx, t.zh[z.id][h]); }); });
    /* 열지도 = 무채색 농도 (빨강을 쓰면 "확인 필요" 상태로 읽힘) */
    var col = function (v) { var k = mx ? v / mx : 0; return v === 0 ? '#F3F5F8' : k < .25 ? '#D5DBE4' : k < .5 ? '#AEB8C7' : k < .75 ? '#6B7789' : '#1F2937'; };
    var hm = '<span></span>' + HRS.map(function (x) { return '<span class="heat__h">' + x + '<small>시</small></span>'; }).join('');
    zones.forEach(function (z) { hm += '<span class="heat__z">' + U.esc(z.name) + '</span>' + HRS.map(function (h) { var v = t.zh[z.id][h]; return '<span class="heat__c" style="background:' + col(v) + ';color:' + (mx && v / mx >= .5 ? '#fff' : '#1F2937') + '" title="' + U.esc(z.name) + ' ' + h + '시 ' + v + '건">' + (v || '') + '</span>'; }).join(''); });
    var types = TYPES(st).filter(function (k) { return t.type[k]; }).sort(function (a, b) { return t.type[b] - t.type[a]; });
    /* AI 정확도 = (감지 - 오탐) / 감지. 80% 아래는 굵게 */
    var acc = types.map(function (k) { var a = pct(t.type[k] - (t.tf[k] || 0), t.type[k]); return [S.sel.typeName(k), a, a < 80]; });
    var low = acc.filter(function (a) { return a[2]; })[0];
    return periodBar(st, anScopeSel(st)) +
      (t.n ? '' : '<div class="empty" style="margin-bottom:14px"><b>이 기간에는 감지가 없습니다</b></div>') +
      '<div class="anl"><div class="anl__main">' +
        '<div class="card card--pad" style="margin-bottom:14px"><div class="toolrow" style="margin-bottom:10px"><b class="h3">언제, 어디서 위험이 많은가</b><span class="sp"></span><span class="muted">구역 × 시간대' + (zsel ? ' · ' + U.esc(S.sel.zoneName(zsel)) : '') + ' · TBM·안전교육 주제 정할 때 쓰세요</span></div>' +
          '<div class="heat" style="grid-template-columns:90px repeat(' + HRS.length + ',minmax(0,1fr))">' + hm + '</div></div>' +
        '<div class="card card--pad" style="margin-bottom:14px"><b class="h3" style="display:block;margin-bottom:10px">AI 정확도 <span class="muted" style="font-weight:600;font-size:.8em">오탐 피드백 반영 · (감지 − 오탐) ÷ 감지</span></b>' +
          acc.map(function (a) { return '<div class="hbar' + (a[2] ? ' hbar--low' : '') + '"><span>' + U.esc(a[0]) + '</span><span class="hbar__tr"><i style="width:' + a[1] + '%"></i></span><b>' + a[1] + '%' + (a[2] ? ' ⚠' : '') + '</b></div>'; }).join('') +
          (low ? '<p class="muted" style="margin-top:8px;font-size:.88em">' + U.esc(low[0]) + '은(는) 오탐이 많습니다. 오탐 이유는 설정 › AI 학습 데이터에 모여 다음 모델 학습에 쓰입니다.</p>' : '') + '</div>' +
        learnCard(st) +
      '</div><aside class="anl__side">' + findCard(st) + '</aside></div>';
  }

  /* ---------- 기간별 통계 (예전 일일 보고서) ---------- */
  /** 요약 초안: 집계 숫자 + 유형별 문구 표(report/phrases.js daily) */
  function summary(st, r, t) {
    var P = SC.report.phrases, types = TYPES(st).filter(function (k) { return t.type[k]; }).sort(function (a, b) { return t.type[b] - t.type[a]; });
    var cams = Object.keys(t.cam).sort(function (a, b) { return t.cam[b] - t.cam[a]; });
    if (!t.n) return { notes: r.label + ' 감지 없음.', plan: '현재 관리 상태 유지.' };
    var notes = r.label + ' 총 ' + t.n + '건 감지 — 조치 완료 ' + t.done + '건(' + pct(t.done, t.n) + '%), 오탐 ' + t.fls + '건' + (t.open ? ', 남은 미조치 ' + t.open + '건' : '') + '. 평균 확인 ' + t.ackAvg + '분.\n' +
      '많은 유형: ' + types.slice(0, 3).map(function (k) { return S.sel.typeName(k) + ' ' + t.type[k] + '건'; }).join(', ') + '.\n' + types.slice(0, 2).map(function (k) { return P.of(k).daily.note; }).filter(Boolean).join(' ');
    var where = cams[0] ? S.sel.camera(+cams[0]).name + '(' + S.sel.zoneName(S.sel.camera(+cams[0]).zone) + ')' : '현장';
    var plan = types.slice(0, 2).map(function (k, i) { return (i + 1) + ') ' + (P.of(k).daily.plan || '').replace('{where}', where); }).join('\n') +
      '\n' + (types.length > 2 ? '3) ' : '') + 'TBM 주제: ' + ((P.of(types[0]).education || [])[0] || '감지 사례 공유');
    return { notes: notes, plan: plan };
  }
  /* v102 기간별 통계
     · 감지 건수는 어디서나 "오탐 뺀 건수" (보고서·위험 분석과 같은 숫자). 오탐은 따로 적음 — 예전엔 여기만 오탐 포함이라 보고서와 10건씩 달랐음
     · 주 이상: 예전 "기간 요약 · 다음 기간 중점 관리" 글 상자(보고서와 따로 노는 두 번째 글)를 없애고 "이 기간 보고서" 카드로 —
       이미 있으면 [열기], 없으면 주요 특이사항 3줄 + [기간 분석 보고서 만들기]. 일별은 일일 보고서 그대로 */
  function periodRepCard(st, r) {
    var I = SC.insights, ex = SC.report.analysisFind(r.unit, r.from, 'all'), A = anOf(Object.assign({}, st, { ui: Object.assign({}, st.ui, { anScope: 'all' }) }), true);
    if (ex) return '<div class="card card--pad prep is-has"><b class="h3">이 기간 보고서</b> ' + UI.reportBadge(ex.status) +
      '<p class="prep__t">' + U.esc(ex.data.title || '기간 분석 보고서') + '<small class="muted">' + (ex.docNo ? U.esc(ex.docNo) + ' · ' : '') + '작성 ' + U.esc(ex.createdAt || '') + '</small></p>' +
      '<div class="prep__btns">' + (ex.status === 'done' ? '<button class="btn btn--sm" type="button" data-action="report.print" data-id="' + ex.id + '">인쇄 · PDF</button><button class="btn btn--sm btn--pri" type="button" data-action="rep.open" data-id="' + ex.id + '">보고서 열기 →</button>'
        : '<button class="btn btn--sm btn--pri" type="button" data-action="report.edit" data-id="' + ex.id + '">이어서 작성 →</button>') + '</div></div>';
    var top = A ? A.list.slice(0, 3) : [];
    return '<div class="card card--pad prep"><b class="h3">이 기간 보고서</b> <span class="badge badge--draft">아직 없음</span>' +
      (top.length ? '<p class="muted prep__h">특이사항 ' + A.list.length + '건을 찾았습니다</p><ul class="prep__list">' + top.map(function (f) { return '<li><span class="ank ank--' + f.kind + '">' + I.KIND[f.kind] + '</span><span>' + I.title(f, A) + '</span></li>'; }).join('') + '</ul>'
        : '<p class="muted prep__h">평소와 크게 다른 점은 없습니다. 기간 개요만으로도 보고서를 만들 수 있습니다.</p>') +
      '<div class="prep__btns"><button class="btn btn--sm btn--ghost" type="button" data-action="nav.go" data-path="history/analysis">위험 분석에서 자세히</button><button class="btn btn--sm btn--pri" type="button" data-action="report.analysis" data-from="stats">기간 분석 보고서 만들기 →</button></div></div>';
  }
  function statsTab(st) {
    var p = st.ui.period, r = SC.stats.range(p.unit, p.anchor), t = SC.stats.sum(r.from, r.to);
    var pr = SC.stats.prev(r), pv = SC.stats.sum(pr.from, pr.to), isDay = r.unit === 'day';
    var real = t.n - t.fls, pReal = pv.n - pv.fls;
    /* 막대·유형·카메라 모두 오탐 뺀 건수. (일별 시간대 막대만 서버 집계에 시간대별 오탐이 없어 전체 — 제목에 적음) */
    var s = SC.stats.series(r, true);
    var mx = Math.max.apply(null, s.map(function (x) { return x.v; }).concat([1]));
    var types = TYPES(st).map(function (k) { return [S.sel.typeName(k), (t.type[k] || 0) - (t.tf[k] || 0)]; });
    var tmax = Math.max.apply(null, types.map(function (x) { return x[1]; }).concat([1]));
    var cn = function (id) { return (t.cam[id] || 0) - ((t.cf || {})[id] || 0); };
    var cams = Object.keys(t.cam).sort(function (a, b) { return cn(b) - cn(a); }).slice(0, 8).map(function (id) { var c = S.sel.camera(+id); return [S.sel.zoneName(c.zone).replace('구역', '') + ' · ' + c.name, cn(id)]; });
    var cmax = cams.length ? Math.max(cams[0][1], 1) : 1;
    var sm = summary(st, r, t);
    var diff = function (a, b) { var d = a - b; return r.short + ' ' + b + (d ? ' (' + (d > 0 ? '+' : '') + d + ')' : ' (같음)'); };
    var right = isDay ? '<span class="muted">매일 18:00 자동 작성</span><button class="sw is-on" type="button" data-action="ui.switch" aria-label="자동 작성"></button><button class="btn btn--sm btn--pri" type="button" data-action="report.daily">일일 보고서 A4 · PDF</button>' : '';
    var title = r.unit === 'day' ? '시간대별 감지' : r.unit === 'week' ? '요일별 감지' : r.unit === 'month' ? '날짜별 감지' : '월별 감지';
    return periodBar(st, right) +
      '<div class="kpis"><div class="kpi"><small>감지 (오탐 뺌)</small><b class="num">' + real + '<em>건</em></b><div class="d">' + diff(real, pReal) + '건</div></div>' +
        '<div class="kpi"><small>조치 완료</small><b class="num" style="color:var(--st-done-ink)">' + t.done + '<em>건</em></b><div class="d">완료율 ' + pct(t.done, real) + '%</div></div>' +
        '<div class="kpi"><small>남은 미조치</small><b class="num"' + (t.open ? ' style="color:var(--st-open-ink)"' : '') + '>' + t.open + '<em>건</em></b><div class="d">오탐 ' + t.fls + '건 별도</div></div>' +
        '<div class="kpi"><small>평균 확인 시간</small><b class="num">' + t.ackAvg + '<em>분</em></b><div class="d">목표 5분 이내' + (pv.ackN ? ' · ' + r.short + ' ' + pv.ackAvg + '분' : '') + '</div></div></div>' +
      '<div class="daily"><div style="display:flex;flex-direction:column;gap:14px">' +
        '<div class="card card--pad"><div class="cardh"><b class="h3">' + title + (isDay ? ' <small class="muted" style="font-weight:600">오탐 포함</small>' : '') + '</b><span class="muted">진한 막대 = 가장 많은 ' + (r.unit === 'day' ? '시간' : r.unit === 'week' || r.unit === 'month' ? '날' : '달') + '</span></div>' +
          '<div class="bars">' + s.map(function (x) { return '<div class="' + (x.v === mx && x.v ? 'is-max' : '') + '" style="height:' + (x.v / mx * 100) + '%" title="' + x.k + ' ' + x.v + '건">' + (x.v && s.length <= 24 ? '<span>' + x.v + '</span>' : '') + '</div>'; }).join('') + '</div>' +
          '<div class="bars-lbl">' + s.map(function (x) { return '<span>' + x.tick + '</span>'; }).join('') + '</div></div>' +
        '<div class="duo">' +
          '<div class="card card--pad"><b class="h3" style="display:block;margin-bottom:12px">유형별 (8가지)</b>' + types.map(function (x) { return bars(x[0], x[1], tmax); }).join('') + '</div>' +
          '<div class="card card--pad"><b class="h3" style="display:block;margin-bottom:12px">카메라별</b>' + (cams.length ? cams.map(function (x) { return bars(x[0], x[1], cmax); }).join('') : '<p class="muted">감지 없음</p>') + '</div></div></div>' +
        '<div style="display:flex;flex-direction:column;gap:14px">' +
          (t.open ? '<div class="card card--pad" style="border-left:6px solid var(--st-open)"><b class="h3">남은 미조치 ' + t.open + '건</b><p class="muted" style="margin:6px 0 10px">이 기간 감지 중 아직 끝나지 않은 일</p><button class="btn btn--sm btn--pri" type="button" data-action="nav.go" data-path="history/list" data-status="open">감지 목록에서 처리 →</button></div>' : '') +
          (isDay
            ? '<div class="card card--pad"><b class="h3">특이사항</b> <span class="ai">AI 초안</span><textarea class="inp" style="margin-top:8px;min-height:150px">' + U.esc(sm.notes) + '</textarea></div>' +
              '<div class="card card--pad"><b class="h3">익일 조치 계획</b> <span class="ai">AI 초안</span><textarea class="inp" style="margin-top:8px;min-height:110px">' + U.esc(sm.plan) + '</textarea></div>'
            : periodRepCard(st, r)) +
        '</div></div>';
  }

  function render(root) {
    var st = S.get(), sub = ['analysis', 'stats'].indexOf(st.ui.route.sub) >= 0 ? st.ui.route.sub : 'list';
    root.innerHTML = '<div class="scroll"><div class="page">' +
      '<div class="page-head"><div><h1 class="h1">위험기록</h1><p>감지된 일을 찾아보고, 남은 일을 그 자리에서 처리하고, 여러 건을 보고서로 묶습니다.</p></div>' + SC.brand.mark('page') + '</div>' +
      '<div class="tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (sub === t[0]) + '" class="' + (sub === t[0] ? 'is-on' : '') + '" data-action="nav.go" data-path="history/' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      (sub === 'analysis' ? analysisTab(st) : sub === 'stats' ? statsTab(st) : listTab(st)) + '</div></div>';
    syncSheet();   // 조회 조건 판: 새로 그리지 않고 안쪽만 맞춤
  }

  function hf(set) { UI.flip('#screen-history', function () { set(S.get().ui.histFilter); S.notify(); }); }
  SC.actions.register({
    /* v61: 거르면 남는 줄은 새 자리로 미끄러지고, 새로 보이는 줄은 살며시 나타남 (SC.ui.flip) */
    'hist.status': function (d) { hf(function (f) { f.status = d.v; }); },
    'hist.period': function (d) { hf(function (f) { f.period = d.v; }); },
    'hist.type': function (d) { hf(function (f) { f.type = d.v; }); },
    'hist.cam': function (d, el) { hf(function (f) { f.cam = el.value; }); },
    'hist.camPick': function (d) { hf(function (f) { f.cam = d.v || ''; }); },
    'hist.reset': function () { hf(function (f) { f.status = ''; f.type = ''; f.period = '7'; f.cam = ''; f.q = ''; }); },
    /* 휴대폰 [조건] → 조회 조건 판 열고 닫기 (바깥 · ✕ · [N건 보기]) */
    'hist.sheet': function () { S.ui({ histSheet: !S.get().ui.histSheet }); },
    /* 칸에서 Enter·칸 밖으로 나감(change) 또는 [검색]. 이미 같은 검색어면 다시 그리지 않음 — [검색]을 누르며 칸이 지워질 때 겹쳐 그리던 오류 방지 */
    'hist.q': function (d, el) { if ((S.get().ui.histFilter.q || '') === el.value) return; hf(function (f) { f.q = el.value; }); },
    'hist.qGo': function () { var el = U.$('#h-q'); if (el && (S.get().ui.histFilter.q || '') !== el.value) hf(function (f) { f.q = el.value; }); },
    'hist.qClear': function () { hf(function (f) { f.q = ''; }); var el = U.$('#h-q'); if (el) el.focus(); },
    'hist.select': function (d, el) {
      var s = S.get().ui.histSelected, id = +d.id, i = s.indexOf(id);
      /* 선택 줄이 처음 나타날 때 펼쳐지듯 (SC.ui.flip) — 이미 있으면 그대로 */
      UI.flip('#screen-history', function () { if (el.checked && i < 0) s.push(id); if (!el.checked && i >= 0) s.splice(i, 1); S.notify(); });
    },
    'hist.clearSel': function () { S.get().ui.histSelected = []; S.notify(); },
    /* 기간 고르기 — 단위를 바꾸면 지금 보던 날이 들어 있는 기간으로 */
    'stat.unit': function (d) { var p = S.get().ui.period; p.unit = d.v; S.notify(); },
    'stat.move': function (d) { var p = S.get().ui.period, T = SC.stats; if (+d.d > 0 ? !T.canNext(p.unit, p.anchor) : !T.canPrev(p.unit, p.anchor)) return; p.anchor = T.shift(p.unit, p.anchor, +d.d); if (p.anchor > S.get().today) p.anchor = S.get().today; S.notify(); },
    'stat.today': function () { S.get().ui.period.anchor = S.get().today; S.notify(); },
    /* v100 위험 분석: 범위 · 특이사항 고르기 */
    'an.scope': function (d, el) { S.get().ui.anScope = el.value; S.notify(); },
    'an.pick': function (d, el) { var p = S.get().ui.anPicks, i = p.ids.indexOf(d.id); if (el.checked && i < 0) p.ids.push(d.id); if (!el.checked && i >= 0) p.ids.splice(i, 1); S.notify(); },
    'an.all': function () { var A = AN.A; if (A) S.get().ui.anPicks.ids = A.list.map(function (f) { return f.id; }); S.notify(); }
  });

  return { render: render };
})();
