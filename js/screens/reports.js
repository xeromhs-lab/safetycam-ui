/* =========================================================
   screens/reports.js — 보고서  (#/reports/docs)

   시나리오
   ① "써야 할 보고서" — 조치가 끝났는데 보고서가 없는 감지가 위에 카드로. [작성] → 보고서 작성(AI가 채움)
   ② "문서 보기·출력" — 왼쪽 = 보는 곳(A4 문서), 오른쪽 = 하는 곳(이 문서 버튼 + 목록에서 고르기)
   (일일 보고서 = 위험기록 › 기간별 통계 탭의 일별 화면에서 [일일 보고서 A4 · PDF])
   결재: PDF로 출력해 결재란에 손으로 서명. 전자 결재·서명은 안전톡 연동 때 (docs/03)
   보고서 작성 화면은 위에 덮는 화면 (report/wizard.js)
   ========================================================= */
SC.screens.reports = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;

  /** 조치 완료 + 보고서 없음 (최근 7일, 큰 위험 먼저) */
  function todo(st) {
    return st.events.filter(function (e) {
      return e.status === 'done' && (new Date(st.today) - new Date(e.date)) / 864e5 < 7 && !st.reports.some(function (r) { return r.eventIds.indexOf(e.id) >= 0; });
    }).sort(function (a, b) { return (SC.groups.isSevere(b.type) - SC.groups.isSevere(a.type)) || ((a.date + a.time) < (b.date + b.time) ? 1 : -1); });
  }
  /** 써야 할 보고서 — 오른쪽 기둥 맨 위 (시선이 모이는 곳). 큰 위험 먼저, 3건 넘으면 [더 보기] */
  function todoCard(st) {
    var l = todo(st);
    if (!l.length) return '<div class="rtodo is-clear"><b>✓ 써야 할 보고서 없음</b><span class="muted">최근 7일 조치 끝난 감지는 모두 보고서가 있습니다</span></div>';
    var more = st.ui.repTodoAll, shown = more ? l : l.slice(0, 3);
    return '<div class="rtodo" data-flip="todo"><div class="rtodo__h"><b class="h3">써야 할 보고서 <span class="rtodo__n">' + l.length + '</span></b><span class="muted">조치는 끝났는데 보고서가 없는 감지 · 최근 7일</span></div>' +
      '<div class="rtodo__list">' + shown.map(function (e, i) {
        var c = S.sel.camera(e.cameraId);
        return '<div class="rtodo__it' + (i >= 3 ? ' flip-grow' : '') + '" data-flip="t' + e.id + '"><div class="thumb" data-dock-src="r' + e.id + '" role="button" tabindex="0" data-action="dock.open" data-id="' + e.id + '" title="처리 내용 보기">' + UI.shot(c, e) + '</div>' +
          '<div class="rtodo__t"><b>' + U.esc(S.sel.typeName(e.type)) + (SC.groups.isSevere(e.type) ? ' <span class="badge badge--open">큰 위험</span>' : '') + '</b><small class="muted">' + U.esc(c.name) + ' · ' + e.date.slice(5) + ' ' + e.time + '</small></div>' +
          '<button class="btn btn--sm btn--pri" type="button" data-action="report.new" data-event="' + e.id + '">작성</button></div>';
      }).join('') + '</div>' +
      (l.length > 3 ? '<button type="button" data-flip="tmore" class="btn btn--sm btn--ghost rtodo__more" data-action="rep.todoAll">' + (more ? '접기 ▴' : '나머지 ' + (l.length - 3) + '건 더 보기 ▾') + '</button>' : '') + '</div>';
  }

  /** v102 정기 보고서 — 지난주·지난달(분기가 막 끝났으면 지난 분기) 기간 분석 보고서가 있는지. 없으면 [만들기] → 작성 화면 1단계(그 기간이 골라진 채)
   *  "써야 할 보고서"(감지 한 건짜리) 바로 아래. 주기적으로 쓰는 습관이 들게 */
  function periCard(st) {
    var T = SC.stats, R = SC.report, list = [['week', '지난주', '주간 분석'], ['month', '지난달', '월간 분석']];
    var q = T.range('quarter', st.today); if ((T.parse(st.today) - T.parse(q.from)) / 864e5 < 31) list.push(['quarter', '지난', '분기 분석']);
    return '<div class="rperi"><div class="rtodo__h"><b class="h3">정기 보고서</b><span class="muted">끝난 기간의 감지를 묶어 해석한 기간 분석 보고서</span></div><div class="rtodo__list">' + list.map(function (x) {
      var a = T.shift(x[0], st.today, -1), r = T.range(x[0], a); if (r.to < T.FIRST) return '';
      var ex = R.analysisFind(x[0], r.from, 'all');
      return '<div class="rtodo__it rperi__it"><div class="rtodo__t"><b>' + x[1] + ' ' + x[2] + '</b><small class="muted">' + U.esc(r.label) + '</small></div>' +
        (!ex ? '<span class="badge badge--draft">아직 없음</span><button class="btn btn--sm btn--pri" type="button" data-action="report.analysis" data-unit="' + x[0] + '" data-anchor="' + a + '">만들기</button>'
          : ex.status === 'done' ? UI.reportBadge('done') + '<button class="btn btn--sm" type="button" data-action="rep.open" data-id="' + ex.id + '">열기</button>'
          : UI.reportBadge('draft') + '<button class="btn btn--sm btn--pri" type="button" data-action="report.edit" data-id="' + ex.id + '">이어서 작성</button>') + '</div>';
    }).join('') + '</div></div>';
  }

  /* ---------- 보고서 목록 + 미리보기 ----------
     왼쪽 = 보는 곳(A4 문서), 오른쪽 = 고르는 곳(목록).
     고른 보고서 줄이 그 자리에서 펼쳐지고, 그 안에 이 문서의 버튼 (규칙 A: 고른 그 자리에 다음 버튼)
       완성   [수정] [인쇄 · PDF(파랑)]
       작성 중 [인쇄 · PDF] [이어서 작성 →(파랑)]   ← 맨 오른쪽 = 다음에 할 일 */
  var FILT = [['', '전체'], ['draft', '작성 중'], ['done', '완성']];
  var PER = [['', '전체'], ['week', '이번 주'], ['month', '이번 달'], ['last', '지난달']];
  var TPLS = [['', '전체'], ['nearmiss', '아차사고'], ['corrective', '시정조치'], ['accident', '사고'], ['daily', '일일'], ['analysis', '기간 분석']];   // 6개가 한 줄에 다 보이게 '사고 속보' → '사고'
  /** 기간 조건 → [from, to] (작성일 기준) */
  function perRange(st, v) {
    var t = st.today, d = new Date(t + 'T00:00:00'), f = function (x) { return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); };
    if (v === 'week') { var w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [f(w), t]; }
    if (v === 'month') return [t.slice(0, 8) + '01', t];
    if (v === 'last') { var l1 = new Date(d.getFullYear(), d.getMonth() - 1, 1), l2 = new Date(d.getFullYear(), d.getMonth(), 0); return [f(l1), f(l2)]; }
    if (/^\d{4}-\d{2}$/.test(v || '')) { var y = +v.slice(0, 4), m = +v.slice(5); return [v + '-01', f(new Date(y, m, 0))]; }
    return null;
  }
  var NEWBTN = '<button class="btn btn--pri" type="button" data-action="report.new">+ 새 보고서</button>';
  function reportsTab(st) {
    var fs = st.ui.repSt || '', per = st.ui.repPer || '', tpl = st.ui.repTpl || '';
    var title = function (r) { return r.data.title || SC.report.templates[r.templateId].name; };
    var rg = perRange(st, per);
    var all = st.reports.slice().sort(function (a, b) { return a.createdAt === b.createdAt ? b.id - a.id : (a.createdAt < b.createdAt ? 1 : -1); });
    var base = all.filter(function (r) {
      if (rg && (r.createdAt < rg[0] || r.createdAt > rg[1])) return false;
      if (tpl && r.templateId !== tpl) return false;
      return true;
    });
    var list = base.filter(function (r) { return !fs || r.status === fs; });
    /* 휴대폰: 이번에 누른 보고서(ui.repOpen)만 그 줄에서 펼침 — 처음엔 모두 접힘. PC: 고른 게 없으면 맨 위 보고서를 왼쪽 A4로 */
    var cur = S.sel.report(phone() ? st.ui.repOpen : st.ui.reportId);
    if (!cur || list.indexOf(cur) < 0) cur = phone() ? null : (list[0] || null);
    var cnt = function (k) { return base.filter(function (r) { return !k || r.status === k; }).length; };
    /* 목록은 달별로 묶음 */
    var groups = [], gm = {};
    list.forEach(function (r) { var m = r.createdAt.slice(0, 7); if (!gm[m]) { gm[m] = []; groups.push(m); } gm[m].push(r); });
    return '<div class="replist">' +
      '<div class="replist__doc">' + (cur ? '<div class="replist__tap" role="button" tabindex="0" data-action="rep.view" data-id="' + cur.id + '" aria-label="문서 크게 보기">' + SC.report.paper(cur) + '<span class="replist__zoom">🔍 눌러서 크게 보기</span></div>' : '<div class="empty"><b>' + (st.reports.length ? '조건에 맞는 보고서가 없습니다' : '아직 보고서가 없습니다') + '</b><span class="muted">' + (st.reports.length ? '<span class="t-pc">오른쪽</span><span class="t-m">위</span> 상태·기간·양식을 [전체]로 바꿔 보세요.' : '<span class="t-pc">오른쪽 위</span><span class="t-m">맨 위</span> "써야 할 보고서"에서 [작성]을 누르세요.') + '</span></div>') + '</div>' +
      '<div class="replist__side">' + (phone() ? '' : '<div class="replist__new">' + NEWBTN + '</div>') + todoCard(st) + periCard(st) +
        (phone() ? phoneFind(st, fs, per, tpl, cnt, list.length) :
        /* 찾기 (v61): 글자 검색 없음(제목이 자동으로 정해져 고르기만으로 충분) · 끌어내림 없음 · 모두 칩.
           한 줄 = 이름(작게) + 칩(넘치면 옆으로 밀기). [+ 새 보고서]는 오른쪽 기둥 맨 위 왼쪽(v93 — 제목 줄 오른쪽은 회사 로고 자리, 휴대폰은 제목 줄 그대로). 각 줄 "전체"가 그 조건 지우기 */
        '<div class="rfind" data-flip="find" role="group" aria-label="보고서 거르기">' +
          '<div class="rfind__row"><span class="rfind__l">상태</span><div class="pills pills--sm pills--scroll">' + FILT.map(function (f) { return '<button type="button" class="' + (fs === f[0] ? 'is-on' : '') + '" data-action="rep.st" data-v="' + f[0] + '" aria-pressed="' + (fs === f[0]) + '">' + f[1] + ' <b class="num">' + cnt(f[0]) + '</b></button>'; }).join('') + '</div>' +
            '</div>' +
          '<div class="rfind__row"><span class="rfind__l">기간</span><div class="pills pills--sm pills--scroll">' + PER.map(function (p) { return '<button type="button" class="' + (per === p[0] ? 'is-on' : '') + '" data-action="rep.per" data-v="' + p[0] + '" aria-pressed="' + (per === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
          '<div class="rfind__row"><span class="rfind__l">양식</span><div class="pills pills--sm pills--scroll">' + TPLS.map(function (k) { return '<button type="button" class="' + (tpl === k[0] ? 'is-on' : '') + '" data-action="rep.tpl" data-v="' + k[0] + '" aria-pressed="' + (tpl === k[0]) + '">' + k[1] + '</button>'; }).join('') + '</div></div>' +
        '</div>') +
        '<div class="rlist" data-flip="list">' + (list.length ? groups.map(function (m) {
          return '<div class="rlist__m">' + m.slice(0, 4) + '년 ' + (+m.slice(5)) + '월 <span>' + gm[m].length + '건</span></div>' + gm[m].map(function (r) { return item(r, cur, title); }).join('');
        }).join('') : '<p class="muted" style="padding:10px 2px">조건에 맞는 보고서가 없습니다.</p>') + '</div>' +
      '</div></div>';
  }
  /* 휴대폰 찾기 (v71 · 감지 목록과 같은 공통 모듈 UI.cond): 상태 칩 한 줄 + [깔때기 조건 N] → 기간·양식은 "조회 조건" 판.
     바꾼 조건은 작은 태그(✕). 위 줄은 목록을 내려도 붙어 있음. PC 는 위 rfind 그대로 */
  function nCond(per, tpl) { return (per ? 1 : 0) + (tpl ? 1 : 0); }
  function phoneFind(st, fs, per, tpl, cnt, n) {
    condCtx = { per: per, tpl: tpl, count: n };
    var t = [];
    if (per) t.push(['rep.per', '', PER.filter(function (p) { return p[0] === per; })[0][1]]);
    if (tpl) t.push(['rep.tpl', '', TPLS.filter(function (k) { return k[0] === tpl; })[0][1]]);
    return '<div class="hlbar" data-flip="find"><div class="hlbar__row"><div class="pills pills--sm pills--scroll" role="group" aria-label="상태">' +
        FILT.map(function (f) { return '<button type="button" class="' + (fs === f[0] ? 'is-on' : '') + '" data-action="rep.st" data-v="' + f[0] + '" aria-pressed="' + (fs === f[0]) + '">' + f[1] + ' <b class="num">' + cnt(f[0]) + '</b></button>'; }).join('') + '</div>' +
        UI.cond.btn(nCond(per, tpl), 'rep.sheet') + '</div>' + UI.cond.tags(t, 'rep.reset') + '</div>';
  }
  var condCtx = null;
  function condBody(c) {
    return '<div class="hfb"><span class="hfb__l">기간</span><div class="pills pills--sm">' + PER.map(function (p) { return '<button type="button" class="' + (c.per === p[0] ? 'is-on' : '') + '" data-action="rep.per" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="hfb"><span class="hfb__l">양식</span><div class="pills pills--sm">' + TPLS.map(function (k) { return '<button type="button" class="' + (c.tpl === k[0] ? 'is-on' : '') + '" data-action="rep.tpl" data-v="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div></div>';
  }
  function syncCond() {
    var st = S.get(), want = !!(st && st.ui.repSheet && st.ui.route.screen === 'reports' && phone() && condCtx);
    UI.cond.sync('rep', want, want ? { body: condBody(condCtx), count: condCtx.count, n: nCond(condCtx.per, condCtx.tpl), toggle: 'rep.sheet', reset: 'rep.reset' } : null);
  }
  S.subscribe(function () { syncCond(); });   // 다른 화면으로 가면 닫기
  var MQ = matchMedia(SC.util.PHONE);
  function phone() { return MQ.matches; }
  if (MQ.addEventListener) MQ.addEventListener('change', function () { if (S.get().ui.route.screen === 'reports') S.notify(); });
  /** 보고서 담당자 (예전 자료는 작성한 사람) */
  function ownerOf(r) { return r.ownerId !== undefined ? r.ownerId : r.authorId; }
  function item(r, cur, title) {
    var t = SC.report.templates[r.templateId], on = cur && r.id === cur.id;
    var head = '<span class="ritem__r1"><b>' + U.esc(title(r)) + '</b>' + UI.reportBadge(r.status) + '</span>' +
      '<small>' + t.name + ' · ' + r.createdAt + ' · ' + (ownerOf(r) ? '담당 ' + U.esc(S.sel.user(ownerOf(r)).name) : '<b style="color:var(--st-open-ink)">담당 미정</b>') + '</small>';
    if (!on) return '<button type="button" class="ritem" data-flip="r' + r.id + '" data-action="rep.open" data-id="' + r.id + '">' + head + '</button>';
    var acts = r.status === 'draft'
      ? '<button class="btn btn--sm" type="button" data-action="report.print" data-id="' + r.id + '">인쇄 · PDF</button><button class="btn btn--sm btn--pri" type="button" data-action="report.edit" data-id="' + r.id + '">이어서 작성 →</button>'
      : '<button class="btn btn--sm" type="button" data-action="report.edit" data-id="' + r.id + '">수정</button><button class="btn btn--sm btn--pri" type="button" data-action="report.print" data-id="' + r.id + '">인쇄 · PDF</button>';
    /* 휴대폰(A안): 펼친 줄 안에 줄인 A4 윗부분 → 누르면 문서 보기(화면 가득). 머리줄을 다시 누르면 접힘
       v61: 문서번호·안내는 버튼과 한 줄(왼쪽 두 줄 작은 글씨 · 오른쪽 버튼) → 펼친 높이 최소. 펼침은 위에서 아래로, 아래 줄은 밀려 내려감(SC.ui.flip) */
    var prev = '<div class="ritem__prev" role="button" tabindex="0" data-action="rep.view" data-id="' + r.id + '" aria-label="문서 전체 보기">' + SC.report.paper(r) + '<span class="ritem__zoom">🔍 눌러서 전체 보기</span></div>';
    var info = r.status === 'draft' ? ['완성 전', '이어서 작성 → 결재란 확인 후 완성']
      : [r.docNo || '', (r.finishedAt ? '완성 ' + r.finishedAt + ' · ' : '') + '출력 후 결재란 서명'];
    return '<div class="ritem is-on" data-flip="r' + r.id + '" aria-current="true"><button type="button" class="ritem__head" data-action="rep.close" aria-label="접기">' + head + '</button>' +
      '<div class="flip-grow">' + prev +
      '<div class="ritem__more"><div class="ritem__info"><b class="ritem__no num">' + U.esc(info[0]) + '</b><small title="' + U.esc(info[1]) + '">' + U.esc(info[1]) + '</small></div>' +
        '<div class="ritem__act">' + acts + '</div></div></div></div>';
  }

  function render(root) {
    var st = S.get();
    /* 휴대폰: 펼친 줄을 접어도 페이지 높이가 갑자기 줄지 않게(맨 아래 근처에서 화면이 튀지 않게) 그때까지의 높이 유지 */
    root.innerHTML = '<div class="scroll"><div class="page"' + (phone() && st.ui.repMinH ? ' style="min-height:' + st.ui.repMinH + 'px"' : '') + '>' +
      '<div class="page-head"><div><h1 class="h1">보고서</h1><p>감지·조치 기록을 현장 양식 그대로 문서로 만들어 PDF로 출력합니다. (주간·월간 같은 기간 분석 보고서는 오른쪽 「정기 보고서」나 위험기록에서 시작)</p></div>' +
        (phone() ? '<span class="sp"></span>' + NEWBTN : SC.brand.mark('page')) + '</div>' +   // v93 PC: 제목 줄 오른쪽 위 = 회사 로고(위험기록·설정과 같은 자리), [+ 새 보고서]는 오른쪽 기둥 맨 위 왼쪽
      reportsTab(st) + '</div></div>';
    syncCond();   // 조회 조건 판: 새로 그리지 않고 안쪽만
  }

  SC.actions.register({
    /** 보고서 하나 열기 (어디서든) → 보고서 페이지에서 그 문서 */
    'rep.open': function (d, el) {
      var inList = el && el.closest && el.closest('.rlist'), y0 = inList ? el.getBoundingClientRect().top : null;
      var pg = inList && document.querySelector('#screen-reports .page');
      function go() {
        S.ui({ reportId: +d.id, repOpen: +d.id, repMinH: pg ? Math.max(S.get().ui.repMinH || 0, pg.offsetHeight) : 0 }, true); if (SC.dock.isOpen()) SC.dock.close(true); SC.router.go('reports/docs');
        if (!phone()) return;
        var it = document.querySelector('#screen-reports .ritem.is-on'), sc = document.querySelector('#screen-reports .scroll'); if (!it || !sc) return;
        if (y0 != null) sc.scrollTop += it.getBoundingClientRect().top - y0;   // 누른 자리 그대로
        else requestAnimationFrame(function () { it.scrollIntoView({ block: 'start' }); });   // 다른 화면에서 왔으면 그 줄로
      }
      if (inList) UI.flip('#screen-reports .rlist', go); else go();
      /* 휴대폰: 목록에서 고르기만 함. 문서 보기(화면 가득)는 아래 줄인 A4 를 눌러서 */
    },
    /** 휴대폰: 펼친 줄의 머리줄을 다시 누르면 접기 (PC는 늘 하나를 보여 주므로 그대로) */
    'rep.close': function () {
      if (!phone()) return;
      var pg = document.querySelector('#screen-reports .page');
      UI.flip('#screen-reports .rlist', function () { S.ui({ repOpen: null, repMinH: pg ? Math.max(S.get().ui.repMinH || 0, pg.offsetHeight) : 0 }); });
    },
    'rep.st': function (d) { S.ui({ repMinH: 0, repSt: d.v }); },
    'rep.per': function (d) { S.ui({ repMinH: 0, repPer: d.v }); },
    'rep.sheet': function () { S.ui({ repSheet: !S.get().ui.repSheet }); },
    'rep.reset': function () { S.ui({ repMinH: 0, repPer: '', repTpl: '' }); },
    'rep.tpl': function (d) { S.ui({ repMinH: 0, repTpl: d.v }); },
    'rep.todoAll': function () { UI.flip('#screen-reports .replist__side', function () { S.ui({ repTodoAll: !S.get().ui.repTodoAll }); }); },
    'ui.switch': function (d, el) { el.classList.toggle('is-on'); }
  });

  return { render: render };
})();
