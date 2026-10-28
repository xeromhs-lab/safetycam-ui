/* =========================================================
   ui/camview.js — 전체화면 보기 (PC · 휴대폰 · 폴더블 공통)
   들어가기
     - 모든 영상 칸 오른쪽 위 [⛶] (감지 칸·일반 칸 똑같이)
     - 일반 칸(띠 없음)은 칸을 눌러도 전체화면 (감지 칸을 누르면 처리 창)
     - 처리 창 영상의 [⛶]
     - 관제 [⛶ 돌려보기] = 감지 있는 카메라부터 차례로
     - 폰을 돌리는 것만으로는 열리지 않음 (전체화면은 버튼을 눌러야만 켤 수 있음 — 브라우저 규칙)
   전체화면 켜는 방법 (mode)
     api        PC · 안드로이드 · 아이패드: 브라우저 전체화면(requestFullscreen). 휴대폰이면 가로로 자동 고정(screen.orientation.lock)
     standalone 홈 화면에 추가한 웹앱(아이폰 포함): 주소창이 없으므로 이 화면이 곧 전체화면. 가로 고정은 안 됨 → "가로로 돌려 주세요"
     ios-tab    아이폰 사파리 탭: 전체화면 기능이 없음 → 실제 영상(<video>)이면 아이폰 기본 동영상 전체화면(webkitEnterFullscreen, 영상만)
                시안(가짜 영상)에서는 이 화면을 쓰고 "홈 화면에 추가하면 꽉 찬 화면" 안내
   화면
     - 검정 바탕 + 영상(잘리지 않게 화면에 맞춤). 위: [✕] 이름·구역 · LIVE · 몇 번째. 좌우 ‹ › (끝에서 멈춤), 아래 점
     - 감지 카메라: 감지 박스 + 아래 띠(빨강 확인 필요 / 노랑 조치 중) + [처리하기 →] → 전체화면을 끄고 처리 창
     - 3초 손대지 않으면 버튼 숨김(띠는 남김), 탭하면 다시. 옆으로 밀기 = 다음 카메라. PC: ← → Esc
     - 보는 중 다른 카메라에 새 감지 = 위에 빨간 알림 5초 → 누르면 그 카메라로 넘어감
     - 나가기: [✕] · 뒤로 가기 · 시스템 전체화면 끄기(Esc·뒤로) → 원래 목록 자리 그대로
   ========================================================= */
