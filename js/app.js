/* =========================================================
   app.js — 시작점
   1) 데이터 준비 → 2) 주소·버튼 연결 → 3) 바뀔 때마다 다시 그리기
   ========================================================= */
SC.app = (function () {
  var S = SC.store, U = SC.util;

  function boot() {
    S.init(SC.mock);

    /* 가짜 보고서 내용 채우기 (실제로는 서버가 data를 같이 줌) */
    S.get().reports.forEach(function (r) {
      r.data = SC.report.prefill(r.templateId, r.eventIds).data;
      if (r.templateId === 'corrective') { r.data.urgency = '당일'; r.data.verdict = r.status === 'draft' ? '' : '적합'; r.data.photoAfter = r.status === 'draft' ? null : { kind: 'request', eventId: r.eventIds[0] }; }
      if (r.templateId === 'accident') { r.data.victimName = '홍OO'; r.data.victimOrg = '협력사 B'; r.data.victimJob = '전기공'; r.data.victimCareer = '4년'; r.data.injury = '왼쪽 손목 타박상'; r.data.injuryClass = '경상 (치료)'; r.data.hospital = 'OO정형외과'; r.data.reportedTo = ['현장소장', '본사 안전팀']; }
      if (r.templateId === 'nearmiss') { r.data.work = '골조 / 자재 운반'; r.data.related = '협력사 A · 확인 중'; }
      var dl = SC.report.defaultLine(r.templateId, r.data, r.eventIds);
      r.approvalLine = dl.line.concat(dl.external ? [{ role: '감리 확인', userId: SC.directory.externalApprover().id, external: true }] : []);
      r.docNo = SC.report.docNo(r);
    });

    /* v102 시안 예시: 두 달 전 월간 분석 보고서 한 건(완성) — 지난달 보고서를 만들 때 「지난 기간 중점 관리 결과」가 보이게.
       실제 서버에는 필요 없음 (사용자가 쓴 지난 보고서가 그 역할) */
    (function () {
      var st = S.get(), R = SC.report, a = SC.stats.shift('month', st.today, -2), p = R.prefillAnalysis({ unit: 'month', anchor: a, scope: 'all', picks: null });
      var own = ['u2', 'u1', 'u3'], rep = { id: st.reports.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1, templateId: 'analysis', eventIds: [], data: p.data, status: 'done', authorId: 'u1', ownerId: 'u1',
        createdAt: SC.stats.shift('month', st.today, -1).slice(0, 8) + '02' };
      p.data.planRows.forEach(function (r, i) { r.ownerId = own[i % own.length]; });
      p.data.planRows.push({ text: '협력업체 신규 인원 안전모·조끼 착용 교육', ownerId: 'u2', due: p.data.planRows[0] ? p.data.planRows[0].due : '' });   // 숫자로 비교되지 않는 항목 (결과를 사람이 고름)
      rep.finishedAt = rep.createdAt + ' 09:10';
      var dl = R.defaultLine('analysis', rep.data, []); rep.approvalLine = dl.line; if (rep.approvalLine[0] && rep.approvalLine[0].role === '작성') rep.approvalLine[0].userId = 'u1';
      rep.docNo = R.docNo(rep); st.reports.push(rep);
    })();

    /* 손가락 화면 표시 (폴더블 펼친 화면 규칙 — css/mobile.css .is-touch). 휴대폰 시안 틀은 SC_FORCE_TOUCH 로 흉내 */
    document.documentElement.classList.toggle('is-touch', !!(window.SC_FORCE_TOUCH || matchMedia('(pointer:coarse)').matches));
    SC.router.start();
    SC.actions.start();
    S.subscribe(render);
    render();
    if (SC.demo) SC.demo.mount();
  }

  var shownScreen = null, shownWiz = '';

  /* ---------- 다시 그려도 스크롤 위치 그대로 ----------
     화면은 상태가 바뀔 때마다(관제는 5초마다) 통째로 다시 그림. 그때 안쪽 스크롤 상자(휴대폰 관제 목록,
     표 옆으로 밀기, 카메라 고르기 줄, 서랍 등)가 새로 만들어져 맨 위로 튕기던 문제를 막음.
     그리기 전에 스크롤된 상자를 "root 부터의 경로(태그.첫 클래스 > …) + 순번"으로 적어 두고, 그린 뒤 같은 경로에 되돌림 */
  function pathOf(el, root) {
    var p = [];
    for (var e = el; e && e !== root; e = e.parentElement) p.push(e.tagName + '.' + ((e.classList && e.classList[0]) || ''));
    return p.join('<');
  }
  function snapScroll(root) {
    var out = [], seen = {};
    if (!root) return out;
    [root].concat([].slice.call(root.querySelectorAll('*'))).forEach(function (e) {
      if (!e.scrollTop && !e.scrollLeft) return;
      var k = pathOf(e, root); seen[k] = (seen[k] || 0) + 1;
      out.push({ k: k, n: seen[k], t: e.scrollTop, l: e.scrollLeft });
    });
    return out;
  }
  function restoreScroll(root, list) {
    if (!root || !list.length) return;
    var seen = {}, map = {};
    list.forEach(function (x) { map[x.k + '#' + x.n] = x; });
    [root].concat([].slice.call(root.querySelectorAll('*'))).forEach(function (e) {
      if (e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth) return;
      var k = pathOf(e, root); seen[k] = (seen[k] || 0) + 1;
      var x = map[k + '#' + seen[k]]; if (!x) return;
      if (e.scrollTop !== x.t) e.scrollTop = x.t; if (e.scrollLeft !== x.l) e.scrollLeft = x.l;
    });
  }

  U.snapScroll = snapScroll; U.restoreScroll = restoreScroll;   // ui/dock.js 도 씀

  /* ---------- 휴대폰 A4 미리보기: 폭에 꼭 맞게 줄임 ----------
     고정 배율(.44)로는 폭 360 이하 휴대폰에서 A4가 화면보다 넓어져 옆으로 밀렸음.
     담는 상자(.compose__prev / .replist__doc)의 안쪽 폭 ÷ A4 폭 = --fit (css/mobile.css 의 zoom) */
  var MQP = matchMedia(SC.util.PHONE);
  /* 휴대폰 보고서 작성 미리보기: 두 손가락 벌리기·두 번 탭·[－][＋] 로 확대 (공통 모듈 SC.ui.zoomer — 문서 보기와 같음).
     작성 단계·보고서가 같으면 다시 그려도(칩 누르기·글자 입력) 확대 배율·보던 자리 그대로 (공통 규칙 12장 D) */
  var pz = { key: '', rel: 1, scroll: null, el: null, zm: null };
  function prevZoomSetup(box) {
    var sc = box.querySelector('.zv'), bx = sc && sc.querySelector('.zv__box'), pa = bx && bx.querySelector('.paper'); if (!pa) return;
    if (pz.key !== shownWiz) pz = { key: shownWiz, rel: 1, scroll: null, el: null, zm: null };
    var keep = pz.scroll;   // 보던 자리 (스크롤할 때마다 기억)
    if (pz.el !== sc) {
      var pct = function () { return box.querySelector('.pz__pct'); };
      pz.el = sc; pz.zm = SC.ui.zoomer(sc, bx, pa, { pad: 0, max: 3, onScale: function (s, fit) { pz.rel = s / fit; var p = pct(); if (p) p.textContent = Math.round(s / fit * 100) + '%'; } });
      sc.addEventListener('scroll', function () { pz.scroll = [sc.scrollLeft, sc.scrollTop]; }, { passive: true });
    } else pz.zm.setPaper(pa);
    pz.zm.measure(pz.rel, keep);
    var d = pz.zm.dims(); sc.style.height = Math.round(d.ph * d.fit) + 'px';   // 폭 맞춤일 때 문서 한 장 높이 = 보는 칸 높이
    if (keep) { sc.scrollLeft = keep[0]; sc.scrollTop = keep[1]; }
  }
  function prevZoom(d) { if (!pz.zm) return; if (d === 0) pz.zm.fitNow(); else pz.zm.zoom(d); }
  /* 설정(카메라·설정·관리 세 화면이 한 틀)의 휴대폰 칩 줄: 다른 항목을 눌러 화면이 바뀌어도 줄이 처음으로 튀지 않게 위치를 이어 주고,
     고른 칩이 가려져 있으면 보이게만 살짝 옮김 (다른 메뉴에서 들어온 경우 포함) — 공통 규칙 12장 D */
  function keepSetNav(root, x) {
    var n = root.querySelector('.set__nav'); if (!n || n.scrollWidth <= n.clientWidth) return;
    if (x != null) n.scrollLeft = x;
    var on = n.querySelector('.is-on'); if (!on) return;
    var l = on.offsetLeft - n.offsetLeft, r = l + on.offsetWidth;
    if (l < n.scrollLeft) n.scrollLeft = Math.max(0, l - 12); else if (r > n.scrollLeft + n.clientWidth) n.scrollLeft = r - n.clientWidth + 12;
  }
  function fitPapers() {
    U.$$('.compose__prev, .replist__doc, .ritem__prev').forEach(function (box) {
      var pa = box.querySelector('.paper'); if (!pa) return;
      if (MQP.matches && box.classList.contains('compose__prev')) { prevZoomSetup(box); return; }   // 휴대폰 작성 미리보기 = 두 손가락 확대 (v72)
      /* PC: 보고서 작성 미리보기만, 칸이 A4 보다 좁을 때(예: 1280 화면) 폭에 맞춰 줄임 — 옆으로 밀리는 미리보기 없음 (v70) */
      if (!MQP.matches) {
        if (!box.classList.contains('compose__prev')) { box.style.removeProperty('--fit'); return; }
        var cs0 = getComputedStyle(box), in0 = box.clientWidth - parseFloat(cs0.paddingLeft) - parseFloat(cs0.paddingRight), pw0 = parseFloat(getComputedStyle(pa).width) || 794;
        var need = in0 < pw0 - 1; box.classList.toggle('is-fit', need);
        if (need) { box.style.setProperty('--fit', Math.floor(in0 / pw0 * 1000) / 1000); box.style.setProperty('--pw', pw0 + 'px'); box.style.setProperty('--ph', pa.offsetHeight + 'px'); }
        else box.style.removeProperty('--fit');
        return;
      }
      var cs = getComputedStyle(box), inner = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var tap = box.querySelector('.replist__tap'); if (tap) { var ts = getComputedStyle(tap); inner -= parseFloat(ts.paddingLeft) + parseFloat(ts.paddingRight) + parseFloat(ts.borderLeftWidth) + parseFloat(ts.borderRightWidth); }
      var pw = parseFloat(getComputedStyle(pa).width) || 794;
      box.style.setProperty('--fit', Math.max(.25, Math.floor(inner / pw * 1000) / 1000));
      box.style.setProperty('--pw', pw + 'px'); box.style.setProperty('--ph', pa.offsetHeight + 'px');   // scale 로 줄인 만큼 자리도 줄이기 (css/mobile.css)
    });
  }
  addEventListener('resize', fitPapers);

  /* ---------- 휴대폰을 돌렸다 돌아올 때 정리 (아이폰 홈 화면 앱 먹통 방지) ----------
     아이폰은 돌리는 동안 ① 포커스된 버튼을 보이게 하려고 화면·고정 상자를 밀고 ② 문서를 살짝 확대·이동한 채 남겨 둘 때가 있음
     → 보이는 자리와 누르는 자리가 어긋나 모든 버튼이 먹통. 돌린 직후 + 잠시 뒤 두 번: 포커스 풀기, 문서·고정 상자 스크롤 0, 다시 그리기 */
  function settle() {
    try {
      var a = document.activeElement; if (a && a !== document.body && a.blur && document.documentElement.classList.contains('is-touch') && !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur();
      if (scrollX || scrollY) scrollTo(0, 0);
      var se = document.scrollingElement; if (se) { se.scrollTop = 0; se.scrollLeft = 0; }
      document.body.scrollTop = 0;
      /* 스스로 스크롤하지 않는 고정 상자(넘치는 부분 숨김)가 밀려 있으면 제자리로 */
      U.$$('.app, .app__body, .dock, .dock__float, .dock__drawer, .wiz, .gnb').forEach(function (el) { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } });
    } catch (e) {}
  }
  var rotT = 0;
  function onTurn() { settle(); clearTimeout(rotT); rotT = setTimeout(function () { settle(); if (S.get()) { S.notify(); if (SC.dock.refresh) SC.dock.refresh(); } }, 450); }
  addEventListener('orientationchange', onTurn);
  matchMedia('(orientation: portrait)').addEventListener && matchMedia('(orientation: portrait)').addEventListener('change', onTurn);

  function render() {
    var st = S.get(), scr = st.ui.route.screen;
    document.body.dataset.screen = scr;
    document.documentElement.classList.toggle('is-ctrl', !!st.ui.ctrl && scr === 'live');   // v76 관제실 모드 = 관제 화면에서만 (css/wall.css 끝)

    SC.shell.render(U.$('#gnb'));
    if (SC.camtree) SC.camtree.render();   // v85 관제 왼쪽 카메라 목록

    /* 지금 화면만 그리고, 다른 화면은 비움 — 숨긴 화면에 같은 버튼·id(처리 칸 등)가 남아 있으면
       document.querySelector 가 숨은 쪽을 집어 엉뚱하게 동작하기 때문 */
    U.$$('.screen').forEach(function (el) { var on = el.id === 'screen-' + scr; el.hidden = !on; if (!on && el.firstChild) el.innerHTML = ''; });
    /* 다시 그려도 스크롤 위치 유지 (화면이 바뀌었을 때만 맨 위로) */
    var sroot = U.$('#screen-' + scr), page = document.scrollingElement, py = page ? page.scrollTop : 0;
    var rk = scr + '/' + (st.ui.route.sub || ''), keep = shownScreen === rk ? snapScroll(sroot) : [];   // 같은 화면·같은 탭일 때만
    var sn = U.$('.set__nav'), snX = sn && !sn.closest('[hidden]') ? sn.scrollLeft : null;   // 설정 칩 줄: 묶음 사이를 오가도 밀어 둔 위치 그대로
    SC.screens[scr].render(sroot);
    restoreScroll(sroot, keep);
    keepSetNav(sroot, snX);
    if (shownScreen === rk && page && page.scrollTop !== py) page.scrollTop = py;   // 문서 전체가 스크롤되는 경우도
    if (shownScreen !== rk) { var sc = U.$('#screen-' + scr + ' .scroll'); if (sc) sc.scrollTop = 0; }   // 화면·탭이 바뀌면 맨 위로
    shownScreen = rk;
    SC.dock.render();   // 처리 도킹이 열려 있으면 서랍 내용·영상 위 표시만 바꿈 (ui/dock.js)

    SC.alarm.render(U.$('#alarm'));

    /* 보고서 작성 중 글자를 치고 있으면 다시 그리지 않음 (커서 유지) */
    var wiz = U.$('#wiz'), a = document.activeElement;
    var typing = a && wiz.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|date|time/.test(a.type)));
    if (!typing) {
      var wz = st.ui.wizard, wk = wz ? (wz.reportId || 'new') + '/' + wz.step + '/' + (wz.templateId || '') : '';
      var wkeep = wk && wk === shownWiz ? snapScroll(wiz) : [];   // 단계·양식이 바뀌면 맨 위부터
      SC.report.wizard.render(wiz);
      restoreScroll(wiz, wkeep); shownWiz = wk;
    }
    fitPapers();
  }

  return { boot: boot, render: render, fitPapers: fitPapers, prevZoom: prevZoom };
})();

document.addEventListener('DOMContentLoaded', SC.app.boot);
