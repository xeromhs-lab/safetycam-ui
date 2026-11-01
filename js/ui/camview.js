/* =========================================================
   ui/camview.js — 전체화면 보기 (PC · 휴대폰 · 폴더블 공통)
   들어가기
     - 모든 영상 칸 오른쪽 위 [⛶] (감지 칸·일반 칸 똑같이)
     - 일반 칸(띠 없음)은 칸을 눌러도 전체화면 (감지 칸을 누르면 처리 창)
     - 처리 창 영상의 [⛶]
     - 관제 [⛶ 돌려보기] = 감지 있는 카메라부터 차례로
     - 폰을 돌리는 것만으로는 열리지 않음 (전체화면은 버튼을 눌러야만 켤 수 있음 — 브라우저 규칙)
   전체화면 켜는 방법 (mode)
     api        PC · 안드로이드 · 아이패드: 브라우저 전체화면(requestFullscreen). 화면 방향은 고정하지 않음(v81)
     standalone 홈 화면에 추가한 웹앱(아이폰 포함): 주소창이 없으므로 이 화면이 곧 전체화면. 폰을 돌린 대로 보임
     ios-tab    아이폰 사파리 탭: 전체화면 기능이 없음 → 실제 영상(<video>)이면 아이폰 기본 동영상 전체화면(webkitEnterFullscreen, 영상만)
                시안(가짜 영상)에서는 이 화면을 쓰고 "홈 화면에 추가하면 꽉 찬 화면" 안내
   화면
     - 검정 바탕 + 영상(잘리지 않게 화면에 맞춤). 위: [✕] 이름·구역 · LIVE · 몇 번째. 좌우 ‹ › (끝에서 멈춤), 아래 점
     - 감지 카메라: 감지 박스 + 아래 띠(빨강 확인 필요 / 노랑 조치 중) + [조치하기 →] → 전체화면이 조치 창 영상 칸 자리로 작아지며 조치 창
     - 3초 손대지 않으면 버튼 숨김(띠는 남김), 탭하면 다시. 옆으로 밀기 = 다음 카메라. PC: ← → Esc
     - 보는 중 다른 카메라에 새 감지 = 위에 빨간 알림 5초 → 누르면 그 카메라로 넘어감
     - 나가기: [✕] · 영상 빈 곳 다시 누르기(v78) · 뒤로 가기 · 시스템 전체화면 끄기(Esc·뒤로) → 원래 목록 자리 그대로
       손가락 화면에서 버튼이 숨어 있을 때(3초 뒤)의 첫 탭은 버튼만 다시 보이게 하고, 닫지 않음
     - 열 때·닫을 때 누른 칸 자리에서 커지고 그 자리로 작아짐 (v78, 0.26초 — 처리 창 0.42초보다 빠르게: 보기는 가벼운 동작)
   ========================================================= */