SC.camview = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var sliding = false, drag = null, sawLand = false, noLock = false, root = null, cam = null, order = null, hideT = 0, seen = {}, toastE = null, toastT = 0, unsub = null, sx = null, sy = null, fsOn = false;

  /* ---------- 어떤 방법으로 전체화면을 켜나 ---------- */
  function iOS() { return /iP(hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 600); }
  function standalone() { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; }
  function apiOK() { var d = document; return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); }
  function mode() { if (window.SC_FORCE_IOS) return 'ios-tab';   // 휴대폰 시안 틀: 아이폰 흉내
    return standalone() ? 'standalone' : apiOK() ? 'api' : iOS() ? 'ios-tab' : 'none'; }
  function phoneSize() { return Math.min(screen.width, screen.height) <= 600 || !!(window.SC_FORCE_TOUCH && innerWidth <= 600); }   // 휴대폰 시안 틀은 SC_FORCE_TOUCH
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }

  /* ---------- 넘길 목록 ---------- */
  function liveList() {
    var st = S.get(), L = SC.screens.live;
    return L && L.filtered ? L.filtered(st) : st.cameras;
  }
  function list() { var all = S.get().cameras; return (order || liveList().map(function (c) { return c.id; })).map(function (id) { return all.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean); }
  function idx() { return list().findIndex(function (c) { return c.id === cam; }); }
  /** 돌려보기 순서: 확인 필요(오래된 순) → 조치 중 → 나머지 (관제 순서) */
  function patrolOrder() {
    var L = SC.screens.live, base = liveList(), st = S.get();
    var rank = function (c) { var s = L.camState(c); return s === 'open' ? 0 : s === 'doing' ? 1 : 2; };
    var first = function (c) { var t = S.sel.liveOfCamera(c.id).map(function (e) { return e.time; }).sort()[0]; return t || '99'; };
    return base.slice().sort(function (a, b) { return rank(a) - rank(b) || (rank(a) < 2 ? (first(a) < first(b) ? -1 : 1) : base.indexOf(a) - base.indexOf(b)); }).map(function (c) { return c.id; });
  }

  /* ---------- 그리기 ---------- */
  function lead(c) {
    var l = S.sel.liveOfCamera(c.id);
    return l.filter(function (e) { return e.status === 'open'; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0] || l[0] || null;
  }
  function band(c) {
    var l = S.sel.liveOfCamera(c.id); if (!l.length) return '';
    var open = l.filter(function (e) { return e.status === 'open'; }), e = lead(c);
    var names = {}; (open.length ? open : l).forEach(function (x) { var n = S.sel.typeName(x.type); names[n] = (names[n] || 0) + 1; });
    var txt = Object.keys(names).map(function (n) { return n + ' ' + names[n]; }).join(' · ');
    /* v76: 관제 띠와 같은 경과 단계 (10분 · 30분 넘으면 진해짐) */
    var om = open.length ? U.minutesBetween(open.map(function (x) { return x.time; }).sort()[0], S.get().now) : 0, lv = om >= 30 ? ' is-l3' : om >= 10 ? ' is-l2' : '';
    return '<div class="cv__band ' + (open.length ? 'is-open' + lv : 'is-doing') + '"><span class="cv__bic">' + (open.length ? '!' : '▶') + '</span>' +
      '<span class="cv__btx"><b>' + (open.length ? '확인 필요' : '조치 중') + '</b> · ' + U.esc(txt) + '<small>' + U.since(open.length ? open.map(function (x) { return x.time; }).sort()[0] : (e.ackAt || e.time)) + '</small></span>' +
      '<button type="button" class="cv__proc" data-action="cv.process">처리하기 →</button></div>';
  }
  /** 영상 칸 하나 (감지 박스 포함) */
  function paneHtml(id) {
    var c = S.sel.camera(id), live = S.sel.liveOfCamera(id);
    var dets = live.map(function (e) { return UI.det(e.box, S.sel.typeName(e.type) + ' ' + (e.conf || '') + '%', e.status === 'doing' ? 'doing' : 'open'); }).join('');
    return '<div class="cv__vid">' + UI.scene(c) + dets + '</div>';
  }
  /** 버튼·띠 (영상 위) */
  function uiHtml() {
    var st = S.get(), c = S.sel.camera(cam), L = list(), i = idx();
    var dots = L.length <= 16 ? L.map(function (x) { var s = SC.screens.live.camState(x); return '<i class="' + (x.id === cam ? 'on' : '') + (s ? ' s-' + s : '') + '"></i>'; }).join('') : '';
    var tip = mode() === 'ios-tab' ? '<button type="button" class="cv__tip" data-action="pwa.fromView">주소창 없이 보려면 <b>홈 화면에 추가</b> ›</button>' : '';
    return '<div class="cv__top"><button type="button" class="cv__x" data-action="cv.close" aria-label="전체화면 닫기">✕</button>' +
        '<div class="cv__nm"><b>' + U.esc(c.name) + (c.fav ? ' ★' : '') + '</b><small>' + U.esc(S.sel.zoneName(c.zone)) + (c.location ? ' · ' + U.esc(c.location) : '') + '</small></div>' +
        '<span class="cv__lv">LIVE ' + st.now + '</span><span class="cv__no num">' + (i + 1) + ' / ' + L.length + (order ? ' · 돌려보기' : '') + '</span></div>' +
      '<button type="button" class="cv__side cv__side--l" data-action="cv.move" data-d="-1" aria-label="이전 카메라"' + (i > 0 ? '' : ' disabled') + '>‹</button>' +
      '<button type="button" class="cv__side cv__side--r" data-action="cv.move" data-d="1" aria-label="다음 카메라"' + (i < L.length - 1 ? '' : ' disabled') + '>›</button>' +
      '<div class="cv__bot">' + band(c) + (dots ? '<div class="cv__dots">' + dots + '</div>' : '') + '</div>' + tip +
      (toastE ? '<button type="button" class="cv__toast" data-action="cv.goEvent" data-id="' + toastE.id + '">! ' + U.esc(S.sel.camera(toastE.cameraId).name) + ' · ' + U.esc(S.sel.typeName(toastE.type)) + ' — 눌러서 보기</button>' : '');
  }
  /** 세로로 든 휴대폰이면 틀을 90도 돌림: 가로 고정이 안 되는 곳(아이폰 전부 · 고정 실패 안드로이드). 안드로이드 가로 고정 중이면 안 돌림 */
  function rotNeeded() { return !!phoneSize() && matchMedia('(orientation: portrait)').matches && (mode() !== 'api' || noLock); }
  function frame() { return root && root.querySelector('.cv__frame'); }
  function rail() { return root && root.querySelector('.cv__rail'); }
  function render() {
    if (!root) return;
    if (!frame()) root.innerHTML = '<div class="cv__frame"><div class="cv__rail"><div class="cv__pane" data-cam="' + cam + '">' + paneHtml(cam) + '</div></div><div class="cv__ui"></div></div>';
    root.classList.toggle('is-rot', rotNeeded());
    root.classList.toggle('has-ev', S.sel.liveOfCamera(cam).length > 0);
    if (!sliding && !drag) { var p = rail().querySelector('.cv__pane[data-cam="' + cam + '"]'); if (p) p.innerHTML = paneHtml(cam); }   // 감지 박스 갱신
    root.querySelector('.cv__ui').innerHTML = uiHtml();
  }

  /* ---------- 옆 카메라로 스르륵 (공통 UI 규칙: PC 관제 쪽 넘기기와 같은 움직임 0.5초) ----------
     버튼 ‹ › · 키 ← → · 손가락 밀기(손가락을 따라오다 놓으면 넘어가거나 제자리로) 모두 같은 움직임. 끝에서는 살짝 버티고 돌아옴 */
  var EASE = SC.util.MOTION.ease, DUR = SC.util.MOTION.move;   // 처리 창·영상 띠와 같은 큰 이동
  function still() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function neighbor(d) { var L = list(), i = idx() + d; return i >= 0 && i < L.length ? L[i].id : null; }
  function addPane(id, d) {
    var p = document.createElement('div'); p.className = 'cv__pane'; p.setAttribute('data-cam', id); p.innerHTML = paneHtml(id);
    p.style.transform = 'translateX(' + (d * 100) + '%)'; rail().appendChild(p); return p;
  }
  function curPane() { return rail().querySelector('.cv__pane[data-cam="' + cam + '"]'); }
  function width() { return rail().clientWidth || 1; }
  /** from: 지금 밀린 거리(px, 손가락), d: 방향(+1 다음) */
  function slide(d, from) {
    var to = neighbor(d); if (to == null || sliding) return false;
    var cur = curPane(), nb = (drag && drag.nb && drag.nbId === to) ? drag.nb : addPane(to, d), w = width();
    from = from || 0; sliding = true;
    var left = 1 - Math.min(1, Math.abs(from) / w), dur = still() ? 0 : Math.max(180, DUR * left);
    var a1 = cur.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + (-d * 100) + '%)' }], { duration: dur, easing: EASE, fill: 'forwards' });
    nb.animate([{ transform: 'translateX(calc(' + (d * 100) + '% + ' + from + 'px))' }, { transform: 'translateX(0)' }], { duration: dur, easing: EASE, fill: 'forwards' });
    cam = to; render();                                  // 이름·띠·점은 바로 새 카메라로
    a1.finished.then(done, done);
    function done() { if (!root) return; cur.remove(); nb.getAnimations().forEach(function (x) { x.cancel(); }); nb.style.transform = ''; sliding = false; render(); }
    return true;
  }
  /** 끝에서 밀면: 살짝 따라오다 제자리 (더 없음) */
  function bump(d) {
    if (sliding) return; var cur = curPane(); if (!cur || still()) return;
    cur.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (-d * 6) + '%)' }, { transform: 'translateX(0)' }], { duration: SC.util.MOTION.expand, easing: EASE });
  }
  function move(d) { if (!slide(d, 0) && !sliding) bump(d); wake(); }

  /* 손가락: 틀 기준 가로 = 돌린 틀이면 화면 세로 */
  function pt(t) { var r = root.classList.contains('is-rot'); return { x: r ? t.clientY : t.clientX, y: r ? -t.clientX : t.clientY }; }
  function onTS(ev) {
    if (ev.touches.length !== 1 || sliding) { drag = null; return; }
    var p = pt(ev.touches[0]); drag = { x0: p.x, y0: p.y, t0: Date.now(), dx: 0, on: false, nb: null, nbId: null, dir: 0 };
  }
  function onTM(ev) {
    if (!drag || sliding) return;
    var p = pt(ev.touches[0]), dx = p.x - drag.x0, dy = p.y - drag.y0;
    if (!drag.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return; drag.on = true; }
    if (ev.cancelable) ev.preventDefault();
    var d = dx < 0 ? 1 : -1, to = neighbor(d), cur = curPane();
    if (d !== drag.dir) { if (drag.nb) drag.nb.remove(); drag.nb = to != null ? addPane(to, d) : null; drag.nbId = to; drag.dir = d; }
    var x = to == null ? dx * .3 : dx;                    // 더 없으면 버팀
    drag.dx = x; cur.style.transform = 'translateX(' + x + 'px)';
    if (drag.nb) drag.nb.style.transform = 'translateX(calc(' + (d * 100) + '% + ' + x + 'px))';
    wake();
  }
  function onTE() {
    if (!drag) return; var g = drag; if (!g.on) { drag = null; return; }
    var w = width(), fast = Math.abs(g.dx) / Math.max(1, Date.now() - g.t0) > .5, go = g.nb && (Math.abs(g.dx) > w * .18 || (fast && Math.abs(g.dx) > 30));
    if (go) { slide(g.dir, g.dx); drag = null; return; }
    var cur = curPane(), dur = still() ? 0 : 260;          // 제자리로
    cur.animate([{ transform: 'translateX(' + g.dx + 'px)' }, { transform: 'translateX(0)' }], { duration: dur, easing: EASE }); cur.style.transform = '';
    if (g.nb) { var nb = g.nb; nb.animate([{ transform: 'translateX(calc(' + (g.dir * 100) + '% + ' + g.dx + 'px))' }, { transform: 'translateX(' + (g.dir * 100) + '%)' }], { duration: dur, easing: EASE }).finished.then(function () { nb.remove(); }, function () { nb.remove(); }); }
    drag = null;
  }

  /* 3초 손대지 않으면 버튼 숨김 */
  function wake() { if (!root) return; root.classList.remove('is-idle'); clearTimeout(hideT); hideT = setTimeout(function () { if (root) root.classList.add('is-idle'); }, 3000); }

  /** 새 감지 알림: 연 뒤 새로 들어온 확인 필요 감지 (지금 보는 카메라 말고) */
  function watch() {
    S.get().events.forEach(function (e) {
      if (e.status === 'open' && !seen[e.id]) { seen[e.id] = 1; if (e.cameraId !== cam) { toastE = e; clearTimeout(toastT); toastT = setTimeout(function () { toastE = null; render(); }, 5000); } }
    });
    if (!S.sel.camera(cam)) { close(); return; }
    render();
  }

  /* ---------- 전체화면 켜기 · 끄기 ---------- */
  function enterFS() {
    var m = mode(); noLock = false;
    if (m === 'api') {
      var el = root, p = null;
      try { p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : (el.webkitRequestFullscreen && el.webkitRequestFullscreen()); } catch (e) {}
      Promise.resolve(p).then(function () {
        fsOn = true;
        /* 휴대폰(안드로이드)만 가로 고정. 태블릿·PC 는 그대로 */
        if (phoneSize()) { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () { noLock = true; render(); }); else { noLock = true; render(); } }   // 가로 고정이 안 되면 틀을 90도 돌려 가로로
      }).catch(function () {});
    } else if (m === 'ios-tab') {
      /* 실제 영상이면 아이폰 기본 동영상 전체화면 (영상만). 시안은 가짜 영상이라 이 화면 그대로 */
      var v = root.querySelector('video');
      if (v && v.webkitEnterFullscreen) { try { v.webkitEnterFullscreen(); } catch (e) {} }
    }
  }
  function exitFS() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    if (fsEl()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
    fsOn = false;
  }
  function onFsChange() { if (root && fsOn && !fsEl()) { fsOn = false; close(); } }   // 시스템에서 전체화면을 끄면(뒤로·Esc) 보기도 닫음
  function onKey(ev) {
    if (!root) return;
    if (ev.key === 'ArrowRight') { move(1); ev.preventDefault(); } else if (ev.key === 'ArrowLeft') { move(-1); ev.preventDefault(); }
    else if (ev.key === 'Escape' && !fsEl()) { close(); }
  }
  /** 문서가 밀려 있으면 0 으로 (아이폰: 돌렸다 돌아오면 문서가 밀린 채 남아 누르는 자리가 어긋남) */
  function unshift() { try { if (scrollX || scrollY) scrollTo(0, 0); var se = document.scrollingElement; if (se && (se.scrollTop || se.scrollLeft)) { se.scrollTop = 0; se.scrollLeft = 0; } } catch (e) {} }
  /** 돌리기: 가로 고정이 안 되는 곳(아이폰 홈 화면 앱·사파리, 고정 실패 안드로이드)에서는
      가로로 봤다가 다시 세로로 돌리면 = 다 봤다는 뜻 → 전체화면을 닫고 목록 그 자리로 (동영상 앱과 같은 동작) */
  function onRot() {
    if (!root) return;
    unshift();
    var land = matchMedia('(orientation: landscape)').matches, m = mode();
    if (land) sawLand = true;
    else if (sawLand && phoneSize() && (m !== 'api' || noLock)) { close(); return; }   // 실제로 가로로 봤다가 세로로 = 다 봤음
    render();
  }

  /** 열기. opts.patrol = 돌려보기(감지 카메라부터) */
  function open(camId, opts) {
    if (root) close(true, true);
    opts = opts || {};
    order = opts.patrol ? patrolOrder() : null; sawLand = matchMedia('(orientation: landscape)').matches;
    cam = +camId || (order ? order[0] : liveList()[0].id); seen = {}; toastE = null; sliding = false; drag = null;
    S.get().events.forEach(function (e) { if (e.status === 'open') seen[e.id] = 1; });
    root = document.createElement('div'); root.className = 'cv is-' + mode(); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '전체화면 보기');
    document.body.appendChild(root); document.body.classList.add('is-camview'); if (SC.pwa) SC.pwa.theme('#000000');
    render(); wake();
    enterFS();   // 누른 그 순간(사용자 동작) 안에서 켜야 함
    root.addEventListener('pointerdown', wake);
    root.addEventListener('touchstart', onTS, { passive: true });
    root.addEventListener('touchmove', onTM, { passive: false });
    root.addEventListener('touchend', onTE); root.addEventListener('touchcancel', onTE);
    document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
    addEventListener('keydown', onKey); addEventListener('orientationchange', onRot); addEventListener('resize', onRot);
    unsub = S.subscribe ? S.subscribe(watch) : null;
    try { history.pushState({ cv: 1 }, ''); addEventListener('popstate', onPop); } catch (e) {}
  }
  function onPop() { if (root) close(true); }
  function close(fromBack, keepHistory) {
    if (!root) return;
    clearTimeout(hideT); clearTimeout(toastT);
    if (typeof unsub === 'function') unsub(); unsub = null;
    removeEventListener('popstate', onPop); removeEventListener('keydown', onKey); removeEventListener('orientationchange', onRot); removeEventListener('resize', onRot);
    document.removeEventListener('fullscreenchange', onFsChange); document.removeEventListener('webkitfullscreenchange', onFsChange);
    exitFS(); unshift(); setTimeout(unshift, 350);   // 돌아온 뒤 한 번 더 (아이폰은 돌린 뒤 늦게 자리 잡음)
    root.remove(); root = null; order = null; document.body.classList.remove('is-camview'); if (SC.pwa) SC.pwa.theme();
    if (!fromBack && !keepHistory) try { if (history.state && history.state.cv) history.back(); } catch (e) {}
  }

  SC.actions.register({
    /** 영상 칸 ⛶ · 일반 칸 누르기 · 처리 창 ⛶ (PC · 휴대폰 모두) */
    'cam.view': function (d) { if (SC.dock.isOpen()) SC.dock.close(true); open(d.cam); },
    /** 관제 [⛶ 돌려보기] */
    'cam.patrol': function () { open(null, { patrol: true }); },
    'cv.close': function () { close(); },
    /** 아이폰 사파리: 홈 화면에 추가 안내 (전체화면을 닫고) */
    'pwa.fromView': function () { close(); setTimeout(function () { SC.pwa && SC.pwa.show(); }, 60); },
    'cv.move': function (d) { move(+d.d); },
    /** 처리하기 → 전체화면을 끄고 그 카메라 처리 창 */
    'cv.process': function () {
      var c = cam, e = lead(S.sel.camera(c));
      close(); if (e) setTimeout(function () { SC.dock.open(e.id, document.querySelector('.tile[data-cam="' + c + '"]')); }, 80);
    },
    /** 새 감지 알림을 누르면 → 전체화면 그대로 그 카메라로 */
    'cv.goEvent': function (d) {
      var e = S.sel.event(+d.id); if (!e) return; toastE = null;
      if (list().every(function (c) { return c.id !== e.cameraId; })) order = S.get().cameras.map(function (c) { return c.id; });   // 지금 목록(구역)에 없으면 전체 카메라로
      var L = list(), d = L.findIndex(function (c) { return c.id === e.cameraId; }) - idx();
      if (Math.abs(d) === 1) { slide(d, 0); wake(); return; }
      cam = e.cameraId; var r = rail(); if (r) r.innerHTML = '<div class="cv__pane" data-cam="' + cam + '">' + paneHtml(cam) + '</div>'; render(); wake();
    }
  });

  return { open: open, close: close, isOpen: function () { return !!root; }, mode: mode, standalone: standalone, iOS: iOS };
})();
