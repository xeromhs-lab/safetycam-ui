/* =========================================================
   ui/shell.js — 헤더 (얇은 한 줄)
   왼쪽   : 로고 · 메뉴 4개 — 관제 · 위험기록 · 보고서 · 설정 (v73: 카메라·설정·관리를 설정 하나로)
   가운데 : 이 페이지 도구 — 관제에서만 (구역 · 분할 · 화면 넘기기 · 순찰), screens/live.js 의 tools()
   오른쪽 : [⚠ 조치 필요 N · 화면 밖 M] 알약 (모든 페이지 — 누르면 가장 오래된 건을 그 자리에서 처리 도킹)
            · 시계 · [이름 ▾] 지금 쓰는 사람 (로그인 없음, 관리자면 설정 안에 '관리' 묶음이 보임)
   ========================================================= */
SC.shell = (function () {
  var S = SC.store, U = SC.util, I = SC.ui.ICON;

  var MENU = [
    { id: 'live',     label: '관제',      path: 'live' },
    { id: 'history',  label: '위험기록',  path: 'history/list' },   // 메뉴 이름은 4글자 이내 (docs/04)
    { id: 'reports',  label: '보고서',    path: 'reports/docs' },
    /* v73: 카메라 · 설정 · 관리를 '설정' 하나로 (메뉴 4개). 누르면 가장 자주 손대는 감지 설정부터.
       안쪽 묶음(카메라 / 알림·화면 / 현장 / 관리=공용 계정 권한)은 SC.ui.setPage 의 왼쪽 목록(휴대폰은 칩 줄) */
    { id: 'settings', label: '설정',      path: 'cams/detail', also: ['cams', 'admin'] }
  ];
  function isOn(m, scr) { return scr === m.id || (m.also || []).indexOf(scr) >= 0; }

  /** 조치 필요 알약 (v67: 예전 이름 "확인 필요" — 헤더는 "지금 손대야 할 일"이 바로 읽히게 '조치 필요'). 세는 것은 같음 = 아직 아무도 안 연 감지(상태 '확인 필요'): 전체 건수 + 지금 관제 화면에 안 보이는 카메라 건수 */
  function alertPill(st) {
    var open = st.events.filter(function (e) { return e.status === 'open' && e.date === st.today; });
    if (!open.length) return '';
    var off = st.ui.route.screen === 'live' ? open.filter(function (e) { return !SC.screens.live.isVisible(e.cameraId); }) : [];
    var names = off.map(function (e) { return S.sel.camera(e.cameraId).name; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    return '<button type="button" class="gnb__alert" id="gnbAlert" data-action="live.locate" title="눌러서 그 카메라로 찾아가기 (다시 누르면 다음 카메라)">⚠ 조치 필요 ' + open.length +
      (off.length ? '<small title="' + U.esc(names.join(', ')) + '">화면 밖 ' + off.length + '</small>' : '') + '</button>';
  }

  function render(root) {
    var st = S.get(), scr = st.ui.route.screen;
    var open = st.events.filter(function (e) { return e.status === 'open' && e.date === st.today; }).length;
    var tools = SC.screens[scr] && SC.screens[scr].tools ? SC.screens[scr].tools(st) : '';
    /* 휴대폰 탭 바: 다시 그려도 탭 바 상자 자체는 그대로 둠(안의 버튼만 바꿈) — 누르고 있던 움직임이 끊기지 않게 */
    var oldNav = root.querySelector('.gnb__nav');
    root.innerHTML =
      '<a class="gnb__logo" href="#/live" aria-label="안전캠 홈">' + SC.brand.logo(34) + '</a>' +
      '<nav class="gnb__nav" aria-label="주 메뉴">' + MENU.map(function (m) {
        var on = isOn(m, scr);
        return '<button type="button" class="' + (on ? 'is-on' : '') + '" data-action="nav.go" data-path="' + m.path + '"' + (on ? ' aria-current="page"' : '') + '>' +
          /* 숫자·점은 아이콘이 보이면 아이콘 오른쪽 위, 아이콘이 숨으면(≤1600) 글자 오른쪽 위 — 어느 폭에서도 칸을 넘지 않게 */
          (function () {
            var mk = (m.id === 'history' && open ? '<span class="gnb__cnt">' + open + '</span>' : '') +
              (m.id === 'settings' && !st.recipients.length ? '<span class="gnb__warn" title="알림 받을 사람 없음"></span>' : '');
            return '<span class="gnb__ico">' + (I[m.id] || '') + mk + '</span><span class="gnb__txt">' + m.label + mk + '</span>';
          })() + '</button>';
      }).join('') + '</nav>' +
      (tools ? '<div class="gnb__tools">' + tools + '</div>' : '') +
      '<div class="gnb__right">' + alertPill(st) +
        '<span class="gnb__clock num">' + st.now + '</span>' +
        /* 로그인 없음: 지금 이 화면을 쓰는 사람을 고름 → 위험기록의 "누가"에 남음 */
        '<label class="gnb__user" title="지금 이 화면을 쓰는 사람 (위험기록에 이 이름이 남습니다)"><span class="gnb__av">' + U.esc(st.me.name[0]) + '</span>' +
          '<select class="gnb__who" data-change="me.pick" aria-label="지금 쓰는 사람">' + SC.directory.members().map(function (m) {
            return '<option value="' + m.id + '"' + (m.id === st.me.id ? ' selected' : '') + '>' + U.esc(m.name) + (m.position ? ' · ' + U.esc(m.position) : '') + '</option>'; }).join('') + '</select></label>' +
        (scr === 'live' ? '<span class="gnb__corp" title="만든 회사 (주)아와소프트">' + SC.brand.company(16) + '</span>' : '') +   // v92 관제 화면만: 헤더 맨 오른쪽 회사 로고 (다른 화면은 화면 안 빈자리 — brand.mark)
      '</div>';
    if (oldNav) { var nn = root.querySelector('.gnb__nav'); oldNav.innerHTML = nn.innerHTML; nn.replaceWith(oldNav); }
  }

  SC.actions.register({
    /** 메뉴·화면 안 링크로 페이지 이동. data-cam 이 있으면 카메라 페이지에서 그 카메라를 고른 채로 */
    'nav.go': function (d) {
      if (d.cam) S.ui({ camId: +d.cam }, true);
      if (d.status != null) { var f = S.get().ui.histFilter; f.status = d.status; }
      if (SC.dock.isOpen()) SC.dock.close(true);
      SC.router.go(d.path);
    },
    'ui.toast': function (d) { SC.ui.toast(d.msg); },
    /** 지금 쓰는 사람 바꾸기 (브라우저가 기억) — 로그인이 아니라 명단에서 이름 고르기, 기록에 이 이름이 남음 */
    'me.pick': function (d, el) {
      S.setMe(el.value);
      S.notify(); SC.ui.toast(S.get().me.name + '님으로 사용합니다. 위험기록에 이 이름이 남습니다.');
    }
  });

  return { render: render };
})();