SC.camview = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var TURN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="16" rx="2"/><path d="M3 14a9 9 0 0 0 9 7"/><path d="M3 18v-4h4"/></svg>';
  var ZOOM_IN = 260, ZOOM_OUT = 220, ZOOM_DOCK = 300;   // v78 확대·축소 시간 (처리 창보다 빠르게)
  var srcEl = null, closing = false, downIdle = false, lastSwipe = 0;
  var sliding = false, drag = null, sawLand = false, root = null, cam = null, order = null, hideT = 0, seen = {}, toastE = null, toastT = 0, unsub = null, sx = null, sy = null, fsOn = false;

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
      '<button type="button" class="cv__proc" data-action="cv.process">조치하기 →</button></div>';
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
    var turn = portPhone() ? '<div class="cv__turn" aria-hidden="true">' + TURN + ' 폰을 가로로 돌리면 꽉 찬 화면</div>' : '';
    var tip = mode() === 'ios-tab' ? '<button type="button" class="cv__tip" data-action="pwa.fromView">주소창 없이 보려면 <b>홈 화면에 추가</b> ›</button>' : '';
    return '<div class="cv__top"><button type="button" class="cv__x" data-action="cv.close" aria-label="전체화면 닫기">✕</button>' +
        '<div class="cv__nm"><b>' + U.esc(c.name) + (c.fav ? ' ★' : '') + '</b><small>' + U.esc(S.sel.zoneName(c.zone)) + (c.location ? ' · ' + U.esc(c.location) : '') + '</small></div>' +
        '<span class="cv__lv">LIVE ' + st.now + '</span><span class="cv__no num">' + (i + 1) + ' / ' + L.length + (order ? ' · 돌려보기' : '') + '</span></div>' +
      '<button type="button" class="cv__side cv__side--l" data-action="cv.move" data-d="-1" aria-label="이전 카메라"' + (i > 0 ? '' : ' disabled') + '>‹</button>' +
      '<button type="button" class="cv__side cv__side--r" data-action="cv.move" data-d="1" aria-label="다음 카메라"' + (i < L.length - 1 ? '' : ' disabled') + '>›</button>' +
      '<div class="cv__bot">' + band(c) + (dots ? '<div class="cv__dots">' + dots + '</div>' : '') + '</div>' + turn + tip +
      (toastE ? '<button type="button" class="cv__toast" data-action="cv.goEvent" data-id="' + toastE.id + '">! ' + U.esc(S.sel.camera(toastE.cameraId).name) + ' · ' + U.esc(S.sel.typeName(toastE.type)) + ' — 눌러서 보기</button>' : '');
  }
  /** v81 세로로 든 휴대폰: 틀을 돌리지 않고 영상을 똑바로(폭에 맞춤) + "가로로 돌리면 꽉 찬 화면" 안내.
      예전(~v80)엔 틀을 90도 돌려 옆으로 눕혀 보여줬는데, 폰을 실제로 돌리면 폰이 화면을 한 번 더 돌려
      "눌렀을 때 한 번 + 돌렸을 때 또 한 번" 두 번 돌아가 보였음 (아이폰 홈 화면 앱·사파리, 가로 고정 실패 안드로이드).
      이제 화면이 도는 건 사용자가 폰을 돌릴 때 한 번뿐 (동영상 앱 세로 보기와 같음) */
  function portPhone() { return !!phoneSize() && matchMedia('(orientation: portrait)').matches; }
  function frame() { return root && root.querySelector('.cv__frame'); }
  function rail() { return root && root.querySelector('.cv__rail'); }
  function render() {
    if (!root) return;
    /* v78: 틀을 .cv__zoom 으로 한 겹 감쌈 — 전체화면이 된 요소(root)에는 브라우저가 transform 을 막아서(:fullscreen 규칙) 확대·축소는 안쪽 판에 줌 */
    if (!frame()) root.innerHTML = '<div class="cv__zoom"><div class="cv__frame"><div class="cv__rail"><div class="cv__pane" data-cam="' + cam + '">' + paneHtml(cam) + '</div></div><div class="cv__ui"></div></div></div>';
    root.classList.toggle('is-port', portPhone());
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
  function pt(t) { return { x: t.clientX, y: t.clientY }; }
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
    lastSwipe = Date.now();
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
    var m = mode();
    if (m === 'api') {
      if (fsEl()) return;   // v86 관제실 모드로 이미 꽉 찬 화면 → 그대로 씀 (닫을 때도 건드리지 않음, fsOn = false)
      var el = root, p = null;
      try { p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : (el.webkitRequestFullscreen && el.webkitRequestFullscreen()); } catch (e) {}
      Promise.resolve(p).then(function () {
        fsOn = true;
        /* v81: 가로 고정(screen.orientation.lock)은 쓰지 않음 — 고정하면 누르자마자 화면이 옆으로 돌아가고, 폰을 돌리는 것과 따로 놀아 헷갈림.
           모든 폰이 같게: 세로면 똑바로 보기, 폰을 돌리면 가로 꽉 찬 화면 */
      }).catch(function () {});
    } else if (m === 'ios-tab') {
      /* 실제 영상이면 아이폰 기본 동영상 전체화면 (영상만). 시안은 가짜 영상이라 이 화면 그대로 */
      var v = root.querySelector('video');
      if (v && v.webkitEnterFullscreen) { try { v.webkitEnterFullscreen(); } catch (e) {} }
    }
  }
  function exitFS() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    if (fsEl() && fsEl() !== document.documentElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }   // v86 보기 창이 켠 꽉 찬 화면만 끔 (관제실 모드 = 문서 전체 꽉 찬 화면은 그대로)
    fsOn = false;
  }
  function onFsChange() { if (root && fsOn && !fsEl()) { fsOn = false; close(); } }   // 시스템에서 전체화면을 끄면(뒤로·Esc) 보기도 닫음
  function onKey(ev) {
    if (!root) return;
    if (ev.key === 'ArrowRight') { move(1); ev.preventDefault(); } else if (ev.key === 'ArrowLeft') { move(-1); ev.preventDefault(); }
    else if (ev.key === 'Escape' && (!fsEl() || fsEl() === document.documentElement)) { close(); }   // v86 관제실 꽉 찬 화면 위에서 열린 보기도 Esc 로 닫힘
  }
  /** 문서가 밀려 있으면 0 으로 (아이폰: 돌렸다 돌아오면 문서가 밀린 채 남아 누르는 자리가 어긋남) */
  function unshift() { try { if (scrollX || scrollY) scrollTo(0, 0); var se = document.scrollingElement; if (se && (se.scrollTop || se.scrollLeft)) { se.scrollTop = 0; se.scrollLeft = 0; } } catch (e) {} }
  /** 돌리기: 가로 고정이 안 되는 곳(아이폰 홈 화면 앱·사파리, 고정 실패 안드로이드)에서는
      가로로 봤다가 다시 세로로 돌리면 = 다 봤다는 뜻 → 전체화면을 닫고 목록 그 자리로 (동영상 앱과 같은 동작) */
  function onRot() {
    if (!root) return;
    unshift();
    var land = matchMedia('(orientation: landscape)').matches;
    if (land) sawLand = true;
    else if (sawLand && phoneSize()) { close(); return; }   // 실제로 가로로 봤다가 세로로 = 다 봤음
    render();
  }

  /* ---------- v78 확대·축소: 누른 칸 자리 ↔ 화면 가득 ----------
     안쪽 검정 판(.cv__zoom)을 칸 크기에서 화면 크기로 키움.
     열 때 바깥 root 는 투명 → 커지는 동안 뒤 영상 벽이 보임 (브라우저 전체화면이 켜지는 PC·안드로이드는 바깥이 검게 보임)
     칸이 없으면(처리 창 ⛶ · 돌려보기 · 화면 밖 카메라) 가운데서 살짝 커지며 나타남 */
  function tileRect(id) {
    var t = (srcEl && srcEl.isConnected && srcEl.closest && srcEl.closest('.tile[data-cam="' + id + '"]')) || document.querySelector('.wall:not([inert]) .tile[data-cam="' + id + '"]');
    if (!t) return null; var r = t.getBoundingClientRect(); return r.width ? r : null;
  }
  function zoomFrames(r) {
    var W = innerWidth, H = innerHeight;
    if (!r) return [{ transform: 'scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }];
    return [{ transform: 'translate(' + r.left + 'px,' + r.top + 'px) scale(' + (r.width / W) + ',' + (r.height / H) + ')', borderRadius: '6px', opacity: 1 }, { transform: 'none', borderRadius: '0px', opacity: 1 }];
  }
  function zoom(el, r, out, ms) {
    if (still() || !el.animate) return Promise.resolve();
    var f = zoomFrames(r); if (out) f.reverse();
    el.style.transformOrigin = '0 0';
    return el.animate(f, { duration: ms || (out ? ZOOM_OUT : ZOOM_IN), easing: EASE, fill: out ? 'forwards' : 'none' }).finished.catch(function () {});
  }

  /** 열기. opts.patrol = 돌려보기(감지 카메라부터). el = 누른 칸·버튼 (그 자리에서 커짐) */
  function open(camId, opts, el) {
    if (root) close(true, true, true);
    srcEl = el || null; closing = false;
    opts = opts || {};
    order = opts.patrol ? patrolOrder() : null; sawLand = matchMedia('(orientation: landscape)').matches;
    cam = +camId || (order ? order[0] : liveList()[0].id); seen = {}; toastE = null; sliding = false; drag = null;
    S.get().events.forEach(function (e) { if (e.status === 'open') seen[e.id] = 1; });
    root = document.createElement('div'); root.className = 'cv is-' + mode(); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '전체화면 보기');
    document.body.appendChild(root); document.body.classList.add('is-camview'); if (SC.pwa) SC.pwa.theme('#000000');
    var from = order ? null : tileRect(cam);
    render(); wake();
    /* 화면 안에서 먼저 칸 → 화면 가득 커진 뒤 브라우저 전체화면을 켬 (먼저 켜면 바깥이 검게 덮여 커지는 모습이 안 보임).
       전체화면은 누른 뒤 몇 초 안(사용자 동작 유효 시간)이면 켤 수 있어 0.26초 뒤라도 됨. 실패해도 이 화면은 그대로 보기 화면 */
    var me = root;
    zoom(root.querySelector('.cv__zoom'), from).then(function () { if (root === me && !closing) enterFS(); });
    /* v78 영상 빈 곳을 다시 누르면 닫기. 버튼·띠·알림·안내는 제외. 손가락 화면에서 버튼이 숨어 있던 첫 탭은 버튼만 보이게 */
    root.addEventListener('pointerdown', function (ev) { downIdle = ev.pointerType !== 'mouse' && root && root.classList.contains('is-idle'); }, true);
    root.addEventListener('click', function (ev) {
      if (!root || closing || sliding || Date.now() - lastSwipe < 400) return;
      if (ev.target.closest('button,a,input,.cv__band,.cv__top,.cv__dots,.cv__toast,.cv__tip')) return;
      if (downIdle) { downIdle = false; return; }
      close();
    });
    root.addEventListener('pointerdown', function () { if (!closing) wake(); });
    root.addEventListener('touchstart', onTS, { passive: true });
    root.addEventListener('touchmove', onTM, { passive: false });
    root.addEventListener('touchend', onTE); root.addEventListener('touchcancel', onTE);
    document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
    addEventListener('keydown', onKey); addEventListener('orientationchange', onRot); addEventListener('resize', onRot);
    unsub = S.subscribe ? S.subscribe(watch) : null;
    try { history.pushState({ cv: 1 }, ''); addEventListener('popstate', onPop); } catch (e) {}
  }
  function onPop() { if (root) close(true); }
  /** instant = 움직임 없이 (다른 칸으로 바로 다시 열 때).
      toDock = [조치하기 →]: 전체화면이 조치 창의 영상 칸 자리로 작아짐 — toDock() 이 조치 창을 열고 그 영상 칸 위치를 돌려줌 */
  function close(fromBack, keepHistory, instant, toDock) {
    if (!root || closing) return;
    clearTimeout(hideT); clearTimeout(toastT);
    if (typeof unsub === 'function') unsub(); unsub = null;
    removeEventListener('popstate', onPop); removeEventListener('keydown', onKey); removeEventListener('orientationchange', onRot); removeEventListener('resize', onRot);
    document.removeEventListener('fullscreenchange', onFsChange); document.removeEventListener('webkitfullscreenchange', onFsChange);
    exitFS(); unshift(); setTimeout(unshift, 350);   // 돌아온 뒤 한 번 더 (아이폰은 돌린 뒤 늦게 자리 잡음)
    if (!fromBack && !keepHistory) try { if (history.state && history.state.cv) history.back(); } catch (e) {}
    var el = root, back = cam;
    var finish = function () { el.remove(); if (root === el) root = null; if (root) return; closing = false; document.body.classList.remove('is-camview'); if (SC.pwa) SC.pwa.theme(); };   // 작아지는 동안 다른 카메라를 새로 열었으면 그쪽 상태는 건드리지 않음
    order = null;
    if (instant || still()) { root = null; finish(); if (toDock) setTimeout(toDock, 80); return; }
    /* v78: 보던 카메라 칸 자리로 작아짐 (전체화면이 풀린 뒤 자리를 재야 하므로 한 박자 뒤). 그동안 누름은 받지 않음 */
    closing = true; el.style.pointerEvents = 'none'; root = null;
    el.style.background = 'transparent';   // 검정 판은 안쪽(.cv__zoom)만 — 작아지는 동안 뒤 영상 벽이 보이게
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      var r = toDock ? toDock() : tileRect(back);
      zoom(el.querySelector('.cv__zoom'), r, true, toDock && r ? ZOOM_DOCK : 0).then(finish);
    }); });
  }

  SC.actions.register({
    /** 영상 칸 ⛶ · 일반 칸 누르기 · 처리 창 ⛶ (PC · 휴대폰 모두) */
    'cam.view': function (d, el) { var fromDock = SC.dock.isOpen(); if (fromDock) SC.dock.close(true); open(d.cam, null, fromDock ? null : el); },
    /** 관제 [⛶ 돌려보기] */
    'cam.patrol': function () { open(null, { patrol: true }); },
    'cv.close': function () { close(); },
    /** 아이폰 사파리: 홈 화면에 추가 안내 (전체화면을 닫고) */
    'pwa.fromView': function () { close(); setTimeout(function () { SC.pwa && SC.pwa.show(); }, 60); },
    'cv.move': function (d) { move(+d.d); },
    /** [조치하기 →] → 전체화면을 끄고 그 카메라 조치 창. v80: 전체화면이 조치 창의 영상 칸 자리로 작아지며 내려앉음 (서랍은 오른쪽에서 들어옴) */
    'cv.process': function () {
      var c = cam, e = lead(S.sel.camera(c));
      if (!e) { close(false, false, true); return; }
      close(false, false, false, function () {
        SC.dock.open(e.id, document.querySelector('.tile[data-cam="' + c + '"]'), { fromFull: true });
        var v = document.querySelector('#dock .dock__float'); var r = v && v.getBoundingClientRect();
        return r && r.width ? r : null;
      });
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
